require "rails_helper"

RSpec.describe Budget, type: :model do
  describe ".with_spent" do
    it "finds one budget with the expenses carrying its tag within its dates, both included" do
      marta = create(:user)
      groceries = create(:tag, user: marta)
      budget = create(:budget, user: marta, tag: groceries, starts_on: "2026-10-01", ends_on: "2026-10-31")
      [ [ 100, "expense", "2026-10-01" ], [ 200, "expense", "2026-10-31" ], [ 400, "income", "2026-10-10" ], [ 800, "expense", "2026-11-01" ] ]
        .each { |amount, kind, date| create(:transaction, user: marta, amount:, kind:, date:, tags: [ groceries ]) }

      expect(marta.budgets.with_spent.find(budget.id).spent).to eq(300)
    end

    it "finds a budget with nothing spent at zero" do
      budget = create(:budget)

      expect(described_class.with_spent.find(budget.id).spent).to eq(0)
    end
  end

  describe "the database" do
    # Straight to the table, past the validations, so each check constraint answers for itself.
    def insert_row(**overrides)
      tag = create(:tag)
      row = { user_id: tag.user_id, tag_id: tag.id, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 100_000 }.merge(overrides)
      described_class.insert_all!([ row ]) # rubocop:disable Rails/SkipsModelValidations -- testing the constraints, not the validations
    end

    it "refuses a zero or negative limit" do
      expect { insert_row(amount: 0) }.to raise_error(ActiveRecord::StatementInvalid, /budgets_amount_range/)
    end

    it "refuses a limit over 999 999 999,99" do
      expect { insert_row(amount: 100_000_000_000) }.to raise_error(ActiveRecord::StatementInvalid, /budgets_amount_range/)
    end

    it "refuses an end before the start" do
      expect { insert_row(starts_on: "2026-10-02", ends_on: "2026-10-01") }.to raise_error(ActiveRecord::StatementInvalid, /budgets_ends_after_start/)
    end

    it "refuses a start before 2000" do
      expect { insert_row(starts_on: "1999-12-31") }.to raise_error(ActiveRecord::StatementInvalid, /budgets_start_floor/)
    end

    it "refuses a second budget on the same tag with the same dates" do
      groceries = create(:tag)
      row = { user_id: groceries.user_id, tag_id: groceries.id, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 100_000 }
      described_class.insert_all!([ row ]) # rubocop:disable Rails/SkipsModelValidations -- testing the unique index

      expect { described_class.insert_all!([ row.merge(amount: 5_000) ]) }.to raise_error(ActiveRecord::RecordNotUnique) # rubocop:disable Rails/SkipsModelValidations
    end
  end

  describe "#save_with_tag!" do
    # Two connections only see each other's committed rows, so this group writes for real and cleans up.
    self.use_transactional_tests = false

    after do
      [ described_class, TransactionTag, Transaction, Tag, User ].each(&:delete_all)
    end

    it "says the tag is gone when it is deleted while the save waits for it, rather than failing on the foreign key" do
      marta = create(:user)
      party = create(:tag, user: marta)

      outcome = while_another_write(holds: ->(holder) { holder.exec_query("DELETE FROM tags WHERE id = $1", "Delete", [ party.id ]) }) do
        create_budget(marta, party)
      rescue Tag::NotFound, ActiveRecord::InvalidForeignKey => error
        error.class
      end

      expect([ outcome, described_class.count ]).to eq([ Tag::NotFound, 0 ])
    end

    it "says the tag is gone when a merge folds it away while the save waits for it" do
      marta = create(:user)
      restaurant, eating_out = create_list(:tag, 2, user: marta)

      outcome = while_another_write(holds: ->(holder) { merge_away(holder, restaurant, into: eating_out) }) do
        create_budget(marta, restaurant)
      rescue Tag::NotFound, ActiveRecord::InvalidForeignKey => error
        error.class
      end

      expect([ outcome, described_class.count ]).to eq([ Tag::NotFound, 0 ])
    end

    it "validates a shorter period against the start another editor just moved" do
      budget = create(:budget, starts_on: "2026-10-01", ends_on: "2026-10-31")
      moving = -> { described_class.find(budget.id).save_with_tag!(starts_on: "2026-10-20") }

      _, refused = while_app_write(holds: moving) do
        described_class.find(budget.id).save_with_tag!(ends_on: "2026-10-10")
      rescue ActiveRecord::RecordInvalid => invalid
        invalid.record.errors.to_hash
      end

      expect([ refused, budget.reload.ends_on.iso8601 ]).to eq([ { ends_on: [ "can’t be before the start" ] }, "2026-10-31" ])
    end

    it "refuses a duplicate that another save commits after the check, as the check would" do
      marta = create(:user)
      groceries = create(:tag, user: marta, name: "Groceries")

      refused = while_another_write(holds: ->(holder) { insert_october(holder, groceries) }) do
        create_budget(marta, groceries)
      rescue ActiveRecord::RecordInvalid => invalid
        invalid.record.errors.to_hash
      end

      expect([ refused, described_class.count ]).to eq([ { tag_id: [ "Groceries already has a budget for exactly these dates." ] }, 1 ])
    end

    def create_budget(user, tag)
      user.budgets.new.save_with_tag!(tag_id: tag.id, starts_on: Date.new(2026, 10, 1), ends_on: Date.new(2026, 10, 31), amount: 120_000)
    end

    def insert_october(holder, tag)
      holder.exec_query(<<~SQL.squish, "Insert", [ tag.user_id, tag.id ])
        INSERT INTO budgets (user_id, tag_id, starts_on, ends_on, amount, created_at, updated_at)
        VALUES ($1, $2, '2026-10-01', '2026-10-31', 5000, now(), now())
      SQL
    end
  end
end
