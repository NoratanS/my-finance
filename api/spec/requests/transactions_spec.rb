# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Transactions", type: :request do
  path "/api/transactions" do
    get "Lists the signed-in user's transactions for a period, newest first, 25 a page" do
      tags "Transactions"
      operationId "listTransactions"
      produces "application/json", "application/problem+json"
      parameter name: :period, in: :query, required: false, schema: { "$ref" => "#/components/schemas/Period" },
                description: "A month as YYYY-MM, or all; this month in the user's time zone when absent"
      parameter name: :q, in: :query, type: :string, required: false, description: "Matches descriptions, ignoring case and accents"
      parameter name: :kind, in: :query, required: false, schema: { "$ref" => "#/components/schemas/Kind" }, description: "Both kinds when absent"
      parameter name: "tag_ids[]", in: :query, required: false, schema: { type: :array, items: { type: :integer }, maxItems: Transaction::MAX_TAGS },
                description: "Only transactions carrying all of these tags, at most 5; another user's or a gone tag matches nothing"
      parameter name: :untagged, in: :query, required: false, schema: { type: :string, enum: [ "true" ] },
                description: "Only transactions with no tags; sending it with tag_ids is a 400"
      parameter name: :page, in: :query, type: :integer, required: false, description: "From 1; out of range shows the nearest page"

      response "200", "this month's page, by date then entry, newest first" do
        schema "$ref" => "#/components/schemas/TransactionPage"

        before do
          travel_to Time.utc(2026, 10, 10, 12)
          marta = create(:user, password: "correct horse battery")
          [ [ "Rent", "2026-10-03", 210_000 ], [ "Fuel", "2026-10-09", 25_000 ], [ "Drinks", "2026-10-09", 4_000 ], [ "Last month", "2026-09-30", 1 ] ]
            .each { |description, date, amount| create(:transaction, user: marta, description:, date:, amount:) }
          create(:transaction, description: "Someone else's", date: "2026-10-10", amount: 77_700)
          create(:transaction, description: "Someone else's pay", date: "2026-10-10", amount: 77_700, kind: "income")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body).to match(
            "data" => [ include("description" => "Drinks"), include("description" => "Fuel"), include("description" => "Rent") ],
            "meta" => {
              "page" => 1, "total_pages" => 1, "total_count" => 3, "period" => "2026-10",
              "totals" => { "expense" => 239_000, "income" => 0, "net" => -239_000 }, "untagged_count" => 4
            }
          )
        end
      end

      response "400", "the period isn't a month as YYYY-MM or all" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:period) { "2026-13" }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! do |response|
          expect(response.media_type).to eq("application/problem+json")
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"

        run_test!
      end
    end

    # rswag reads request bodies from `let`; each holds only the literal it sends.
    post "Records an expense or income in the signed-in user's ledger" do
      tags "Transactions"
      operationId "createTransaction"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :transaction, in: :body, schema: { "$ref" => "#/components/schemas/TransactionInput" }

      response "201", "recorded" do
        schema "$ref" => "#/components/schemas/Transaction"
        let(:transaction) { { seen_currency: "PLN", amount: 220_000, kind: "income", date: "2026-10-10", description: "  October salary " } }

        before do
          travel_to Time.utc(2026, 10, 10, 12)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body).to include(
            "amount" => 220_000, "kind" => "income", "date" => "2026-10-10", "description" => "October salary"
          )
        end
      end

      response "409", "currency-changed or ledger-changed; nothing is saved" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:transaction) { { seen_currency: "USD", amount: 1500, kind: "expense", date: "2026-01-01" } }

        before do
          user = create(:user)
          sign_in_as user, password: "correct horse battery"
        end

        run_test! { |response| expect(response.parsed_body).to include("type" => "currency-changed", "currency" => "PLN") }
      end

      response "422", "a rule is broken: amount, kind, date or description" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:transaction) { { seen_currency: "PLN", amount: 0, kind: "expense", date: "2026-10-11", description: "x" * 201 } }

        before do
          travel_to Time.utc(2026, 10, 10, 12)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do |response|
          expect(response).to have_attributes(
            media_type: "application/problem+json",
            parsed_body: include("status" => 422, "errors" => include("amount", "date", "description"))
          )
        end
      end

      response "400", "missing or invalid field, including the displayed currency" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:transaction) { { seen_currency: "PLN", amount: 12.5, kind: "expense", date: "2026-10-10" } }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:transaction) { { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-10" } }

        run_test!
      end

      response "404", "a tag that is gone or another user's: type tag-not-found" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:transaction) { { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-10", tag_ids: [ 4242 ] } }

        before do
          travel_to Time.utc(2026, 10, 10, 12)
          create(:tag, id: 4242)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body["type"], Transaction.count ]).to eq([ "tag-not-found", 0 ])
        end
      end
    end
  end

  path "/api/transactions/{id}" do
    parameter name: :id, in: :path, type: :integer

    patch "Changes only the supplied fields of a transaction" do
      tags "Transactions"
      operationId "updateTransaction"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :transaction, in: :body, schema: { "$ref" => "#/components/schemas/TransactionUpdate" }

      response "200", "saved" do
        schema "$ref" => "#/components/schemas/Transaction"
        let(:id) { 4242 }
        let(:transaction) { { seen_currency: "PLN", amount: 8_420, kind: "expense", date: "2026-10-09", description: " Groceries " } }

        before do
          travel_to Time.utc(2026, 10, 10, 12)
          marta = create(:user, password: "correct horse battery")
          create(:transaction, id: 4242, user: marta, amount: 220_000, kind: "income", date: "2026-10-01", description: "Salary")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body).to eq(
            "id" => 4242, "amount" => 8_420, "kind" => "expense", "date" => "2026-10-09", "description" => "Groceries", "tags" => [], "subscription" => nil
          )
        end
      end

      response "409", "currency-changed or ledger-changed; nothing is saved" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 41 }
        let(:transaction) { { seen_currency: "USD", amount: 1500 } }

        before do
          user = create(:user)
          create(:transaction, user:, id: 41)
          sign_in_as user, password: "correct horse battery"
        end

        run_test! { |response| expect(response.parsed_body).to include("type" => "currency-changed", "currency" => "PLN") }
      end

      response "422", "a rule is broken: amount, kind, date or description" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }
        let(:transaction) { { seen_currency: "PLN", amount: 0, kind: "expense", date: "2026-10-11", description: "x" * 201 } }

        before do
          travel_to Time.utc(2026, 10, 10, 12)
          marta = create(:user, password: "correct horse battery")
          create(:transaction, id: 4242, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response).to have_attributes(
            media_type: "application/problem+json",
            parsed_body: include("status" => 422, "errors" => include("amount", "date", "description"))
          )
        end
      end

      response "400", "missing or invalid field, including the displayed currency" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }
        let(:transaction) { { seen_currency: "PLN", amount: 12.5, kind: "expense", date: "2026-10-10" } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:transaction, id: 4242, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }
        let(:transaction) { { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-10" } }

        run_test!
      end

      response "404", "no such transaction, or another user's" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }
        let(:transaction) { { seen_currency: "PLN", amount: 100, kind: "income", date: "2026-10-10", description: "Mine now" } }

        before do
          travel_to Time.utc(2026, 10, 10, 12)
          create(:transaction, id: 4242, amount: 5_000, kind: "expense", date: "2026-10-01", description: "Theirs")
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do
          expect(Transaction.find(4242)).to have_attributes(amount: 5_000, kind: "expense", description: "Theirs")
        end
      end
    end

    delete "Deletes one of the signed-in user's transactions" do
      tags "Transactions"
      operationId "deleteTransaction"
      produces "application/problem+json"

      response "204", "deleted" do
        let(:id) { 4242 }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:transaction, id: 4242, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do
          expect(Transaction.exists?(4242)).to be(false)
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }

        run_test!
      end

      response "404", "no such transaction, or another user's" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }

        before do
          create(:transaction, id: 4242)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do
          expect(Transaction.exists?(4242)).to be(true)
        end
      end
    end
  end

  describe "listing transactions" do
    it "pages 25 at a time" do
      marta = create(:user, password: "correct horse battery")
      create_list(:transaction, 26, user: marta)
      sign_in_as marta, password: "correct horse battery"

      get "/api/transactions", params: { page: 2 }

      expect(response.parsed_body).to include("data" => [ be_a(Hash) ], "meta" => include("page" => 2, "total_pages" => 2, "total_count" => 26))
    end

    it "shows the nearest page for a page out of range or not a number" do
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      pages = [ "0", "abc", "9" * 30 ].map { get("/api/transactions", params: { page: it }) && response.parsed_body["meta"]["page"] }

      expect(pages).to eq([ 1, 1, 1 ])
    end

    it "says page 1 of 1 when the month is empty" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      get "/api/transactions"

      expect(response.parsed_body).to match(
        "data" => [],
        "meta" => include("page" => 1, "total_pages" => 1, "total_count" => 0, "totals" => { "expense" => 0, "income" => 0, "net" => 0 })
      )
    end

    it "follows the month in Warsaw, which starts while it is still last month in UTC" do
      travel_to Time.utc(2026, 10, 31, 23, 30)
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, date: "2026-10-31", description: "October")
      create(:transaction, user: marta, date: "2026-11-01", description: "November")
      sign_in_as marta, password: "correct horse battery"

      get "/api/transactions"

      expect(response.parsed_body).to include(
        "data" => contain_exactly(include("description" => "November")), "meta" => include("period" => "2026-11")
      )
    end

    it "lists one chosen month" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      [ [ "August", "2026-08-31" ], [ "September", "2026-09-01" ], [ "Late September", "2026-09-30" ], [ "October", "2026-10-01" ] ]
        .each { |description, date| create(:transaction, user: marta, description:, date:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/transactions", params: { period: "2026-09" }

      expect(response.parsed_body).to include(
        "data" => [ include("description" => "Late September"), include("description" => "September") ],
        "meta" => include("period" => "2026-09", "total_count" => 2)
      )
    end

    it "lists every month for all time" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      [ [ "2001", "2001-01-01" ], [ "October", "2026-10-01" ] ].each { |description, date| create(:transaction, user: marta, description:, date:) }
      create(:transaction, description: "Someone else's", date: "2026-10-02")
      sign_in_as marta, password: "correct horse battery"

      get "/api/transactions", params: { period: "all" }

      expect(response.parsed_body).to include(
        "data" => [ include("description" => "October"), include("description" => "2001") ], "meta" => include("period" => "all")
      )
    end

    it "refuses a period that isn't a real month as YYYY-MM, or all" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      statuses = [ "2026-13", "2026-1", "2026-10-01", "October", "ALL", "" ].map do |period|
        get("/api/transactions", params: { period: }) && response.status
      end
      get "/api/transactions?period[]=2026-10"

      expect(statuses + [ response.status ]).to eq([ 400, 400, 400, 400, 400, 400, 400 ])
    end

    it "searches descriptions ignoring case and Polish letters" do
      marta = create(:user, password: "correct horse battery")
      [ "Żabka", "ŁÓDŹ trip", "Rent" ].each { create(:transaction, user: marta, description: it) }
      sign_in_as marta, password: "correct horse battery"

      found = [ "zabka", "lodz", "ŻAB", "  " ].map do |q|
        get("/api/transactions", params: { q: }) && response.parsed_body["data"].pluck("description").sort
      end

      expect(found).to eq([ [ "Żabka" ], [ "ŁÓDŹ trip" ], [ "Żabka" ], [ "Rent", "ŁÓDŹ trip", "Żabka" ] ])
    end

    it "takes % and _ in a search literally" do
      marta = create(:user, password: "correct horse battery")
      [ "50% off", "500 off", "a_b", "axb" ].each { create(:transaction, user: marta, description: it) }
      sign_in_as marta, password: "correct horse battery"

      found = [ "0%", "a_" ].map { get("/api/transactions", params: { q: it }) && response.parsed_body["data"].pluck("description") }

      expect(found).to eq([ [ "50% off" ], [ "a_b" ] ])
    end

    it "takes fullwidth ％, ＿ and ＼ literally" do
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, description: "Biedronka")
      sign_in_as marta, password: "correct horse battery"

      found = [ "％", "＿", "＼" ].map { get("/api/transactions", params: { q: it }) && response.parsed_body["data"].size }

      expect(found).to eq([ 0, 0, 0 ])
    end

    it "refuses a search that isn't text" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      get "/api/transactions", params: { q: "a\u0000b" }
      nul = response.status
      get "/api/transactions?q[]=a"

      expect([ nul, response.status ]).to eq([ 400, 400 ])
    end

    it "totals the whole period, not just the page" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      create_list(:transaction, 26, user: marta, amount: 1_000, kind: "expense", date: "2026-10-01")
      create(:transaction, user: marta, amount: 820_000, kind: "income", date: "2026-10-05")
      create(:transaction, user: marta, amount: 99_999, kind: "income", date: "2026-09-30")
      sign_in_as marta, password: "correct horse battery"

      get "/api/transactions", params: { page: 2 }

      expect(response.parsed_body["meta"]["totals"]).to eq("expense" => 26_000, "income" => 820_000, "net" => 794_000)
    end

    it "totals only the chosen kind" do
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, amount: 1_000, kind: "expense")
      create(:transaction, user: marta, amount: 820_000, kind: "income")
      sign_in_as marta, password: "correct horse battery"

      get "/api/transactions", params: { kind: "income" }

      expect(response.parsed_body["meta"]["totals"]).to eq("expense" => 0, "income" => 820_000, "net" => 820_000)
    end

    it "lists one kind" do
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, kind: "expense", description: "Rent")
      create(:transaction, user: marta, kind: "income", description: "Salary")
      sign_in_as marta, password: "correct horse battery"

      get "/api/transactions", params: { kind: "income" }

      expect(response.parsed_body["data"]).to contain_exactly(include("description" => "Salary"))
    end

    it "refuses a kind other than expense or income" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      statuses = [ "transfer", "Income", "" ].map { get("/api/transactions", params: { kind: it }) && response.status }
      get "/api/transactions?kind[]=income"

      expect(statuses + [ response.status ]).to eq([ 400, 400, 400, 400 ])
    end
  end

  describe "a transaction recorded from a subscription" do
    it "names its subscription, and other rows have none" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      spotify = create(:subscription, user: marta, name: "Spotify", price: 2_399, next_charge_on: "2026-12-01")
      spotify.pay!(Date.new(2026, 12, 1))
      create(:transaction, user: marta, description: "Lidl", date: "2026-12-02")
      sign_in_as marta, password: "correct horse battery"

      get "/api/transactions"

      expect(response.parsed_body["data"].map { it.values_at("description", "subscription") })
        .to eq([ [ "Lidl", nil ], [ "Spotify", { "id" => spotify.id, "name" => "Spotify", "next_charge_goes_back_to" => "2026-12-01" } ] ])
    end

    it "names none once the subscription is deleted" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      spotify = create(:subscription, user: marta, next_charge_on: "2026-12-01")
      spotify.pay!(Date.new(2026, 12, 1))
      sign_in_as marta, password: "correct horse battery"

      spotify.destroy!
      get "/api/transactions"

      expect(response.parsed_body["data"].sole).to include("subscription" => nil)
    end

    it "runs as many queries for six rows a delete would take back as for one" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      bills = create(:tag, user: marta)
      paid_one = -> { create(:subscription, user: marta, next_charge_on: "2026-12-05", tags: [ bills ]).pay!(Date.new(2026, 12, 5)) }
      paid_one.call
      sign_in_as marta, password: "correct horse battery"

      few = count_queries { get "/api/transactions" }
      5.times { paid_one.call }
      many = count_queries { get "/api/transactions" }

      expect([ response.parsed_body["data"].map { it.dig("subscription", "next_charge_goes_back_to") }.uniq, many ]).to eq([ [ "2026-12-05" ], few ])
    end

    it "runs as many queries for six rows from subscriptions as for one" do
      marta = create(:user, password: "correct horse battery")
      bills = create(:tag, user: marta)
      create(:transaction, user: marta, subscription: create(:subscription, user: marta), tags: [ bills ])
      sign_in_as marta, password: "correct horse battery"

      few = count_queries { get "/api/transactions" }
      5.times { create(:transaction, user: marta, subscription: create(:subscription, user: marta), tags: [ bills ]) }
      many = count_queries { get "/api/transactions" }

      expect(many).to eq(few)
    end
  end

  describe "filtering by tags" do
    it "lists only transactions carrying every chosen tag, sent as the web client sends them, and totals them once" do
      marta = create(:user, password: "correct horse battery")
      groceries, biedronka, party = [ "Groceries", "Biedronka", "Party" ].map { create(:tag, user: marta, name: it) }
      create(:transaction, user: marta, description: "Both", amount: 8_000, tags: [ groceries, biedronka, party ])
      create(:transaction, user: marta, description: "Biedronka only", amount: 2_000, tags: [ biedronka ])
      sign_in_as marta, password: "correct horse battery"

      # The query string exactly as openapi-fetch builds it; Rails would keep only the last of a bare tag_ids.
      get "/api/transactions?tag_ids[]=#{groceries.id}&tag_ids[]=#{biedronka.id}"

      expect(response.parsed_body).to include(
        "data" => [ include("description" => "Both") ],
        "meta" => include("total_count" => 1, "totals" => { "expense" => 8_000, "income" => 0, "net" => -8_000 })
      )
    end

    it "refuses tag_ids that aren't a list of ids" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      statuses = [ "tag_ids=1", "tag_ids[]=", "tag_ids[]", "tag_ids[]=abc", "tag_ids[]=-1", "tag_ids[]=1.5", "tag_ids[a]=1", "tag_ids[]=05" ]
                 .map { get("/api/transactions?#{it}") && response.status }

      expect(statuses).to eq([ 400, 400, 400, 400, 400, 400, 400, 400 ])
    end

    it "refuses more than 5 tag ids as sent, repeats included, so the input stays bounded" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      statuses = [ (1..6).to_a, [ 1, 2, 3, 4, 5, 5 ], [ 1 ] * 10_000 ].map do |ids|
        get("/api/transactions?#{ids.map { "tag_ids[]=#{it}" }.join("&")}") && response.status
      end

      expect(statuses).to eq([ 400, 400, 400 ])
    end

    it "matches a tag named twice as once, and an id no tag could have as nothing" do
      marta = create(:user, password: "correct horse battery")
      groceries = create(:tag, user: marta)
      create(:transaction, user: marta, tags: [ groceries ])
      sign_in_as marta, password: "correct horse battery"

      counts = [ "tag_ids[]=#{groceries.id}&tag_ids[]=#{groceries.id}", "tag_ids[]=#{"9" * 30}" ].map do |query|
        get("/api/transactions?#{query}") && response.parsed_body["meta"]["total_count"]
      end

      expect(counts).to eq([ 1, 0 ])
    end

    it "matches nothing for another user's tag, even on their transactions" do
      theirs = create(:tag)
      create(:transaction, user: theirs.user, tags: [ theirs ])
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      get "/api/transactions?tag_ids[]=#{theirs.id}"

      expect([ response.status, response.parsed_body["data"] ]).to eq([ 200, [] ])
    end

    it "lists only untagged transactions, and totals them" do
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, description: "Tagged", tags: [ create(:tag, user: marta) ])
      create(:transaction, user: marta, description: "Untagged", amount: 4_000)
      sign_in_as marta, password: "correct horse battery"

      get "/api/transactions", params: { untagged: "true" }

      expect(response.parsed_body).to include(
        "data" => [ include("description" => "Untagged") ],
        "meta" => include("total_count" => 1, "totals" => { "expense" => 4_000, "income" => 0, "net" => -4_000 })
      )
    end

    it "refuses untagged other than true, and untagged with tag_ids" do
      marta = create(:user, password: "correct horse battery")
      tag = create(:tag, user: marta)
      sign_in_as marta, password: "correct horse battery"

      statuses = [ "untagged=false", "untagged=", "untagged[]=true", "untagged=true&tag_ids[]=#{tag.id}" ].map do |query|
        get("/api/transactions?#{query}") && response.status
      end

      expect(statuses).to eq([ 400, 400, 400, 400 ])
    end

    it "counts untagged transactions over the whole ledger, whatever the filters" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, kind: "income", date: "2026-10-01", description: "Salary")
      create(:transaction, user: marta, date: "2025-01-01")
      create(:transaction, user: marta, tags: [ create(:tag, user: marta) ])
      create(:transaction, description: "Someone else's")
      sign_in_as marta, password: "correct horse battery"

      get "/api/transactions", params: { period: "2026-10", kind: "expense", q: "rent" }

      expect(response.parsed_body["meta"]).to include("total_count" => 0, "untagged_count" => 2)
    end
  end

  describe "tagging a transaction" do
    it "adds a transaction with my tags, shown as chips" do
      marta = create(:user, password: "correct horse battery")
      party = create(:tag, user: marta, name: "Party", colour: "lilac")
      alcohol = create(:tag, user: marta, name: "Alcohol")
      sign_in_as marta, password: "correct horse battery"

      post "/api/transactions", params: { seen_currency: "PLN", amount: 8_420, kind: "expense", date: Date.current.iso8601, tag_ids: [ party.id, alcohol.id ] }, as: :json

      expect(response).to have_attributes(status: 201, parsed_body: include("tags" => contain_exactly(
        { "id" => party.id, "name" => "Party", "colour" => "lilac" }, { "id" => alcohol.id, "name" => "Alcohol", "colour" => nil }
      )))
    end

    it "replaces the whole set on an edit, and null tag_ids clears it" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      party, alcohol, lidl = [ "Party", "Alcohol", "Lidl" ].map { create(:tag, user: marta, name: it) }
      transaction = create(:transaction, user: marta, tags: [ party, alcohol ])
      sign_in_as marta, password: "correct horse battery"

      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-10", tag_ids: [ lidl.id, party.id, lidl.id ] }, as: :json
      replaced = response.parsed_body["tags"].pluck("name")
      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-10", tag_ids: nil }, as: :json

      expect([ replaced.sort, response.parsed_body["tags"] ]).to eq([ [ "Lidl", "Party" ], [] ])
    end

    it "refuses more than 5 tags as a field error, and keeps the ones it had" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      six = create_list(:tag, 6, user: marta)
      transaction = create(:transaction, user: marta, tags: six.first(2))
      sign_in_as marta, password: "correct horse battery"

      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-10", tag_ids: six.map(&:id) }, as: :json

      expect([ response.status, response.parsed_body["errors"], transaction.tags.reload ])
        .to eq([ 422, { "tag_ids" => [ "can’t be more than 5" ] }, six.first(2) ])
    end

    it "refuses tag_ids that aren't a list of whole numbers" do
      marta = create(:user, password: "correct horse battery")
      tag = create(:tag, user: marta)
      sign_in_as marta, password: "correct horse battery"

      statuses = [ tag.id, "#{tag.id}", [ "#{tag.id}" ], [ tag.id + 0.5 ], { "id" => tag.id }, [ nil ], [ tag.id, nil ] ].map do |tag_ids|
        post "/api/transactions", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: Date.current.iso8601, tag_ids: }, as: :json
        response.status
      end

      expect([ statuses, marta.transactions.count ]).to eq([ [ 400, 400, 400, 400, 400, 400, 400 ], 0 ])
    end

    it "answers another user's tag, or one that is gone, as tag-not-found, and saves nothing" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      mine = create(:tag, user: marta)
      theirs = create(:tag)
      transaction = create(:transaction, user: marta, description: "Rent")
      sign_in_as marta, password: "correct horse battery"

      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-10", description: "Mine now", tag_ids: [ mine.id, theirs.id ] }, as: :json

      expect([ response.status, response.media_type, response.parsed_body["type"], transaction.reload.description, transaction.tags.to_a ])
        .to eq([ 404, "application/problem+json", "tag-not-found", "Rent", [] ])
    end

    it "drops a deleted tag from its transactions" do
      marta = create(:user, password: "correct horse battery")
      party, lidl = [ "Party", "Lidl" ].map { create(:tag, user: marta, name: it) }
      create(:transaction, user: marta, tags: [ party, lidl ])
      sign_in_as marta, password: "correct horse battery"

      party.destroy!
      get "/api/transactions"

      expect(response.parsed_body["data"].sole["tags"].pluck("name")).to eq([ "Lidl" ])
    end
  end

  describe "adding a transaction" do
    before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

    it "refuses amounts of zero and above 999 999 999,99, and accepts the largest" do
      statuses = [ 0, 99_999_999_999, 100_000_000_000, 10**20 ].map do |amount|
        post "/api/transactions", params: { seen_currency: "PLN", amount:, kind: "expense", date: Date.current.iso8601 }, as: :json
        response.status
      end

      expect(statuses).to eq([ 422, 201, 422, 422 ])
    end

    it "refuses an amount sent as a fraction or a string, since amounts are minor units" do
      statuses = [ 12.5, "1250", nil ].map do |amount|
        post "/api/transactions", params: { seen_currency: "PLN", amount:, kind: "expense", date: Date.current.iso8601 }, as: :json
        response.status
      end

      expect(statuses).to eq([ 400, 400, 400 ])
    end

    it "refuses a date that isn't a YYYY-MM-DD string" do
      statuses = [ 20_261_010, "10/10/2026", "2026-10-10T12:00", nil ].map do |date|
        post "/api/transactions", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: }, as: :json
        response.status
      end

      expect(statuses).to eq([ 400, 400, 400, 400 ])
    end

    it "refuses a date before 2000, which would hide from every list but still lock the currency" do
      statuses = [ "0026-11-13", "1999-12-31", "2000-01-01" ].map do |date|
        post "/api/transactions", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: }, as: :json
        response.status
      end

      expect(statuses).to eq([ 422, 422, 201 ])
    end

    it "refuses a description that isn't a string" do
      statuses = [ { "a" => 1 }, [ "a" ], 12 ].map do |description|
        post "/api/transactions", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: Date.current.iso8601, description: }, as: :json
        response.status
      end

      expect(statuses).to eq([ 400, 400, 400 ])
    end

    it "refuses a NUL in the description as a field error" do
      post "/api/transactions", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: Date.current.iso8601, description: "a\u0000b" }, as: :json

      expect(response.parsed_body).to include("status" => 422, "errors" => { "description" => [ "can’t contain a NUL character" ] })
    end

    it "refuses a kind other than expense or income" do
      post "/api/transactions", params: { seen_currency: "PLN", amount: 100, kind: "transfer", date: Date.current.iso8601 }, as: :json

      expect(response.parsed_body["errors"]).to eq("kind" => [ "is not included in the list" ])
    end

    it "refuses a date after today in Warsaw, and takes today there while it is still yesterday in UTC" do
      travel_to Time.utc(2026, 10, 31, 23, 30)

      statuses = [ "2026-11-02", "2026-11-01" ].map do |date|
        post "/api/transactions", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: }, as: :json
        response.status
      end

      expect(statuses).to eq([ 422, 201 ])
    end

    it "trims the description and counts at most 200 characters after trimming" do
      post "/api/transactions", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: Date.current.iso8601, description: " #{"x" * 200} " }, as: :json

      expect(response.parsed_body["description"]).to eq("x" * 200)
    end

    it "clears a description with an empty string" do
      post "/api/transactions", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: Date.current.iso8601 }, as: :json

      expect(response.parsed_body["description"]).to eq("")
    end
  end

  describe "editing a transaction" do
    it "answers another user's transaction with a 404 even when the body is broken" do
      theirs = create(:transaction)
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      patch "/api/transactions/#{theirs.id}", params: { seen_currency: "PLN", amount: "x" }, as: :json

      expect(response).to have_http_status(:not_found)
    end

    it "clears a description with an empty string" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      transaction = create(:transaction, user: marta, description: "Rent")
      sign_in_as marta, password: "correct horse battery"

      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-10", description: "" }, as: :json

      expect(response.parsed_body["description"]).to eq("")
    end

    it "refuses an amount of zero, as adding does" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      transaction = create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 0, kind: "expense", date: "2026-10-10" }, as: :json

      expect(response.parsed_body).to include("status" => 422, "errors" => { "amount" => [ "must be greater than 0" ] })
    end

    it "refuses an amount above 999 999 999,99, as adding does" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      transaction = create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 100_000_000_000, kind: "expense", date: "2026-10-10" }, as: :json

      expect(response.parsed_body).to include("status" => 422, "errors" => { "amount" => [ "must be less than or equal to 99999999999" ] })
    end

    it "refuses a kind other than expense or income, as adding does" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      transaction = create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 100, kind: "transfer", date: "2026-10-10" }, as: :json

      expect(response.parsed_body).to include("status" => 422, "errors" => { "kind" => [ "is not included in the list" ] })
    end

    it "refuses a date after today, as adding does" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      transaction = create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-11" }, as: :json

      expect(response.parsed_body).to include("status" => 422, "errors" => { "date" => [ "can’t be after today" ] })
    end

    it "refuses a date before 2000, as adding does" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      transaction = create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: "1999-12-31" }, as: :json

      expect(response.parsed_body).to include("status" => 422, "errors" => { "date" => [ "can’t be before 2000" ] })
    end

    it "refuses a description over 200 characters, as adding does" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      transaction = create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-10", description: "x" * 201 }, as: :json

      expect(response.parsed_body).to include("status" => 422, "errors" => { "description" => [ "is too long (maximum is 200 characters)" ] })
    end

    it "refuses a NUL in the description, as adding does" do
      travel_to Time.utc(2026, 10, 10, 12)
      marta = create(:user, password: "correct horse battery")
      transaction = create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/transactions/#{transaction.id}", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-10", description: "a\u0000b" }, as: :json

      expect(response.parsed_body).to include("status" => 422, "errors" => { "description" => [ "can’t contain a NUL character" ] })
    end
  end

  describe "deleting a transaction" do
    it "takes its tags off with it, leaving the tags" do
      marta = create(:user, password: "correct horse battery")
      party = create(:tag, user: marta)
      transaction = create(:transaction, user: marta, tags: [ party ])
      sign_in_as marta, password: "correct horse battery"

      delete "/api/transactions/#{transaction.id}"

      expect([ TransactionTag.where(transaction_id: transaction.id).count, Tag.exists?(party.id) ]).to eq([ 0, true ])
    end

    it "unlocks the currency when the last transaction goes" do
      marta = create(:user, password: "correct horse battery")
      transaction = create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      delete "/api/transactions/#{transaction.id}"

      expect(marta).not_to be_currency_locked
    end
  end

  describe "deleting a charge recorded from a subscription" do
    def pay(subscription, charge_on)
      post "/api/subscriptions/#{subscription.id}/payments", params: { seen_currency: "PLN", charge_on:, seen_price: subscription.price }, as: :json
    end

    it "takes the payment back: the next charge returns to the charge's date, and the charge is payable again" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      netflix = create(:subscription, user: marta, next_charge_on: "2026-12-05")
      sign_in_as marta, password: "correct horse battery"
      pay(netflix, "2026-12-05")

      delete "/api/transactions/#{Transaction.sole.id}"
      restored = [ response.status, Transaction.count, netflix.reload.next_charge_on.iso8601 ]
      pay(netflix, "2026-12-05")

      expect([ restored, response.status, netflix.reload.next_charge_on.iso8601 ]).to eq([ [ 204, 0, "2026-12-05" ], 201, "2027-01-05" ])
    end

    it "returns to the date the charge was due, not the one it was edited to, and the list says that date" do
      travel_to Time.utc(2026, 12, 24, 12)
      marta = create(:user, password: "correct horse battery")
      netflix = create(:subscription, user: marta, next_charge_on: "2026-12-22")
      sign_in_as marta, password: "correct horse battery"
      pay(netflix, "2026-12-22")
      charge = Transaction.sole
      patch "/api/transactions/#{charge.id}", params: { seen_currency: "PLN", amount: 1_000, kind: "expense", date: "2026-12-04", description: "Netflix" }, as: :json
      said = response.parsed_body.dig("subscription", "next_charge_goes_back_to")

      delete "/api/transactions/#{charge.id}"

      expect([ said, netflix.reload.next_charge_on.iso8601 ]).to eq([ "2026-12-22", "2026-12-22" ])
    end

    it "still offers and takes back the latest payment after its date moves before the previous payment" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-11-05")
      sign_in_as marta, password: "correct horse battery"
      gym.pay!(Date.new(2026, 11, 5))
      december = gym.pay!(Date.new(2026, 12, 5)).transaction_id
      patch "/api/transactions/#{december}", params: { seen_currency: "PLN", amount: 1_000, kind: "expense", date: "2026-10-05" }, as: :json
      offered = response.parsed_body.dig("subscription", "next_charge_goes_back_to")

      delete "/api/transactions/#{december}"

      expect([ offered, gym.reload.next_charge_on.iso8601 ]).to eq(%w[ 2026-12-05 2026-12-05 ])
    end

    it "keeps the anchor, so a 31st charge paid on 28 Feb, taken back and paid again comes next on 31 Mar" do
      travel_to Time.utc(2027, 3, 5, 12)
      marta = create(:user, password: "correct horse battery")
      rent = create(:subscription, user: marta, next_charge_on: "2027-01-31")
      sign_in_as marta, password: "correct horse battery"
      pay(rent, "2027-01-31")
      pay(rent, "2027-02-28")

      delete "/api/transactions/#{Transaction.find_by!(date: "2027-02-28").id}"
      pay(rent, "2027-02-28")

      expect(response.parsed_body.dig("subscription", "next_charge_on")).to eq("2027-03-31")
    end

    it "leaves the next charge when an older charge goes" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-11-05")
      sign_in_as marta, password: "correct horse battery"
      pay(gym, "2026-11-05")
      pay(gym, "2026-12-05")

      delete "/api/transactions/#{Transaction.find_by!(date: "2026-11-05").id}"

      expect([ Transaction.count, gym.reload.next_charge_on.iso8601 ]).to eq([ 1, "2027-01-05" ])
    end

    it "leaves the next charge when the charge isn't the latest, though a later one on the same day made the next charge" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-12-05")
      sign_in_as marta, password: "correct horse battery"
      pay(gym, "2026-12-05")
      patch "/api/subscriptions/#{gym.id}", params: { seen_next_charge_on: "2027-01-05", next_charge_on: "2026-12-05" }, as: :json
      pay(gym, "2026-12-05")

      delete "/api/transactions/#{Transaction.minimum(:id)}"

      expect([ Transaction.count, gym.reload.next_charge_on.iso8601 ]).to eq([ 1, "2027-01-05" ])
    end

    it "leaves the next charge when an edit moved it since, even within the month, which re-anchors it" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-12-05")
      sign_in_as marta, password: "correct horse battery"
      pay(gym, "2026-12-05")
      patch "/api/subscriptions/#{gym.id}", params: { seen_next_charge_on: "2027-01-05", next_charge_on: "2027-01-20" }, as: :json

      delete "/api/transactions/#{Transaction.sole.id}"

      expect([ Transaction.count, gym.reload.next_charge_on.iso8601 ]).to eq([ 0, "2027-01-20" ])
    end

    it "leaves a next charge an edit moved to the month's end, though one step from the charge clamps near it" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-11-30")
      sign_in_as marta, password: "correct horse battery"
      pay(gym, "2026-11-30")
      patch "/api/subscriptions/#{gym.id}", params: { seen_next_charge_on: "2026-12-30", next_charge_on: "2026-12-31" }, as: :json

      delete "/api/transactions/#{Transaction.sole.id}"

      expect([ Transaction.count, gym.reload.next_charge_on.iso8601 ]).to eq([ 0, "2026-12-31" ])
    end

    it "leaves the next charge for a charge that doesn't say where its payment moved it, as one recorded before Undo" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2027-01-05")
      charge = create(:transaction, user: marta, subscription: gym, date: "2026-12-05")
      sign_in_as marta, password: "correct horse battery"

      delete "/api/transactions/#{charge.id}"

      expect([ Transaction.count, gym.reload.next_charge_on.iso8601 ]).to eq([ 0, "2027-01-05" ])
    end

    it "deletes the charge of a paused or cancelled subscription but leaves its next charge" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym, pool = create_list(:subscription, 2, user: marta, next_charge_on: "2026-12-05")
      sign_in_as marta, password: "correct horse battery"
      [ [ gym, "paused" ], [ pool, "cancelled" ] ].each do |subscription, status|
        pay(subscription, "2026-12-05")
        patch "/api/subscriptions/#{subscription.id}", params: { status:, seen_status: "active" }, as: :json
      end

      Transaction.find_each { delete "/api/transactions/#{it.id}" }

      expect([ Transaction.count, gym.reload.next_charge_on.iso8601, pool.reload.next_charge_on.iso8601 ]).to eq([ 0, "2027-01-05", "2027-01-05" ])
    end

    it "refuses an edit from a tab that saw the next charge before the payment went back" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-12-05")
      sign_in_as marta, password: "correct horse battery"
      pay(gym, "2026-12-05")
      delete "/api/transactions/#{Transaction.sole.id}"

      patch "/api/subscriptions/#{gym.id}", params: { seen_currency: "PLN", seen_next_charge_on: "2027-01-05", price: 1_200 }, as: :json

      expect([ response.status, response.parsed_body["type"], gym.reload.price ]).to eq([ 409, "subscription-changed", 1_000 ])
    end

    it "says on the list which charge's delete moves the next charge back: the latest of an active one only" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym, pool = create_list(:subscription, 2, user: marta, next_charge_on: "2026-11-05")
      sign_in_as marta, password: "correct horse battery"
      [ gym, pool ].each { |subscription| %w[ 2026-11-05 2026-12-05 ].each { pay(subscription, it) } }
      patch "/api/subscriptions/#{pool.id}", params: { status: "paused", seen_status: "active" }, as: :json

      get "/api/transactions?period=all"

      expect(response.parsed_body["data"].map { [ it.dig("subscription", "id"), it["date"], it.dig("subscription", "next_charge_goes_back_to") ] })
        .to contain_exactly([ gym.id, "2026-12-05", "2026-12-05" ], [ gym.id, "2026-11-05", nil ], [ pool.id, "2026-12-05", nil ], [ pool.id, "2026-11-05", nil ])
    end
  end

  # 12:00 UTC on 31 October is 13:00 that day in Warsaw and already 01:00 on 1 November in Auckland.
  describe "in the user's time zone" do
    it "takes their today while it is still yesterday in Warsaw, and refuses their tomorrow" do
      travel_to Time.utc(2026, 10, 31, 12)
      sign_in_as create(:user, password: "correct horse battery", time_zone: "Pacific/Auckland"), password: "correct horse battery"

      statuses = [ "2026-11-02", "2026-11-01" ].map do |date|
        post "/api/transactions", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: }, as: :json
        response.status
      end

      expect(statuses).to eq([ 422, 201 ])
    end

    it "lists their month by default while it is still last month in Warsaw" do
      aroha = create(:user, password: "correct horse battery", time_zone: "Pacific/Auckland")
      create(:transaction, user: aroha, date: "2026-10-31", description: "October")
      create(:transaction, user: aroha, date: "2026-11-01", description: "November")
      travel_to Time.utc(2026, 10, 31, 12)
      sign_in_as aroha, password: "correct horse battery"

      get "/api/transactions"

      expect(response.parsed_body).to include(
        "data" => contain_exactly(include("description" => "November")), "meta" => include("period" => "2026-11")
      )
    end
  end
end
