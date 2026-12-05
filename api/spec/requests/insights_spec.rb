# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Insights", type: :request do
  path "/api/insight" do
    get "Answers one question over the signed-in user's transactions: a metric, the tags they carry, over a month-aligned range" do
      tags "Insights"
      operationId "showInsight"
      produces "application/json", "application/problem+json"
      parameter name: :metric, in: :query, required: false, schema: { "$ref" => "#/components/schemas/InsightMetric" }, description: "spend when absent"
      parameter name: "tag_ids[]", in: :query, required: false, schema: { type: :array, items: { type: :integer }, maxItems: Transaction::MAX_TAGS },
                description: "Only transactions carrying all of these tags, at most 5; another user's or a gone tag is a 404 tag-not-found"
      parameter name: :untagged, in: :query, required: false, schema: { type: :string, enum: [ "true" ] },
                description: "Only transactions with no tags; sending it with tag_ids is a 400"
      parameter name: :range, in: :query, required: false, schema: { "$ref" => "#/components/schemas/InsightRange" },
                description: "Whole calendar months ending with this one in the user's time zone; last_3_months when absent"
      parameter name: :interval, in: :query, required: false, schema: { "$ref" => "#/components/schemas/InsightInterval" }, description: "total when absent"

      response "200", "spend tagged Food over the last 3 months, as one total" do
        schema "$ref" => "#/components/schemas/Insight"
        let(:"tag_ids[]") { [ 7 ] } # rubocop:disable RSpec/VariableName -- rswag reads the let named as the parameter

        before do
          travel_to Time.utc(2026, 10, 20, 12)
          marta = create(:user, password: "correct horse battery")
          food = create(:tag, id: 7, user: marta, name: "Food")
          create(:transaction, user: marta, amount: 200_000, date: "2026-08-01", tags: [ food ])
          create(:transaction, user: marta, amount: 95_000, date: "2026-10-20", tags: [ food ])
          create(:transaction, user: marta, amount: 400, date: "2026-07-31", tags: [ food ])
          create(:transaction, user: marta, amount: 800, date: "2026-10-01")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body).to eq(
            "plan" => { "metric" => "spend", "tag_ids" => [ 7 ], "untagged" => false, "range" => "last_3_months", "interval" => "total" },
            "from" => "2026-08-01", "to" => "2026-10-31", "transaction_count" => 2, "total" => 295_000, "overlap_count" => 0,
            "periods" => [ { "key" => "total", "from" => "2026-08-01", "to" => "2026-10-31", "forecast" => false } ],
            "series" => [ { "kind" => "all", "tag" => nil, "total" => 295_000, "amounts" => [ 295_000 ] } ],
            "forecast_months" => nil
          )
        end
      end

      response "400", "a plan the page doesn't offer" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:interval) { "week" }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! do |response|
          expect(response.parsed_body).to include("title" => "Pick a plan the page offers", "errors" => { "interval" => [ "isn’t one the page offers" ] })
        end
      end

      response "404", "a tag that is another user's or gone" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:"tag_ids[]") { [ create(:tag).id ] } # rubocop:disable RSpec/VariableName -- rswag reads the let named as the parameter

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! do |response|
          expect(response.parsed_body["type"]).to eq("tag-not-found")
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"

        run_test!
      end
    end
  end

  describe "GET /api/insight" do
    it "sums expenses for spend, income for income, and income minus expenses for net, counting only what it sums" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      [ [ 3_000, "expense" ], [ 1_000, "expense" ], [ 2_500, "income" ] ].each { |amount, kind| create(:transaction, user: marta, amount:, kind:) }
      sign_in_as marta, password: "correct horse battery"

      answers = %w[ spend income net ].map do |metric|
        get "/api/insight", params: { metric: }
        response.parsed_body.values_at("total", "transaction_count")
      end

      expect(answers).to eq([ [ 4_000, 2 ], [ 2_500, 1 ], [ -1_500, 3 ] ])
    end

    it "counts only transactions carrying every tag, each once though it carries them all" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      alcohol, party, food = %w[ Alcohol Party Food ].map { create(:tag, user: marta, name: it) }
      create(:transaction, user: marta, amount: 5_000, tags: [ alcohol, party, food ])
      create(:transaction, user: marta, amount: 700, tags: [ alcohol, party ])
      create(:transaction, user: marta, amount: 90, tags: [ alcohol ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight?tag_ids[]=#{alcohol.id}&tag_ids[]=#{party.id}"

      expect(response.parsed_body.values_at("total", "transaction_count")).to eq([ 5_700, 2 ])
    end

    it "counts only transactions with no tag when untagged" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, amount: 300, tags: [ create(:tag, user: marta) ])
      create(:transaction, user: marta, amount: 40)
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { untagged: "true" }

      expect(response.parsed_body).to include("total" => 40, "transaction_count" => 1, "plan" => include("untagged" => true, "tag_ids" => []))
    end

    it "never counts another user's transactions" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, amount: 100)
      create(:transaction, amount: 9_900)
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight"

      expect(response.parsed_body.values_at("total", "transaction_count")).to eq([ 100, 1 ])
    end

    it "answers nothing in range as zero" do
      travel_to Time.utc(2026, 10, 20, 12)
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      get "/api/insight", params: { metric: "net" }

      expect(response.parsed_body.values_at("total", "transaction_count")).to eq([ 0, 0 ])
    end

    it "refuses a plan the page doesn't offer" do
      marta = create(:user, password: "correct horse battery")
      tag = create(:tag, user: marta)
      sign_in_as marta, password: "correct horse battery"

      queries = [ "metric=profit", "range=last_2_months", "interval=week", "interval=", "untagged=false", "untagged=true&tag_ids[]=#{tag.id}",
                  (1..6).map { "tag_ids[]=#{it}" }.join("&"), "tag_ids[]=abc", "tag_ids=1", "metric[]=spend" ]
      answers = queries.map { get("/api/insight?#{it}") && [ response.status, response.media_type ] }

      expect(answers).to all(eq([ 400, "application/problem+json" ]))
    end

    it "decides this month in Warsaw, where it is already November at 23:30 UTC on 31 October" do
      travel_to Time.utc(2026, 10, 31, 23, 30)
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, date: "2025-03-14")
      sign_in_as marta, password: "correct horse battery"

      ranges = Insight::RANGES.index_with { get("/api/insight", params: { range: it }) && response.parsed_body.values_at("from", "to") }

      expect(ranges).to eq(
        "this_month" => [ "2026-11-01", "2026-11-30" ], "last_3_months" => [ "2026-09-01", "2026-11-30" ],
        "last_6_months" => [ "2026-06-01", "2026-11-30" ], "last_12_months" => [ "2025-12-01", "2026-11-30" ],
        "year_to_date" => [ "2026-01-01", "2026-11-30" ], "all_time" => [ "2025-03-01", "2026-11-30" ]
      )
    end

    it "starts all time at this month when there is no transaction" do
      travel_to Time.utc(2026, 10, 20, 12)
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      get "/api/insight", params: { range: "all_time" }

      expect(response.parsed_body.values_at("from", "to")).to eq([ "2026-10-01", "2026-10-31" ])
    end

    it "counts the range's first and last day, and not the day before" do
      travel_to Time.utc(2026, 10, 31, 12)
      marta = create(:user, password: "correct horse battery")
      [ [ 1, "2026-07-31" ], [ 10, "2026-08-01" ], [ 100, "2026-10-31" ] ].each { |amount, date| create(:transaction, user: marta, amount:, date:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight"

      expect(response.parsed_body.values_at("total", "transaction_count")).to eq([ 110, 2 ])
    end
  end
end
