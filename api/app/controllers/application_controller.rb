class ApplicationController < ActionController::API
  include ActionController::Cookies

  # Login CSRF guard: a cross-site HTML form can't send JSON without a CORS preflight, and we serve no CORS.
  before_action :require_json_body, if: -> { request.post? || request.put? || request.patch? }
  include Authentication
  before_action :require_whole_ids
  include AttemptLimit

  rescue_from ActionDispatch::Http::Parameters::ParseError do
    render_problem :bad_request, "The request body isn’t valid JSON"
  end

  # Missing or blank (params.expect), missing, empty or not a string (expect_string), not an integer (expect_integer), or not a YYYY-MM-DD date (expect_date), or not a YYYY-MM month (expect_month), or not a list of whole numbers (expect_ids).
  rescue_from ActionController::ParameterMissing do
    render_problem :bad_request, "Send every required field"
  end

  # Each domain error names its own status, type, title and members (ApplicationError).
  rescue_from ApplicationError do |error|
    render_problem error.status, error.title, type: error.type, **error.members
  end

  rescue_from ActiveRecord::RecordNotFound do
    render_problem :not_found, "Not found"
  end

  # Every multi-row lock takes rows in one order, so a deadlock is a safety net; a lock held past the lock timeout
  # (TransactionTimeouts) is another write's long hold. Either way nothing was written, and a resend goes through.
  rescue_from ActiveRecord::Deadlocked, ActiveRecord::LockWaitTimeout do
    render_problem :conflict, "Another change got in the way. Try again.", type: "try-again"
  end

  rescue_from ActiveRecord::QueryCanceled do
    render_problem :service_unavailable, "The request was interrupted. Try again.", type: "try-again"
  end

  # A write naming a row deleted while it waited. Only a gone user fails an FK to users (User#delete_account! holds the
  # row FOR UPDATE), so it's an ended session, like the next request would find. A gone tag group is not found.
  rescue_from ActiveRecord::InvalidForeignKey do |invalid|
    case invalid.message
    when /table "users"/ then render_problem :unauthorized, "Sign in to continue"
    when /table "tag_groups"/ then render_problem :not_found, "Not found"
    else raise invalid
    end
  end

  # A value the models let through and the database refused, such as an unusual kind of space around a name. Handled
  # here because the unhandled error logs the whole row.
  rescue_from ActiveRecord::CheckViolation, ActiveRecord::NotNullViolation do
    render_problem :unprocessable_content, "Something here can’t be saved. Check for unusual characters."
  end

  rescue_from ActiveRecord::RecordInvalid do |invalid|
    render_problem :unprocessable_content, "Check the highlighted fields", errors: invalid.record.errors.to_hash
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

    # Optional, so absent or null is "", but a hash, array or number is a 400, not stored as text.
    def optional_text(name)
      params[name].tap { raise ActionController::ParameterMissing, name unless it.nil? || it.is_a?(String) }.to_s
    end

    # Every field of a FIELDS table ({ name => reader }), each read by its reader.
    def fields(table)
      table.to_h { |name, reader| [ name, send(reader, name) ] }
    end

    def money_fields(table)
      fields(table.merge(seen_currency: :expect_string))
    end

    # A PATCH carries the displayed currency only when it writes money.
    def money_changes(table, amount)
      changed(table).tap { |attrs| attrs[:seen_currency] = expect_string(:seen_currency) if attrs.key?(amount) }
    end

    # Only the fields of the table that were sent (a PATCH), each read by its reader.
    def changed(table)
      table.filter_map { |name, reader| [ name, send(reader, name) ] if params.key?(name) }.to_h
    end

    # In the body: params would count the address's query too, and a missing list there reads as an empty one.
    def sent?(name) = request.request_parameters.key?(name)

    # Rails parses the body first, so broken JSON is its ParseError, answered as a 400 above.
    def sent(name)
      request.request_parameters
      @sent_body ||= request.raw_post.presence && ActiveSupport::JSON.decode(request.raw_post)
      @sent_body[name.to_s] if @sent_body.is_a?(Hash)
    end

    # Every id in the path is digits only: Rails would read 42old as 42.
    def require_whole_ids
      request.path_parameters.each { |name, value| whole_id(value) if name.end_with?("id") }
    end

    def whole_id(id)
      id.to_s.match?(/\A\d+\z/) ? id : raise(ActiveRecord::RecordNotFound)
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
