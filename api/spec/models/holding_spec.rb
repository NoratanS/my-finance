require "rails_helper"

RSpec.describe Holding do
  before { travel_to Time.utc(2026, 6, 12, 12) }

  it "allows every asset class, a zero value, a 120 character name and both rate endpoints" do
    holdings = %w[ stocks bonds commodities real_estate crypto cash mixed other ].map.with_index do |asset_class, i|
      build(:holding, asset_class:, value: 0, name: "x" * 120, annual_rate_bps: i.even? ? 0 : 10_000)
    end
    expect(holdings).to all(be_valid)
  end

  it "checks alphanumeric ISINs with Luhn after expanding letters" do
    codes = %w[ US0378331005 IE00B4L5Y983 GB0002634946 ]
    expect(codes.map { create(:holding, isin: it).reload.isin }).to eq(codes)
  end

  { name: [ "", " ", "x" * 121, "a\0b" ], symbol: [ "a\0b", "a" * 33 ], asset_class: [ "equity" ],
    share: [ 0, 101, 2.5 ], annual_rate_bps: [ -1, 10_001, 1.5 ], value: [ -1, nil, 1.5 ], isin: [ "US0378331006", "000000000000", "invalid" ],
    valued_on: [ nil, "2026-06-13" ], paid_in: [ 0, -1 ], paid_in_since: [ "2026-06-11" ] }.each do |field, values|
    it "refuses invalid #{field}" do
      expect(values.map { build(:holding, field => it) }).to all(be_invalid)
    end
  end

  it "saves a payment without a known start date" do
    expect(create(:holding, paid_in: 100).reload).to have_attributes(paid_in: 100, paid_in_since: nil)
  end

  it "requires a positive payment and a start no later than today" do
    expect([ build(:holding, paid_in: 0, paid_in_since: Date.current),
             build(:holding, paid_in: 1, paid_in_since: Date.tomorrow) ]).to all(be_invalid)
  end

  it "defaults regular payments to false" do
    expect(create(:holding).reload.paid_in_regularly).to be(false)
  end

  it "requires a plan in the holding's own account even on direct writes" do
    plan = create(:investment_account).investment_plans.create!(name: "Elsewhere")
    holding = create(:holding)
    expect { holding.update_columns(investment_plan_id: plan.id, share: 100) }.to raise_error(ActiveRecord::InvalidForeignKey) # rubocop:disable Rails/SkipsModelValidations -- exercise the composite key
  end

  [ nil, -1, 101 ].each do |share|
    it "refuses a plan with share #{share.inspect} on direct writes" do
      holding = create(:holding)
      plan = holding.investment_account.investment_plans.create!(name: "Plan")
      expect { holding.update_columns(investment_plan_id: plan.id, share:) }.to raise_error(ActiveRecord::CheckViolation) # rubocop:disable Rails/SkipsModelValidations -- check constraint
    end
  end

  it "caps an account at 200 holdings" do
    account = create(:investment_account)
    create_list(:holding, 200, investment_account: account)
    expect { create(:holding, investment_account: account) }.to raise_error(ActiveRecord::RecordInvalid)
  end

  [ { share: 0 }, { share: 101 }, { name: "" }, { name: "n" * 121 }, { isin: "IE00B4L5Y98X" }, { asset_class: "equity" },
    { paid_in: 0, paid_in_since: "2025-01-01" }, { annual_rate_bps: -1 }, { value: -1 }, { annual_rate_bps: 10_001 },
    { paid_in: -1 }, { paid_in_since: "2025-01-01" } ].each do |attributes|
    it "enforces #{attributes} even on direct writes" do
      holding = create(:holding)
      expect { holding.update_columns(attributes) }.to raise_error(ActiveRecord::StatementInvalid, /CheckViolation/) # rubocop:disable Rails/SkipsModelValidations -- exercise the database directly
    end
  end
end
