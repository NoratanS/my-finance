require "rails_helper"

RSpec.describe YearlyReturn do
  before { travel_to Time.utc(2026, 10, 1, 12) }

  def investment(value: 12_100, days: 730, regular: false)
    build(:holding, value:, paid_in: 10_000, paid_in_since: Date.current - days, paid_in_regularly: regular)
  end

  it "annualizes 10,000 to 12,100 over 730 days" do
    expect(described_class.for(investment).rate).to be_within(1e-10).of(0.10)
  end

  it "halves the invested years for regular payments" do
    expect(described_class.for(investment(regular: true)).rate).to be_within(1e-10).of(0.21)
  end

  it "uses a stated rate even with a recent payment" do
    holding = investment(days: 1)
    holding.annual_rate_bps = 500
    expect(described_class.for(holding).rate).to eq(0.05)
  end

  it "weights by capital, covering only the known share of current value" do
    holdings = [ investment, build(:holding, value: 50_000, annual_rate_bps: 500), build(:holding, value: 62_100) ]
    total = described_class.total(holdings)
    expect(total).to have_attributes(rate: 0.0583, coverage: 0.5, reason: nil)
  end

  it "uses paid-in capital for weighting even when the rate is stated" do
    first = investment(value: 90_000)
    first.annual_rate_bps = 500
    other = build(:holding, value: 10_000, annual_rate_bps: 1_000)
    expect(described_class.total([ first, other ]).rate).to eq(0.075)
  end

  it "reports a loss after one year" do
    expect(described_class.for(investment(value: 9_000, days: 365)).rate).to be_within(1e-10).of(-0.10)
  end

  it "keeps a total loss" do
    expect(described_class.total([ investment(value: 0) ]).rate).to eq(-1)
  end

  [ [ 100, false ], [ 182, false ], [ 364, true ] ].each do |days, regular|
    it "is too early at #{days} days with regular = #{regular}" do
      holding = investment(days:, regular:)
      expect(described_class.total([ holding ])).to have_attributes(rate: nil, coverage: 0, reason: "too early")
    end
  end

  it "includes exactly half a year" do
    expect(described_class.for(investment(days: 365, regular: true)).rate).to be_within(1e-10).of(0.4641)
  end

  it "distinguishes no figure from a genuine zero rate" do
    expect(described_class.for(build(:holding))).to have_attributes(rate: nil, reason: "needs what you paid in")
  end

  it "needs a start date to estimate a return on a known payment" do
    expect(described_class.for(build(:holding, paid_in: 100))).to have_attributes(rate: nil, reason: "needs a start date")
  end

  it "uses a stated rate without a start date" do
    holding = build(:holding, paid_in: 100, annual_rate_bps: 450)
    expect(described_class.for(holding)).to have_attributes(rate: 0.045, reason: nil)
  end

  it "keeps a zero rate" do
    expect(described_class.total([ build(:holding, annual_rate_bps: 0) ]).rate).to eq(0)
  end

  it "has no figure for an empty portfolio" do
    expect(described_class.total([])).to have_attributes(rate: nil, coverage: 0)
  end

  it "stops annualizing on the valuation date even a year later" do
    holding = investment
    holding.valued_on = Date.current - 365
    expect(described_class.total([ holding ]).rate).to eq(0.21)
  end

  it "stays too early until there is a later valuation" do
    holding = investment
    holding.valued_on = holding.paid_in_since + 182
    expect(described_class.for(holding).reason).to eq("too early")
  end
end
