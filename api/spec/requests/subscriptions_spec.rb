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

    # rswag reads request bodies from `let`; each holds only the literal it sends.
    post "Adds a subscription to the signed-in user's list" do
      tags "Subscriptions"
      operationId "createSubscription"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :subscription, in: :body, schema: { "$ref" => "#/components/schemas/SubscriptionInput" }

      response "201", "added, with its tags A–Z and monthly equivalent" do
        schema "$ref" => "#/components/schemas/Subscription"
        let(:subscription) { { name: " Disney+ ", price: 3_799, cadence: "yearly", next_charge_on: "2026-12-08", notes: " family plan ", tag_ids: [ 7 ] } }

        before do
          travel_to Time.utc(2026, 12, 5, 12)
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 7, user: marta, name: "Bills", colour: "sky")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body.except("id")).to eq(
            "name" => "Disney+", "price" => 3_799, "cadence" => "yearly", "next_charge_on" => "2026-12-08", "status" => "active",
            "notes" => "family plan", "tags" => [ { "id" => 7, "name" => "Bills", "colour" => "sky" } ], "monthly_equivalent" => 317, "overdue" => false
          )
        end
      end

      response "422", "a rule is broken: name, price, cadence, next charge, notes or more than 5 tags" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription) { { name: "", price: 0, cadence: "daily", next_charge_on: "1999-12-31", notes: "x" * 201 } }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! do |response|
          expect(response).to have_attributes(
            media_type: "application/problem+json",
            parsed_body: include("status" => 422, "errors" => include("name", "price", "cadence", "next_charge_on", "notes"))
          )
        end
      end

      response "400", "a field is missing or the wrong type" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription) { { name: "Netflix", price: 12.5, cadence: "monthly", next_charge_on: "2026-12-08" } }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription) { { name: "Netflix", price: 6_000, cadence: "monthly", next_charge_on: "2026-12-08" } }

        run_test!
      end

      response "404", "a tag that is gone or another user's: type tag-not-found" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription) { { name: "Netflix", price: 6_000, cadence: "monthly", next_charge_on: "2026-12-08", tag_ids: [ 4242 ] } }

        before do
          create(:tag, id: 4242)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body["type"], Subscription.count ]).to eq([ "tag-not-found", 0 ])
        end
      end
    end
  end

  describe "POST /api/subscriptions" do
    def add(**fields)
      post "/api/subscriptions", params: { name: "Netflix", price: 6_000, cadence: "monthly", next_charge_on: Date.current.iso8601, **fields }, as: :json
    end

    def refused_fields
      [ response.status, response.parsed_body["errors"]&.keys ]
    end

    it "anchors the charge day on the next charge" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      add(next_charge_on: "2026-12-31")

      expect(Subscription.sole.charge_day).to eq(31)
    end

    it "refuses a blank name and one over 60 characters after trimming, and takes 60" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      outcomes = [ "   ", "x" * 61, " #{"x" * 60} " ].map do |name|
        add(name:)
        refused_fields
      end

      expect(outcomes).to eq([ [ 422, [ "name" ] ], [ 422, [ "name" ] ], [ 201, nil ] ])
    end

    it "refuses a price of zero and of 100 000 000 000, and takes 999 999 999,99" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      outcomes = [ 0, 100_000_000_000, 99_999_999_999 ].map do |price|
        add(price:)
        refused_fields
      end

      expect(outcomes).to eq([ [ 422, [ "price" ] ], [ 422, [ "price" ] ], [ 201, nil ] ])
    end

    it "refuses a cadence it doesn't offer" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      add(cadence: "daily")

      expect(refused_fields).to eq([ 422, [ "cadence" ] ])
    end

    it "refuses a next charge before 2000 or more than 2 years after today, and takes today, the past and the 2-year mark" do
      travel_to Time.utc(2026, 12, 5, 12)
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      outcomes = %w[ 1999-12-31 2028-12-06 2028-12-05 2026-12-05 2000-01-01 ].map do |next_charge_on|
        add(next_charge_on:)
        refused_fields
      end

      expect(outcomes).to eq([ [ 422, [ "next_charge_on" ] ], [ 422, [ "next_charge_on" ] ], [ 201, nil ], [ 201, nil ], [ 201, nil ] ])
    end

    it "refuses notes over 200 characters after trimming, and keeps no notes as empty" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      outcomes = [ "x" * 201, " #{"x" * 200} ", nil ].map do |notes|
        add(notes:)
        refused_fields
      end

      expect([ outcomes, Subscription.order(:id).pluck(:notes).map(&:size) ]).to eq([ [ [ 422, [ "notes" ] ], [ 201, nil ], [ 201, nil ] ], [ 200, 0 ] ])
    end

    it "refuses a NUL in the name or the notes as a field error" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      add(name: "Net\u0000flix", notes: "a\u0000b")

      expect(refused_fields).to eq([ 422, %w[ name notes ] ])
    end

    it "refuses a missing field, or one of the wrong type, before reading the rest" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
      body = { name: "Netflix", price: 6_000, cadence: "monthly", next_charge_on: "2026-12-08" }
      broken = body.keys.map { body.except(it) } + [
        body.merge(name: 5), body.merge(price: "60"), body.merge(price: 60.5), body.merge(cadence: 1), body.merge(next_charge_on: "08.12.2026"),
        body.merge(notes: 5), body.merge(tag_ids: [ "1" ]), body.merge(tag_ids: 1)
      ]

      statuses = broken.map { |params| post("/api/subscriptions", params:, as: :json) }

      expect([ statuses.uniq, Subscription.count ]).to eq([ [ 400 ], 0 ])
    end

    it "refuses six tags as a field error and adds nothing" do
      marta = create(:user, password: "correct horse battery")
      tags = create_list(:tag, 6, user: marta)
      sign_in_as marta, password: "correct horse battery"

      add(tag_ids: tags.map(&:id))

      expect([ refused_fields, Subscription.count ]).to eq([ [ 422, [ "tag_ids" ] ], 0 ])
    end

    it "answers another user's tag as tag-not-found and adds nothing" do
      marta = create(:user, password: "correct horse battery")
      mine = create(:tag, user: marta)
      theirs = create(:tag)
      sign_in_as marta, password: "correct horse battery"

      add(tag_ids: [ mine.id, theirs.id ])

      expect([ response.status, response.parsed_body["type"], Subscription.count ]).to eq([ 404, "tag-not-found", 0 ])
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
