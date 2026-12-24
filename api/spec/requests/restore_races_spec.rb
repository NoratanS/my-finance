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
      settings << snapshot if payload[:sql].match?(/FROM "(tag_groups|tags|saved_insights|budgets|transactions|subscriptions|users)"/)
    end

    ActiveSupport::Notifications.subscribed(observe, "sql.active_record") { get "/api/backup" }

    # The first users query authenticates the session. The snapshot includes the account, six collections and two joins.
    expect(settings.drop(1)).to eq(Array.new(9, [ "repeatable read", "on" ]))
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

    expect([ status, user.reload.currency, user.transactions.count ]).to eq([ 409, "GBP", 0 ])
  end

  it "cannot restore over account deletion" do
    user = signed_in_user

    _, status = while_app_write(holds: -> { user.delete_account!(current_password: "correct horse battery") }) { post_backup }

    expect([ status, user.transactions.count ]).to eq([ 404, 0 ])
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

  def post_transaction
    post "/api/transactions", params: { amount: 100, kind: "expense", date: Date.current.iso8601 }, as: :json
    response.status
  end
end
