# Signing up is accepting an invite (ADR 0012): the token in the link is the only credential.
class SignupsController < ApplicationController
  allow_unauthenticated_access
  limit_attempts only: :create

  def show
    render json: SignupResource.new(Invite.from_token!(params[:token])).serialize
  end

  def create
    password = expect_string(:password)
    # Together, so a link isn't used up by a signup that couldn't sign in.
    user = User.transaction do
      Invite.from_token!(params[:token]).accept!(password:, currency: params[:currency].to_s, time_zone: params[:time_zone])
        .tap { start_new_session_for it }
    end
    render json: SessionResource.new(user).serialize, status: :created
  end
end
