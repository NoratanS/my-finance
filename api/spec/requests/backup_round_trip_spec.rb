require "rails_helper"

RSpec.describe "Backup round trip", type: :request do
  before { travel_to Time.utc(2026, 3, 10, 12) }

  it "recreates ledger columns independently of the exporter, preserving the destination login and the source" do
    source = full_ledger
    target = create(:user)
    before = database_rows(source)
    login = target.attributes.slice("id", "email", "password_digest", "admin", "created_at")

    transfer(source, target)

    expect([ response.status, response.parsed_body["warnings"], target.reload.attributes.slice(*login.keys), database_rows(target), database_rows(source) ])
      .to eq([ 201, [], login, before, before ])
  end

  it "restores what was dated today in a zone further ahead than the account's zone now" do
    travel_to Time.utc(2026, 3, 10, 23)
    source = create(:user, time_zone: "Pacific/Kiritimati")
    create(:transaction, user: source, date: "2026-03-11")
    create(:holding, investment_account: create(:investment_account, user: source), valued_on: "2026-03-10")
    source.update!(time_zone: "Pacific/Pago_Pago")
    target = create(:user)

    transfer(source, target)

    expect([ response.status, target.transactions.pluck(:date) ]).to eq([ 201, [ Date.new(2026, 3, 11) ] ])
  end

  it "refreshes planner statistics for every restored table" do
    source = full_ledger
    target = create(:user)
    statements = []
    observe = ->(*, payload) { statements << payload[:sql] if payload[:sql].start_with?("ANALYZE ") }

    ActiveSupport::Notifications.subscribed(observe, "sql.active_record") { transfer(source, target) }

    tables = UserOwnedTables.names(left_out: UserOwnedTables::NOT_BACKED_UP)
    expect(statements.join(" ").scan(/\w+/)).to include(*tables)
  end

  it "keeps the 31st through February, so the charge after a restored 31 March is 30 April" do
    target = create(:user)
    transfer(full_ledger, target)
    subscription = target.subscriptions.active.sole

    step = ChargeSchedule.new(subscription.cadence, subscription.charge_day).step(subscription.next_charge_on)

    expect([ subscription.next_charge_on, step, subscription.charges.count ]).to eq([ Date.new(2026, 3, 31), Date.new(2026, 4, 30), 2 ])
  end

  it "restores the first version 2 files, which carried what Undo on Mark as paid read" do
    source = full_ledger
    sign_in_as source, password: "correct horse battery"
    get "/api/backup"
    file = response.parsed_body
    file["transactions"].each { it.merge!("charge_due_on" => "2026-01-31", "advanced_next_charge_to" => "2026-02-28") }
    sign_in_as create(:user), password: "correct horse battery"

    post "/api/restore", params: Zlib.gzip(file.to_json), headers: { "Content-Type" => "application/gzip" }

    expect([ response.status, response.parsed_body["counts"]["transactions"] ]).to eq([ 201, source.transactions.count ])
  end

  it "preserves pin order, recent tags, broken names and each plan's own local ids" do
    target = create(:user)
    transfer(full_ledger, target)

    insights = target.saved_insights.in_list_order
    recent = TagTotals.new(target, period: nil).tags.sort_by(&:last_used_at).reverse.map(&:name)
    music, family = %w[ Music Family ].map { target.tags.find_by!(name: it).id }

    expect([ insights.map(&:name), recent, insights.first.broken, insights.second.plan.split_tag_ids, insights.second.plan.tag_ids, insights.last.plan.group_id ])
      .to eq([ %w[ Broken Split Group ], %w[ Music Family ], { "tags" => [ "Lost" ], "group" => { "name" => "Former", "tag_ids" => [ family ] } },
               [ family, music ], [ music ], target.tag_groups.sole.id ])
  end

  def transfer(source, target)
    sign_in_as source, password: "correct horse battery"
    get "/api/backup"
    file = response.body
    sign_in_as target, password: "correct horse battery"
    post "/api/restore", params: Zlib.gzip(file), headers: { "Content-Type" => "application/gzip" }
  end

  def full_ledger
    user = create(:user, :admin, currency: "USD", time_zone: "America/New_York", accent: "#027363")
    group = create(:tag_group, user:, name: "Bills")
    music = create(:tag, user:, name: "Music", colour: "sky", tag_group: group)
    family = create(:tag, user:, name: "Family")
    create(:budget, user:, tag: music)
    payments(user, music, family)
    plans(user, group, music, family)
    investments(user)
    user
  end

  def investments(user)
    pension = create(:investment_account, user:, name: "Emerytura", kind: "ikze", currency: "EUR",
                     contributions: 88_555, contributions_year: 2025, self_employed: true)
    bank = create(:investment_account, user:)
    create(:holding, investment_account: bank, value: 0, investment_plan: bank.investment_plans.create!(name: "Future"), share: 80)
    create(:holding, investment_account: pension, name: "Fund", asset_class: "stocks", symbol: "IWDA", isin: "IE00B4L5Y983",
           value: 41_225, annual_rate_bps: 345, paid_in: 30_000, paid_in_since: Date.new(1999, 1, 1), paid_in_regularly: true)
  end

  def payments(user, music, family)
    due = Date.new(2026, 1, 31)
    create(:subscription, user:, next_charge_on: due, notes: "Trial", tags: [ family ])
    create(:subscription, user:, status: "cancelled", cancelled_from: "paused")
    DueCharges.record(user)
    user.transactions.first.update!(date: due - 1)
    travel 1.minute
    create(:transaction, user:, kind: "income", tags: [ music ], date: due - 2)
  end

  def plans(user, group, music, family)
    split = Insight.new(tag_ids: [ music.id ], split: "tags", split_tag_ids: [ family.id, music.id ])
    create(:saved_insight, user:, name: "Split", query: split.to_stored, pinned_at: 1.minute.ago)
    broken_plan(user, family)
    create(:saved_insight, user:, name: "Group", query: Insight.new(split: "group", group_id: group.id).to_stored)
  end

  def broken_plan(user, family)
    broken = { tags: [ "Lost" ], group: { name: "Former", tag_ids: [ family.id ] } }
    create(:saved_insight, user:, name: "Broken", query: Insight.new(split: "group", runnable: false).to_stored,
           broken:, pinned_at: 2.minutes.ago + Rational(3, 1_000_000), created_at: 1.week.ago)
  end

  # Compare raw database attributes after numbering the ids of each table in source order.
  def database_rows(user)
    collections = %w[ transactions subscriptions tags tag_groups budgets saved_insights investment_accounts investment_plans holdings ]
    tables = collections.index_with { user.public_send(it).order(:id).to_a }
    ids = number_ids(tables)
    add_links(tables, ids)
    tables.transform_values { |rows| rows.map { attributes(it, ids) } }.merge("settings" => user.attributes.slice("currency", "time_zone", "accent"))
  end

  def number_ids(tables)
    tables.to_h { |table, rows| [ table.singularize.foreign_key, rows.map(&:id).each_with_index.to_h ] }
  end

  def add_links(tables, ids)
    tables["transaction_tags"] = TransactionTag.where(transaction_id: ids["transaction_id"].keys).order(:transaction_id, :tag_id)
    tables["subscription_tags"] = SubscriptionTag.where(subscription_id: ids["subscription_id"].keys).order(:subscription_id, :tag_id)
  end

  def attributes(record, ids)
    row = record.attributes.except("user_id", "id", "updated_at")
    row.delete("created_at") if UserOwnedTables::EXEMPT.fetch(record.class.table_name).include?("created_at")
    ids.each { |key, mapping| row[key] = mapping.fetch(row[key]) if row[key] }
    map_plan(row, ids) if row["query"]
    row
  end

  def map_plan(row, ids)
    plan = row["query"]
    plan["group_id"] = ids["tag_group_id"].fetch(plan["group_id"]) if plan["group_id"]
    [ plan["tag_ids"], plan["split_tag_ids"], row.dig("broken", "group", "tag_ids") ].compact.each do |list|
      list.map! { ids["tag_id"].fetch(it) }
    end
  end
end
