require "rails_helper"

RSpec.describe DueCharges, type: :model do
  it "records each charge missed since the last visit on its own date, keeping the 31st, and moves past today" do
    travel_to Time.utc(2026, 12, 31, 12)
    bills = create(:tag)
    rent = create(:subscription, user: bills.user, name: "Rent", price: 250_000, next_charge_on: "2026-09-30", charge_day: 31, tags: [ bills ])

    described_class.record(bills.user)

    recorded = rent.charges.order(:date).map { [ it.date.iso8601, it.amount, it.description, it.kind, it.tags.to_a ] }
    dates = %w[ 2026-09-30 2026-10-31 2026-11-30 2026-12-31 ]
    expect([ recorded, rent.reload.next_charge_on.iso8601 ]).to eq([ dates.map { [ it, 250_000, "Rent", "expense", [ bills ] ] }, "2027-01-31" ])
  end

  it "leaves paused, cancelled and later ones, and other users', alone" do
    travel_to Time.utc(2026, 12, 5, 12)
    marta = create(:user)
    [ [ "paused", "2026-11-05" ], [ "cancelled", "2026-11-05" ], [ "active", "2026-12-06" ] ].each { |status, next_charge_on| create(:subscription, user: marta, status:, next_charge_on:) }
    create(:subscription, next_charge_on: "2026-12-01")

    described_class.record(marta)

    expect(Transaction.count).to eq(0)
  end

  it "records nothing the second time" do
    gym = create(:subscription, next_charge_on: Date.current)

    2.times { described_class.record(gym.user) }

    expect(gym.charges.count).to eq(1)
  end

  it "records the rest when one can't be, and logs neither its name nor its price" do
    travel_to Time.utc(2026, 12, 5, 12)
    marta = create(:user)
    broken, gym = %w[ privateBroken Gym ].map { create(:subscription, user: marta, name: it, price: 7_654_321, next_charge_on: "2026-12-05") }
    SubscriptionTag.create!(subscription: broken, tag: create(:tag))
    logged = []
    allow(Rails.logger).to receive(:warn) { logged << it }

    described_class.record(marta)

    expect([ Transaction.pluck(:subscription_id), broken.reload.next_charge_on.iso8601, logged ])
      .to eq([ [ gym.id ], "2026-12-05", [ "Charges of subscription #{broken.id} not recorded (Tag::NotFound)" ] ])
  end

  describe "beside another write" do
    # Two connections only see each other's committed rows, so this group writes for real and cleans up.
    self.use_transactional_tests = false

    before { travel_to Time.utc(2026, 12, 5, 12) }

    after do
      [ TransactionTag, Transaction, SubscriptionTag, Subscription, Tag, User ].each(&:delete_all)
    end

    let(:marta) { create(:user) }
    let(:tags) { create_list(:tag, 2, user: marta) }
    let(:gym) { create(:subscription, user: marta, next_charge_on: "2026-12-01", tags: tags.first(1)) }

    def recording(subscription) = -> { described_class.record(User.find(subscription.user_id)) }
    def outcome = [ Transaction.pluck(:date).map(&:iso8601), gym.reload.next_charge_on.iso8601 ]

    it "waits for the same charge in another request, then records no second one" do
      gym

      while_app_write(holds: recording(gym)) { recording(gym).call }

      expect(outcome).to eq([ %w[ 2026-12-01 ], "2027-01-01" ])
    end

    it "waits for a pause, then records nothing" do
      gym
      pausing = -> { Subscription.find(gym.id).update!(status: "paused") }

      while_app_write(holds: pausing) { recording(gym).call }

      expect([ outcome, gym.status ]).to eq([ [ [], "2026-12-01" ], "paused" ])
    end

    it "waits for a merge of its tag, records nothing, and the next request records it with the target" do
      gym
      merging = -> { Tag.find(tags[0].id).merge_into!(Tag.find(tags[1].id)) }

      while_app_write(holds: merging) { recording(gym).call }
      first = Transaction.count
      recording(gym).call

      expect([ first, Transaction.sole.tags, gym.reload.next_charge_on.iso8601 ]).to eq([ 0, [ tags[1] ], "2027-01-01" ])
    end

    it "makes a merge of its tag wait, which then moves the recorded charge to the target" do
      gym
      merging = -> { Tag.find(tags[0].id).merge_into!(Tag.find(tags[1].id)) }

      while_app_write(holds: recording(gym)) { merging.call }

      expect([ Transaction.sole.tags, gym.reload.tags ]).to eq([ [ tags[1] ], [ tags[1] ] ])
    end

    it "makes a delete of the subscription wait, which keeps the charge, unlinked" do
      gym

      while_app_write(holds: recording(gym)) { Subscription.find(gym.id).destroy_with_charges! }

      expect([ Transaction.sole.subscription_id, Subscription.exists?(gym.id) ]).to eq([ nil, false ])
    end
  end
end
