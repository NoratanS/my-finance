require "swagger_helper"

RSpec.describe "Restore", type: :request do
  path "/api/restore" do
    post "Restores a gzipped v1 or v2 backup into the signed-in user's empty ledger" do
      tags "Backup"
      operationId "restoreBackup"
      consumes "application/gzip"
      produces "application/json", "application/problem+json"
      parameter name: :backup, in: :body, required: true, schema: { type: :string, format: :binary }

      response "201", "the ledger, currency and time zone were restored" do
        schema "$ref" => "#/components/schemas/Restore"
        let(:backup) { Zlib.gzip(file_fixture("backup_v1.json").read) }

        before { sign_in_as create(:user, email: "new@example.com"), password: "correct horse battery" }

        run_test! do |response|
          user = User.find_by!(email: "new@example.com")
          counts = %w[ tag_groups tags subscriptions transactions budgets saved_insights ].index_with(1)
          expect([ response.parsed_body, user.currency, user.subscriptions.sole.charge_day,
                   user.saved_insights.sole.query, user.saved_insights.sole.pinned? ]).to match(
            [ { "counts" => counts.merge("investment_accounts" => 0, "investment_plans" => 0, "holdings" => 0),
                "warnings" => include(/anchor/, /order/) }, "EUR", 28, include("v" => 1, "tag_ids" => user.tags.ids), true ]
          )
        end
      end

      response "400", "invalid gzip or JSON" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:backup) { "broken" }

        before { sign_in_as create(:user), password: "correct horse battery" }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:backup) { "broken" }

        run_test!
      end

      response "409", "ledger-not-empty or concurrent change" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:backup) { Zlib.gzip(file_fixture("backup_v1.json").read) }

        before do
          user = create(:user)
          create(:tag, user:)
          sign_in_as user, password: "correct horse battery"
        end

        run_test! { |response| expect(response.parsed_body["type"]).to eq("ledger-not-empty") }
      end

      response "413", "over 4 MB compressed, 32 MiB inflated or 50,000 transactions" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:backup) { "x" * 4_000_001 }

        before { sign_in_as create(:user), password: "correct horse battery" }

        run_test!
      end

      response "415", "only application/gzip accepted" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:backup) { "{}" }

        define_method(:"Content-Type") { "application/json" }

        before { sign_in_as create(:user), password: "correct horse battery" }

        run_test!
      end

      response "422", "invalid backup" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:backup) { Zlib.gzip("{}") }

        before { sign_in_as create(:user), password: "correct horse battery" }

        run_test!
      end

      response "429", "too many attempts" do
        let(:backup) { "broken" }

        before { sign_in_as create(:user), password: "correct horse battery" }

        it_behaves_like "an attempt limit", -> { post "/api/restore", params: "broken", headers: { "Content-Type" => "application/gzip" } }
      end
    end
  end

  %i[ tag_group subscription transaction saved_insight budget investment_account ].each do |resource|
    it "refuses to overwrite a ledger with a #{resource}" do
      user = create(:user)
      record = create(resource, user:)
      sign_in_as user, password: "correct horse battery"

      post "/api/restore", params: Zlib.gzip(file_fixture("backup_v1.json").read), headers: { "Content-Type" => "application/gzip" }

      expect([ response.status, response.parsed_body["type"], user.reload.currency, record.reload.user_id ]).to eq([ 409, "ledger-not-empty", "PLN", user.id ])
    end
  end

  it "uses the file's time zone to decide which transaction dates have arrived" do
    travel_to Time.utc(2026, 3, 10, 23, 30)
    user = create(:user, time_zone: "America/New_York")
    sign_in_as user, password: "correct horse battery"
    file = JSON.parse(file_fixture("backup_v1.json").read)
    file["transactions"].first["date"] = "2026-03-11"

    post "/api/restore", params: Zlib.gzip(file.to_json), headers: { "Content-Type" => "application/gzip" }

    expect([ response.status, user.reload.time_zone, user.transactions.sole.date ]).to eq([ 201, "Europe/Warsaw", Date.new(2026, 3, 11) ])
  end

  it "doesn't scan every transaction for each tag link, even on a connection that only knew a tiny ledger" do
    user = create(:user)
    use_tiny_ledger
    file = JSON.parse(Backup.new(user).to_h.to_json)
    file["tags"] = [ { "id" => 1, "name" => "Food", "colour" => nil, "tag_group_id" => nil } ]
    links = [ { "tag_id" => 1, "created_at" => "2026-10-08T12:00:00Z" } ]
    file["transactions"] = (1..2_000).map { { "id" => it, "date" => "2026-10-08", "kind" => "expense", "amount" => 100, "description" => "", "subscription_id" => nil, "tag_links" => links } }
    before = transactions_scanned

    Restore.new(user).call(StringIO.new(Zlib.gzip(file.to_json)))

    # A scan per link reads millions.
    expect(transactions_scanned - before).to be < 100_000
  end

  # Without fresh statistics this download ran past the 15 s statement timeout.
  it "leaves a large restored ledger quick to read" do
    Transaction.connection.execute("ANALYZE transactions, transaction_tags")
    sign_in_as create(:user), password: "correct horse battery"
    file = JSON.parse(file_fixture("backup_v1.json").read)
    row = file["transactions"].first.merge("subscription_id" => nil, "tag_ids" => file["tags"].pluck("id").first(2))
    file.merge!("subscriptions" => [], "transactions" => Array.new(20_000) { |i| row.merge("id" => i + 1) })
    post "/api/restore", params: Zlib.gzip(file.to_json), headers: { "Content-Type" => "application/gzip" }

    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    get "/api/backup"
    took = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started

    expect([ response.status, response.parsed_body["transactions"].size, took ]).to match([ 200, 20_000, be < 5 ])
  end

  it "still requires JSON on other writes" do
    sign_in_as create(:user), password: "correct horse battery"

    post "/api/transactions", params: "binary", headers: { "Content-Type" => "application/gzip" }

    expect(response.status).to eq(415)
  end

  # Truncated, as rolled-back examples leave pages behind; then enough links for Postgres to settle on a plan for one page.
  def use_tiny_ledger
    tags = create_list(:tag, 5, user: create(:user))
    Transaction.connection.execute("TRUNCATE transaction_tags, transactions")
    Transaction.connection.execute("ANALYZE transactions")
    create_list(:transaction, 3, user: tags.first.user, tags:)
  end

  def transactions_scanned
    Transaction.connection.select_value("SELECT seq_tup_read FROM pg_stat_xact_user_tables WHERE relname = 'transactions'")
  end
end
