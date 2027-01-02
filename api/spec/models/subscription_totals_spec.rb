require "rails_helper"

RSpec.describe SubscriptionTotals do
  it "rounds each active row half-up to whole minor units, then sums them" do
    marta = create(:user)
    [ [ "yearly", 5_988 ], [ "weekly", 1_000 ], [ "quarterly", 10_000 ], [ "quarterly", 2_000 ] ].each { |cadence, price| create(:subscription, user: marta, cadence:, price:) }

    rows = marta.subscriptions.listed.map(&:monthly_equivalent)
    total = described_class.new(marta).monthly_equivalent

    expect([ rows, total ]).to eq([ [ 499, 4_333, 3_333, 667 ], 8_832 ])
  end

  it "leaves paused and cancelled rows out of the total, though each has its own figure" do
    marta = create(:user)
    create(:subscription, user: marta, price: 6_000)
    create(:subscription, user: marta, price: 12_900, status: "paused")
    create(:subscription, user: marta, price: 999, status: "cancelled")

    rows = marta.subscriptions.listed.map(&:monthly_equivalent)
    total = described_class.new(marta).monthly_equivalent

    expect([ rows, total ]).to eq([ [ 6_000, 12_900, 999 ], 6_000 ])
  end

  it "is a whole 0 with no subscriptions" do
    expect(described_class.new(create(:user)).to_h).to eq(monthly_equivalent: 0, charged_this_month: 0)
  end
end
