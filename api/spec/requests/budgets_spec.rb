# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Budgets", type: :request do
  path "/api/budgets" do
    get "Lists the signed-in user's budgets for one timing, each with what its tag's expenses spent within its dates" do
      tags "Budgets"
      operationId "listBudgets"
      produces "application/json", "application/problem+json"
      parameter name: :timing, in: :query, required: false, schema: { "$ref" => "#/components/schemas/BudgetTiming" },
                description: "Against today in the user's time zone; active when absent"

      response "200", "only my active budgets, most spent first, with the counts per timing" do
        schema "$ref" => "#/components/schemas/BudgetList"

        before do
          travel_to Time.utc(2026, 10, 20, 12)
          marta = create(:user, password: "correct horse battery")
          groceries = create(:tag, id: 7, user: marta, name: "Groceries", colour: "mint")
          create(:budget, id: 41, user: marta, tag: groceries, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 120_000)
          create(:transaction, user: marta, amount: 118_430, date: "2026-10-05", tags: [ groceries ])
          create(:budget, user: marta, starts_on: "2026-09-01", ends_on: "2026-09-30")
          create(:budget, starts_on: "2026-10-01", ends_on: "2026-10-31")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body).to eq(
            "data" => [ { "id" => 41, "tag" => { "id" => 7, "name" => "Groceries", "colour" => "mint" },
                          "starts_on" => "2026-10-01", "ends_on" => "2026-10-31", "amount" => 120_000, "spent" => 118_430 } ],
            "meta" => { "timing" => "active", "counts" => { "active" => 1, "past" => 1, "upcoming" => 0 } }
          )
        end
      end

      response "400", "the timing isn't active, past or upcoming" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:timing) { "current" }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"

        run_test!
      end
    end

    post "Sets a spending limit for one of the signed-in user's tags over a start and an end date, both included" do
      tags "Budgets"
      operationId "createBudget"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :budget, in: :body, schema: { "$ref" => "#/components/schemas/BudgetInput" }

      response "201", "created, with what its tag's expenses already spent within its dates" do
        schema "$ref" => "#/components/schemas/Budget"
        let(:budget) { { seen_currency: "PLN", tag_id: 7, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 120_000 } }

        before do
          travel_to Time.utc(2026, 10, 20, 12)
          marta = create(:user, password: "correct horse battery")
          groceries = create(:tag, id: 7, user: marta, name: "Groceries", colour: "mint")
          create(:transaction, user: marta, amount: 18_430, date: "2026-10-05", tags: [ groceries ])
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body).to include(
            "tag" => { "id" => 7, "name" => "Groceries", "colour" => "mint" },
            "starts_on" => "2026-10-01", "ends_on" => "2026-10-31", "amount" => 120_000, "spent" => 18_430
          )
        end
      end

      response "409", "currency-changed or ledger-changed; nothing is saved" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:budget) { { seen_currency: "USD", amount: 1500, tag_id: 7, starts_on: "2026-01-01", ends_on: "2026-01-31" } }

        before do
          user = create(:user)
          create(:tag, user:, id: 7)
          sign_in_as user, password: "correct horse battery"
        end

        run_test! { |response| expect(response.parsed_body).to include("type" => "currency-changed", "currency" => "PLN") }
      end

      response "422", "a rule is broken: the limit, a date, or the tag already has a budget for these dates" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:budget) { { seen_currency: "PLN", tag_id: 7, starts_on: "1999-12-31", ends_on: "1999-12-01", amount: 0 } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 7, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response).to have_attributes(
            media_type: "application/problem+json",
            parsed_body: include("status" => 422, "errors" => include("amount", "starts_on", "ends_on"))
          )
        end
      end

      response "400", "a field is missing or the wrong type: the limit a whole number of minor units, the dates YYYY-MM-DD" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:budget) { { seen_currency: "PLN", tag_id: 7, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: "1200" } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 7, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test!
      end

      response "404", "a tag that is gone or another user's: type tag-not-found" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:budget) { { seen_currency: "PLN", tag_id: 4242, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 120_000 } }

        before do
          create(:tag, id: 4242)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body["type"], Budget.count ]).to eq([ "tag-not-found", 0 ])
        end
      end
    end
  end

  path "/api/budgets/{id}" do
    parameter name: :id, in: :path, schema: { type: :integer }

    patch "Changes one of the signed-in user's budgets; only the fields sent change, under the same rules as creating one" do
      tags "Budgets"
      operationId "updateBudget"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :budget, in: :body, schema: { "$ref" => "#/components/schemas/BudgetUpdate" }

      response "200", "changed, with what its tag's expenses spent within its dates" do
        schema "$ref" => "#/components/schemas/Budget"
        let(:id) { 41 }
        let(:budget) { { seen_currency: "PLN", tag_id: 8, starts_on: "2026-11-01", ends_on: "2026-11-30", amount: 50_000 } }

        before do
          marta = create(:user, password: "correct horse battery")
          groceries = create(:tag, id: 7, user: marta)
          car = create(:tag, id: 8, user: marta, name: "Car", colour: "peach")
          create(:budget, id: 41, user: marta, tag: groceries, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 120_000)
          create(:transaction, user: marta, amount: 4_000, date: "2026-11-30", tags: [ car ])
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body).to eq(
            "id" => 41, "tag" => { "id" => 8, "name" => "Car", "colour" => "peach" },
            "starts_on" => "2026-11-01", "ends_on" => "2026-11-30", "amount" => 50_000, "spent" => 4_000
          )
        end
      end

      response "409", "currency-changed or ledger-changed; nothing is saved" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 41 }
        let(:budget) { { seen_currency: "USD", amount: 1500 } }

        before do
          user = create(:user)
          tag = create(:tag, user:, id: 7)
          create(:budget, user:, id: 41, tag:)
          sign_in_as user, password: "correct horse battery"
        end

        run_test! { |response| expect(response.parsed_body).to include("type" => "currency-changed", "currency" => "PLN") }
      end

      response "422", "the tag already has a budget for exactly these dates" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 41 }
        let(:budget) { { starts_on: "2026-11-01", ends_on: "2026-11-30" } }

        before do
          marta = create(:user, password: "correct horse battery")
          groceries = create(:tag, user: marta, name: "Groceries")
          create(:budget, id: 41, user: marta, tag: groceries, starts_on: "2026-10-01", ends_on: "2026-10-31")
          create(:budget, user: marta, tag: groceries, starts_on: "2026-11-01", ends_on: "2026-11-30")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body["errors"], Budget.find(41).starts_on.iso8601 ])
            .to eq([ { "tag_id" => [ "Groceries already has a budget for exactly these dates." ] }, "2026-10-01" ])
        end
      end

      response "400", "nothing sent, or a field of the wrong type" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 41 }
        let(:budget) { {} }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:budget, id: 41, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test!
      end

      response "404", "the budget is another user's" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 41 }
        let(:budget) { { seen_currency: "PLN", amount: 1 } }

        before do
          create(:budget, id: 41, amount: 120_000)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do
          expect(Budget.find(41).amount).to eq(120_000)
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 41 }
        let(:budget) { { seen_currency: "PLN", amount: 1 } }

        run_test!
      end
    end

    delete "Deletes one of the signed-in user's budgets; its transactions stay" do
      tags "Budgets"
      operationId "deleteBudget"
      produces "application/problem+json"

      response "204", "deleted, gone from the list, its transactions kept" do
        let(:id) { 41 }

        before do
          travel_to Time.utc(2026, 10, 20, 12)
          marta = create(:user, password: "correct horse battery")
          groceries = create(:tag, user: marta)
          create(:budget, id: 41, user: marta, tag: groceries, starts_on: "2026-10-01", ends_on: "2026-10-31")
          create(:transaction, id: 501, user: marta, date: "2026-10-05", tags: [ groceries ])
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do
          get "/api/budgets"
          expect([ response.parsed_body, Transaction.exists?(501) ])
            .to eq([ { "data" => [], "meta" => { "timing" => "active", "counts" => { "active" => 0, "past" => 0, "upcoming" => 0 } } }, true ])
        end
      end

      response "404", "another user's budget" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 41 }

        before do
          create(:budget, id: 41)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do
          expect(Budget.exists?(41)).to be(true)
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 41 }

        run_test!
      end
    end
  end

  describe "GET /api/budgets" do
    it "counts only expenses carrying the tag, both end dates included" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      groceries, car = create_list(:tag, 2, user: marta)
      create(:budget, user: marta, tag: groceries, starts_on: "2026-10-01", ends_on: "2026-10-31")
      [ [ 100, "expense", "2026-10-01", [ groceries ] ], [ 200, "expense", "2026-10-20", [ groceries ] ], [ 400, "income", "2026-10-10", [ groceries ] ],
        [ 800, "expense", "2026-09-30", [ groceries ] ], [ 1_600, "expense", "2026-10-10", [ car ] ], [ 3_200, "expense", "2026-10-10", [] ] ].each { |amount, kind, date, tags| create(:transaction, user: marta, amount:, kind:, date:, tags:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/budgets"

      expect(response.parsed_body["data"].pluck("spent")).to eq([ 300 ])
    end

    it "counts the last day and not the day after" do
      travel_to Time.utc(2026, 11, 20, 12)
      marta = create(:user, password: "correct horse battery")
      groceries = create(:tag, user: marta)
      create(:budget, user: marta, tag: groceries, starts_on: "2026-10-01", ends_on: "2026-10-31")
      [ [ 100, "2026-10-31" ], [ 200, "2026-11-01" ] ].each { |amount, date| create(:transaction, user: marta, amount:, date:, tags: [ groceries ]) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/budgets", params: { timing: "past" }

      expect(response.parsed_body["data"].pluck("spent")).to eq([ 100 ])
    end

    it "counts one expense with two budgeted tags in both, and a budget with nothing at zero" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      groceries, party, car = %w[ Groceries Party Car ].map { create(:tag, user: marta, name: it) }
      [ groceries, party, car ].each { create(:budget, user: marta, tag: it, starts_on: "2026-10-01", ends_on: "2026-10-31") }
      create(:transaction, user: marta, amount: 5_000, date: "2026-10-03", tags: [ groceries, party ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/budgets"

      expect(response.parsed_body["data"].map { [ it.dig("tag", "name"), it["spent"] ] })
        .to eq([ [ "Groceries", 5_000 ], [ "Party", 5_000 ], [ "Car", 0 ] ])
    end

    it "decides today in Warsaw, where it is already the next day at 23:30 UTC" do
      travel_to Time.utc(2026, 10, 31, 23, 30)
      marta = create(:user, password: "correct horse battery")
      [ [ "October", "2026-10-01", "2026-10-31" ], [ "November", "2026-11-01", "2026-11-30" ], [ "December", "2026-12-01", "2026-12-31" ] ]
        .each { |name, starts_on, ends_on| create(:budget, user: marta, tag: create(:tag, user: marta, name:), starts_on:, ends_on:) }
      sign_in_as marta, password: "correct horse battery"

      names = BudgetList::TIMINGS.index_with do |timing|
        get "/api/budgets", params: { timing: }
        response.parsed_body["data"].map { it.dig("tag", "name") }
      end

      expect(names).to eq("active" => [ "November" ], "past" => [ "October" ], "upcoming" => [ "December" ])
    end

    it "sorts active budgets by most spent, then tag A–Z the Polish way" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      [ [ "Mleko", 0 ], [ "Łazienka", 0 ], [ "Car", 41_260 ], [ "Groceries", 118_430 ], [ "Apteka", 0 ] ].each do |name, spent|
        tag = create(:tag, user: marta, name:)
        create(:budget, user: marta, tag:, starts_on: "2026-10-01", ends_on: "2026-10-31")
        create(:transaction, user: marta, amount: spent, date: "2026-10-02", tags: [ tag ]) if spent.positive?
      end
      sign_in_as marta, password: "correct horse battery"

      get "/api/budgets"

      expect(response.parsed_body["data"].map { it.dig("tag", "name") }).to eq(%w[ Groceries Car Apteka Łazienka Mleko ])
    end

    it "sorts past budgets by latest end, then most spent" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      [ [ "September", "2026-09-30", 0 ], [ "October small", "2026-10-31", 100 ], [ "October big", "2026-10-31", 900 ] ].each do |name, ends_on, spent|
        tag = create(:tag, user: marta, name:)
        create(:budget, user: marta, tag:, starts_on: "2026-09-01", ends_on:)
        create(:transaction, user: marta, amount: spent, date: "2026-09-15", tags: [ tag ]) if spent.positive?
      end
      sign_in_as marta, password: "correct horse battery"

      get "/api/budgets", params: { timing: "past" }

      expect(response.parsed_body["data"].map { it.dig("tag", "name") }).to eq([ "October big", "October small", "September" ])
    end

    it "sorts upcoming budgets by soonest start, then tag A–Z" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      [ [ "Trip", "2027-02-01" ], [ "Gifts", "2027-01-01" ], [ "Books", "2027-01-01" ] ]
        .each { |name, starts_on| create(:budget, user: marta, tag: create(:tag, user: marta, name:), starts_on:, ends_on: "2027-03-31") }
      sign_in_as marta, password: "correct horse battery"

      get "/api/budgets", params: { timing: "upcoming" }

      expect(response.parsed_body).to include(
        "data" => [ include("tag" => include("name" => "Books")), include("tag" => include("name" => "Gifts")), include("tag" => include("name" => "Trip")) ],
        "meta" => { "timing" => "upcoming", "counts" => { "active" => 0, "past" => 0, "upcoming" => 3 } }
      )
    end

    it "loses a tag's budgets when the tag is deleted" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      groceries, car = create_list(:tag, 2, user: marta)
      [ groceries, car ].each { create(:budget, user: marta, tag: it, starts_on: "2026-10-01", ends_on: "2026-10-31") }
      sign_in_as marta, password: "correct horse battery"

      delete "/api/tags/#{groceries.id}", as: :json
      get "/api/budgets"

      expect(response.parsed_body["data"].map { it.dig("tag", "id") }).to eq([ car.id ])
    end

    it "refuses a timing sent as a list" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      get "/api/budgets", params: { timing: [ "past" ] }

      expect(response).to have_attributes(status: 400, media_type: "application/problem+json")
    end
  end

  describe "POST /api/budgets" do
    # A valid October budget on the tag, with the fields given replacing its own.
    def create_budget(tag, **fields)
      post "/api/budgets", params: { seen_currency: "PLN", tag_id: tag.id, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 120_000, **fields }, as: :json
    end

    it "refuses a limit of zero or below and above 999 999 999,99, and accepts the largest" do
      marta = create(:user, password: "correct horse battery")
      groceries = create(:tag, user: marta)
      sign_in_as marta, password: "correct horse battery"

      answers = [ 0, -100, 100_000_000_000, 99_999_999_999 ].map do |amount|
        create_budget(groceries, amount:)
        [ response.status, response.parsed_body.dig("errors", "amount") ]
      end

      expect(answers).to eq([ [ 422, [ "must be greater than 0" ] ], [ 422, [ "must be greater than 0" ] ],
                              [ 422, [ "must be less than or equal to 99999999999" ] ], [ 201, nil ] ])
    end

    it "refuses an end before the start, and accepts a one-day budget" do
      marta = create(:user, password: "correct horse battery")
      groceries = create(:tag, user: marta)
      sign_in_as marta, password: "correct horse battery"

      create_budget(groceries, starts_on: "2026-10-02", ends_on: "2026-10-01")
      refused = [ response.status, response.parsed_body["errors"] ]
      create_budget(groceries, starts_on: "2026-10-02", ends_on: "2026-10-02")

      expect([ refused, response.status ]).to eq([ [ 422, { "ends_on" => [ "can’t be before the start" ] } ], 201 ])
    end

    it "refuses a start before 2000, and accepts 1 Jan 2000" do
      marta = create(:user, password: "correct horse battery")
      groceries = create(:tag, user: marta)
      sign_in_as marta, password: "correct horse battery"

      create_budget(groceries, starts_on: "1999-12-31", ends_on: "2000-01-31")
      refused = [ response.status, response.parsed_body["errors"] ]
      create_budget(groceries, starts_on: "2000-01-01", ends_on: "2000-01-31")

      expect([ refused, response.status ]).to eq([ [ 422, { "starts_on" => [ "can’t be before 2000" ] } ], 201 ])
    end

    it "refuses a date that isn't on the calendar as a field error" do
      marta = create(:user, password: "correct horse battery")
      groceries = create(:tag, user: marta)
      sign_in_as marta, password: "correct horse battery"

      create_budget(groceries, starts_on: "2026-02-30", ends_on: "2026-13-01")

      expect([ response.status, response.parsed_body["errors"] ])
        .to eq([ 422, { "starts_on" => [ "can't be blank" ], "ends_on" => [ "can't be blank" ] } ])
    end

    it "refuses a second budget on the same tag with the same dates, naming the tag" do
      marta = create(:user, password: "correct horse battery")
      groceries = create(:tag, user: marta, name: "Groceries")
      create(:budget, user: marta, tag: groceries, starts_on: "2026-10-01", ends_on: "2026-10-31")
      sign_in_as marta, password: "correct horse battery"

      create_budget(groceries, amount: 5_000)

      expect([ response.status, response.parsed_body["errors"], marta.budgets.count ])
        .to eq([ 422, { "tag_id" => [ "Groceries already has a budget for exactly these dates." ] }, 1 ])
    end

    it "accepts budgets on one tag that overlap, and another tag on identical dates" do
      marta = create(:user, password: "correct horse battery")
      groceries, car = create_list(:tag, 2, user: marta)
      sign_in_as marta, password: "correct horse battery"

      statuses = [ [ groceries, "2026-10-01", "2026-10-31" ], [ groceries, "2026-10-15", "2026-11-15" ], [ car, "2026-10-01", "2026-10-31" ] ]
        .map do |tag, starts_on, ends_on|
          create_budget(tag, starts_on:, ends_on:)
          response.status
        end

      expect([ statuses, marta.budgets.count ]).to eq([ [ 201, 201, 201 ], 3 ])
    end

    it "refuses fields of the wrong type or missing" do
      marta = create(:user, password: "correct horse battery")
      groceries = create(:tag, user: marta)
      sign_in_as marta, password: "correct horse battery"

      statuses = [ { amount: "1200" }, { amount: 12.5 }, { amount: nil }, { starts_on: "10/01/2026" }, { ends_on: 20_261_031 },
                   { tag_id: "#{groceries.id}" }, { tag_id: nil } ].map do |fields|
        create_budget(groceries, **fields)
        response.status
      end

      expect([ statuses, marta.budgets.count ]).to eq([ [ 400 ] * 7, 0 ])
    end

    it "answers another user's tag as tag-not-found" do
      marta = create(:user, password: "correct horse battery")
      theirs = create(:tag)
      sign_in_as marta, password: "correct horse battery"

      create_budget(theirs)

      expect([ response.status, response.media_type, response.parsed_body["type"], Budget.count ])
        .to eq([ 404, "application/problem+json", "tag-not-found", 0 ])
    end
  end

  describe "PATCH /api/budgets/:id" do
    it "changes only the limit when only the limit is sent" do
      marta = create(:user, password: "correct horse battery")
      groceries = create(:tag, user: marta)
      budget = create(:budget, user: marta, tag: groceries, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 120_000)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/budgets/#{budget.id}", params: { seen_currency: "PLN", amount: 100_000 }, as: :json

      expect([ response.status, response.parsed_body ])
        .to match([ 200, include("tag" => include("id" => groceries.id), "starts_on" => "2026-10-01", "ends_on" => "2026-10-31", "amount" => 100_000) ])
    end

    it "refuses an end before the start it keeps" do
      marta = create(:user, password: "correct horse battery")
      budget = create(:budget, user: marta, starts_on: "2026-10-01", ends_on: "2026-10-31")
      sign_in_as marta, password: "correct horse battery"

      patch "/api/budgets/#{budget.id}", params: { ends_on: "2026-09-30" }, as: :json

      expect([ response.status, response.parsed_body["errors"] ]).to eq([ 422, { "ends_on" => [ "can’t be before the start" ] } ])
    end

    it "refuses fields of the wrong type" do
      marta = create(:user, password: "correct horse battery")
      budget = create(:budget, user: marta, amount: 120_000)
      sign_in_as marta, password: "correct horse battery"

      statuses = [ { amount: "1200" }, { amount: nil }, { starts_on: "10/01/2026" }, { tag_id: nil } ].map do |fields|
        patch "/api/budgets/#{budget.id}", params: fields, as: :json
        response.status
      end

      expect([ statuses, budget.reload.amount ]).to eq([ [ 400 ] * 4, 120_000 ])
    end

    it "answers another user's tag as tag-not-found and keeps the budget's own" do
      marta = create(:user, password: "correct horse battery")
      groceries = create(:tag, user: marta)
      budget = create(:budget, user: marta, tag: groceries)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/budgets/#{budget.id}", params: { tag_id: create(:tag).id }, as: :json

      expect([ response.status, response.parsed_body["type"], budget.reload.tag_id ]).to eq([ 404, "tag-not-found", groceries.id ])
    end
  end
end
