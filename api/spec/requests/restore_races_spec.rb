require "rails_helper"

RSpec.describe "Competing ledger writes", type: :request do
  self.use_transactional_tests = false

  after do
    User.find_by(email: "race@example.org")&.delete_account!(current_password: "correct horse battery")
  end

  it "reads account settings and all collections under one read-only repeatable-read snapshot" do
    signed_in_user
    settings = []
    observe = lambda do |*, payload|
      settings << snapshot if payload[:sql].match?(/FROM "(tag_groups|tags|saved_insights|budgets|transactions|subscriptions|users|investment_accounts|investment_plans|holdings)"/)
    end

    ActiveSupport::Notifications.subscribed(observe, "sql.active_record") { get "/api/backup" }

    # The first of subscriptions records due charges. The snapshot includes the account, nine collections and two joins.
    expect(settings.drop(1)).to eq(Array.new(12, [ "repeatable read", "on" ]))
  end

  it "rejects a second restore even if the first restored settings only" do
    user = signed_in_user
    empty = StringIO.new(Zlib.gzip(Backup.new(user).to_h.to_json))

    _, status = while_app_write(holds: -> { Restore.new(user).call(empty) }) { post_backup }

    expect([ status, user.transactions.count ]).to eq([ 409, 0 ])
  end

  it "lets only one restore commit" do
    user = signed_in_user

    first, second = while_app_write(holds: -> { restore(user) }) { post_backup }

    expect([ first[:counts]["transactions"], second, user.transactions.pluck(:amount) ]).to eq([ 1, 409, [ 2500 ] ])
  end

  it "refuses a first transaction that waited for restore, even with no currency change" do
    user = signed_in_user

    _, status = while_app_write(holds: -> { restore(user) }) { post_transaction }

    expect([ status, user.transactions.pluck(:amount) ]).to eq([ 409, [ 2500 ] ])
  end

  it "refuses a restore waiting for the first transaction" do
    user = signed_in_user

    _, status = while_app_write(holds: -> { user.transactions.create!(amount: 100, kind: "expense", date: Date.current) }) { post_backup }

    expect([ status, user.transactions.pluck(:amount), user.tags.count ]).to eq([ 409, [ 100 ], 0 ])
  end

  it "rechecks the currency lock after a concurrent first transaction commits" do
    user = signed_in_user

    _, status = while_app_write(holds: -> { user.transactions.create!(amount: 100, kind: "expense", date: Date.current) }) do
      patch "/api/account", params: { currency: "GBP" }, as: :json
      response.status
    end

    expect([ status, user.reload.currency ]).to eq([ 422, "EUR" ])
  end

  it "rejects a stale first transaction when a currency change wins" do
    user = signed_in_user

    _, status = while_app_write(holds: -> { user.update!(currency: "GBP") }) { post_transaction }

    expect([ status, response.parsed_body.values_at("type", "currency"), user.reload.currency, user.transactions.count ])
      .to eq([ 409, %w[ currency-changed GBP ], "GBP", 0 ])
  end

  it "rejects an investment account waiting for a restore with unchanged currency" do
    user = signed_in_user

    _, status = while_app_write(holds: -> { restore(user) }) { post_investment_account }

    expect([ status, user.investment_accounts.count, user.transactions.count ]).to eq([ 409, 0, 1 ])
  end

  it "refuses a restore waiting for the first investment account" do
    user = signed_in_user

    _, status = while_app_write(holds: -> { create(:investment_account, user:) }) { post_backup }

    expect([ status, user.investment_accounts.count, user.transactions.count ]).to eq([ 409, 1, 0 ])
  end

  it "rejects a stale investment account when a currency change wins" do
    user = signed_in_user

    _, status = while_app_write(holds: -> { user.update!(currency: "GBP") }) { post_investment_account }

    expect([ status, user.reload.currency, user.investment_accounts.count ]).to eq([ 409, "GBP", 0 ])
  end

  it "still permits a display currency change after creating an investment account" do
    user = signed_in_user

    _, status = while_app_write(holds: -> { create(:investment_account, user:) }) do
      patch "/api/account", params: { currency: "GBP" }, as: :json
      response.status
    end

    expect([ status, user.reload.currency, user.investment_accounts.sole.currency ]).to eq([ 200, "GBP", "PLN" ])
  end

  it "cannot restore over account deletion" do
    user = signed_in_user

    _, status = while_app_write(holds: -> { user.delete_account!(current_password: "correct horse battery") }) { post_backup }

    expect([ status, user.transactions.count ]).to eq([ 404, 0 ])
  end

  {
    tags: { name: "Books" },
    tag_groups: { name: "Shops" },
    subscriptions: { name: "Gym", price: 1000, cadence: "monthly", next_charge_on: Date.current.iso8601, seen_currency: "EUR" },
    saved_insights: { name: "Books", query: { metric: "spend" } }
  }.each do |resource, fields|
    it "refuses a first write to #{resource} that waited for a restore in the same currency" do
      user = signed_in_user

      while_app_write(holds: -> { restore(user) }) { post "/api/#{resource}", params: fields, as: :json }

      expect([ response.status, response.parsed_body["type"], user.public_send(resource).count ]).to eq([ 409, "ledger-changed", 1 ])
    end
  end

  it "logs a blocked ANALYZE and reports the committed restore promptly", :aggregate_failures do
    user = signed_in_user
    allow(Rails.logger).to receive(:warn).and_call_original
    block_analyze = ->(holder) { holder.execute("LOCK TABLE transactions IN SHARE UPDATE EXCLUSIVE MODE") }

    status = while_held(holds: block_analyze, within: 4) { post_backup }

    expect([ status, user.transactions.count ]).to eq([ 201, 1 ])
    expect(Rails.logger).to have_received(:warn).with(/ANALYZE/)
  end

  def snapshot
    User.connection.select_rows("SELECT current_setting('transaction_isolation'), current_setting('transaction_read_only')").sole
  end

  def signed_in_user
    user = create(:user, currency: "EUR", email: "race@example.org")
    sign_in_as user, password: "correct horse battery"
    user
  end

  def backup = Zlib.gzip(file_fixture("backup_v1.json").read)

  def restore(user) = Restore.new(user).call(StringIO.new(backup))

  def post_backup
    post "/api/restore", params: backup, headers: { "Content-Type" => "application/gzip" }
    response.status
  end

  def post_investment_account
    post "/api/investment_accounts", params: { name: "Bank", kind: "savings", currency: "EUR" }, as: :json
    response.status
  end

  def post_transaction
    post "/api/transactions", params: { seen_currency: "EUR", amount: 100, kind: "expense", date: Date.current.iso8601 }, as: :json
    response.status
  end

  it "refuses a currency change that waited for a restore" do
    user = signed_in_user
    empty = Backup.new(user).to_h.deep_stringify_keys
    empty["account"]["currency"] = "CHF"
    file = StringIO.new(Zlib.gzip(empty.to_json))

    _, status = while_app_write(holds: -> { Restore.new(user).call(file) }) do
      patch "/api/account", params: { currency: "GBP" }, as: :json
      response.status
    end

    expect([ status, user.reload.currency ]).to eq([ 409, "CHF" ])
  end
end
