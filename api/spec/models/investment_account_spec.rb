require "rails_helper"

RSpec.describe InvestmentAccount do
  before { travel_to Time.utc(2026, 6, 12, 12) }

  it "accepts the five kinds and user currencies" do
    accounts = %w[ savings oki ike ikze broker ].zip(User::CURRENCIES).map { |kind, currency| build(:investment_account, kind:, currency:) }
    expect(accounts).to all(be_valid)
  end

  it "trims the name and allows 60 characters" do
    account = create(:investment_account, name: "  #{'x' * 60} ")
    expect(account.reload.name).to eq("x" * 60)
  end

  { name: [ "  ", "x" * 61, "a\0b" ], kind: [ "bank" ], currency: [ "JPY" ], contributions_year: [ 2026 ],
    contributions: [ 0 ], self_employed: [ false, true ] }.each do |field, values|
    it "refuses invalid #{field} on a savings account" do
      expect(values.map { build(:investment_account, field => it) }).to all(be_invalid)
    end
  end

  it "disallows self-employment on IKE and negative contributions" do
    expect([ build(:investment_account, kind: "ike", self_employed: false),
             build(:investment_account, kind: "ikze", contributions: -1) ]).to all(be_invalid)
  end

  it "resets a previous year's contributions when reading progress" do
    account = create(:investment_account, kind: "ike", contributions: 100, contributions_year: 2025)
    expect(account.contributed_this_year).to eq(0)
  end

  it "allows a currency change only while empty" do
    account = create(:investment_account)
    account.update!(currency: "EUR")
    create(:holding, investment_account: account)
    expect { account.update!(currency: "USD") }.to raise_error(ActiveRecord::RecordInvalid)
  end

  [ { name: " " }, { name: "n" * 61 }, { kind: "fund" }, { currency: "JPY" },
    { contributions_year: 2026 }, { contributions: 1 }, { self_employed: false }, { kind: "ike", contributions_year: 2026, contributions: -1 },
    { kind: "ikze", contributions_year: 2026, contributions: 0 } ].each do |attributes|
    it "enforces #{attributes} in Postgres" do
      account = create(:investment_account)
      expect { account.update_columns(attributes) }.to raise_error(ActiveRecord::StatementInvalid, /CheckViolation/) # rubocop:disable Rails/SkipsModelValidations -- exercise the database directly
    end
  end

  it "rejects untrimmed names even when bypassing ActiveRecord normalization" do
    account = create(:investment_account)
    sql = "UPDATE investment_accounts SET name = ' untrimmed' WHERE id = $1"
    expect { described_class.connection.exec_update(sql, "Direct edit", [ account.id ]) }
      .to raise_error(ActiveRecord::StatementInvalid, /CheckViolation/)
  end

  it "permits a currency change again after deleting the last holding" do
    holding = create(:holding)
    account = holding.investment_account
    holding.destroy!
    account.edit!(currency: "EUR")
    expect(account.reload.currency).to eq("EUR")
  end

  it "clears pension-only state when changing to a broker" do
    account = create(:investment_account, kind: "ikze", contributions: 200, self_employed: true)
    account.edit!(kind: "broker")
    expect(account.reload).to have_attributes(contributions_year: nil, contributions: nil, self_employed: nil)
  end

  it "does not move the previous year's payments to the new year on a year-only edit" do
    account = create(:investment_account, kind: "ike", contributions_year: 2025, contributions: 500)
    account.edit!(contributions_year: 2026)
    expect(account.reload.contributed_this_year).to eq(0)
  end

  it "caps a user at 50 and reuses a place after a delete" do
    user = create(:user)
    accounts = create_list(:investment_account, 50, user:)
    extra = build(:investment_account, user:)
    expect { extra.save! }.to raise_error(ActiveRecord::RecordInvalid)
    accounts.first.destroy!
    extra.save!
  end

  it "cascades sign-in deletion through holdings, keeping another user's data" do
    mine = create(:holding)
    theirs = create(:holding)
    mine.investment_account.user.delete_account!(current_password: "correct horse battery")
    expect([ described_class.ids, Holding.ids ]).to eq([ [ theirs.investment_account_id ], [ theirs.id ] ])
  end
end
