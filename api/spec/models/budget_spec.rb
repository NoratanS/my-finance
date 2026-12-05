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
end
