class CreateInvestmentPlans < ActiveRecord::Migration[8.1]
  def change
    create_table :investment_plans do |t|
      t.references :investment_account, null: false, foreign_key: { on_delete: :cascade }
      t.string :name, null: false
      t.timestamps
      t.check_constraint "char_length(name) BETWEEN 1 AND 60 AND name !~ '^[[:space:]]|[[:space:]]$'", name: "investment_plans_name"
      t.index [ :id, :investment_account_id ], unique: true
    end

    add_reference :holdings, :investment_plan
    add_column :holdings, :share, :integer
    add_foreign_key :holdings, :investment_plans, column: [ :investment_plan_id, :investment_account_id ],
      primary_key: [ :id, :investment_account_id ], on_delete: :cascade
    add_check_constraint :holdings, "(investment_plan_id IS NULL) = (share IS NULL) AND share BETWEEN 0 AND 100", name: "holdings_share"
  end
end
