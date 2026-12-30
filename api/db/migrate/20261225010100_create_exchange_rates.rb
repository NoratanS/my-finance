class CreateExchangeRates < ActiveRecord::Migration[8.1]
  def change
    create_table :exchange_rates do |t|
      t.string :currency, null: false, index: { unique: true }
      t.decimal :pln_per_unit, precision: 18, scale: 8, null: false
      t.date :effective_on, null: false
      t.datetime :fetched_at, null: false
      t.timestamps
      t.check_constraint "currency IN ('EUR','USD','GBP','CHF')", name: "exchange_rates_currency"
      t.check_constraint "pln_per_unit > 0 AND pln_per_unit <> 'NaN'", name: "exchange_rates_positive"
      t.check_constraint "effective_on <= ((fetched_at AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Warsaw')::date", name: "exchange_rates_date"
    end

    # The raw SQL claim needs timestamp defaults. A separate row lets an empty cache back off.
    create_table :exchange_rate_refreshes, id: :serial do |t|
      t.timestamps default: -> { "CURRENT_TIMESTAMP" }
      t.datetime :retry_at, null: false
      t.check_constraint "id = 1", name: "exchange_rate_refreshes_singleton"
    end
  end
end
