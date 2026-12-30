# Rails 8 generator's session auth, answering 401 instead of redirecting (API only).
module Authentication
  extend ActiveSupport::Concern

  included do
    before_action :require_authentication
    before_action :require_matching_account
    # After require_authentication, so a signed-in user's today and this month follow their zone (#65).
    around_action :use_time_zone
    # Inside use_time_zone, so a charge is due by the user's own today.
    before_action :record_due_charges
  end

  class_methods do
    def allow_unauthenticated_access(**options)
      skip_before_action :require_authentication, :require_matching_account, **options
    end
  end

  private
    def require_authentication
      resume_session || render_problem(:unauthorized, "Sign in to continue")
    end

    # The cookie authenticates. The header only confirms which account the tab is showing.
    def require_matching_account
      return if request.headers["X-Account-Id"] == Current.user.id.to_s

      render_problem :conflict, "The signed-in account changed. Nothing was saved.", type: "account-changed"
    end

    # Signed out (signup, sign in), config.time_zone stays the fallback.
    def use_time_zone(&)
      Time.use_zone(Current.user&.time_zone || Time.zone_default, &)
    end

    # Before every read and write, so no figure misses a charge and no edit meets one still owed (ADR 0024).
    def record_due_charges
      DueCharges.record(Current.user) if Current.user
    end

    def resume_session
      Current.session ||= find_session_by_cookie
    end

    def find_session_by_cookie
      cookies.signed[:session_id]&.then { Session.resume(it) }
    end

    def start_new_session_for(user)
      Session.start!(user, user_agent: request.user_agent, ip_address: request.remote_ip).tap do |session|
        Current.session = session
        # Secure comes from force_ssl in production.
        cookies.signed[:session_id] = { value: session.id, expires: session.expires_at, httponly: true, same_site: :lax }
      end
    end

    def terminate_session
      Current.session.destroy
      cookies.delete(:session_id)
    end
end
