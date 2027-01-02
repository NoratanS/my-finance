class Session < ApplicationRecord
  class InvalidCredentials < ApplicationError
    problem :unauthorized, "That email and password don’t match", type: "about:blank"
  end

  belongs_to :user

  # A reset revokes sessions under this same lock, so it either revokes this one too or wins and invalidates the sign-in.
  def self.start!(user, user_agent:, ip_address:)
    transaction do
      current = User.lock.find_by(id: user.id)
      raise InvalidCredentials unless current && current.password_digest == user.password_digest

      current.sessions.create!(user_agent:, ip_address:)
    end
  end

  def self.resume(id)
    # One query for both: the account could be deleted between two.
    session = eager_load(:user).find_by(id:) or return
    return session if session.expires_at.future?

    session.destroy!
    nil
  end

  def expires_at = created_at.utc + 90.days
end
