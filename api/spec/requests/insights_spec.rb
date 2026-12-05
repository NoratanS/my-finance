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
      parameter name: :interval, in: :query, required: false, schema: { "$ref" => "#/components/schemas/InsightInterval" },
                description: "total when absent; otherwise one period per day, ISO week, month, calendar quarter or year, zero-filled and clipped to the range; " \
                             "day and week with all_time are a 400"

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
        let(:range) { "all_time" }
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

      queries = [ "metric=profit", "range=last_2_months", "interval=fortnight", "interval=", "range=all_time&interval=day", "range=all_time&interval=week", "untagged=false", "untagged=true&tag_ids[]=#{tag.id}",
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

    it "answers per month with every month of the range in order, zero where nothing happened" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      [ [ 98_000, "2026-05-31" ], [ 1_000, "2026-08-01" ], [ 500, "2026-08-31" ] ].each { |amount, date| create(:transaction, user: marta, amount:, date:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { range: "last_6_months", interval: "month" }

      body = response.parsed_body
      expect(body["periods"].map { it.values_at("key", "from", "to") }.zip(body["series"].first["amounts"])).to eq([
        [ %w[ 2026-05-01 2026-05-01 2026-05-31 ], 98_000 ], [ %w[ 2026-06-01 2026-06-01 2026-06-30 ], 0 ], [ %w[ 2026-07-01 2026-07-01 2026-07-31 ], 0 ],
        [ %w[ 2026-08-01 2026-08-01 2026-08-31 ], 1_500 ], [ %w[ 2026-09-01 2026-09-01 2026-09-30 ], 0 ], [ %w[ 2026-10-01 2026-10-01 2026-10-31 ], 0 ]
      ])
    end

    it "puts a Sunday and the Monday after it in different weeks" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, amount: 100, date: "2026-10-11")
      create(:transaction, user: marta, amount: 20, date: "2026-10-12")
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { range: "this_month", interval: "week" }

      amounts = response.parsed_body["periods"].pluck("from").zip(response.parsed_body["series"].first["amounts"])
      expect(amounts).to eq([ [ "2026-10-01", 0 ], [ "2026-10-05", 100 ], [ "2026-10-12", 20 ], [ "2026-10-19", 0 ], [ "2026-10-26", 0 ] ])
    end

    it "clips the first week of a range starting on Wednesday the 1st, and still counts it" do
      travel_to Time.utc(2026, 7, 15, 12)
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, amount: 300, date: "2026-07-05")
      create(:transaction, user: marta, amount: 9, date: "2026-06-30")
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { range: "this_month", interval: "week" }

      expect([ response.parsed_body["periods"].first, response.parsed_body["series"].first["amounts"].first ]).to eq(
        [ { "key" => "2026-06-29", "from" => "2026-07-01", "to" => "2026-07-05", "forecast" => false }, 300 ]
      )
    end

    it "takes calendar quarters, the first clipped to the range" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      [ [ 1, "2025-11-01" ], [ 10, "2025-12-31" ], [ 100, "2026-01-01" ], [ 1_000, "2026-09-30" ] ].each { |amount, date| create(:transaction, user: marta, amount:, date:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { range: "last_12_months", interval: "quarter" }

      expect(response.parsed_body["periods"].map { it.values_at("from", "to") }.zip(response.parsed_body["series"].first["amounts"])).to eq([
        [ %w[ 2025-11-01 2025-12-31 ], 11 ], [ %w[ 2026-01-01 2026-03-31 ], 100 ], [ %w[ 2026-04-01 2026-06-30 ], 0 ],
        [ %w[ 2026-07-01 2026-09-30 ], 1_000 ], [ %w[ 2026-10-01 2026-10-31 ], 0 ]
      ])
    end

    it "takes calendar years, the first clipped to the range" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      [ [ 1, "2025-11-01" ], [ 10, "2025-12-31" ], [ 100, "2026-01-01" ] ].each { |amount, date| create(:transaction, user: marta, amount:, date:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { range: "last_12_months", interval: "year" }

      expect(response.parsed_body["periods"].map { it.values_at("key", "from", "to") }.zip(response.parsed_body["series"].first["amounts"])).to eq(
        [ [ %w[ 2025-01-01 2025-11-01 2025-12-31 ], 11 ], [ %w[ 2026-01-01 2026-01-01 2026-10-31 ], 100 ] ]
      )
    end

    it "buckets per month by Warsaw's months, where it is already November at 23:30 UTC on 31 October" do
      travel_to Time.utc(2026, 10, 31, 23, 30)
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, amount: 700, date: "2026-11-01")
      create(:transaction, user: marta, amount: 40, date: "2026-10-31")
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { interval: "month" }

      expect(response.parsed_body["periods"].pluck("key").zip(response.parsed_body["series"].first["amounts"])).to eq(
        [ [ "2026-09-01", 0 ], [ "2026-10-01", 40 ], [ "2026-11-01", 700 ] ]
      )
    end

    it "adds its periods up to the total, at every interval" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      [ [ 3_000, "2025-11-03", "expense" ], [ 1_200, "2026-02-28", "income" ], [ 450, "2026-06-15", "expense" ], [ 99, "2026-10-20", "expense" ] ]
        .each { |amount, date, kind| create(:transaction, user: marta, amount:, date:, kind:) }
      sign_in_as marta, password: "correct horse battery"

      sums = %w[ day week month quarter year ].map do |interval|
        get "/api/insight", params: { metric: "net", range: "last_12_months", interval: }
        response.parsed_body["series"].first["amounts"].sum
      end

      expect(sums).to eq([ -2_349 ] * 5)
    end
  end
end
