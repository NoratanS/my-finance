require "rails_helper"

RSpec.describe Tag, type: :model do
  describe ".hold!" do
    it "returns the user's tags asked for, in id order, once each" do
      marta = create(:user)
      bills, food = create_list(:tag, 2, user: marta)

      expect(marta.tags.hold!([ food.id, bills.id, food.id ])).to eq([ bills.id, food.id ])
    end

    it "refuses when one is another user's" do
      marta = create(:user)
      bills = create(:tag, user: marta)
      theirs = create(:tag)

      expect { marta.tags.hold!([ bills.id, theirs.id ]) }.to raise_error(described_class::NotFound)
    end
  end

  describe ".hold" do
    it "returns only the user's tags among those asked for" do
      marta = create(:user)
      bills = create(:tag, user: marta)
      theirs = create(:tag)

      expect(marta.tags.hold([ theirs.id, bills.id ])).to eq([ bills.id ])
    end
  end

  describe "#merge_into!" do
    self.use_transactional_tests = false

    after do
      [ Budget, TransactionTag, Transaction, SubscriptionTag, Subscription, described_class, User ].each(&:delete_all)
    end

    it "waits for a write putting the tag on another transaction, then moves that link too" do
      marta = create(:user)
      restaurant, eating_out = create_list(:tag, 2, user: marta)
      create(:transaction, user: marta, tags: [ restaurant ])
      late = create(:transaction, user: marta)

      while_another_write(holds: ->(holder) { lock_and_add(holder, restaurant, late) }) { described_class.find(restaurant.id).merge_into!(described_class.find(eating_out.id)) }

      expect(late.tags.reload).to eq([ eating_out ])
    end

    it "waits for a subscription's tag write putting the source on it, then moves that link too" do
      marta = create(:user)
      restaurant, eating_out = create_list(:tag, 2, user: marta)
      late = create(:subscription, user: marta)
      retag = lambda do |holder|
        holder.select_value("SELECT id FROM tags WHERE id = $1 FOR KEY SHARE", "Lock", [ restaurant.id ])
        holder.select_value("SELECT id FROM subscriptions WHERE id = $1 FOR UPDATE", "Lock", [ late.id ])
        holder.exec_query("INSERT INTO subscription_tags (subscription_id, tag_id, created_at) VALUES ($1, $2, now())", "Link", [ late.id, restaurant.id ])
      end

      while_another_write(holds: retag) { described_class.find(restaurant.id).merge_into!(described_class.find(eating_out.id)) }

      expect(late.tags.reload).to eq([ eating_out ])
    end

    it "makes a subscription's tag write with the source wait, then refuse it as missing, leaving no link to it" do
      marta = create(:user)
      restaurant, eating_out = create_list(:tag, 2, user: marta)
      gym = create(:subscription, user: marta, tags: [ restaurant ])
      merge = ->(holder) { merge_on_subscription(holder, restaurant, into: eating_out, subscription: gym) }

      refused = while_another_write(holds: merge) do
        Subscription.find(gym.id).retag!([ restaurant.id ])
      rescue Tag::NotFound
        :tag_not_found
      end

      expect([ refused, gym.tags.reload ]).to eq([ :tag_not_found, [ eating_out ] ])
    end

    it "waits for a budget the target is getting for the source's dates, then keeps the target's and removes the source's" do
      marta = create(:user)
      restaurant, eating_out = create_list(:tag, 2, user: marta)
      create(:budget, user: marta, tag: restaurant, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 20_000)

      while_another_write(holds: ->(holder) { budget_october(holder, eating_out) }) { described_class.find(restaurant.id).merge_into!(described_class.find(eating_out.id)) }

      expect(Budget.pluck(:tag_id, :amount)).to eq([ [ eating_out.id, 60_000 ] ])
    end

    it "waits for a delete of the target's budget, then moves the source's budget for the same dates" do
      marta = create(:user)
      restaurant, eating_out = create_list(:tag, 2, user: marta)
      create(:budget, user: marta, tag: restaurant, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 20_000)
      doomed = create(:budget, user: marta, tag: eating_out, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 60_000)
      delete_budget = ->(holder) { holder.exec_query("DELETE FROM budgets WHERE id = $1", "Delete", [ doomed.id ]) }

      while_another_write(holds: delete_budget) { described_class.find(restaurant.id).merge_into!(described_class.find(eating_out.id)) }

      expect(Budget.pluck(:tag_id, :amount)).to eq([ [ eating_out.id, 20_000 ] ])
    end

    # As merge_into! does, in its order: both tags, then the subscription row, then the target's link, then the source goes.
    def merge_on_subscription(holder, source, into:, subscription:)
      holder.select_values("SELECT id FROM tags WHERE id IN ($1, $2) ORDER BY id FOR UPDATE", "Lock", [ source.id, into.id ])
      holder.select_value("SELECT id FROM subscriptions WHERE id = $1 FOR UPDATE", "Lock", [ subscription.id ])
      holder.exec_query("INSERT INTO subscription_tags (subscription_id, tag_id, created_at) VALUES ($1, $2, now())", "Link", [ subscription.id, into.id ])
      holder.exec_query("DELETE FROM tags WHERE id = $1", "Delete", [ source.id ])
    end

    # As Budget#save_with_tag! does: key-share the tag, then insert.
    def budget_october(holder, tag)
      holder.select_value("SELECT id FROM tags WHERE id = $1 FOR KEY SHARE", "Lock", [ tag.id ])
      holder.exec_query(<<~SQL.squish, "Insert", [ tag.user_id, tag.id ])
        INSERT INTO budgets (user_id, tag_id, starts_on, ends_on, amount, created_at, updated_at)
        VALUES ($1, $2, '2026-10-01', '2026-10-31', 60000, now(), now())
      SQL
    end
  end
end
