class CreateInvestments < ActiveRecord::Migration[8.1]
  def change
    create_accounts
    create_holdings
  end

  private
    def create_accounts
      create_table :investment_accounts do |t|
        t.references :user, null: false, foreign_key: { on_delete: :cascade }
        t.string :name, null: false
        t.string :kind, null: false
        t.string :currency, null: false
        t.integer :contributions_year
        t.bigint :contributions
        t.boolean :self_employed # rubocop:disable Rails/ThreeStateBooleanColumn -- NULL means inapplicable outside IKZE
        t.timestamps

        account_checks(t)
      end
    end

    def account_checks(t)
      t.check_constraint "char_length(name) BETWEEN 1 AND 60 AND name !~ '^[[:space:]]|[[:space:]]$'", name: "investment_accounts_name"
      t.check_constraint "kind IN ('savings','oki','ike','ikze','broker')", name: "investment_accounts_kind"
      t.check_constraint "currency IN ('PLN','EUR','USD','GBP','CHF')", name: "investment_accounts_currency"
      t.check_constraint "(kind = 'ikze') = (self_employed IS NOT NULL)", name: "investment_accounts_employment"
      t.check_constraint <<~SQL.squish, name: "investment_accounts_contributions"
        (kind IN ('ike','ikze')) = (contributions IS NOT NULL)
        AND (contributions IS NULL) = (contributions_year IS NULL)
        AND contributions BETWEEN 0 AND 99999999999 AND contributions_year BETWEEN 1 AND 9999
      SQL
    end

    def create_holdings
      create_table :holdings do |t|
        t.references :investment_account, null: false, foreign_key: { on_delete: :cascade }
        t.string :name, null: false
        t.string :asset_class, null: false
        t.bigint :value, null: false
        t.date :valued_on, null: false
        t.string :symbol, limit: 32
        t.string :isin
        t.integer :annual_rate_bps
        t.bigint :paid_in
        t.date :paid_in_since
        t.boolean :paid_in_regularly, null: false, default: false
        t.timestamps

        holding_checks(t)
      end
    end

    def holding_checks(t)
      t.check_constraint "char_length(name) BETWEEN 1 AND 120 AND name !~ '^[[:space:]]|[[:space:]]$'", name: "holdings_name"
      t.check_constraint "asset_class IN ('cash','bonds','stocks','funds','crypto','other')", name: "holdings_asset_class"
      t.check_constraint "value BETWEEN 0 AND 99999999999", name: "holdings_value"
      t.check_constraint "annual_rate_bps BETWEEN 0 AND 10000", name: "holdings_rate"
      t.check_constraint "(paid_in IS NULL) = (paid_in_since IS NULL) AND paid_in BETWEEN 1 AND 99999999999", name: "holdings_paid_in"
      t.check_constraint "isin ~ '^[A-Z]{2}[A-Z0-9]{9}[0-9]$'", name: "holdings_isin"
    end
end
