# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2027_01_02_120000) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"
  enable_extension "pg_trgm"
  enable_extension "unaccent"

  create_table "budgets", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "tag_id", null: false
    t.date "starts_on", null: false
    t.date "ends_on", null: false
    t.bigint "amount", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["tag_id", "starts_on", "ends_on"], name: "index_budgets_on_tag_id_and_starts_on_and_ends_on", unique: true
    t.index ["user_id"], name: "index_budgets_on_user_id"
    t.check_constraint "amount > 0 AND amount <= '99999999999'::bigint", name: "budgets_amount_range"
    t.check_constraint "ends_on >= starts_on", name: "budgets_ends_after_start"
    t.check_constraint "starts_on >= '2000-01-01'::date", name: "budgets_start_floor"
  end

  create_table "exchange_rate_refreshes", id: :serial, force: :cascade do |t|
    t.datetime "created_at", default: -> { "CURRENT_TIMESTAMP" }, null: false
    t.datetime "updated_at", default: -> { "CURRENT_TIMESTAMP" }, null: false
    t.datetime "retry_at", null: false
    t.check_constraint "id = 1", name: "exchange_rate_refreshes_singleton"
  end

  create_table "exchange_rates", force: :cascade do |t|
    t.string "currency", null: false
    t.decimal "pln_per_unit", precision: 18, scale: 8, null: false
    t.date "effective_on", null: false
    t.datetime "fetched_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["currency"], name: "index_exchange_rates_on_currency", unique: true
    t.check_constraint "currency::text = ANY (ARRAY['EUR'::character varying::text, 'USD'::character varying::text, 'GBP'::character varying::text, 'CHF'::character varying::text])", name: "exchange_rates_currency"
    t.check_constraint "effective_on <= ((fetched_at AT TIME ZONE 'UTC'::text) AT TIME ZONE 'Europe/Warsaw'::text)::date", name: "exchange_rates_date"
    t.check_constraint "pln_per_unit > 0::numeric AND pln_per_unit <> 'NaN'::numeric", name: "exchange_rates_positive"
  end

  create_table "holdings", force: :cascade do |t|
    t.bigint "investment_account_id", null: false
    t.string "name", null: false
    t.string "asset_class", null: false
    t.bigint "value", null: false
    t.date "valued_on", null: false
    t.string "symbol", limit: 32
    t.string "isin"
    t.integer "annual_rate_bps"
    t.bigint "paid_in"
    t.date "paid_in_since"
    t.boolean "paid_in_regularly", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "investment_plan_id"
    t.integer "share"
    t.index ["investment_account_id"], name: "index_holdings_on_investment_account_id"
    t.index ["investment_plan_id"], name: "index_holdings_on_investment_plan_id"
    t.check_constraint "(investment_plan_id IS NULL) = (share IS NULL) AND share >= 0 AND share <= 100", name: "holdings_share"
    t.check_constraint "(paid_in_since IS NULL OR paid_in IS NOT NULL) AND paid_in >= 1 AND paid_in <= '99999999999'::bigint", name: "holdings_paid_in"
    t.check_constraint "annual_rate_bps >= 0 AND annual_rate_bps <= 10000", name: "holdings_rate"
    t.check_constraint "asset_class::text = ANY (ARRAY['stocks'::character varying::text, 'bonds'::character varying::text, 'commodities'::character varying::text, 'real_estate'::character varying::text, 'crypto'::character varying::text, 'cash'::character varying::text, 'mixed'::character varying::text, 'other'::character varying::text])", name: "holdings_asset_class"
    t.check_constraint "char_length(name::text) >= 1 AND char_length(name::text) <= 120 AND name::text !~ '^[[:space:]]|[[:space:]]$'::text", name: "holdings_name"
    t.check_constraint "isin::text ~ '^[A-Z]{2}[A-Z0-9]{9}[0-9]$'::text", name: "holdings_isin"
    t.check_constraint "value >= 0 AND value <= '99999999999'::bigint", name: "holdings_value"
  end

  create_table "investment_accounts", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "name", null: false
    t.string "kind", null: false
    t.string "currency", null: false
    t.integer "contributions_year"
    t.bigint "contributions"
    t.boolean "self_employed"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_investment_accounts_on_user_id"
    t.check_constraint "(kind::text = 'ikze'::text) = (self_employed IS NOT NULL)", name: "investment_accounts_employment"
    t.check_constraint "(kind::text = ANY (ARRAY['ike'::character varying::text, 'ikze'::character varying::text])) = (contributions IS NOT NULL) AND (contributions IS NULL) = (contributions_year IS NULL) AND contributions >= 0 AND contributions <= '99999999999'::bigint AND contributions_year >= 1 AND contributions_year <= 9999", name: "investment_accounts_contributions"
    t.check_constraint "char_length(name::text) >= 1 AND char_length(name::text) <= 60 AND name::text !~ '^[[:space:]]|[[:space:]]$'::text", name: "investment_accounts_name"
    t.check_constraint "currency::text = ANY (ARRAY['PLN'::character varying::text, 'EUR'::character varying::text, 'USD'::character varying::text, 'GBP'::character varying::text, 'CHF'::character varying::text])", name: "investment_accounts_currency"
    t.check_constraint "kind::text = ANY (ARRAY['savings'::character varying::text, 'oki'::character varying::text, 'ike'::character varying::text, 'ikze'::character varying::text, 'broker'::character varying::text])", name: "investment_accounts_kind"
  end

  create_table "investment_plans", force: :cascade do |t|
    t.bigint "investment_account_id", null: false
    t.string "name", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["id", "investment_account_id"], name: "index_investment_plans_on_id_and_investment_account_id", unique: true
    t.index ["investment_account_id"], name: "index_investment_plans_on_investment_account_id"
    t.check_constraint "char_length(name::text) >= 1 AND char_length(name::text) <= 60 AND name::text !~ '^[[:space:]]|[[:space:]]$'::text", name: "investment_plans_name"
  end

  create_table "invites", force: :cascade do |t|
    t.string "email", null: false
    t.string "token_digest", null: false
    t.datetime "expires_at", null: false
    t.datetime "accepted_at"
    t.bigint "created_by_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["created_by_id"], name: "index_invites_on_created_by_id"
    t.index ["email"], name: "index_invites_on_email", unique: true, where: "(accepted_at IS NULL)"
    t.index ["token_digest"], name: "index_invites_on_token_digest", unique: true
  end

  create_table "saved_insights", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "name", null: false
    t.jsonb "query", null: false
    t.jsonb "broken"
    t.datetime "pinned_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index "user_id, lower((name)::text)", name: "index_saved_insights_on_user_id_and_lower_name", unique: true
    t.index ["user_id"], name: "index_saved_insights_on_user_id"
    t.check_constraint "broken IS NULL OR jsonb_typeof(broken) = 'object'::text", name: "saved_insights_broken_object"
    t.check_constraint "char_length(name::text) >= 1 AND char_length(name::text) <= 60", name: "saved_insights_name_length"
    t.check_constraint "jsonb_typeof(query) = 'object'::text", name: "saved_insights_query_object"
  end

  create_table "sessions", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "ip_address"
    t.string "user_agent"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_sessions_on_user_id"
  end

  create_table "subscription_tags", force: :cascade do |t|
    t.bigint "subscription_id", null: false
    t.bigint "tag_id", null: false
    t.datetime "created_at", null: false
    t.index ["subscription_id", "tag_id"], name: "index_subscription_tags_on_subscription_id_and_tag_id", unique: true
    t.index ["tag_id"], name: "index_subscription_tags_on_tag_id"
  end

  create_table "subscriptions", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "name", null: false
    t.bigint "price", null: false
    t.string "cadence", null: false
    t.date "next_charge_on", null: false
    t.integer "charge_day", limit: 2, null: false
    t.string "status", default: "active", null: false
    t.string "notes", default: "", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "cancelled_from"
    t.index ["user_id", "status", "next_charge_on"], name: "index_subscriptions_on_user_id_and_status_and_next_charge_on"
    t.check_constraint "cadence::text = ANY (ARRAY['weekly'::character varying::text, 'monthly'::character varying::text, 'quarterly'::character varying::text, 'yearly'::character varying::text])", name: "subscriptions_cadence"
    t.check_constraint "cancelled_from::text = ANY (ARRAY['active'::character varying::text, 'paused'::character varying::text])", name: "subscriptions_cancelled_from"
    t.check_constraint "char_length(name::text) >= 1 AND char_length(name::text) <= 60", name: "subscriptions_name_length"
    t.check_constraint "char_length(notes::text) <= 200", name: "subscriptions_notes_length"
    t.check_constraint "charge_day >= 1 AND charge_day <= 31", name: "subscriptions_charge_day_range"
    t.check_constraint "next_charge_on >= '2000-01-01'::date", name: "subscriptions_next_charge_floor"
    t.check_constraint "price > 0 AND price <= '99999999999'::bigint", name: "subscriptions_price_range"
    t.check_constraint "status::text = ANY (ARRAY['active'::character varying::text, 'paused'::character varying::text, 'cancelled'::character varying::text])", name: "subscriptions_status"
  end

  create_table "tag_groups", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "name", null: false
    t.string "normalized_name", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id", "normalized_name"], name: "index_tag_groups_on_user_id_and_normalized_name", unique: true
    t.check_constraint "char_length(name::text) >= 1 AND char_length(name::text) <= 40", name: "tag_groups_name_length"
  end

  create_table "tags", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "name", null: false
    t.string "normalized_name", null: false
    t.string "colour"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "tag_group_id"
    t.index ["tag_group_id"], name: "index_tags_on_tag_group_id"
    t.index ["user_id", "normalized_name"], name: "index_tags_on_user_id_and_normalized_name", unique: true
    t.check_constraint "char_length(name::text) >= 1 AND char_length(name::text) <= 40", name: "tags_name_length"
    t.check_constraint "colour::text = ANY (ARRAY['lavender'::character varying::text, 'mint'::character varying::text, 'sky'::character varying::text, 'peach'::character varying::text, 'rose'::character varying::text, 'butter'::character varying::text, 'lilac'::character varying::text, 'seafoam'::character varying::text])", name: "tags_colour_known"
  end

  create_table "transaction_tags", force: :cascade do |t|
    t.bigint "transaction_id", null: false
    t.bigint "tag_id", null: false
    t.datetime "created_at", null: false
    t.index ["tag_id"], name: "index_transaction_tags_on_tag_id"
    t.index ["transaction_id", "tag_id"], name: "index_transaction_tags_on_transaction_id_and_tag_id", unique: true
  end

  create_table "transactions", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "amount", null: false
    t.string "kind", null: false
    t.date "date", null: false
    t.string "description", default: "", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "subscription_id"
    t.index "translate((description)::text, 'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöùúûüýÿĀāĂăĄąĆćĈĉĊċČčĎďĒēĔĕĖėĘęĚěĜĝĞğĠġĢģĤĥĨĩĪīĬĭĮįİĴĵĶķĹĺĻļĽľŃńŅņŇňŌōŎŏŐőŔŕŖŗŘřŚśŜŝŞşŠšŢţŤťŨũŪūŬŭŮůŰűŲųŴŵŶŷŸŹźŻżŽžłŁøØđĐħĦı'::text, 'AAAAAACEEEEIIIINOOOOOUUUUYaaaaaaceeeeiiiinooooouuuuyyAaAaAaCcCcCcCcDdEeEeEeEeEeGgGgGgGgHhIiIiIiIiIJjKkLlLlLlNnNnNnOoOoOoRrRrRrSsSsSsSsTtTtUuUuUuUuUuUuWwYyYZzZzZzlLoOdDhHi'::text) gin_trgm_ops", name: "index_transactions_on_folded_description", using: :gin
    t.index ["subscription_id"], name: "index_transactions_on_subscription_id"
    t.index ["user_id", "date", "id"], name: "index_transactions_on_user_id_and_date_and_id", order: { date: :desc, id: :desc }
    t.check_constraint "amount > 0 AND amount <= '99999999999'::bigint", name: "transactions_amount_range"
    t.check_constraint "char_length(description::text) <= 200", name: "transactions_description_length"
    t.check_constraint "date >= '2000-01-01'::date", name: "transactions_date_floor"
    t.check_constraint "kind::text = ANY (ARRAY['expense'::character varying::text, 'income'::character varying::text])", name: "transactions_kind_known"
  end

  create_table "users", force: :cascade do |t|
    t.string "email", null: false
    t.string "password_digest", null: false
    t.boolean "admin", default: false, null: false
    t.string "currency", default: "PLN", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "time_zone", default: "Europe/Warsaw", null: false
    t.string "accent", default: "#7fb0ff", null: false
    t.index ["admin"], name: "index_users_on_admin", unique: true, where: "admin"
    t.index ["email"], name: "index_users_on_email", unique: true
    t.check_constraint "accent::text ~ '^#[0-9a-f]{6}$'::text", name: "users_accent"
  end

  add_foreign_key "budgets", "tags", on_delete: :cascade
  add_foreign_key "budgets", "users"
  add_foreign_key "holdings", "investment_accounts", on_delete: :cascade
  add_foreign_key "holdings", "investment_plans", column: ["investment_plan_id", "investment_account_id"], primary_key: ["id", "investment_account_id"], on_delete: :cascade
  add_foreign_key "investment_accounts", "users", on_delete: :cascade
  add_foreign_key "investment_plans", "investment_accounts", on_delete: :cascade
  add_foreign_key "invites", "users", column: "created_by_id"
  add_foreign_key "saved_insights", "users"
  add_foreign_key "sessions", "users"
  add_foreign_key "subscription_tags", "subscriptions", on_delete: :cascade
  add_foreign_key "subscription_tags", "tags", on_delete: :cascade
  add_foreign_key "subscriptions", "users"
  add_foreign_key "tag_groups", "users"
  add_foreign_key "tags", "tag_groups", on_delete: :nullify
  add_foreign_key "tags", "users"
  add_foreign_key "transaction_tags", "tags", on_delete: :cascade
  add_foreign_key "transaction_tags", "transactions", on_delete: :cascade
  add_foreign_key "transactions", "subscriptions", on_delete: :nullify
  add_foreign_key "transactions", "users"
end
