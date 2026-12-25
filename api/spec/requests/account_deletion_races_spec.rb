require "rails_helper"

# The delete holds the user row until it commits; a write for that user waiting on it must not end in a 500.
RSpec.describe "Account deletion races", type: :request do
  # Two connections only see each other's committed rows.
  self.use_transactional_tests = false

  after do
    [ TransactionTag, Transaction, SubscriptionTag, Subscription, Budget, Tag, TagGroup, SavedInsight, Invite, Session, User ].each(&:delete_all)
  end

  it "sends a save from another tab to sign in once the account is gone" do
    marta = create(:user, password: "correct horse battery")
    sign_in_as marta, password: "correct horse battery"

    _, saved = while_app_write(holds: -> { User.find(marta.id).delete_account!(current_password: "correct horse battery") }) do
      post "/api/transactions", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: Date.current.iso8601 }, as: :json
      response.status
    end

    expect([ saved, User.count, Transaction.count ]).to eq([ 401, 0, 0 ])
  end

  it "refuses a sign-in that waited on the delete" do
    marta = create(:user, email: "marta@example.com", password: "correct horse battery")

    _, signed_in = while_app_write(holds: -> { User.find(marta.id).delete_account!(current_password: "correct horse battery") }) do
      post "/api/session", params: { email: "marta@example.com", password: "correct horse battery" }, as: :json
      response.status
    end

    expect([ signed_in, User.count, Session.count ]).to eq([ 401, 0, 0 ])
  end
end
