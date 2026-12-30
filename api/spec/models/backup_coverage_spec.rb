require "rails_helper"

RSpec.describe Backup do
  UserOwnedTables.names(left_out: UserOwnedTables::NOT_BACKED_UP).each do |table|
    it "keeps every #{table} row of the user's, and none of anyone else's" do
      seed_everything(create(:user))
      marta = create(:user)
      seed_everything(marta)

      backup = described_class.new(marta).to_h.as_json

      expect(UserOwnedTables.gaps(table, marta, backup)).to eq([])
    end
  end

  [ "users", *UserOwnedTables.names ].each do |table|
    it "carries every #{table} column the user entered" do
      user = create(:user)
      seed_everything(user)

      backup = described_class.new(user).to_h.as_json

      expect(UserOwnedTables.column_gaps(table, backup)).to eq([])
    end
  end

  it "finds the join tables, which hold no user id" do
    expect(UserOwnedTables.names(left_out: UserOwnedTables::NOT_BACKED_UP)).to include("transaction_tags", "subscription_tags")
  end

  # A row in every table a user owns, tagged where it can be, with a paid charge.
  def seed_everything(user)
    tag = create(:tag, user:, tag_group: create(:tag_group, user:))
    subscription = create(:subscription, user:, tags: [ tag ])
    create(:transaction, user:, subscription:, tags: [ tag ])
    create(:budget, user:, tag:)
    create(:saved_insight, user:)
    account = create(:investment_account, user:)
    create(:holding, investment_account: account, investment_plan: account.investment_plans.create!(name: "Future"), share: 100)
  end
end
