# All of M5's schema in one migration (grilling 75), so one slice holds the migration slot.
class CreateSubscriptions < ActiveRecord::Migration[8.1]
  # One per model validation (standards: every integrity rule has a database constraint).
  CHECKS = {
    subscriptions_name_length: "char_length(name) BETWEEN 1 AND 60",
    subscriptions_price_range: "price > 0 AND price <= 99999999999",
    subscriptions_cadence: "cadence IN ('weekly', 'monthly', 'quarterly', 'yearly')",
    subscriptions_next_charge_floor: "next_charge_on >= '2000-01-01'",
    subscriptions_charge_day_range: "charge_day BETWEEN 1 AND 31",
    subscriptions_status: "status IN ('active', 'paused', 'cancelled')",
    subscriptions_notes_length: "char_length(notes) <= 200"
  }.freeze

  def change
    create_subscriptions
    create_subscription_tags
    # A transaction outlives its subscription, as it outlives a tag (grilling 25).
    add_reference :transactions, :subscription, foreign_key: { on_delete: :nullify }
  end

  private
    def create_subscriptions
      create_table :subscriptions do |t|
        # The (user_id, status, next_charge_on) index below covers lookups by user.
        t.references :user, null: false, foreign_key: true, index: false
        t.string :name, null: false
        # Minor units (ADR 0006), as a transaction's amount.
        t.bigint :price, null: false
        t.string :cadence, null: false
        t.date :next_charge_on, null: false
        # The anchor day a step clamps to, so 31 Jan monthly comes back to the 31st (grilling 6).
        t.integer :charge_day, limit: 2, null: false
        t.string :status, null: false, default: "active"
        t.string :notes, null: false, default: ""
        t.timestamps

        CHECKS.each { |name, check| t.check_constraint check, name: }
        t.index [ :user_id, :status, :next_charge_on ]
      end
    end

    def create_subscription_tags
      create_table :subscription_tags do |t|
        # The unique pair below covers lookups by subscription.
        t.references :subscription, null: false, foreign_key: { on_delete: :cascade }, index: false
        t.references :tag, null: false, foreign_key: { on_delete: :cascade }
        t.datetime :created_at, null: false

        t.index [ :subscription_id, :tag_id ], unique: true
      end
    end
end
