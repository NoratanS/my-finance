require "rails_helper"

RSpec.describe "Unknown payment history", type: :request do
  before { travel_to Time.utc(2026, 3, 10, 12) }

  it "repairs only impossible payment pairs left by the backfill or a rolling deployment" do
    user = create(:user)
    pairs = [ [ nil, "2026-02-01" ], [ "2026-01-01", nil ], [ "2026-02-05", "2026-02-01" ], [ "2026-01-01", "2026-02-01" ] ]
    pairs.each { |due, advanced| create(:transaction, user:, charge_due_on: due, advanced_next_charge_to: advanced) }

    require Rails.root.join("db/migrate/20261225020000_clear_impossible_payment_history")
    ClearImpossiblePaymentHistory.new.up

    expect(user.transactions.order(:id).pluck(:charge_due_on, :advanced_next_charge_to))
      .to eq([ [ nil, nil ], [ nil, nil ], [ nil, nil ], [ Date.new(2026, 1, 1), Date.new(2026, 2, 1) ] ])
  end

  [ [ nil, "2026-02-01" ], [ "2026-01-01", nil ], [ "2026-02-05", "2026-02-01" ], [ "2026-02-01", "2026-02-01" ] ].each do |due, advanced|
    it "exports #{due.inspect} / #{advanced.inspect} as unknown and restores it" do
      user = create(:user)
      create(:transaction, user:, subscription: create(:subscription, user:), charge_due_on: due, advanced_next_charge_to: advanced)
      sign_in_as user, password: "correct horse battery"
      get "/api/backup"
      backup = response.body
      sign_in_as create(:user), password: "correct horse battery"

      post "/api/restore", params: Zlib.gzip(backup), headers: { "Content-Type" => "application/gzip" }

      expect([ response.status, JSON.parse(backup)["transactions"].sole.values_at("charge_due_on", "advanced_next_charge_to") ]).to eq([ 201, [ nil, nil ] ])
    end

    it "never offers or performs undo for #{due.inspect} / #{advanced.inspect}" do
      gym = create(:subscription, next_charge_on: "2026-02-01")
      entry = create(:transaction, user: gym.user, subscription: gym, date: "2026-02-05", charge_due_on: due, advanced_next_charge_to: advanced)

      expect([ entry.next_charge_goes_back_to, entry.remove!, gym.reload.next_charge_on.iso8601 ]).to eq([ nil, false, "2026-02-01" ])
    end
  end
end
