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

  describe "saved insights in a race" do
    self.use_transactional_tests = false

    after { [ SavedInsight, described_class, TagGroup, User ].each(&:delete_all) }

    it "has a merge wait for a save of a plan holding the source, then move that plan to the target" do
      marta = create(:user)
      restaurant, eating_out = create_list(:tag, 2, user: marta)

      while_another_write(holds: ->(holder) { save_plan(holder, marta, tag_ids: [ restaurant.id ]) }) do
        described_class.find(restaurant.id).merge_into!(described_class.find(eating_out.id))
      end

      expect(SavedInsight.sole.query["tag_ids"]).to eq([ eating_out.id ])
    end

    it "has a save of a plan holding the source wait for the merge, then refuse it as missing" do
      marta = create(:user)
      restaurant, eating_out = create_list(:tag, 2, user: marta)

      refused = while_another_write(holds: ->(holder) { merge_away(holder, restaurant, into: eating_out) }) do
        SavedInsight.new(user: User.find(marta.id)).save_plan!(name: "Dinners", plan: Insight.new(tag_ids: [ restaurant.id ]))
      rescue described_class::NotFound
        :tag_not_found
      end

      expect([ refused, SavedInsight.count ]).to eq([ :tag_not_found, 0 ])
    end

    it "has a delete wait for a save of a plan holding the tag, then break that plan" do
      marta = create(:user)
      party = create(:tag, user: marta, name: "Party")

      while_another_write(holds: ->(holder) { save_plan(holder, marta, tag_ids: [ party.id ]) }) { described_class.find(party.id).destroy! }

      expect(SavedInsight.sole.attributes.values_at("query", "broken").map { it.slice("tag_ids", "tags") })
        .to eq([ { "tag_ids" => [] }, { "tags" => [ "Party" ] } ])
    end

    it "has a save of a plan holding the tag wait for its delete, then refuse it as missing" do
      marta = create(:user)
      party = create(:tag, user: marta)

      refused = while_another_write(holds: ->(holder) { delete_tag(holder, party) }) do
        SavedInsight.new(user: User.find(marta.id)).save_plan!(name: "Parties", plan: Insight.new(tag_ids: [ party.id ]))
      rescue described_class::NotFound
        :tag_not_found
      end

      expect([ refused, SavedInsight.count ]).to eq([ :tag_not_found, 0 ])
    end

    it "has a group delete wait for a merge of one of its tags, take the merged plan, then break it" do
      marta = create(:user)
      shops = create(:tag_group, user: marta, name: "Shops")
      lidl, orlen = [ "Lidl", "Orlen" ].map { create(:tag, user: marta, name: it, tag_group: shops) }
      saved = create(:saved_insight, user: marta, query: Insight.new(tag_ids: [ lidl.id ], split: "group", group_id: shops.id).to_h)
      move_plan = ->(holder) { merge_saved(holder, saved, lidl, into: orlen) }

      while_another_write(holds: ->(holder) { lock_tags(holder, lidl, orlen) }, then_holds: move_plan) { TagGroup.find(shops.id).destroy! }

      expect([ saved.reload.query.values_at("tag_ids", "group_id"), saved.broken ])
        .to eq([ [ [ orlen.id ], nil ], { "group" => { "name" => "Shops", "tag_ids" => [ orlen.id ] } } ])
    end

    def delete_tag(holder, tag)
      holder.select_value("SELECT id FROM tags WHERE id = $1 FOR UPDATE", "Lock", [ tag.id ])
      holder.exec_query("DELETE FROM tags WHERE id = $1", "Delete", [ tag.id ])
    end

    # As merge_into! goes on once it holds both tags: the saved row locked and its plan given the target, then the source gone.
    def merge_saved(holder, saved, source, into:)
      holder.select_value("SELECT id FROM saved_insights WHERE id = $1 FOR UPDATE", "Lock", [ saved.id ])
      holder.exec_query("UPDATE saved_insights SET query = jsonb_set(query, '{tag_ids}', $2::jsonb) WHERE id = $1", "Move", [ saved.id, [ into.id ].to_json ])
      holder.exec_query("DELETE FROM tags WHERE id = $1", "Delete", [ source.id ])
    end

    # As SavedInsight#save_plan! does: key-share the plan's tags, then insert.
    def save_plan(holder, user, **plan)
      holder.select_values("SELECT id FROM tags WHERE id = ANY($1::bigint[]) ORDER BY id FOR KEY SHARE", "Lock", [ "{#{plan[:tag_ids].join(",")}}" ])
      holder.exec_query(<<~SQL.squish, "Insert", [ user.id, Insight.new(**plan).to_h.to_json ])
        INSERT INTO saved_insights (user_id, name, query, created_at, updated_at) VALUES ($1, 'Saved', $2::jsonb, now(), now())
      SQL
    end
  end
end
