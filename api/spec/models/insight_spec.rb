# frozen_string_literal: true

require "rails_helper"

RSpec.describe Insight do
  # The jsonb a saved insight keeps, read back.
  it "rebuilds the plan it stored from its own hash, string keys and all" do
    plan = described_class.parse(ActionController::Parameters.new(metric: "net", tag_ids: [ "7", "3", "7" ], range: "all_time"))

    stored = JSON.parse(plan.to_h.to_json)

    expect(described_class.new(**stored.symbolize_keys)).to eq(plan)
  end

  it "fills in the defaults when built from nothing" do
    plan = described_class.new

    expect(plan.to_h).to eq(metric: "spend", tag_ids: [], untagged: false, range: "last_3_months", interval: "total")
  end

  it "refuses a stored plan the page doesn't offer, whoever builds it" do
    plans = [ { metric: "profit" }, { range: "last_2_months" }, { interval: "week" }, { untagged: "true" }, { tag_ids: [ "7" ] },
              { tag_ids: [ 0 ] }, { tag_ids: [ 1, 2, 3, 4, 5, 6 ] }, { tag_ids: 7 }, { untagged: true, tag_ids: [ 7 ] }, { colour: "mint" } ]

    accepted = plans.select do |fields|
      described_class.new(**fields)
    rescue described_class::Unknown
      false
    end

    expect(accepted).to be_empty
  end
end
