require "rails_helper"

RSpec.describe Subscription, type: :model do
  it "anchors the charge day on the first next charge; an edit to another date moves it, the same date sent back keeps it" do
    travel_to Time.utc(2026, 1, 10, 12)
    moved, kept = create_list(:subscription, 2, next_charge_on: "2026-01-31")
    [ moved, kept ].each { it.update_column(:next_charge_on, "2026-02-28") } # rubocop:disable Rails/SkipsModelValidations -- where a recorded charge's step leaves it

    moved.edit!({ next_charge_on: "2026-03-15" }, tag_ids: nil, seen: { next_charge_on: moved.next_charge_on })
    kept.edit!({ next_charge_on: "2026-02-28", price: 2_000 }, tag_ids: nil, seen: { next_charge_on: kept.next_charge_on })

    expect([ moved.reload.charge_day, kept.reload.charge_day ]).to eq([ 15, 31 ])
  end

  it "re-anchors the charge day when a weekly one turns monthly, as its steps moved the next charge off the first one's day" do
    travel_to Time.utc(2026, 12, 24, 12)
    gym = create(:subscription, cadence: "weekly", next_charge_on: "2026-12-21")
    DueCharges.record(gym.user)

    gym.reload.edit!({ cadence: "monthly", next_charge_on: "2026-12-28" }, tag_ids: nil, seen: { next_charge_on: gym.next_charge_on })

    expect([ gym.reload.next_charge_on.iso8601, gym.charge_day ]).to eq([ "2026-12-28", 28 ])
  end

  it "keeps the anchor when a monthly one turns yearly, so a 31st clamped to 28 Feb stays a 31st" do
    travel_to Time.utc(2026, 2, 10, 12)
    rent = create(:subscription, cadence: "monthly", next_charge_on: "2026-01-31")
    DueCharges.record(rent.user)

    rent.reload.edit!({ cadence: "yearly" }, tag_ids: nil)

    expect([ rent.reload.next_charge_on.iso8601, rent.charge_day ]).to eq([ "2026-02-28", 31 ])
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

  it "is due only while active and dated today or earlier" do
    travel_to Time.utc(2026, 12, 5, 12)
    dated = [ [ "active", "2026-12-04" ], [ "active", "2026-12-05" ], [ "active", "2026-12-06" ], [ "paused", "2026-11-05" ], [ "cancelled", "2026-11-05" ] ]
      .map { |status, next_charge_on| create(:subscription, status:, next_charge_on:) }

    expect([ dated.map(&:due?), described_class.due.order(:id) ]).to eq([ [ true, true, false, false, false ], dated.first(2) ])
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

  describe "#retag!" do
    # Two connections only see each other's committed rows, so this group writes for real and cleans up.
    self.use_transactional_tests = false

    after do
      [ SubscriptionTag, described_class, Tag, User ].each(&:delete_all)
    end

    it "waits while another write holds the row, then replaces the set, so two writes can't reach 6 tags" do
      marta = create(:user)
      tags = create_list(:tag, 6, user: marta)
      subscription = create(:subscription, user: marta, tags: tags.first(4))

      retagged = while_another_write_adds(tags[4], to: subscription) { described_class.find(subscription.id).retag!(tags.values_at(0, 1, 2, 3, 5).map(&:id)) }

      expect([ retagged.tags.count, subscription.tags.reload.sort_by(&:id) ]).to eq([ 5, tags.values_at(0, 1, 2, 3, 5) ])
    end

    it "refuses a 6th tag once the other write has committed, and keeps that write's 5" do
      marta = create(:user)
      tags = create_list(:tag, 6, user: marta)
      subscription = create(:subscription, user: marta, tags: tags.first(4))

      refused = while_another_write_adds(tags[4], to: subscription) do
        described_class.find(subscription.id).retag!(tags.map(&:id))
      rescue ActiveRecord::RecordInvalid => invalid
        invalid.record.errors.to_hash
      end

      expect([ refused, subscription.tags.reload.sort_by(&:id) ]).to eq([ { tag_ids: [ "can’t be more than 5" ] }, tags.first(5) ])
    end

    def while_another_write_adds(tag, to:, &)
      while_another_write(holds: ->(holder) { lock_and_add(holder, tag, to) }, &)
    end
  end

  describe "#edit!" do
    # Two connections only see each other's committed rows, so this group writes for real and cleans up.
    self.use_transactional_tests = false

    after do
      [ SubscriptionTag, described_class, Tag, User ].each(&:delete_all)
    end

    it "takes its tags before its row, so a merge of its tag that then locks the row is waited for, not deadlocked" do
      marta = create(:user)
      bills, utilities = create_list(:tag, 2, user: marta)
      gym = create(:subscription, user: marta, price: 1_000, tags: [ bills ])

      refused = while_another_write(holds: ->(holder) { lock_tags(holder, bills, utilities) }, then_holds: ->(holder) { carry(holder, gym, bills, utilities) }) do
        described_class.find(gym.id).edit!({ price: 1_200 }, tag_ids: [ bills.id ])
      rescue Tag::NotFound, ActiveRecord::Deadlocked => refused
        refused.class
      end

      expect([ refused, gym.reload.price, gym.tags ]).to eq([ Tag::NotFound, 1_000, [ utilities ] ])
    end
  end

  describe "#destroy_with_charges!" do
    # Two connections only see each other's committed rows, so this group writes for real and cleans up.
    self.use_transactional_tests = false

    after do
      [ TransactionTag, Transaction, SubscriptionTag, described_class, Tag, User ].each(&:delete_all)
    end

    it "takes its tags before its row, so a merge of a tag its charge carries is waited for, not deadlocked" do
      marta = create(:user)
      bills, utilities = create_list(:tag, 2, user: marta)
      gym = create(:subscription, user: marta, tags: [ bills ])
      charge = create(:transaction, user: marta, subscription: gym, tags: [ bills ])

      merge = ->(holder) { merge_holding_charges(holder, [ bills, utilities ], charge) }

      outcome = while_another_write(holds: merge, then_holds: ->(holder) { carry(holder, gym, bills, utilities) }) do
        deadlocked_or(:deleted) { described_class.find(gym.id).destroy_with_charges! }
      end

      expect([ outcome, described_class.exists?(gym.id), charge.reload.subscription_id ]).to eq([ :deleted, false, nil ])
    end

    def deadlocked_or(done)
      yield
      done
    rescue ActiveRecord::Deadlocked => deadlocked
      deadlocked.class
    end

    # A merge's first steps: both tags locked in id order, then the transactions carrying the source.
    def merge_holding_charges(holder, tags, charge)
      holder.select_values("SELECT id FROM tags WHERE id = ANY($1::bigint[]) ORDER BY id FOR UPDATE", "Lock", [ "{#{tags.map(&:id).join(",")}}" ])
      holder.select_value("SELECT id FROM transactions WHERE id = $1 FOR UPDATE", "Lock", [ charge.id ])
    end
  end

  describe "a status change" do
    # Two connections only see each other's committed rows, so this group writes for real and cleans up.
    self.use_transactional_tests = false

    after do
      [ Transaction, described_class, User ].each(&:delete_all)
    end

    it "waits for a charge being recorded, then pauses the stepped subscription, keeping the one charge" do
      travel_to Time.utc(2026, 12, 5, 12)
      gym = create(:subscription, next_charge_on: "2026-12-01")

      while_another_write(holds: ->(holder) { pay_holding(holder, gym) }) { described_class.find(gym.id).edit!({ status: "paused" }, tag_ids: nil) }

      expect([ gym.reload.status, gym.next_charge_on.iso8601, Transaction.count ]).to eq([ "paused", "2027-01-01", 1 ])
    end

    it "refuses a resume waiting behind an edit that moved the next charge, so the edited date stands" do
      travel_to Time.utc(2026, 12, 5, 12)
      gym = create(:subscription, status: "paused", next_charge_on: "2026-11-20")
      moving = lambda do |holder|
        holder.select_value("SELECT id FROM subscriptions WHERE id = $1 FOR UPDATE", "Lock", [ gym.id ])
        holder.exec_query("UPDATE subscriptions SET next_charge_on = '2026-12-15', charge_day = 15 WHERE id = $1", "Edit", [ gym.id ])
      end

      resuming = -> { described_class.find(gym.id).edit!({ status: "active" }, tag_ids: nil, seen: { next_charge_on: Date.new(2026, 11, 20), status: "paused" }) }

      refused = while_another_write(holds: moving) { refusal_of(&resuming) }

      expect([ refused, gym.reload.status, gym.next_charge_on.iso8601 ]).to eq([ described_class::Changed, "paused", "2026-12-15" ])
    end

    def refusal_of
      yield
    rescue ActiveRecord::RecordInvalid => invalid
      invalid.record.errors.to_hash
    rescue described_class::Changed => changed
      changed.class
    end
  end

  # What recording a charge holds until it commits: the row locked, the charge recorded and the next charge stepped.
  def pay_holding(holder, subscription)
    holder.select_value("SELECT id FROM subscriptions WHERE id = $1 FOR UPDATE", "Lock", [ subscription.id ])
    holder.exec_query("UPDATE subscriptions SET next_charge_on = '2027-01-01' WHERE id = $1", "Step", [ subscription.id ])
    holder.exec_query(<<~SQL.squish, "Record", [ subscription.user_id, subscription.id ])
      INSERT INTO transactions (user_id, subscription_id, kind, amount, date, description, created_at, updated_at)
      VALUES ($1, $2, 'expense', 1000, '2026-12-01', 'Gym', now(), now())
    SQL
  end
end
