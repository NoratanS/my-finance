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
end
