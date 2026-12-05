require "rails_helper"

RSpec.describe Tag, type: :model do
  describe "#merge_into!" do
    self.use_transactional_tests = false

    after do
      [ Budget, TransactionTag, Transaction, described_class, User ].each(&:delete_all)
    end

    it "waits for a write putting the tag on another transaction, then moves that link too" do
      marta = create(:user)
      restaurant, eating_out = create_list(:tag, 2, user: marta)
      create(:transaction, user: marta, tags: [ restaurant ])
      late = create(:transaction, user: marta)
      retag = lambda do |holder|
        holder.select_value("SELECT id FROM transactions WHERE id = $1 FOR UPDATE", "Lock", [ late.id ])
        holder.exec_query("INSERT INTO transaction_tags (transaction_id, tag_id, created_at) VALUES ($1, $2, now())", "Link", [ late.id, restaurant.id ])
      end

      while_another_write(holds: retag) { described_class.find(restaurant.id).merge_into!(described_class.find(eating_out.id)) }

      expect(late.tags.reload).to eq([ eating_out ])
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
