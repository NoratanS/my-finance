require "rails_helper"

RSpec.describe Subscription, type: :model do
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

    def lock_and_add(holder, tag, subscription)
      holder.select_value("SELECT id FROM subscriptions WHERE id = $1 FOR UPDATE", "Lock", [ subscription.id ])
      holder.exec_query("INSERT INTO subscription_tags (subscription_id, tag_id, created_at) VALUES ($1, $2, now())", "Link", [ subscription.id, tag.id ])
    end
  end

  describe "#pay!" do
    # Two connections only see each other's committed rows, so this group writes for real and cleans up.
    self.use_transactional_tests = false

    after do
      [ TransactionTag, Transaction, SubscriptionTag, described_class, Tag, User ].each(&:delete_all)
    end

    it "waits for a payment of the same charge in flight, then refuses it as already paid, so a double press records one" do
      travel_to Time.utc(2026, 12, 5, 12)
      gym = create(:subscription, next_charge_on: "2026-12-01")

      second = while_another_write(holds: ->(holder) { pay_holding(holder, gym) }) { refusal_of { described_class.find(gym.id).pay!(Date.new(2026, 12, 1)) } }

      expect([ second, Transaction.count, gym.reload.next_charge_on.iso8601 ]).to eq([ SubscriptionPayment::AlreadyPaid, 1, "2027-01-01" ])
    end

    it "makes a merge of its tag wait, and the merge then moves the recorded transaction to the target" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user)
      bills, utilities = create_list(:tag, 2, user: marta)
      gym = create(:subscription, user: marta, next_charge_on: "2026-12-01", tags: [ bills ])

      while_another_write(holds: ->(holder) { pay_holding(holder, gym, tag: bills) }) { Tag.find(bills.id).merge_into!(Tag.find(utilities.id)) }

      expect(Transaction.sole.tags).to eq([ utilities ])
    end

    it "waits for a merge of its tag in flight, then answers tag-not-found and records nothing" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user)
      bills, utilities = create_list(:tag, 2, user: marta)
      gym = create(:subscription, user: marta, next_charge_on: "2026-12-01", tags: [ bills ])

      refused = while_another_write(holds: ->(holder) { merge_holding(holder, bills, utilities) }) { refusal_of { described_class.find(gym.id).pay!(Date.new(2026, 12, 1)) } }

      expect([ refused, Transaction.count, gym.reload.next_charge_on.iso8601 ]).to eq([ Transaction::TagNotFound, 0, "2026-12-01" ])
    end

    it "takes its tags in id order, as a merge does, so a merge holding the lower one never deadlocks against it" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user)
      bills, utilities = create_list(:tag, 2, user: marta)
      bills.update!(colour: "mint") # A new row version: the lower id now sits after the other on disk.
      gym = create(:subscription, user: marta, next_charge_on: "2026-12-01", tags: [ bills, utilities ])
      lock = ->(tag) { ->(holder) { holder.select_value("SELECT id FROM tags WHERE id = $1 FOR UPDATE", "Lock", [ tag.id ]) } }

      paid = while_another_write(holds: lock.call(bills), then_holds: lock.call(utilities)) { described_class.find(gym.id).pay!(Date.new(2026, 12, 1)) }

      expect([ paid.next_charge_on.iso8601, Transaction.sole.tags.sort_by(&:id) ]).to eq([ "2027-01-01", [ bills, utilities ] ])
    end

    def refusal_of
      yield
    rescue SubscriptionPayment::AlreadyPaid, Transaction::TagNotFound => refused
      refused.class
    end

    # What a payment holds until it commits: its tag key-shared, then the row, the charge recorded and the next charge stepped.
    def pay_holding(holder, subscription, tag: nil)
      holder.select_value("SELECT id FROM tags WHERE id = $1 FOR KEY SHARE", "Lock", [ tag.id ]) if tag
      holder.select_value("SELECT id FROM subscriptions WHERE id = $1 FOR UPDATE", "Lock", [ subscription.id ])
      holder.exec_query("UPDATE subscriptions SET next_charge_on = '2027-01-01' WHERE id = $1", "Step", [ subscription.id ])
      payment = holder.select_value(<<~SQL.squish, "Record", [ subscription.user_id, subscription.id ])
        INSERT INTO transactions (user_id, subscription_id, kind, amount, date, description, created_at, updated_at)
        VALUES ($1, $2, 'expense', 1000, '2026-12-01', 'Gym', now(), now()) RETURNING id
      SQL
      holder.exec_query("INSERT INTO transaction_tags (transaction_id, tag_id, created_at) VALUES ($1, $2, now())", "Link", [ payment, tag.id ]) if tag
    end

    # What Tag#merge_into! holds until it commits: both tags locked in id order, the source gone.
    def merge_holding(holder, source, target)
      holder.select_values("SELECT id FROM tags WHERE id IN ($1, $2) ORDER BY id FOR UPDATE", "Lock", [ source.id, target.id ])
      holder.exec_query("DELETE FROM tags WHERE id = $1", "Merge", [ source.id ])
    end
  end
end
