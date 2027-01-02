require "rails_helper"

RSpec.describe Session do
  it "resumes with its user, so an account deleted right after can't leave a session without one" do
    marta = create(:user)
    id = create_session(marta).id

    session = described_class.resume(id)
    marta.delete_account!(current_password: marta.password)

    expect(session.user).to eq(marta)
  end

  def create_session(user) = described_class.start!(user, user_agent: "spec", ip_address: "127.0.0.1")
end
