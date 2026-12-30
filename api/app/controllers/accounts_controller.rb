# The signed-in user's own settings (GLOSSARY: Account).
class AccountsController < ApplicationController
  SETTINGS = %i[ currency time_zone accent ].freeze

  limit_attempts only: :destroy

  def update
    Current.user.update!(settings)
    render json: SessionResource.new(Current.user).serialize
  end

  # Leaving for good, with the current password (grilling 37–40). The session row went with the account, so only the
  # cookie is left to clear.
  def destroy
    Current.user.delete_account!(current_password: expect_string(:current_password))
    cookies.delete(:session_id)
    head :no_content
  end

  private
    # Any of the settings; each one sent must be a non-empty string, and sending none is missing.
    def settings
      sent = SETTINGS.select { params.key?(it) }
      raise ActionController::ParameterMissing, SETTINGS.join(" or ") if sent.empty?

      sent.index_with { expect_string(it) }
    end
end
