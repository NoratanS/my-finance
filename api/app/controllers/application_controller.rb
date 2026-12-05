class ApplicationController < ActionController::API
  include ActionController::Cookies

  # Login CSRF guard: a cross-site HTML form can't send JSON without a CORS preflight, and we serve no CORS.
  before_action :require_json_body, if: -> { request.post? || request.put? || request.patch? }
  include Authentication
  include AttemptLimit

  rescue_from ActionDispatch::Http::Parameters::ParseError do
    render_problem :bad_request, "The request body isn’t valid JSON"
  end

  # Missing or blank (params.expect), missing, empty or not a string (expect_string), not an integer (expect_integer), or not a YYYY-MM-DD date (expect_date), or not a YYYY-MM month (expect_month), or not a list of whole numbers (expect_ids).
  rescue_from ActionController::ParameterMissing do
    render_problem :bad_request, "Send every required field"
  end

  rescue_from TransactionFilter::Unknown, TagTotals::Unknown, BudgetList::Unknown do |unknown|
    render_problem :bad_request, "Pick a filter the list offers", errors: { unknown.message => [ "isn’t one the list offers" ] }
  end

  rescue_from Insight::Unknown do |unknown|
    render_problem :bad_request, "Pick a plan the page offers", errors: { unknown.message => [ "isn’t one the page offers" ] }
  end

  rescue_from ActiveRecord::RecordNotFound do
    render_problem :not_found, "Not found"
  end

  # Its own type, so the form can tell a deleted tag from the transaction or budget it was saving.
  rescue_from Tag::NotFound do
    render_problem :not_found, "A tag was deleted elsewhere", type: "tag-not-found"
  end

  rescue_from SubscriptionPayment::AlreadyPaid do
    render_problem :unprocessable_content, "This charge is already marked paid", type: "charge-already-paid"
  end

  rescue_from TagGroup::NotFound do
    render_problem :not_found, "A tag group was deleted elsewhere", type: "tag-group-not-found"
  end

  rescue_from Subscription::Changed do
    render_problem :conflict, "This subscription changed meanwhile", type: "subscription-changed"
  end

  # Every multi-row lock takes rows in one order, so this is a safety net: nothing was written, and a resend goes through.
  rescue_from ActiveRecord::Deadlocked do
    render_problem :conflict, "Another change got in the way. Try again.", type: "try-again"
  end

  # A write for a user whose account was deleted while it waited on the user row (User#delete_account! holds it FOR
  # UPDATE): only a gone user fails an FK to users, so it's an ended session, like the next request would find.
  rescue_from ActiveRecord::InvalidForeignKey do |invalid|
    raise invalid unless invalid.message.include?('table "users"')

    render_problem :unauthorized, "Sign in to continue"
  end

  rescue_from ActiveRecord::RecordInvalid do |invalid|
    render_problem :unprocessable_content, "Check the highlighted fields", errors: invalid.record.errors.to_hash
  end

  # tag-name-taken or tag-group-name-taken, carrying the record that has the name so the client can offer it.
  rescue_from TagName::Taken do |taken|
    model = taken.existing.model_name
    render_problem :unprocessable_content, "You already have a #{model.human.downcase} with this name",
                   type: "#{model.element.dasherize}-name-taken", errors: { name: [ taken.message ] }, existing_id: taken.existing.id
  end

  rescue_from Invite::NotPending do |not_pending|
    render_problem :unprocessable_content, not_pending.message
  end

  private
    # Not params.expect: it lets numbers through (they crash password=) and refuses all-space strings, a valid password.
    def expect_string(name)
      params[name].tap { raise ActionController::ParameterMissing, name unless it.is_a?(String) && !it.empty? }
    end

    # Not params.expect: it would cast 12.5 or "12" where only a whole number of minor units is meant.
    def expect_integer(name)
      params[name].tap { raise ActionController::ParameterMissing, name unless it.is_a?(Integer) }
    end

    # A calendar date as YYYY-MM-DD only; Rails would otherwise read 10/10/2026 or crash on a number.
    def expect_date(name)
      params[name].tap { raise ActionController::ParameterMissing, name unless it.is_a?(String) && it.match?(/\A\d{4}-\d{2}-\d{2}\z/) }
    end

    # A calendar month as YYYY-MM only: All time, or no month, is not one.
    def expect_month(name)
      Month.parse(params[name])
    rescue ArgumentError
      raise ActionController::ParameterMissing, name
    end

    # A list of whole numbers, read from the body as sent: Rails' deep munge drops nils from param arrays, which would make [nil] no ids.
    def expect_ids(name)
      sent(name).tap { raise ActionController::ParameterMissing, name unless it.is_a?(Array) && it.all?(Integer) }
    end

    # Rails parses the body first, so broken JSON is its ParseError, answered as a 400 above.
    def sent(name)
      request.request_parameters
      @sent_body ||= request.raw_post.presence && ActiveSupport::JSON.decode(request.raw_post)
      @sent_body[name.to_s] if @sent_body.is_a?(Hash)
    end

    def require_json_body
      return if request.media_type == "application/json"

      render_problem :unsupported_media_type, "Send the request body as application/json"
    end

    # RFC 9457 problem details, the one error shape (ADR 0011). Members: errors, and a named type's extensions.
    def render_problem(status, title, type: "about:blank", **members)
      problem = { type:, title:, status: Rack::Utils.status_code(status), **members }.compact
      render json: problem, status:, content_type: "application/problem+json"
    end
end
