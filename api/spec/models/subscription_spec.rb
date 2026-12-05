require "rails_helper"

RSpec.describe Subscription do
  it "anchors the charge day on the first next charge, and a later move keeps it" do
    subscription = create(:subscription, next_charge_on: "2026-01-31")

    subscription.update!(next_charge_on: "2026-02-28")

    expect(subscription.reload.charge_day).to eq(31)
  end

  it "has a database check behind each rule" do
    subscription = create(:subscription)
    broken = { name: "", price: 0, cadence: "daily", status: "gone", charge_day: 32, next_charge_on: "1999-12-31", notes: "x" * 201 }

    failures = broken.map do |column, value|
      described_class.transaction(requires_new: true) { subscription.update_column(column, value) } # rubocop:disable Rails/SkipsModelValidations -- past the model, to reach the database's checks
    rescue ActiveRecord::StatementInvalid
      column
    end

    expect(failures).to eq(broken.keys)
  end

  it "refuses a missing name, a zero price, a year typo and long notes" do
    subscription = build(:subscription, name: " ", price: 0, next_charge_on: Date.current + 2.years + 1.day, notes: "x" * 201)

    subscription.validate

    expect(subscription.errors.attribute_names).to contain_exactly(:name, :price, :next_charge_on, :notes)
  end

  it "is overdue only while active and due before today" do
    travel_to Time.utc(2026, 12, 5, 12)

    overdue = [ [ "active", "2026-12-04" ], [ "active", "2026-12-05" ], [ "paused", "2026-11-05" ] ]
      .map { |status, next_charge_on| build(:subscription, status:, next_charge_on:).overdue? }

    expect(overdue).to eq([ true, false, false ])
  end

  it "carries its monthly equivalent when found on its own, as a saved one is rendered" do
    subscription = create(:subscription, price: 5_988, cadence: "yearly")

    found = subscription.user.subscriptions.with_monthly_equivalent.find(subscription.id)

    expect(found.monthly_equivalent).to eq(499)
  end

  it "leaves its transactions in place, unlinked, when deleted" do
    payment = create(:transaction, subscription: create(:subscription))

    payment.subscription.destroy!

    expect(payment.reload.subscription_id).to be_nil
  end
end
