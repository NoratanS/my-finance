require "rails_helper"

RSpec.describe InvestmentLimits do
  it "has sourced IKE and both IKZE limits in grosze" do
    amounts = [ 2026, 2027 ].map do |year|
      %w[ike ikze self_employed].map { described_class.for(year, it) }
    end
    expect(amounts).to eq([ [ 2_826_000, 1_130_400, 1_695_600 ], [ 3_009_900, 1_203_960, 1_805_940 ] ])
  end

  it "returns nil for an unknown year" do
    expect(described_class.for(1900, "ike")).to be_nil
  end

  it "has current limits with sources, and next year's from December 1 in Warsaw" do
    today = Time.current.in_time_zone("Europe/Warsaw").to_date
    year = today.year + (today.month == 12 ? 1 : 0)
    entries = (today.year..year).flat_map { described_class::YEARS.fetch(it).values_at("ike", "ikze", "self_employed") }
    expect(entries).to all(include("amount" => be_positive, "source" => %r{\Ahttps://}))
  end
end
