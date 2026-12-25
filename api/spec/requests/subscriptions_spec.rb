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
                          "monthly_equivalent" => 499, "overdue" => true, "restores_to" => nil } ],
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
        let(:subscription) { { seen_currency: "PLN", name: " Disney+ ", price: 3_799, cadence: "yearly", next_charge_on: "2026-12-08", notes: " family plan ", tag_ids: [ 7 ] } }

        before do
          travel_to Time.utc(2026, 12, 5, 12)
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 7, user: marta, name: "Bills", colour: "sky")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body.except("id")).to eq(
            "name" => "Disney+", "price" => 3_799, "cadence" => "yearly", "next_charge_on" => "2026-12-08", "status" => "active",
            "notes" => "family plan", "tags" => [ { "id" => 7, "name" => "Bills", "colour" => "sky" } ], "monthly_equivalent" => 317, "overdue" => false,
            "restores_to" => nil
          )
        end
      end

      response "409", "currency-changed or ledger-changed; nothing is saved" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription) { { seen_currency: "USD", price: 1500, name: "Gym", cadence: "monthly", next_charge_on: "2026-01-01" } }

        before do
          user = create(:user)
          sign_in_as user, password: "correct horse battery"
        end

        run_test! { |response| expect(response.parsed_body).to include("type" => "currency-changed", "currency" => "PLN") }
      end

      response "422", "a rule is broken: name, price, cadence, next charge, notes or more than 5 tags" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription) { { seen_currency: "PLN", name: "", price: 0, cadence: "daily", next_charge_on: "1999-12-31", notes: "x" * 201 } }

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
        let(:subscription) { { seen_currency: "PLN", name: "Netflix", price: 12.5, cadence: "monthly", next_charge_on: "2026-12-08" } }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription) { { seen_currency: "PLN", name: "Netflix", price: 6_000, cadence: "monthly", next_charge_on: "2026-12-08" } }

        run_test!
      end

      response "404", "a tag that is gone or another user's: type tag-not-found" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription) { { seen_currency: "PLN", name: "Netflix", price: 6_000, cadence: "monthly", next_charge_on: "2026-12-08", tag_ids: [ 4242 ] } }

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

  path "/api/subscriptions/{id}" do
    parameter name: :id, in: :path, type: :integer

    # rswag reads the path and body from `let`; each holds only the literal it sends.
    patch "Changes one of the signed-in user's subscriptions; only the fields sent change, under the same rules as adding one" do
      tags "Subscriptions"
      operationId "updateSubscription"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :subscription, in: :body, schema: { "$ref" => "#/components/schemas/SubscriptionUpdate" }

      response "200", "saved, with its tags A–Z and monthly equivalent" do
        schema "$ref" => "#/components/schemas/Subscription"
        let(:id) { 31 }
        let(:subscription) { { seen_currency: "PLN", price: 6_700, notes: " family plan " } }

        before do
          travel_to Time.utc(2026, 12, 5, 12)
          marta = create(:user, password: "correct horse battery")
          bills = create(:tag, id: 7, user: marta, name: "Bills", colour: "sky")
          create(:subscription, id: 31, user: marta, name: "Netflix", price: 6_000, cadence: "monthly", next_charge_on: "2026-12-12", tags: [ bills ])
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body).to eq(
            "id" => 31, "name" => "Netflix", "price" => 6_700, "cadence" => "monthly", "next_charge_on" => "2026-12-12", "status" => "active",
            "notes" => "family plan", "tags" => [ { "id" => 7, "name" => "Bills", "colour" => "sky" } ], "monthly_equivalent" => 6_700, "overdue" => false,
            "restores_to" => nil
          )
        end
      end

      response "422", "a rule is broken: name, price, cadence, next charge, notes or more than 5 tags" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }
        let(:subscription) { { seen_currency: "PLN", seen_next_charge_on: "2026-12-12", name: "", price: 0, cadence: "daily", next_charge_on: "1999-12-31", notes: "x" * 201 } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:subscription, id: 31, user: marta, next_charge_on: "2026-12-12")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response).to have_attributes(
            media_type: "application/problem+json",
            parsed_body: include("status" => 422, "errors" => include("name", "price", "cadence", "next_charge_on", "notes"))
          )
        end
      end

      response "400", "no field sent, wrong type, or missing observed date or status" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }
        let(:subscription) { { seen_currency: "PLN", price: 12.5 } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:subscription, id: 31, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test!
      end

      response "409", "subscription-changed or currency-changed; nothing is saved" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }
        let(:subscription) { { seen_currency: "PLN", seen_next_charge_on: "2026-12-12", price: 6_700, next_charge_on: "2026-12-12" } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:subscription, id: 31, user: marta, price: 6_000, next_charge_on: "2027-01-12")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body["type"], Subscription.find(31).price ]).to eq([ "subscription-changed", 6_000 ])
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }
        let(:subscription) { { seen_currency: "PLN", price: 6_700 } }

        run_test!
      end

      response "404", "missing or another user's subscription, or a tag that is gone or another user's (type tag-not-found)" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }
        let(:subscription) { { seen_currency: "PLN", price: 6_700 } }

        before do
          create(:subscription, id: 31, price: 6_000)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do
          expect(Subscription.find(31).price).to eq(6_000)
        end
      end
    end

    delete "Deletes one of the signed-in user's subscriptions; its recorded charges stay as transactions" do
      tags "Subscriptions"
      operationId "deleteSubscription"
      produces "application/problem+json"

      response "204", "deleted" do
        let(:id) { 31 }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:subscription, id: 31, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do
          expect(Subscription.exists?(31)).to be(false)
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }

        run_test!
      end

      response "404", "missing or another user's" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }

        before do
          create(:subscription, id: 31)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do
          expect(Subscription.exists?(31)).to be(true)
        end
      end
    end
  end

  describe "POST /api/subscriptions" do
    def add(**fields)
      post "/api/subscriptions", params: { seen_currency: "PLN", name: "Netflix", price: 6_000, cadence: "monthly", next_charge_on: Date.current.iso8601, **fields }, as: :json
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
      body = { seen_currency: "PLN", name: "Netflix", price: 6_000, cadence: "monthly", next_charge_on: "2026-12-08" }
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

  describe "PATCH /api/subscriptions/:id" do
    def edit(subscription, **fields)
      fields[:seen_currency] = "PLN" if fields.key?(:price)
      patch "/api/subscriptions/#{subscription.id}", params: fields, as: :json
    end

    def pay(subscription)
      post "/api/subscriptions/#{subscription.id}/payments", params: { seen_currency: "PLN", charge_on: subscription.reload.next_charge_on.iso8601, seen_price: subscription.price }, as: :json
      response.parsed_body.dig("subscription", "next_charge_on")
    end

    it "changes only the fields sent, and leaves the tags when tag_ids isn't sent" do
      marta = create(:user, password: "correct horse battery")
      bills = create(:tag, user: marta)
      netflix = create(:subscription, user: marta, name: "Netflix", price: 6_000, cadence: "monthly", next_charge_on: Date.current, notes: "4K", tags: [ bills ])
      sign_in_as marta, password: "correct horse battery"

      edit(netflix, name: "Netflix Premium")

      expect([ netflix.reload.slice(:name, :price, :cadence, :next_charge_on, :notes), netflix.tags ])
        .to eq([ { "name" => "Netflix Premium", "price" => 6_000, "cadence" => "monthly", "next_charge_on" => Date.current, "notes" => "4K" }, [ bills ] ])
    end

    it "replaces the tags when tag_ids is sent, and clears them when it is null" do
      marta = create(:user, password: "correct horse battery")
      bills, health = create_list(:tag, 2, user: marta)
      netflix, gym = create_list(:subscription, 2, user: marta, tags: [ bills ])
      sign_in_as marta, password: "correct horse battery"

      edit(netflix, tag_ids: [ health.id ])
      edit(gym, tag_ids: nil)

      expect([ netflix.tags.reload, gym.tags.reload ]).to eq([ [ health ], [] ])
    end

    it "refuses each field as adding one does" do
      marta = create(:user, password: "correct horse battery")
      tags = create_list(:tag, 6, user: marta)
      netflix = create(:subscription, user: marta)
      sign_in_as marta, password: "correct horse battery"
      broken = [ { name: " " }, { name: "x" * 61 }, { price: 0 }, { cadence: "daily" }, { next_charge_on: "1999-12-31" },
                 { next_charge_on: (Date.current + 2.years + 1.day).iso8601 }, { notes: "x" * 201 }, { name: "Net\u0000flix" }, { tag_ids: tags.map(&:id) } ]

      refused = broken.map { edit(netflix, seen_next_charge_on: netflix.next_charge_on.iso8601, **it).then { [ response.status, response.parsed_body["errors"].keys ] } }

      expect(refused).to eq(broken.map { [ 422, [ it.keys.sole.to_s ] ] })
    end

    it "refuses an empty body, or a field of the wrong type, as a 400 and changes nothing" do
      marta = create(:user, password: "correct horse battery")
      netflix = create(:subscription, user: marta, name: "Netflix")
      sign_in_as marta, password: "correct horse battery"
      broken = [ {}, { status: 5 }, { name: 5 }, { name: nil }, { price: "60" }, { cadence: 1 }, { next_charge_on: "08.12.2026", seen_next_charge_on: netflix.next_charge_on.iso8601 }, { notes: 5 }, { tag_ids: [ "1" ] } ]

      statuses = broken.map { patch("/api/subscriptions/#{netflix.id}", params: it, as: :json) }

      expect([ statuses.uniq, netflix.reload.name ]).to eq([ [ 400 ], "Netflix" ])
    end

    it "re-anchors on a new next charge of the 31st, so the payments after land on 28 Feb, then 31 Mar" do
      travel_to Time.utc(2026, 1, 31, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-01-15")
      sign_in_as marta, password: "correct horse battery"

      edit(gym, seen_next_charge_on: "2026-01-15", next_charge_on: "2026-01-31")
      february = pay(gym)
      travel_to Time.utc(2026, 2, 28, 12)
      march = pay(gym)

      expect([ february, march ]).to eq(%w[ 2026-02-28 2026-03-31 ])
    end

    it "keeps the anchor when the form sends the same next charge back with a new price, so the next payment lands on 31 Mar" do
      travel_to Time.utc(2026, 2, 28, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, price: 1_000, cadence: "monthly", next_charge_on: "2026-02-28", charge_day: 31)
      sign_in_as marta, password: "correct horse battery"

      edit(gym, seen_next_charge_on: "2026-02-28", name: gym.name, price: 1_200, cadence: "monthly", next_charge_on: "2026-02-28", notes: "", tag_ids: [])

      expect(pay(gym)).to eq("2026-03-31")
    end

    it "refuses to overwrite a paid date without the next charge the tab saw" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-12-05")
      sign_in_as marta, password: "correct horse battery"
      pay(gym)

      edit(gym, next_charge_on: "2026-12-05")

      expect([ response.status, gym.reload.next_charge_on.iso8601 ]).to eq([ 400, "2027-01-05" ])
    end

    it "refuses an edit opened before a payment as subscription-changed, so the paid charge can't be paid twice" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, price: 1_000, next_charge_on: "2026-12-05")
      sign_in_as marta, password: "correct horse battery"
      pay(gym)

      edit(gym, seen_next_charge_on: "2026-12-05", price: 1_200, next_charge_on: "2026-12-05")
      refused = [ response.status, response.parsed_body["type"] ]
      post "/api/subscriptions/#{gym.id}/payments", params: { seen_currency: "PLN", charge_on: "2026-12-05", seen_price: gym.price }, as: :json

      expect([ refused, gym.reload.slice(:price, :next_charge_on), Transaction.count ])
        .to eq([ [ 409, "subscription-changed" ], { "price" => 1_000, "next_charge_on" => Date.new(2027, 1, 5) }, 1 ])
    end

    it "saves an edit whose seen next charge is still the stored one" do
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, price: 1_000, next_charge_on: "2026-12-28")
      sign_in_as marta, password: "correct horse battery"

      edit(gym, seen_next_charge_on: "2026-12-28", price: 1_200)

      expect([ response.status, gym.reload.price ]).to eq([ 200, 1_200 ])
    end

    it "keeps the anchor and the next charge when only the cadence changes" do
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, cadence: "monthly", next_charge_on: "2026-12-28", charge_day: 31)
      sign_in_as marta, password: "correct horse battery"

      edit(gym, cadence: "quarterly")

      expect(gym.reload.slice(:cadence, :next_charge_on, :charge_day)).to eq("cadence" => "quarterly", "next_charge_on" => Date.new(2026, 12, 28), "charge_day" => 31)
    end

    it "leaves the amounts of charges already recorded when the price changes" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      netflix = create(:subscription, user: marta, price: 6_000, next_charge_on: "2026-12-05")
      sign_in_as marta, password: "correct horse battery"
      pay(netflix)

      edit(netflix, price: 6_700)

      expect([ response.parsed_body["price"], Transaction.sole.amount ]).to eq([ 6_700, 6_000 ])
    end
  end

  describe "PATCH /api/subscriptions/:id with a status" do
    def edit(subscription, **fields)
      fields[:seen_currency] = "PLN" if fields.key?(:price)
      patch "/api/subscriptions/#{subscription.id}", params: fields, as: :json
    end

    it "pauses one, which leaves the monthly equivalent and is no longer overdue" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      netflix = create(:subscription, user: marta, price: 6_000, next_charge_on: "2026-12-12")
      create(:subscription, user: marta, price: 2_000, next_charge_on: "2026-12-20")
      sign_in_as marta, password: "correct horse battery"

      edit(netflix, status: "paused", seen_status: "active")
      paused = response.parsed_body.slice("status", "overdue", "next_charge_on")
      get "/api/subscriptions"

      expect([ paused, response.parsed_body["meta"]["monthly_equivalent"] ])
        .to eq([ { "status" => "paused", "overdue" => false, "next_charge_on" => "2026-12-12" }, 2_000 ])
    end

    it "resumes a monthly one paused since its charge on 31 Aug, on 15 Oct, at 31 Oct, recording nothing and keeping the 31st" do
      travel_to Time.utc(2026, 10, 15, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, status: "paused", cadence: "monthly", next_charge_on: "2026-08-31")
      sign_in_as marta, password: "correct horse battery"

      edit(gym, status: "active", seen_status: "paused", seen_next_charge_on: "2026-08-31")

      expect([ response.parsed_body.slice("status", "next_charge_on", "overdue"), Transaction.count, gym.reload.charge_day ])
        .to eq([ { "status" => "active", "next_charge_on" => "2026-10-31", "overdue" => false }, 0, 31 ])
    end

    it "restores a yearly 29 Feb 2028 one on 1 Mar 2029 at 28 Feb 2030, keeping 29 Feb for the leap year after" do
      travel_to Time.utc(2028, 1, 10, 12)
      marta = create(:user, password: "correct horse battery")
      domain = create(:subscription, user: marta, status: "cancelled", cadence: "yearly", next_charge_on: "2028-02-29")
      travel_to Time.utc(2029, 3, 1, 12)
      sign_in_as marta, password: "correct horse battery"

      edit(domain, status: "active", seen_status: "cancelled", seen_next_charge_on: "2028-02-29")

      expect([ response.parsed_body["next_charge_on"], domain.reload.charge_day ]).to eq([ "2030-02-28", 29 ])
    end

    it "restores one cancelled while paused as paused, its next charge kept, still out of the monthly equivalent" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      spotify = create(:subscription, user: marta, status: "paused", price: 2_399, next_charge_on: "2026-11-10")
      sign_in_as marta, password: "correct horse battery"

      edit(spotify, status: "cancelled", seen_status: "paused")
      cancelled = response.parsed_body["restores_to"]
      edit(spotify, status: "paused", seen_status: "cancelled")
      restored = response.parsed_body.slice("status", "next_charge_on", "restores_to")

      expect([ cancelled, restored, SubscriptionTotals.new(marta).monthly_equivalent ])
        .to eq([ "paused", { "status" => "paused", "next_charge_on" => "2026-11-10", "restores_to" => nil }, 0 ])
    end

    it "restores one cancelled while active as active" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      netflix = create(:subscription, user: marta, next_charge_on: "2026-12-12")
      sign_in_as marta, password: "correct horse battery"

      edit(netflix, status: "cancelled", seen_status: "active")
      cancelled = response.parsed_body["restores_to"]
      edit(netflix, status: "active", seen_status: "cancelled", seen_next_charge_on: "2026-12-12")

      expect([ cancelled, response.parsed_body["status"] ]).to eq([ "active", "active" ])
    end

    it "restores a row cancelled before Cancel kept its status as active, and refuses a restore to another status" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, status: "cancelled", next_charge_on: "2026-12-20")
      sign_in_as marta, password: "correct horse battery"

      get "/api/subscriptions"
      shown = response.parsed_body["data"].sole["restores_to"]
      edit(gym, status: "paused", seen_status: "cancelled")
      refused = response.status
      edit(gym, status: "active", seen_status: "cancelled", seen_next_charge_on: "2026-12-20")

      expect([ shown, refused, response.status, gym.reload.status ]).to eq([ "active", 422, 200, "active" ])
    end

    it "refuses a restore from a tab that showed it before it was cancelled" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      spotify = create(:subscription, user: marta, status: "paused", next_charge_on: "2026-11-10")
      sign_in_as marta, password: "correct horse battery"
      edit(spotify, status: "cancelled", seen_status: "paused")

      edit(spotify, status: "paused", seen_status: "active")

      expect([ response.status, response.parsed_body["type"], spotify.reload.status ]).to eq([ 409, "subscription-changed", "cancelled" ])
    end

    it "cancels one and keeps its next charge and its recorded charges" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      netflix = create(:subscription, user: marta, next_charge_on: "2026-12-12")
      charge = create(:transaction, user: marta, subscription: netflix)
      sign_in_as marta, password: "correct horse battery"

      edit(netflix, status: "cancelled", seen_status: "active")

      expect([ response.parsed_body.slice("status", "next_charge_on"), charge.reload.subscription_id ])
        .to eq([ { "status" => "cancelled", "next_charge_on" => "2026-12-12" }, netflix.id ])
    end

    it "leaves an active one's past charge when active is sent again, so an overdue charge isn't skipped" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-11-05")
      sign_in_as marta, password: "correct horse battery"

      edit(gym, status: "active", seen_status: "active", seen_next_charge_on: "2026-11-05")

      expect(response.parsed_body.slice("next_charge_on", "overdue")).to eq("next_charge_on" => "2026-11-05", "overdue" => true)
    end

    it "takes a next charge sent with a resume as given, so a date before 2000 is still refused" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, status: "paused", next_charge_on: "2026-11-20")
      sign_in_as marta, password: "correct horse battery"

      edit(gym, status: "active", seen_status: "paused", seen_next_charge_on: "2026-11-20", next_charge_on: "1999-12-31")

      expect([ response.status, response.parsed_body["errors"].keys, gym.reload.status ]).to eq([ 422, [ "next_charge_on" ], "paused" ])
    end

    it "refuses each move the status rules don't allow as a field error, and allows the rest" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      sign_in_as marta, password: "correct horse battery"
      moves = Subscription::STATUS_ORDER.product(Subscription::STATUS_ORDER).reject { |from, to| from == to }

      outcomes = moves.map do |from, to|
        edit(create(:subscription, user: marta, status: from, next_charge_on: "2026-12-20"), status: to, seen_status: from, seen_next_charge_on: "2026-12-20")
        "#{from} → #{to}: #{response.status}"
      end

      expect(outcomes).to eq([ "active → paused: 200", "active → cancelled: 200", "paused → active: 200",
                               "paused → cancelled: 200", "cancelled → active: 200", "cancelled → paused: 422" ])
    end

    it "refuses pausing an overdue subscription, so a resume can't skip the charge owed" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-12-01")
      sign_in_as marta, password: "correct horse battery"

      edit(gym, status: "paused", seen_status: "active")

      expect([ response.status, response.parsed_body["errors"], gym.reload.status ])
        .to eq([ 422, { "status" => [ "Mark the overdue charge paid, or change its next charge, before pausing." ] }, "active" ])
    end

    it "pauses one whose next charge is moved past today in the same edit" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-12-01")
      sign_in_as marta, password: "correct horse battery"

      edit(gym, status: "paused", seen_status: "active", seen_next_charge_on: "2026-12-01", next_charge_on: "2027-01-01")

      expect([ response.status, gym.reload.status ]).to eq([ 200, "paused" ])
    end

    it "refuses a status change from a tab that saw another status as subscription-changed, so a cancelled row isn't resumed" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, status: "cancelled", next_charge_on: "2026-11-20")
      sign_in_as marta, password: "correct horse battery"

      edit(gym, status: "active", seen_status: "paused", seen_next_charge_on: "2026-11-20")

      expect([ response.status, response.parsed_body["type"], gym.reload.status ]).to eq([ 409, "subscription-changed", "cancelled" ])
    end

    %w[ paused cancelled ].each do |status|
      it "refuses to roll a #{status} charge forward without the next charge the tab saw" do
        travel_to Time.utc(2026, 12, 5, 12)
        marta = create(:user, password: "correct horse battery")
        gym = create(:subscription, user: marta, status:, next_charge_on: "2026-11-20")
        sign_in_as marta, password: "correct horse battery"

        edit(gym, status: "active", seen_status: status)

        expect([ response.status, gym.reload.status, gym.next_charge_on.iso8601 ]).to eq([ 400, status, "2026-11-20" ])
      end
    end

    it "refuses a status change without the status the tab saw as a 400" do
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta)
      sign_in_as marta, password: "correct horse battery"

      edit(gym, status: "paused")

      expect([ response.status, gym.reload.status ]).to eq([ 400, "active" ])
    end

    it "refuses an unknown status as a field error and changes nothing" do
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta)
      sign_in_as marta, password: "correct horse battery"

      edit(gym, status: "archived", seen_status: "active")

      expect([ response.status, response.parsed_body["errors"].keys, gym.reload.status ]).to eq([ 422, [ "status" ], "active" ])
    end

    it "answers another user's subscription as a 404 and leaves its status" do
      gym = create(:subscription)
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      edit(gym, status: "paused", seen_status: "active")

      expect([ response.status, gym.reload.status ]).to eq([ 404, "active" ])
    end

    it "refuses a resume whose seen next charge moved meanwhile as subscription-changed" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, status: "paused", next_charge_on: "2026-11-20")
      sign_in_as marta, password: "correct horse battery"

      edit(gym, status: "active", seen_status: "paused", seen_next_charge_on: "2026-10-20")

      expect([ response.status, response.parsed_body["type"], gym.reload.status ]).to eq([ 409, "subscription-changed", "paused" ])
    end

    it "refuses an edit opened before a resume, so the paused date isn't written back" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, status: "paused", next_charge_on: "2026-11-20")
      sign_in_as marta, password: "correct horse battery"
      edit(gym, status: "active", seen_status: "paused", seen_next_charge_on: "2026-11-20")

      edit(gym, seen_next_charge_on: "2026-11-20", price: 1_200, next_charge_on: "2026-11-20")

      expect([ response.status, gym.reload.next_charge_on.iso8601 ]).to eq([ 409, "2026-12-20" ])
    end
  end

  describe "DELETE /api/subscriptions/:id" do
    it "keeps its recorded charges as transactions, no longer linked" do
      marta = create(:user, password: "correct horse battery")
      netflix = create(:subscription, user: marta)
      charge = create(:transaction, user: marta, subscription: netflix)
      sign_in_as marta, password: "correct horse battery"

      delete "/api/subscriptions/#{netflix.id}", as: :json

      expect([ response.status, Subscription.exists?(netflix.id), charge.reload.subscription_id ]).to eq([ 204, false, nil ])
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
end
