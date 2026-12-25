# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Tags", type: :request do
  path "/api/tags" do
    get "Lists the signed-in user's tags with their totals, most spent first, income-only tags last" do
      tags "Tags"
      operationId "listTags"
      produces "application/json", "application/problem+json"
      parameter name: :period, in: :query, required: false, schema: { "$ref" => "#/components/schemas/TagPeriod" },
                description: "Calendar months the amounts cover, this one included; this month when absent"

      response "200", "only my tags; with nothing spent or earned, A–Z ignoring case" do
        schema "$ref" => "#/components/schemas/TagList"

        before do
          marta = create(:user, password: "correct horse battery")
          [ "cherry", "Banana", "apple" ].each { create(:tag, user: marta, name: it) }
          create(:tag, name: "Aardvark")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body["data"].pluck("name")).to eq([ "apple", "Banana", "cherry" ])
        end
      end

      response "400", "the period isn't 1, 3 or 12" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:period) { "6" }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"

        run_test!
      end
    end

    # rswag reads request bodies from `let`; each holds only the literal it sends.
    post "Creates a tag in the signed-in user's set" do
      tags "Tags"
      operationId "createTag"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :tag, in: :body, schema: { "$ref" => "#/components/schemas/TagInput" }

      response "201", "created, the name trimmed and kept as typed" do
        schema "$ref" => "#/components/schemas/Tag"
        let(:tag) { { name: "  Eating Out ", colour: nil } }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! do |response|
          expect(response.parsed_body).to match(
            "id" => be_a(Integer), "name" => "Eating Out", "colour" => nil, "group_id" => nil,
            "last_used_at" => nil, "expense" => 0, "income" => 0, "transaction_count" => 0
          )
        end
      end

      response "422", "the name is taken: case and surrounding spaces don't make a new tag" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:tag) { { name: " groceries " } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 4242, user: marta, name: "Groceries")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response).to have_attributes(
            media_type: "application/problem+json",
            parsed_body: include(
              "type" => "tag-name-taken", "status" => 422, "existing_id" => 4242,
              "errors" => { "name" => [ "You already have “Groceries”. Letter case and spaces don’t make a new tag." ] }
            )
          )
        end
      end

      response "404", "the group is another user's" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:tag) { { name: "Lidl", group_id: 4242 } }

        before do
          create(:tag_group, id: 4242)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do
          expect(Tag.count).to eq(0)
        end
      end

      response "400", "the name is missing or not a string, or the colour is neither a string nor null" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:tag) { { name: "Cinema", colour: 3 } }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:tag) { { name: "Cinema" } }

        run_test!
      end
    end
  end

  path "/api/tags/{id}" do
    parameter name: :id, in: :path, schema: { type: :integer }

    get "Shows one of the signed-in user's tags in detail: its last 6 months, the tags it is often with, its newest transactions, its budgets, how many subscriptions carry it" do
      tags "Tags"
      operationId "showTag"
      produces "application/json", "application/problem+json"
      parameter name: :period, in: :query, required: false, schema: { "$ref" => "#/components/schemas/TagPeriod" },
                description: "Calendar months Often with covers, this one included; this month when absent"

      response "200", "the last 6 months oldest first, a month with nothing at zero" do
        schema "$ref" => "#/components/schemas/TagDetail"
        let(:id) { 4242 }

        before do
          travel_to Time.utc(2026, 11, 14, 12)
          marta = create(:user, password: "correct horse battery")
          lidl = create(:tag, id: 4242, user: marta, name: "Lidl")
          [ [ 4_860, "expense", "2026-11-02" ], [ 1_000, "income", "2026-09-10" ], [ 700, "expense", "2026-05-31" ] ]
            .each { |amount, kind, date| create(:transaction, user: marta, amount:, kind:, date:, tags: [ lidl ]) }
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body["months"]).to eq([
            { "month" => "2026-06", "expense" => 0, "income" => 0 },
            { "month" => "2026-07", "expense" => 0, "income" => 0 },
            { "month" => "2026-08", "expense" => 0, "income" => 0 },
            { "month" => "2026-09", "expense" => 0, "income" => 1_000 },
            { "month" => "2026-10", "expense" => 0, "income" => 0 },
            { "month" => "2026-11", "expense" => 4_860, "income" => 0 }
          ])
        end
      end

      response "404", "the tag is another user's" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }

        before do
          create(:tag, id: 4242)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test!
      end

      response "400", "the period isn't 1, 3 or 12" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }
        let(:period) { "6" }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 4242, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }

        run_test!
      end
    end

    patch "Renames, recolours or regroups one of the signed-in user's tags; only the fields sent change" do
      tags "Tags"
      operationId "updateTag"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :tag, in: :body, schema: { "$ref" => "#/components/schemas/TagUpdate" }

      response "200", "changed, with its totals this month" do
        schema "$ref" => "#/components/schemas/Tag"
        let(:id) { 4242 }
        let(:tag) { { group_id: 77 } }

        before do
          marta = create(:user, password: "correct horse battery")
          lidl = create(:tag, id: 4242, user: marta, name: "Lidl")
          create(:tag_group, id: 77, user: marta, name: "Shops")
          create(:transaction, user: marta, amount: 4_860, tags: [ lidl ])
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body).to include("id" => 4242, "group_id" => 77, "expense" => 4_860, "transaction_count" => 1)
        end
      end

      response "404", "the tag or the group is another user's" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }
        let(:tag) { { group_id: nil } }

        before do
          create(:tag, id: 4242, tag_group: create(:tag_group))
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do
          expect(Tag.find(4242).tag_group_id).not_to be_nil
        end
      end

      response "422", "the name is another of my tags', which it carries so I can merge into it" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }
        let(:tag) { { name: " groceries" } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 4242, user: marta, name: "Biedronka")
          create(:tag, id: 77, user: marta, name: "Groceries")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body.values_at("type", "existing_id"), Tag.find(4242).name ]).to eq([ [ "tag-name-taken", 77 ], "Biedronka" ])
        end
      end

      response "400", "nothing sent, or a field of the wrong type" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }
        let(:tag) { {} }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 4242, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }
        let(:tag) { { group_id: nil } }

        run_test!
      end
    end

    delete "Deletes one of the signed-in user's tags; its transactions and subscriptions stay, without it" do
      tags "Tags"
      operationId "deleteTag"
      produces "application/problem+json"

      response "204", "deleted, its transactions and subscriptions kept without it, and its budgets gone" do
        let(:id) { 4242 }

        before do
          marta = create(:user, password: "correct horse battery")
          party, wine = [ 4242, 77 ].map { create(:tag, id: it, user: marta) }
          create(:transaction, id: 501, user: marta, tags: [ party, wine ])
          create(:transaction, id: 502, user: marta, tags: [ party ])
          create(:budget, id: 61, user: marta, tag: party)
          create(:budget, id: 62, user: marta, tag: wine)
          create(:subscription, id: 71, user: marta, tags: [ party, wine ])
          create(:subscription, id: 72, user: marta, tags: [ party ])
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do
          expect([ Tag.exists?(4242), Transaction.where(id: [ 501, 502 ]).count, Transaction.find(501).tag_ids, Transaction.find(502).tag_ids,
                   Budget.order(:id).pluck(:id), [ 71, 72 ].map { Subscription.find(it).subscription_tags.pluck(:tag_id) } ])
            .to eq([ false, 2, [ 77 ], [], [ 62 ], [ [ 77 ], [] ] ])
        end
      end

      response "404", "another user's tag" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }

        before do
          create(:tag, id: 4242)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do
          expect(Tag.exists?(4242)).to be(true)
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 4242 }

        run_test!
      end
    end
  end

  describe "listing tags" do
    it "counts, for each group, the saved insights splitting by it" do
      marta = create(:user, password: "correct horse battery")
      shops, people = [ "Shops", "People" ].map { create(:tag_group, user: marta, name: it) }
      create_list(:saved_insight, 2, user: marta, query: Insight.new(split: "group", group_id: shops.id).to_h)
      create(:saved_insight, query: { "split" => "group", "group_id" => people.id })
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags"

      expect(response.parsed_body["groups"].map { it.values_at("name", "saved_insight_count") }).to eq([ [ "People", 0 ], [ "Shops", 2 ] ])
    end

    it "says when each was last put on a transaction, and an edit that keeps a tag doesn't move it" do
      marta = create(:user, password: "correct horse battery")
      party, lidl, _unused = [ "Party", "Lidl", "Unused" ].map { create(:tag, user: marta, name: it) }
      rent = travel_to(Time.utc(2026, 10, 1, 12)) { create(:transaction, user: marta, tags: [ party ]) }
      travel_to(Time.utc(2026, 10, 5, 12)) { create(:transaction, user: marta, tags: [ party ]) }
      travel_to Time.utc(2026, 10, 9, 12)
      sign_in_as marta, password: "correct horse battery"
      patch "/api/transactions/#{rent.id}", params: { seen_currency: "PLN", amount: 100, kind: "expense", date: "2026-10-01", tag_ids: [ party.id, lidl.id ] }, as: :json

      get "/api/tags"

      expect(response.parsed_body["data"].to_h { [ it["name"], it["last_used_at"] ] })
        .to eq("Lidl" => "2026-10-09T12:00:00.000Z", "Party" => "2026-10-05T12:00:00.000Z", "Unused" => nil)
    end

    it "totals each tag's expenses, income and transactions over this month by default, in Warsaw time" do
      marta = create(:user, password: "correct horse battery")
      allegro = create(:tag, user: marta, name: "Allegro")
      [ [ 31_200, "expense", "2026-10-01" ], [ 8_900, "income", "2026-10-31" ], [ 500, "expense", "2026-09-30" ] ]
        .each { |amount, kind, date| create(:transaction, user: marta, amount:, kind:, date:, tags: [ allegro ]) }
      # 22:30 UTC on 30 September is already 1 October in Warsaw.
      travel_to Time.utc(2026, 9, 30, 22, 30)
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags"

      expect(response.parsed_body).to include(
        "data" => [ include("name" => "Allegro", "expense" => 31_200, "income" => 8_900, "transaction_count" => 2) ]
      )
    end

    it "totals the last 3 or 12 calendar months, this one included, and says which" do
      marta = create(:user, password: "correct horse battery")
      home = create(:tag, user: marta, name: "Home")
      [ "2025-11-30", "2025-12-01", "2026-08-31", "2026-09-01", "2026-11-14" ]
        .each_with_index { |date, index| create(:transaction, user: marta, amount: 10**index, date:, tags: [ home ]) }
      travel_to Time.utc(2026, 11, 14, 12)
      sign_in_as marta, password: "correct horse battery"

      totals = [ "3", "12" ].map { get("/api/tags", params: { period: it }) && response.parsed_body }

      expect(totals.map { [ it["meta"]["period"], it["data"].sole.values_at("expense", "transaction_count") ] })
        .to eq([ [ "3", [ 11_000, 2 ] ], [ "12", [ 11_110, 4 ] ] ])
    end

    it "counts a transaction in each of its tags, and sorts by expenses, then income, income-only tags last" do
      marta = create(:user, password: "correct horse battery")
      home, allegro, salary, gift = [ "Home", "Allegro", "Salary", "Gift", "Unused", "aardvark" ].map { create(:tag, user: marta, name: it) }
      [ [ 200_000, "expense", [ home, allegro ] ], [ 30_000, "expense", [ home ] ], [ 1_200, "expense", [ allegro ] ],
        [ 8_900, "income", [ allegro ] ], [ 820_000, "income", [ salary ] ], [ 5_000, "income", [ gift ] ] ]
        .each { |amount, kind, tags| create(:transaction, user: marta, amount:, kind:, tags:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags"

      expect(response.parsed_body["data"].map { it.values_at("name", "expense", "income", "transaction_count") }).to eq(
        [ [ "Home", 230_000, 0, 2 ], [ "Allegro", 201_200, 8_900, 3 ], [ "aardvark", 0, 0, 0 ], [ "Unused", 0, 0, 0 ], [ "Salary", 0, 820_000, 1 ], [ "Gift", 0, 5_000, 1 ] ]
      )
    end

    it "sorts tags with the same totals A–Z the Polish way, so Łódź sits between Kino and Zakupy" do
      marta = create(:user, password: "correct horse battery")
      [ "Zakupy", "Łódź", "kino" ].each { create(:tag, user: marta, name: it) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags"

      expect(response.parsed_body["data"].pluck("name")).to eq([ "kino", "Łódź", "Zakupy" ])
    end

    it "counts my untagged transactions over all time, whatever the period" do
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta, date: "2020-01-15")
      create(:transaction, user: marta)
      create(:transaction, user: marta, tags: [ create(:tag, user: marta) ])
      create(:transaction)
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags", params: { period: "1" }

      expect(response.parsed_body["meta"]).to eq("period" => "1", "untagged_count" => 2)
    end

    it "refuses a period other than 1, 3 or 12 months" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      statuses = [ "", "01", "6", "all", "2026-10" ].map { get("/api/tags", params: { period: it }) && response.status }
      get "/api/tags?period[]=3"

      expect(statuses << response.status).to eq([ 400, 400, 400, 400, 400, 400 ])
    end
  end

  describe "creating a tag" do
    it "refuses a name that is blank once trimmed, longer than 40 or holds a NUL, and a colour not on the palette" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      refusals = [ { name: "  \u00a0 " }, { name: "x" * 41 }, { name: "a\u0000b" }, { name: "Cinema", colour: "teal" } ].map do |body|
        post("/api/tags", params: body, as: :json) && [ response.status, response.parsed_body["errors"].keys ]
      end

      expect(refusals).to eq([ [ 422, [ "name" ] ], [ 422, [ "name" ] ], [ 422, [ "name" ] ], [ 422, [ "colour" ] ] ])
    end

    it "keeps a name of exactly 40 once trimmed, with a palette colour" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      post "/api/tags", params: { name: "\u00a0#{"x" * 40} ", colour: "mint" }, as: :json

      expect(response).to have_attributes(status: 201, parsed_body: include("name" => "x" * 40, "colour" => "mint"))
    end

    it "refuses a name that is missing or not a string, and a colour that is neither a string nor null" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      statuses = [ {}, { name: "" }, { name: 12 }, { name: [ "Cinema" ] }, { name: "Cinema", colour: [ "mint" ] }, { name: "Cinema", colour: { "x" => 1 } } ]
        .map { post("/api/tags", params: it, as: :json) && response.status }

      expect(statuses).to eq([ 400, 400, 400, 400, 400, 400 ])
    end

    it "keeps another user's tags out of reach: their name doesn't block mine, their id never reaches me" do
      theirs = create(:tag, name: "Groceries")
      marta = create(:user, password: "correct horse battery")
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags", params: { name: "groceries" }, as: :json

      expect(response).to have_attributes(status: 201, parsed_body: include("name" => "groceries").and(not_include("id" => theirs.id)))
    end

    it "keeps a name with Polish letters apart from the same name without them" do
      marta = create(:user, password: "correct horse battery")
      create(:tag, user: marta, name: "Zabka")
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags", params: { name: "Żabka" }, as: :json

      expect(response).to have_attributes(status: 201, parsed_body: include("name" => "Żabka"))
    end

    it "takes a name typed with a combining accent as the same name as its composed form" do
      marta = create(:user, password: "correct horse battery")
      create(:tag, user: marta, name: "\u017babka")
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags", params: { name: " z\u0307abka" }, as: :json

      expect(response).to have_attributes(status: 422, parsed_body: include("type" => "tag-name-taken"))
    end

    it "answers name taken when another request adds the name between the check and the insert" do
      marta = create(:user, password: "correct horse battery")
      sign_in_as marta, password: "correct horse battery"
      # The first lookup misses the other request's row, as if it was inserted just after.
      winner_id = nil
      allow(Tag).to receive(:find_by).and_wrap_original do |original, *args|
        next original.call(*args) if winner_id

        winner_id = Tag.insert_all([ { user_id: marta.id, name: "Cinema", normalized_name: "cinema" } ], returning: :id).first["id"] # rubocop:disable Rails/SkipsModelValidations -- the other request's row, straight to the table
        nil
      end

      post "/api/tags", params: { name: "CINEMA " }, as: :json

      expect(response).to have_attributes(status: 422, parsed_body: include("type" => "tag-name-taken", "existing_id" => winner_id))
    end
  end

  describe "grouping a tag" do
    it "says each tag's group, null for none" do
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta, name: "Shops")
      create(:tag, user: marta, name: "Lidl", tag_group: shops)
      create(:tag, user: marta, name: "Home")
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags"

      expect(response.parsed_body["data"].to_h { it.values_at("name", "group_id") }).to eq("Home" => nil, "Lidl" => shops.id)
    end

    it "creates a tag straight into one of my groups" do
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta, name: "Shops")
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags", params: { name: "Lidl", group_id: shops.id }, as: :json

      expect(response).to have_attributes(status: 201, parsed_body: include("name" => "Lidl", "group_id" => shops.id))
    end

    it "refuses a group_id on create that is neither an integer nor null" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      statuses = [ "1", [ 1 ], { "id" => 1 }, 1.5 ].map { post("/api/tags", params: { name: "Lidl", group_id: it }, as: :json) && response.status }

      expect([ statuses, Tag.count ]).to eq([ [ 400, 400, 400, 400 ], 0 ])
    end

    it "moves a tag out of its group with a null group_id" do
      marta = create(:user, password: "correct horse battery")
      lidl = create(:tag, user: marta, name: "Lidl", tag_group: create(:tag_group, user: marta))
      sign_in_as marta, password: "correct horse battery"

      patch "/api/tags/#{lidl.id}", params: { group_id: nil }, as: :json

      expect(response).to have_attributes(status: 200, parsed_body: include("id" => lidl.id, "group_id" => nil))
    end

    it "keeps the tag where it was when the group is another user's" do
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta, name: "Shops")
      lidl = create(:tag, user: marta, name: "Lidl", tag_group: shops)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/tags/#{lidl.id}", params: { group_id: create(:tag_group).id }, as: :json

      expect([ response.status, lidl.reload.tag_group_id ]).to eq([ 404, shops.id ])
    end

    it "refuses a group_id on update that is neither an integer nor null" do
      marta = create(:user, password: "correct horse battery")
      lidl = create(:tag, user: marta, name: "Lidl")
      sign_in_as marta, password: "correct horse battery"

      statuses = [ "1", [ 1 ], 1.5 ].map { patch("/api/tags/#{lidl.id}", params: { group_id: it }, as: :json) && response.status }

      expect(statuses).to eq([ 400, 400, 400 ])
    end
  end

  describe "editing a tag" do
    it "renames it and keeps its colour, group and transactions" do
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta, name: "Shops")
      lidl = create(:tag, user: marta, name: "Lidl", colour: "sky", tag_group: shops)
      create(:transaction, user: marta, amount: 4_860, tags: [ lidl ])
      sign_in_as marta, password: "correct horse battery"

      patch "/api/tags/#{lidl.id}", params: { name: " Lidl Polska " }, as: :json

      expect(response).to have_attributes(status: 200, parsed_body: include(
        "id" => lidl.id, "name" => "Lidl Polska", "colour" => "sky", "group_id" => shops.id, "expense" => 4_860, "transaction_count" => 1
      ))
    end

    it "takes a rename that only changes letter case as the same tag keeping a new spelling" do
      marta = create(:user, password: "correct horse battery")
      lidl = create(:tag, user: marta, name: "lidl")
      sign_in_as marta, password: "correct horse battery"

      patch "/api/tags/#{lidl.id}", params: { name: "LIDL" }, as: :json

      expect(response).to have_attributes(status: 200, parsed_body: include("id" => lidl.id, "name" => "LIDL"))
    end

    it "refuses a name that is blank once trimmed or over 40, and one that is empty or not a string" do
      marta = create(:user, password: "correct horse battery")
      lidl = create(:tag, user: marta, name: "Lidl")
      sign_in_as marta, password: "correct horse battery"

      statuses = [ " \u00a0", "x" * 41, "", 12, nil ].map { patch("/api/tags/#{lidl.id}", params: { name: it }, as: :json) && response.status }

      expect([ statuses, lidl.reload.name ]).to eq([ [ 422, 422, 400, 400, 400 ], "Lidl" ])
    end

    it "sets a colour, and a null colour clears it, leaving the name alone" do
      marta = create(:user, password: "correct horse battery")
      lidl = create(:tag, user: marta, name: "Lidl")
      sign_in_as marta, password: "correct horse battery"

      colours = [ "mint", nil ].map { patch("/api/tags/#{lidl.id}", params: { colour: it }, as: :json) && response.parsed_body.values_at("name", "colour") }

      expect(colours).to eq([ [ "Lidl", "mint" ], [ "Lidl", nil ] ])
    end

    it "refuses a colour off the palette, and one that is neither a string nor null" do
      marta = create(:user, password: "correct horse battery")
      lidl = create(:tag, user: marta, name: "Lidl", colour: "sky")
      sign_in_as marta, password: "correct horse battery"

      statuses = [ "teal", 3, [ "mint" ] ].map { patch("/api/tags/#{lidl.id}", params: { colour: it }, as: :json) && response.status }

      expect([ statuses, lidl.reload.colour ]).to eq([ [ 422, 400, 400 ], "sky" ])
    end
  end

  describe "deleting a tag named by saved insights" do
    it "takes it out of the plan and names it in broken" do
      marta = create(:user, password: "correct horse battery")
      party, wine = [ "Party", "Wine" ].map { create(:tag, user: marta, name: it) }
      saved = create(:saved_insight, user: marta, query: Insight.new(tag_ids: [ party.id, wine.id ]).to_h)
      sign_in_as marta, password: "correct horse battery"

      delete "/api/tags/#{party.id}"

      expect([ response.status, saved.reload.query["tag_ids"], saved.broken ]).to eq([ 204, [ wine.id ], { "tags" => [ "Party" ] } ])
    end

    it "records the last name of a tag renamed before it is deleted" do
      marta = create(:user, password: "correct horse battery")
      party = create(:tag, user: marta, name: "Party")
      saved = create(:saved_insight, user: marta, query: Insight.new(tag_ids: [ party.id ]).to_h)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/tags/#{party.id}", params: { name: "Parties" }, as: :json
      delete "/api/tags/#{party.id}"

      expect(saved.reload.broken).to eq({ "tags" => [ "Parties" ] })
    end

    it "names a split tag apart, adds to what was already broken, and lists the plan left with nothing to split by" do
      marta = create(:user, password: "correct horse battery")
      party = create(:tag, user: marta, name: "Party")
      saved = create(:saved_insight, user: marta, query: Insight.new(split: "tags", split_tag_ids: [ party.id ]).to_h, broken: { "split_tags" => [ "Bar" ] })
      sign_in_as marta, password: "correct horse battery"

      delete "/api/tags/#{party.id}"
      get "/api/saved_insights"

      expect([ response.status, saved.reload.query.values_at("split", "split_tag_ids"), saved.broken ])
        .to eq([ 200, [ "tags", [] ], { "split_tags" => [ "Bar", "Party" ] } ])
    end

    it "drops it from a deleted group's former tags without naming it" do
      marta = create(:user, password: "correct horse battery")
      lidl, orlen = create_list(:tag, 2, user: marta)
      broken = { "group" => { "name" => "Shops", "tag_ids" => [ lidl.id, orlen.id ] } }
      saved = create(:saved_insight, user: marta, query: Insight.new.to_h.merge(split: "group"), broken:)
      sign_in_as marta, password: "correct horse battery"

      delete "/api/tags/#{lidl.id}"

      expect(saved.reload.broken).to eq({ "group" => { "name" => "Shops", "tag_ids" => [ orlen.id ] } })
    end

    it "leaves the saved insights not naming it as they were" do
      marta = create(:user, password: "correct horse battery")
      party, wine = create_list(:tag, 2, user: marta)
      saved = create(:saved_insight, user: marta, query: Insight.new(tag_ids: [ wine.id ]).to_h)
      sign_in_as marta, password: "correct horse battery"

      delete "/api/tags/#{party.id}"

      expect([ saved.reload.query["tag_ids"], saved.broken ]).to eq([ [ wine.id ], nil ])
    end
  end

  describe "showing a tag" do
    it "counts the saved insights filtering or splitting by it, and no other tag's or user's" do
      marta = create(:user, password: "correct horse battery")
      party, wine = create_list(:tag, 2, user: marta)
      create(:saved_insight, user: marta, query: Insight.new(tag_ids: [ party.id ]).to_h)
      create(:saved_insight, user: marta, query: Insight.new(split: "tags", split_tag_ids: [ wine.id, party.id ]).to_h)
      create(:saved_insight, user: marta, query: Insight.new(tag_ids: [ wine.id ]).to_h)
      create(:saved_insight, query: { "tag_ids" => [ party.id ] })
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags/#{party.id}"

      expect(response.parsed_body["saved_insight_count"]).to eq(2)
    end

    it "lists its budgets over every timing, oldest start first, and no other tag's" do
      marta = create(:user, password: "correct horse battery")
      groceries = create(:tag, user: marta)
      [ [ 42, "2026-12-01", "2026-12-31", 30_000 ], [ 41, "2026-01-01", "2026-01-31", 20_000 ] ]
        .each { |id, starts_on, ends_on, amount| create(:budget, id:, user: marta, tag: groceries, starts_on:, ends_on:, amount:) }
      create(:budget, user: marta)
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags/#{groceries.id}"

      expect(response.parsed_body["budgets"].map { it.values_at("id", "starts_on", "ends_on", "amount") })
        .to eq([ [ 41, "2026-01-01", "2026-01-31", 20_000 ], [ 42, "2026-12-01", "2026-12-31", 30_000 ] ])
    end

    it "counts its subscriptions of every status, and no other tag's" do
      marta = create(:user, password: "correct horse battery")
      gym, other = create_list(:tag, 2, user: marta)
      %w[ active paused cancelled ].each { create(:subscription, user: marta, status: it, tags: [ gym ]) }
      create(:subscription, user: marta, tags: [ other ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags/#{gym.id}"

      expect(response.parsed_body["subscription_count"]).to eq(3)
    end

    it "follows Warsaw's calendar: 23:30 UTC on 30 November is already December" do
      travel_to Time.utc(2026, 11, 30, 23, 30)
      marta = create(:user, password: "correct horse battery")
      lidl = create(:tag, user: marta, name: "Lidl")
      [ [ 300, "2026-12-01" ], [ 200, "2026-07-01" ], [ 100, "2026-06-30" ] ]
        .each { |amount, date| create(:transaction, user: marta, amount:, date:, tags: [ lidl ]) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags/#{lidl.id}"

      expect(response.parsed_body["months"].map { it.values_at("month", "expense") })
        .to eq([ [ "2026-07", 200 ], [ "2026-08", 0 ], [ "2026-09", 0 ], [ "2026-10", 0 ], [ "2026-11", 0 ], [ "2026-12", 300 ] ])
    end

    it "lists the tags it shares transactions with this month by default, not itself" do
      travel_to Time.utc(2026, 11, 14, 12)
      marta = create(:user, password: "correct horse battery")
      lidl, groceries, party = [ "Lidl", "Groceries", "Party" ].map { create(:tag, user: marta, name: it) }
      [ [ [ lidl, groceries ], "2026-11-02" ], [ [ lidl, party ], "2026-10-31" ], [ [ groceries, party ], "2026-11-03" ] ]
        .each { |tags, date| create(:transaction, user: marta, date:, tags:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags/#{lidl.id}"

      expect(response.parsed_body["often_with"].map { it.values_at("name", "transaction_count") }).to eq([ [ "Groceries", 1 ] ])
    end

    it "lists the tags it shares transactions with over 3 months, most first, then A–Z the Polish way" do
      travel_to Time.utc(2026, 11, 14, 12)
      marta = create(:user, password: "correct horse battery")
      lidl, groceries, zakupy, lodz, party = [ "Lidl", "Groceries", "Zakupy", "Łódź", "Party" ].map { create(:tag, user: marta, name: it) }
      [ [ [ lidl, groceries ], "2026-11-02" ], [ [ lidl, groceries, zakupy ], "2026-10-02" ], [ [ lidl, lodz, party ], "2026-09-15" ],
        [ [ lidl, zakupy, lodz ], "2026-09-10" ], [ [ lidl, party ], "2026-08-31" ] ]
        .each { |tags, date| create(:transaction, user: marta, date:, tags:) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags/#{lidl.id}", params: { period: "3" }

      expect(response.parsed_body["often_with"].map { it.values_at("name", "transaction_count") })
        .to eq([ [ "Groceries", 2 ], [ "Łódź", 2 ], [ "Zakupy", 2 ], [ "Party", 1 ] ])
    end

    it "shows the 3 newest transactions with all their tags, and counts every transaction over all time" do
      travel_to Time.utc(2026, 11, 14, 12)
      marta = create(:user, password: "correct horse battery")
      lidl, party = [ "Lidl", "Party" ].map { create(:tag, user: marta, name: it) }
      [ [ "Old", "2020-01-01" ], [ "Wine", "2026-10-02" ], [ "Drinks", "2026-11-09" ], [ "Weekend", "2026-10-02" ], [ "Bread", "2026-09-01" ] ]
        .each { |description, date| create(:transaction, user: marta, description:, date:, tags: [ lidl, party ]) }
      create(:transaction, user: marta, tags: [ party ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags/#{lidl.id}"

      expect([ response.parsed_body["transaction_count"], response.parsed_body["recent"].map { [ it["description"], it["tags"].pluck("name").sort ] } ])
        .to eq([ 5, [ [ "Drinks", [ "Lidl", "Party" ] ], [ "Weekend", [ "Lidl", "Party" ] ], [ "Wine", [ "Lidl", "Party" ] ] ] ])
    end

    # The budget for a read (X-17): the session, its user, charges due, then the panel, a charge among the newest included.
    it "reads the whole panel in at most 11 statements" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      bills, party = create_list(:tag, 2, user: marta)
      create(:subscription, user: marta, next_charge_on: "2026-12-05", tags: [ bills ])
      DueCharges.record(marta)
      [ create(:transaction, user: marta, date: "2026-12-01", tags: [ bills, party ]), create(:budget, user: marta, tag: bills) ]
      create(:saved_insight, user: marta, query: Insight.new(tag_ids: [ bills.id ]).to_h)
      sign_in_as marta, password: "correct horse battery"

      statements = count_queries { get "/api/tags/#{bills.id}" }

      expect([ response.parsed_body.values_at("transaction_count", "subscription_count", "saved_insight_count"), statements ]).to match([ [ 2, 1, 1 ], be <= 11 ])
    end
  end

  describe "listing tag groups" do
    it "totals a group counting each transaction once, even one carrying two of its tags, over the period" do
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta, name: "Shops")
      lidl, zabka, home = [ [ "Lidl", shops ], [ "Żabka", shops ], [ "Home", nil ] ].map { |name, group| create(:tag, user: marta, name:, tag_group: group) }
      [ [ 4_000, "expense", [ lidl, zabka ] ], [ 1_500, "expense", [ lidl ] ], [ 1_500, "expense", [ zabka, home ] ], [ 900, "income", [ lidl, zabka ] ],
        [ 70_000, "expense", [ home ] ], [ 8_000, "expense", [ lidl ], "2026-09-30" ] ]
        .each { |amount, kind, tags, date| create(:transaction, user: marta, amount:, kind:, tags:, date: date || "2026-10-10") }
      travel_to Time.utc(2026, 10, 14, 12)
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags"

      expect(response.parsed_body["groups"]).to eq([ { "id" => shops.id, "name" => "Shops", "expense" => 7_000, "income" => 900, "transaction_count" => 4, "saved_insight_count" => 0 } ])
    end

    it "lists only my groups, A–Z the Polish way, an empty one at zero" do
      marta = create(:user, password: "correct horse battery")
      [ "Zakupy", "Łódź", "kino" ].each { create(:tag_group, user: marta, name: it) }
      create(:tag_group, name: "Aardvark")
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags"

      expect(response.parsed_body["groups"].map { it.values_at("name", "expense", "income", "transaction_count") })
        .to eq([ [ "kino", 0, 0, 0 ], [ "Łódź", 0, 0, 0 ], [ "Zakupy", 0, 0, 0 ] ])
    end

    it "lists a group whose tags have nothing in the period at zero" do
      travel_to Time.utc(2026, 10, 14, 12)
      marta = create(:user, password: "correct horse battery")
      shops = create(:tag_group, user: marta, name: "Shops")
      create(:transaction, user: marta, amount: 8_000, date: "2026-09-30", tags: [ create(:tag, user: marta, tag_group: shops) ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags"

      expect(response.parsed_body["groups"].map { it.values_at("name", "expense", "income", "transaction_count") }).to eq([ [ "Shops", 0, 0, 0 ] ])
    end
  end

  describe "in the user's time zone" do
    it "totals their month by default: Auckland is already in November at 12:00 UTC on 31 October" do
      aroha = create(:user, password: "correct horse battery", time_zone: "Pacific/Auckland")
      koha = create(:tag, user: aroha, name: "Koha")
      [ [ 300, "2026-11-01" ], [ 200, "2026-10-31" ] ].each { |amount, date| create(:transaction, user: aroha, amount:, date:, tags: [ koha ]) }
      travel_to Time.utc(2026, 10, 31, 12)
      sign_in_as aroha, password: "correct horse battery"

      get "/api/tags"

      expect(response.parsed_body["data"]).to match([ include("name" => "Koha", "expense" => 300, "transaction_count" => 1) ])
    end
  end
end
