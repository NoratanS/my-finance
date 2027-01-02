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

    expect(plan.to_h).to eq(metric: "spend", tag_ids: [], untagged: false, split: "none", group_id: nil, split_tag_ids: [], range: "last_3_months", interval: "total", forecast: false)
  end

  it "refuses a stored plan the page doesn't offer, whoever builds it" do
    plans = [ { metric: "profit" }, { range: "last_2_months" }, { interval: "fortnight" }, { range: "all_time", interval: "day" },
              { range: "all_time", interval: "week" }, { untagged: "true" }, { tag_ids: [ "7" ] },
              { tag_ids: [ 0 ] }, { tag_ids: [ 1, 2, 3, 4, 5, 6 ] }, { tag_ids: 7 }, { untagged: true, tag_ids: [ 7 ] }, { colour: "mint" },
              { forecast: true }, { forecast: true, interval: "quarter" }, { forecast: "true", interval: "month" } ]

    accepted = plans.select do |fields|
      described_class.new(**fields)
    rescue described_class::Unknown
      false
    end

    expect(accepted).to be_empty
  end

  describe "stored" do
    it "writes its version beside the plan, and reads a plan stored without one as version 1" do
      plan = described_class.new(metric: "net", tag_ids: [ 7 ])

      stored = JSON.parse(plan.to_stored.to_json)
      unversioned = JSON.parse(plan.to_h.to_json)

      expect([ stored["v"], described_class.stored(stored), described_class.stored(unversioned) ]).to eq([ 1, plan, plan ])
    end

    it "refuses a plan stored under a version it doesn't know" do
      expect { described_class.stored(described_class.new.to_stored.merge(v: 2).as_json) }.to raise_error(described_class::Unknown)
    end
  end

  describe "rewrites" do
    it "swaps a merged tag for its target in both lists, each tag once, in the order picked" do
      plan = described_class.new(tag_ids: [ 1, 2 ], split: "tags", split_tag_ids: [ 3, 1, 2 ])

      swapped = plan.with_tag_swapped(1, 2)

      expect([ swapped.tag_ids, swapped.split_tag_ids, plan.tag_ids ]).to eq([ [ 2 ], [ 3, 2 ], [ 1, 2 ] ])
    end

    it "drops a deleted tag from both lists, even when the split is left with none" do
      plan = described_class.new(tag_ids: [ 1, 2 ], split: "tags", split_tag_ids: [ 1 ])

      left = plan.without_tag(1)

      expect([ left.tag_ids, left.split_tag_ids, left.split ]).to eq([ [ 2 ], [], "tags" ])
    end

    it "keeps a split by a deleted group, with no group" do
      plan = described_class.new(split: "group", group_id: 4)

      left = plan.without_group

      expect([ left.split, left.group_id ]).to eq([ "group", nil ])
    end
  end

  describe "#periods" do
    it "starts weeks on Monday and clips the first and last to the range" do
      plan = described_class.new(range: "this_month", interval: "week")

      periods = plan.periods(Date.new(2026, 4, 1)..Date.new(2026, 4, 30))

      expect(periods.values_at(0, 1, -1)).to eq([
        { key: Date.new(2026, 3, 30), from: Date.new(2026, 4, 1), to: Date.new(2026, 4, 5) },
        { key: Date.new(2026, 4, 6), from: Date.new(2026, 4, 6), to: Date.new(2026, 4, 12) },
        { key: Date.new(2026, 4, 27), from: Date.new(2026, 4, 27), to: Date.new(2026, 4, 30) }
      ])
    end

    it "takes calendar quarters and years, clipped where the range starts mid-way" do
      quarterly = described_class.new(range: "last_12_months", interval: "quarter")
      yearly = described_class.new(range: "last_12_months", interval: "year")
      dates = Date.new(2025, 12, 1)..Date.new(2026, 11, 30)

      periods = [ quarterly.periods(dates), yearly.periods(dates) ].map { |each| each.map { it.values_at(:key, :from, :to).map(&:iso8601) } }

      expect(periods).to eq([
        [ %w[ 2025-10-01 2025-12-01 2025-12-31 ], %w[ 2026-01-01 2026-01-01 2026-03-31 ], %w[ 2026-04-01 2026-04-01 2026-06-30 ],
          %w[ 2026-07-01 2026-07-01 2026-09-30 ], %w[ 2026-10-01 2026-10-01 2026-11-30 ] ],
        [ %w[ 2025-01-01 2025-12-01 2025-12-31 ], %w[ 2026-01-01 2026-01-01 2026-11-30 ] ]
      ])
    end

    it "is one period over the whole range as one total" do
      dates = Date.new(2026, 8, 1)..Date.new(2026, 10, 31)

      expect(described_class.new.periods(dates)).to eq([ { key: "total", from: dates.begin, to: dates.end } ])
    end
  end
end
