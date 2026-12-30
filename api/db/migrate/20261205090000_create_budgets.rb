class CreateBudgets < ActiveRecord::Migration[8.1]
  def change
    create_table :budgets do |t|
      t.references :user, null: false, foreign_key: true
      # Deleting a tag deletes its budgets; the unique index below covers lookups by tag.
      t.references :tag, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.date :starts_on, null: false
      t.date :ends_on, null: false
      # The limit, in minor units (ADR 0006); `limit` is a SQL keyword and an ActiveRecord query method.
      t.bigint :amount, null: false
      t.timestamps

      t.check_constraint "amount > 0 AND amount <= 99999999999", name: "budgets_amount_range"
      t.check_constraint "ends_on >= starts_on", name: "budgets_ends_after_start"
      t.check_constraint "starts_on >= '2000-01-01'", name: "budgets_start_floor"
      t.index [ :tag_id, :starts_on, :ends_on ], unique: true
    end
  end
end
