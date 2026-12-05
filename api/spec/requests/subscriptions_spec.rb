# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Subscriptions", type: :request do
  path "/api/subscriptions" do
    get "Lists the signed-in user's subscriptions, active by next charge, then paused, then cancelled, with the two totals" do
      tags "Subscriptions"
      operationId "listSubscriptions"
      produces "application/json", "application/problem+json"

      response "200", "only my subscriptions, each with its tags, monthly equivalent and overdue" do
        schema "$ref" => "#/components/schemas/SubscriptionList"

        before do
          travel_to Time.utc(2026, 12, 5, 12)
          marta = create(:user, password: "correct horse battery")
          bills = create(:tag, id: 7, user: marta, name: "Bills", colour: "sky")
          create(:subscription, id: 31, user: marta, name: "OVH domain", price: 5_988, cadence: "yearly", next_charge_on: "2026-11-27",
                                notes: "renews automatically", tags: [ bills ])
          create(:subscription)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body).to eq(
            "data" => [ { "id" => 31, "name" => "OVH domain", "price" => 5_988, "cadence" => "yearly", "next_charge_on" => "2026-11-27",
                          "status" => "active", "notes" => "renews automatically", "tags" => [ { "id" => 7, "name" => "Bills", "colour" => "sky" } ],
                          "monthly_equivalent" => 499, "overdue" => true } ],
            "meta" => { "monthly_equivalent" => 499, "charged_this_month" => 0 }
          )
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"

        run_test!
      end
    end
  end

  describe "GET /api/subscriptions" do
    it "lists active by next charge, then paused, then cancelled, ties by id" do
      marta = create(:user, password: "correct horse battery")
      [ [ "Cancelled", "cancelled", "2026-10-01" ], [ "Paused", "paused", "2026-11-01" ], [ "Later", "active", "2026-12-20" ],
        [ "Sooner", "active", "2026-12-09" ], [ "Tie", "active", "2026-12-20" ] ].each { |name, status, next_charge_on| create(:subscription, user: marta, name:, status:, next_charge_on:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/subscriptions"

      expect(response.parsed_body["data"].pluck("name")).to eq(%w[ Sooner Later Tie Paused Cancelled ])
    end

    it "gives each subscription's tags A–Z the Polish way" do
      marta = create(:user, password: "correct horse battery")
      mleko, car, lazienka = %w[ Mleko Car Łazienka ].map { create(:tag, user: marta, name: it) }
      create(:subscription, user: marta, tags: [ mleko, lazienka, car ])
      create(:subscription, user: marta, tags: [ lazienka, car ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/subscriptions"

      expect(response.parsed_body["data"].map { it["tags"].pluck("name") }).to eq([ %w[ Car Łazienka Mleko ], %w[ Car Łazienka ] ])
    end

    it "counts a charge due yesterday as overdue just past midnight in Warsaw, but not one due today or a paused one" do
      travel_to Time.utc(2026, 12, 4, 23, 30)
      marta = create(:user, password: "correct horse battery", time_zone: "Europe/Warsaw")
      [ [ "due yesterday", "active", "2026-12-04" ], [ "due today", "active", "2026-12-05" ], [ "paused last month", "paused", "2026-11-04" ] ]
        .each { |name, status, next_charge_on| create(:subscription, user: marta, name:, status:, next_charge_on:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/subscriptions"

      expect(response.parsed_body["data"].to_h { [ it["name"], it["overdue"] ] })
        .to eq("due yesterday" => true, "due today" => false, "paused last month" => false)
    end

    it "doesn't count the same charge as overdue in UTC, where it is still the 4th" do
      travel_to Time.utc(2026, 12, 4, 23, 30)
      marta = create(:user, password: "correct horse battery", time_zone: "Etc/UTC")
      create(:subscription, user: marta, next_charge_on: "2026-12-04")
      sign_in_as marta, password: "correct horse battery"

      get "/api/subscriptions"

      expect(response.parsed_body["data"].pluck("overdue")).to eq([ false ])
    end

    it "charges this month the expenses from a subscription dated this month in the user's zone" do
      travel_to Time.utc(2026, 11, 30, 23, 30)
      marta = create(:user, password: "correct horse battery")
      spotify = create(:subscription, user: marta, status: "cancelled")
      [ [ 2_399, "expense", "2026-12-01", spotify ], [ 1_000, "expense", "2026-11-30", spotify ], [ 500, "income", "2026-12-01", spotify ],
        [ 700, "expense", "2026-12-01", nil ] ].each { |amount, kind, date, subscription| create(:transaction, user: marta, amount:, kind:, date:, subscription:) }
      create(:transaction, amount: 9_000, date: "2026-12-01", subscription: create(:subscription))
      sign_in_as marta, password: "correct horse battery"

      get "/api/subscriptions"

      expect(response.parsed_body["meta"]).to eq("monthly_equivalent" => 0, "charged_this_month" => 2_399)
    end

    it "runs as many queries for six subscriptions as for one" do
      marta = create(:user, password: "correct horse battery")
      bills = create(:tag, user: marta)
      create(:subscription, user: marta, tags: [ bills ])
      sign_in_as marta, password: "correct horse battery"

      few = count_queries { get "/api/subscriptions" }
      create_list(:subscription, 5, user: marta, tags: [ bills ])
      many = count_queries { get "/api/subscriptions" }

      expect(many).to eq(few)
    end

    it "drops a deleted tag from its subscriptions" do
      marta = create(:user, password: "correct horse battery")
      bills, health = %w[ Bills Health ].map { create(:tag, user: marta, name: it) }
      netflix = create(:subscription, user: marta, tags: [ bills, health ])
      sign_in_as marta, password: "correct horse battery"

      delete "/api/tags/#{bills.id}", as: :json

      expect(netflix.tags.reload).to eq([ health ])
    end
  end

  def count_queries(&)
    count = 0
    counter = ->(*, payload) { count += 1 unless payload[:name] == "SCHEMA" }
    ActiveSupport::Notifications.subscribed(counter, "sql.active_record", &)
    count
  end
end
