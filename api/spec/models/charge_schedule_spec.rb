require "rails_helper"

RSpec.describe ChargeSchedule do
  # Steps from the first date as many times as the expected list is long; the schedule never reads the clock.
  def steps_from(date, cadence:, charge_day:, count:)
    schedule = described_class.new(cadence:, charge_day:)
    Array.new(count).each_with_object([ Date.iso8601(date) ]) { |_, dates| dates << schedule.step(dates.last) }.drop(1).map(&:iso8601)
  end

  it "steps each cadence without drift, clamping to the month's last day and coming back to the anchor" do
    table = [
      [ "monthly from the 31st", [ "2027-01-31", "monthly", 31 ], %w[ 2027-02-28 2027-03-31 2027-04-30 ] ],
      [ "quarterly from the 31st, across a year end", [ "2027-01-31", "quarterly", 31 ], %w[ 2027-04-30 2027-07-31 2027-10-31 2028-01-31 ] ],
      [ "yearly from 29 Feb", [ "2028-02-29", "yearly", 29 ], %w[ 2029-02-28 2030-02-28 2031-02-28 2032-02-29 ] ],
      [ "weekly across a year end", [ "2026-12-28", "weekly", 28 ], %w[ 2027-01-04 ] ]
    ]

    stepped = table.to_h { |name, (from, cadence, charge_day), expected| [ name, steps_from(from, cadence:, charge_day:, count: expected.size) ] }

    expect(stepped).to eq(table.to_h { |name, _, expected| [ name, expected ] })
  end
end
