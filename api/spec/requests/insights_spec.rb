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
      parameter name: :split, in: :query, required: false, schema: { "$ref" => "#/components/schemas/InsightSplit" },
                description: "none when absent; group gives a series per tag of group_id with anything in range, all_tags one per tag of the user's, then the rest; with untagged it is a 400"
      parameter name: :group_id, in: :query, required: false, schema: { type: :integer },
                description: "The tag group to split by, only with split=group; another user's or a gone group is a 404 tag-group-not-found"
      parameter name: "split_tag_ids[]", in: :query, required: false, schema: { type: :array, items: { type: :integer }, minItems: 1, maxItems: Insight::MAX_SPLIT_TAGS },
                description: "The 1–8 tags to split by, only with split=tags, each a series even at 0; another user's or a gone tag is a 404 tag-not-found"
      parameter name: :forecast, in: :query, required: false, schema: { type: :string, enum: [ "true" ] },
                description: "Only with interval=month, else a 400: adds the three months after this one, each series at the rounded average " \
                             "of the full months before this one (up to three, none before the first transaction); totals stay the range's"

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
            "plan" => { "metric" => "spend", "tag_ids" => [ 7 ], "untagged" => false, "split" => "none", "group_id" => nil, "split_tag_ids" => [], "range" => "last_3_months", "interval" => "total", "forecast" => false },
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

      response "404", "a tag group that is another user's or gone" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:split) { "group" }
        let(:group_id) { create(:tag_group).id }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! do |response|
          expect(response.parsed_body["type"]).to eq("tag-group-not-found")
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

    it "refuses a split the page doesn't offer, and a split of untagged transactions" do
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      sign_in_as marta, password: "correct horse battery"

      queries = [ "split=group&group_id=#{shops.id}&untagged=true", "split=group", "group_id=#{shops.id}", "split=none&group_id=#{shops.id}",
                  "split=group&group_id=abc", "split=group&group_id[]=#{shops.id}", "split=tags", "split_tag_ids[]=1", "split=everything" ]
      answers = queries.map { get("/api/insight?#{it}") && [ response.status, response.parsed_body["errors"]&.keys ] }

      expect(answers).to eq([ [ 400, [ "untagged" ] ], [ 400, [ "group_id" ] ], [ 400, [ "group_id" ] ], [ 400, [ "group_id" ] ],
                              [ 400, [ "group_id" ] ], [ 400, [ "group_id" ] ], [ 400, [ "split_tag_ids" ] ], [ 400, [ "split_tag_ids" ] ], [ 400, [ "split" ] ] ])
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

  describe "GET /api/insight split by a tag group" do
    it "counts a transaction carrying two of the group's tags in full in both rows, once in the total, and as one overlap" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops, food = create(:tag_group, user: marta, name: "Shops"), create(:tag, user: marta, name: "Food")
      lidl, biedronka = [ %w[ Lidl sky ], %w[ Biedronka butter ] ].map { |name, colour| create(:tag, user: marta, name:, colour:, tag_group: shops) }
      [ [ 5_000, [ food, lidl, biedronka ] ], [ 700, [ food, lidl ] ] ].each { |amount, tags| create(:transaction, user: marta, amount:, tags:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { "tag_ids[]" => [ food.id ], split: "group", group_id: shops.id }

      expect(response.parsed_body).to include("total" => 5_700, "transaction_count" => 2, "overlap_count" => 1, "series" => [
        { "kind" => "tag", "tag" => { "id" => lidl.id, "name" => "Lidl", "colour" => "sky" }, "total" => 5_700, "amounts" => [ 5_700 ] },
        { "kind" => "tag", "tag" => { "id" => biedronka.id, "name" => "Biedronka", "colour" => "butter" }, "total" => 5_000, "amounts" => [ 5_000 ] } ])
    end

    it "puts the matching transactions with none of the group's tags in the rest row, each once" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      food, party = %w[ Food Party ].map { create(:tag, user: marta, name: it) }
      lidl = create(:tag, user: marta, tag_group: shops)
      [ [ 1_000, [ food, lidl ] ], [ 240, [ food ] ], [ 60, [ food, party ] ], [ 9_000, [ party ] ] ].each { |amount, tags| create(:transaction, user: marta, amount:, tags:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { "tag_ids[]" => [ food.id ], split: "group", group_id: shops.id }

      expect(response.parsed_body["series"].map { it.values_at("kind", "tag", "total") }.last).to eq([ "rest", nil, 300 ])
    end

    it "leaves out a group tag with nothing in range, and the rest row when nothing lands there" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      lidl, orlen = %w[ Lidl Orlen ].map { create(:tag, user: marta, name: it, tag_group: shops) }
      create(:transaction, user: marta, amount: 1_000, tags: [ lidl ])
      create(:transaction, user: marta, amount: 400, date: "2026-07-31", tags: [ orlen ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { split: "group", group_id: shops.id }

      expect(response.parsed_body["series"].map { it.dig("tag", "name") }).to eq([ "Lidl" ])
    end

    it "keeps a group tag whose net is zero, since something in range carries it" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      lidl = create(:tag, user: marta, name: "Lidl", tag_group: shops)
      create(:transaction, user: marta, amount: 500, kind: "expense", tags: [ lidl ])
      create(:transaction, user: marta, amount: 500, kind: "income", tags: [ lidl ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { metric: "net", split: "group", group_id: shops.id }

      expect(response.parsed_body["series"].map { it.values_at("kind", "total") }).to eq([ [ "tag", 0 ] ])
    end

    it "orders rows by total, largest first, ties A–Z the Polish way, and the rest last whatever its size" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      dom, cma, lidl = %w[ Dom Ćma Lidl ].map { create(:tag, user: marta, name: it, tag_group: shops) }
      [ [ 300, dom ], [ 300, cma ], [ 900, lidl ] ].each { |amount, tag| create(:transaction, user: marta, amount:, tags: [ tag ]) }
      create(:transaction, user: marta, amount: 50_000)
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { split: "group", group_id: shops.id }

      expect(response.parsed_body["series"].map { it["tag"]&.fetch("name") || it["kind"] }).to eq(%w[ Lidl Ćma Dom rest ])
    end

    it "gives every series an amount for every period, zero where it had nothing, and its own total" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      lidl = create(:tag, user: marta, name: "Lidl", tag_group: shops)
      create(:transaction, user: marta, amount: 1_000, date: "2026-08-03", tags: [ lidl ])
      create(:transaction, user: marta, amount: 200, date: "2026-10-03", tags: [ lidl ])
      create(:transaction, user: marta, amount: 30, date: "2026-09-03")
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { split: "group", group_id: shops.id, interval: "month" }

      expect(response.parsed_body["series"].map { it.values_at("kind", "total", "amounts") }).to eq([ [ "tag", 1_200, [ 1_000, 0, 200 ] ], [ "rest", 30, [ 0, 30, 0 ] ] ])
    end

    it "reads the group's tags at each run, so a tag moved out stops counting in its own row" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      lidl, orlen = %w[ Lidl Orlen ].map { create(:tag, user: marta, name: it, tag_group: shops) }
      [ [ 1_000, lidl ], [ 80, orlen ] ].each { |amount, tag| create(:transaction, user: marta, amount:, tags: [ tag ]) }
      sign_in_as marta, password: "correct horse battery"
      get "/api/insight", params: { split: "group", group_id: shops.id }
      before = response.parsed_body["series"].map { it["tag"]&.fetch("name") || it["kind"] }

      orlen.update!(tag_group: nil) && get("/api/insight", params: { split: "group", group_id: shops.id })

      expect([ before, response.parsed_body["series"].map { it.values_at("kind", "total") } ]).to eq([ %w[ Lidl Orlen ], [ [ "tag", 1_000 ], [ "rest", 80 ] ] ])
    end

    it "splits an empty group into the rest row alone" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      create(:transaction, user: marta, amount: 450)
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { split: "group", group_id: shops.id }

      expect(response.parsed_body.values_at("overlap_count", "series")).to eq([ 0, [ { "kind" => "rest", "tag" => nil, "total" => 450, "amounts" => [ 450 ] } ] ])
    end

    it "gives a filter tag that sits in the group a row equal to the total" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      lidl, zabka = %w[ Lidl Żabka ].map { create(:tag, user: marta, name: it, tag_group: shops) }
      create(:transaction, user: marta, amount: 1_000, tags: [ lidl ])
      create(:transaction, user: marta, amount: 30, tags: [ lidl, zabka ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { "tag_ids[]" => [ lidl.id ], split: "group", group_id: shops.id }

      body = response.parsed_body
      expect([ body.values_at("total", "overlap_count"), body["series"].map { it.values_at("kind", "total") } ]).to eq([ [ 1_030, 1 ], [ [ "tag", 1_030 ], [ "tag", 30 ] ] ])
    end

    it "answers a filter tag that is another user's with tag-not-found, though the group is the user's" do
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      create(:tag, user: marta, tag_group: shops)
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { "tag_ids[]" => [ create(:tag).id ], split: "group", group_id: shops.id }

      expect([ response.status, response.parsed_body["type"] ]).to eq([ 404, "tag-not-found" ])
    end

    it "never counts another user's transactions carrying a tag of the same name" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      lidl = create(:tag, user: marta, name: "Lidl", tag_group: shops)
      create(:transaction, user: marta, amount: 100, tags: [ lidl ])
      create(:transaction, amount: 9_900, tags: [ create(:tag, name: "Lidl") ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { split: "group", group_id: shops.id }

      expect(response.parsed_body["series"].map { it.values_at("kind", "total") }).to eq([ [ "tag", 100 ] ])
    end
  end

  describe "GET /api/insight split by all tags" do
    it "gives every tag in range a row, past the 8 a pick may hold" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      tags = (1..10).map { create(:tag, user: marta, name: "Tag #{it}") }
      tags.each.with_index(1) { |tag, index| create(:transaction, user: marta, amount: index * 100, tags: [ tag ]) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { split: "all_tags" }

      expect(response.parsed_body["series"].map { [ it.dig("tag", "name"), it["total"] ] }).to eq((1..10).map { [ "Tag #{it}", it * 100 ] }.reverse)
    end

    it "leaves out a tag with nothing in range, puts the untagged last, and counts what carries two once in the total" do
      marta = create(:user, password: "correct horse battery")
      food, party, _unused = %w[ Food Party Unused ].map { create(:tag, user: marta, name: it) }
      [ [ 50, [ food, party ] ], [ 100, [ food ] ], [ 30, [] ] ].each { |amount, tags| create(:transaction, user: marta, amount:, tags:) }
      create(:transaction, amount: 9_900, tags: [ create(:tag, name: "Food") ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { split: "all_tags" }

      body = response.parsed_body
      expect([ body.values_at("total", "overlap_count"), body["series"].map { [ it.dig("tag", "name"), it["total"] ] } ])
        .to eq([ [ 180, 1 ], [ [ "Food", 150 ], [ "Party", 50 ], [ nil, 30 ] ] ])
    end

    it "holds a tag created after it was asked first" do
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, amount: 450)
      sign_in_as marta, password: "correct horse battery"
      before = get("/api/insight", params: { split: "all_tags" }) && response.parsed_body["series"].pluck("kind")

      create(:transaction, user: marta, amount: 100, tags: [ create(:tag, user: marta) ])
      get "/api/insight", params: { split: "all_tags" }

      expect([ before, response.parsed_body["series"].pluck("kind") ]).to eq([ [ "rest" ], %w[ tag rest ] ])
    end

    it "refuses another split's fields and untagged, and another user's filter tag, with or without tags of the user's own" do
      marta = create(:user, password: "correct horse battery")
      foreign = create(:tag)
      sign_in_as marta, password: "correct horse battery"
      ask = ->(query) { get("/api/insight?split=all_tags&#{query}") && response.status }

      without_tags = ask.call("tag_ids[]=#{foreign.id}")
      mine = create(:tag, user: marta)

      expect([ without_tags, *[ "tag_ids[]=#{foreign.id}", "group_id=1", "split_tag_ids[]=#{mine.id}", "untagged=true", "tag_ids[]=#{mine.id}" ].map(&ask) ])
        .to eq([ 404, 404, 400, 400, 400, 200 ])
    end
  end

  describe "GET /api/insight split by tags I pick" do
    it "gives each picked tag a series and puts what carries neither in None of these" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      food, lidl, biedronka, zabka = %w[ Food Lidl Biedronka Żabka ].map { create(:tag, user: marta, name: it) }
      [ [ 142_000, [ food, lidl ] ], [ 98_000, [ food, biedronka ] ], [ 31_000, [ food, zabka ] ], [ 24_000, [ food ] ], [ 7_000, [ lidl ] ] ]
        .each { |amount, tags| create(:transaction, user: marta, amount:, tags:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { "tag_ids[]" => [ food.id ], split: "tags", "split_tag_ids[]" => [ lidl.id, biedronka.id ] }

      expect(response.parsed_body.values_at("total", "overlap_count", "series").then { |total, overlaps, series| [ total, overlaps, series.map { it.values_at("kind", "total") } ] })
        .to eq([ 295_000, 0, [ [ "tag", 142_000 ], [ "tag", 98_000 ], [ "rest", 55_000 ] ] ])
    end

    it "keeps a picked tag with nothing in range, at zero" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      lidl, orlen = %w[ Lidl Orlen ].map { create(:tag, user: marta, name: it) }
      create(:transaction, user: marta, amount: 1_000, tags: [ lidl ])
      create(:transaction, user: marta, amount: 400, date: "2026-07-31", tags: [ orlen ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { split: "tags", "split_tag_ids[]" => [ orlen.id, lidl.id ], interval: "month" }

      expect(response.parsed_body["series"].map { it.values_at("tag", "total", "amounts") }).to eq([
        [ { "id" => lidl.id, "name" => "Lidl", "colour" => nil }, 1_000, [ 0, 0, 1_000 ] ], [ { "id" => orlen.id, "name" => "Orlen", "colour" => nil }, 0, [ 0, 0, 0 ] ]
      ])
    end

    it "counts a transaction carrying both picked tags in both rows, once in the total, and as one overlap" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      lidl, biedronka = %w[ Lidl Biedronka ].map { create(:tag, user: marta, name: it) }
      create(:transaction, user: marta, amount: 5_000, tags: [ lidl, biedronka ])
      create(:transaction, user: marta, amount: 700, tags: [ lidl ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { split: "tags", "split_tag_ids[]" => [ lidl.id, biedronka.id ] }

      body = response.parsed_body
      expect([ body.values_at("total", "overlap_count"), body["series"].map { it.values_at("kind", "total") } ]).to eq([ [ 5_700, 1 ], [ [ "tag", 5_700 ], [ "tag", 5_000 ] ] ])
    end

    it "hides None of these, and a group's rest, when what lands there nets to zero" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      lidl = create(:tag, user: marta, name: "Lidl", tag_group: shops)
      [ [ 900, "expense", [ lidl ] ], [ 500, "expense", [] ], [ 500, "income", [] ] ].each { |amount, kind, tags| create(:transaction, user: marta, amount:, kind:, tags:) }
      sign_in_as marta, password: "correct horse battery"

      kinds = [ { split: "tags", "split_tag_ids[]" => [ lidl.id ] }, { split: "group", group_id: shops.id } ]
        .map { get("/api/insight", params: { metric: "net", **it }).then { response.parsed_body["series"].map { it["kind"] } } }

      expect(kinds).to eq([ [ "tag" ], [ "tag" ] ])
    end

    it "shows a rest that nets to zero overall when a month of it doesn't, or when it is the only row" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      { "income" => "2026-09-10", "expense" => "2026-10-10" }.each { |kind, date| create(:transaction, user: marta, amount: 500, kind:, date:) }
      sign_in_as marta, password: "correct horse battery"

      rows = %w[ month total ].map do |interval|
        get "/api/insight", params: { metric: "net", split: "group", group_id: shops.id, range: "last_3_months", interval: }
        response.parsed_body["series"].map { it.values_at("kind", "total", "amounts") }
      end

      expect(rows).to eq([ [ [ "rest", 0, [ 0, 500, -500 ] ] ], [ [ "rest", 0, [ 0 ] ] ] ])
    end

    it "keeps the picked tags in the order picked, repeats dropped, in the plan" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      lidl, biedronka = %w[ Lidl Biedronka ].map { create(:tag, user: marta, name: it) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight?split=tags&split_tag_ids[]=#{lidl.id}&split_tag_ids[]=#{biedronka.id}&split_tag_ids[]=#{lidl.id}"

      expect(response.parsed_body.dig("plan", "split_tag_ids")).to eq([ lidl.id, biedronka.id ])
    end

    it "refuses no picked tag or nine, and answers another user's picked tag with tag-not-found" do
      marta = create(:user, password: "correct horse battery")
      mine = create(:tag, user: marta)
      sign_in_as marta, password: "correct horse battery"

      queries = [ "split=tags&split_tag_ids[]=", (1..9).map { "split_tag_ids[]=#{it}" }.join("&").prepend("split=tags&"),
                  "split=tags&split_tag_ids[]=#{mine.id}&split_tag_ids[]=#{create(:tag).id}" ]
      answers = queries.map { get("/api/insight?#{it}") && [ response.status, response.parsed_body["type"] ] }

      expect(answers).to eq([ [ 400, "about:blank" ], [ 400, "about:blank" ], [ 404, "tag-not-found" ] ])
    end
  end

  describe "GET /api/insight with a forecast" do
    # Months as [amount, date] pairs, all expenses unless the kind is given.
    def spends(user, rows) = rows.each { |amount, date, kind = "expense"| create(:transaction, user:, amount:, date:, kind:) }

    # forecast_months, the forecast periods' keys, and each series' last three amounts.
    def forecast_of(body) = [ body["forecast_months"], body["periods"].select { it["forecast"] }.pluck("key"), body["series"].map { it["amounts"].last(3) } ]

    def forecast_for(user, **params)
      sign_in_as user, password: "correct horse battery"
      get "/api/insight", params: { interval: "month", forecast: "true", **params }
      forecast_of(response.parsed_body)
    end

    it "averages the three full months before this one into each of the next three, leaving this month's partial out of it and the total alone" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      spends(marta, [ [ 90_000, "2026-09-10" ], [ 100_000, "2026-10-10" ], [ 110_000, "2026-11-10" ], [ 5_000, "2026-12-02" ], [ 999_900, "2026-11-11", "income" ] ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/insight", params: { range: "last_6_months", interval: "month", forecast: "true" }

      body = response.parsed_body
      expect([ body["plan"]["forecast"], body.values_at("total", "transaction_count", "forecast_months"), body["periods"].map { it.values_at("key", "to", "forecast") }.last(4), body["series"].first.values_at("total", "amounts") ]).to eq([
        true, [ 305_000, 4, 3 ], [ [ "2026-12-01", "2026-12-31", false ], [ "2027-01-01", "2027-01-31", true ], [ "2027-02-01", "2027-02-28", true ], [ "2027-03-01", "2027-03-31", true ] ],
        [ 305_000, [ 0, 0, 90_000, 100_000, 110_000, 5_000, 100_000, 100_000, 100_000 ] ]
      ])
    end

    it "counts a full month with nothing in it as zero, still dividing by three" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      spends(marta, [ [ 1, "2026-08-31" ], [ 90_000, "2026-09-10" ], [ 110_000, "2026-11-10" ] ])

      expect(forecast_for(marta)).to eq([ 3, %w[ 2027-01-01 2027-02-01 2027-03-01 ], [ [ 66_667 ] * 3 ] ])
    end

    it "rounds to the nearest minor unit, half up" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta, ola = create_list(:user, 2, password: "correct horse battery")
      spends(marta, [ [ 100_001, "2026-09-10" ], [ 100_001, "2026-10-10" ], [ 100_002, "2026-11-10" ] ])
      spends(ola, [ [ 100_000, "2026-10-01" ], [ 100_001, "2026-11-30" ] ])

      expect([ marta, ola ].map { forecast_for(it) }).to eq([ [ 3, %w[ 2027-01-01 2027-02-01 2027-03-01 ], [ [ 100_001 ] * 3 ] ], [ 2, %w[ 2027-01-01 2027-02-01 2027-03-01 ], [ [ 100_001 ] * 3 ] ] ])
    end

    it "averages only the full months since the first transaction, and forecasts nothing before one has passed" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta, ola = create_list(:user, 2, password: "correct horse battery")
      spends(marta, [ [ 100_000, "2026-10-31" ], [ 110_000, "2026-11-01" ] ])
      spends(ola, [ [ 7_000, "2026-12-01" ] ])

      answers = [ marta, ola ].map { [ *forecast_for(it), response.parsed_body["periods"].size ] }

      expect(answers).to eq([ [ 2, %w[ 2027-01-01 2027-02-01 2027-03-01 ], [ [ 105_000 ] * 3 ], 6 ], [ 0, [], [ [ 0, 0, 7_000 ] ], 3 ] ])
    end

    it "takes the same three months whatever the range, this month alone or all time" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      spends(marta, [ [ 50_000, "2026-03-15" ], [ 60_000, "2026-09-10" ], [ 60_000, "2026-10-10" ], [ 60_000, "2026-11-10" ], [ 2_000, "2026-12-01" ] ])

      answers = %w[ this_month all_time ].map { [ *forecast_for(marta, range: it), response.parsed_body.values_at("total", "periods").then { |total, periods| [ total, periods.size ] } ] }

      expect(answers).to eq([ [ 3, %w[ 2027-01-01 2027-02-01 2027-03-01 ], [ [ 60_000 ] * 3 ], [ 2_000, 4 ] ],
                              [ 3, %w[ 2027-01-01 2027-02-01 2027-03-01 ], [ [ 60_000 ] * 3 ], [ 232_000, 13 ] ] ])
    end

    it "forecasts each series of a split, None of these included, from what carries its tag" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      lidl, biedronka = %w[ Lidl Biedronka ].map { create(:tag, user: marta, name: it) }
      [ [ 30_000, "2026-09-10", [ lidl ] ], [ 60_000, "2026-11-10", [ lidl, biedronka ] ], [ 3_000, "2026-10-10", [] ], [ 1_000, "2026-12-01", [ lidl ] ] ]
        .each { |amount, date, tags| create(:transaction, user: marta, amount:, date:, tags:) }

      forecast = forecast_for(marta, split: "tags", "split_tag_ids[]" => [ lidl.id, biedronka.id ])

      expect([ response.parsed_body["series"].map { it.values_at("kind", "total") }, forecast ]).to eq([
        [ [ "tag", 61_000 ], [ "tag", 60_000 ], [ "rest", 3_000 ] ], [ 3, %w[ 2027-01-01 2027-02-01 2027-03-01 ], [ [ 30_000 ] * 3, [ 20_000 ] * 3, [ 1_000 ] * 3 ] ]
      ])
    end

    it "keeps a row with nothing in range but a forecast, the rest included, so the rows add up to the unsplit forecast" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta)
      lidl, biedronka = %w[ Lidl Biedronka ].map { create(:tag, user: marta, name: it, tag_group: shops) }
      [ [ 30_000, "2026-09-10", [ lidl ] ], [ 60_000, "2026-11-10", [ biedronka ] ], [ 3_000, "2026-10-10", [] ] ]
        .each { |amount, date, tags| create(:transaction, user: marta, amount:, date:, tags:) }

      split = [ forecast_for(marta, range: "this_month", split: "group", group_id: shops.id), response.parsed_body["series"].map { it.values_at("kind", "total") } ]

      expect([ split.last, split.first, forecast_for(marta, range: "this_month").last.first.first ]).to eq([
        [ [ "tag", 0 ], [ "tag", 0 ], [ "rest", 0 ] ], [ 3, %w[ 2027-01-01 2027-02-01 2027-03-01 ], [ [ 20_000 ] * 3, [ 10_000 ] * 3, [ 1_000 ] * 3 ] ], 31_000
      ])
    end

    it "asks at most six statements, split over all time" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user)
      shops = create(:tag_group, user: marta)
      lidl = create(:tag, user: marta, tag_group: shops)
      create(:transaction, user: marta, amount: 900, date: "2026-10-10", tags: [ lidl ])
      plan = Insight.new(split: "group", group_id: shops.id, range: "all_time", interval: "month", forecast: true)

      statements = count_queries { InsightResource.new(InsightResult.new(marta, plan)).serialize }

      expect(statements).to be <= 6
    end

    it "refuses a forecast other than per month" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      answers = [ "forecast=true", "forecast=true&interval=week", "forecast=false&interval=month" ]
        .map { get("/api/insight?#{it}") && [ response.status, response.parsed_body["errors"]&.keys ] }

      expect(answers).to eq([ [ 400, [ "forecast" ] ] ] * 3)
    end
  end
end
