# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Saved insights", type: :request do
  path "/api/saved_insights" do
    get "Lists the signed-in user's saved insights: pinned first in pin order, then the rest newest first" do
      tags "Insights"
      operationId "listSavedInsights"
      produces "application/json", "application/problem+json"

      response "200", "only mine, each with its plan, and what a delete took from it" do
        schema "$ref" => "#/components/schemas/SavedInsightList"

        before do
          marta = create(:user, password: "correct horse battery")
          create(:saved_insight, id: 30, user: marta, name: "Party by shop", created_at: 1.day.ago,
                                 query: Insight::DEFAULTS.merge(split: "group"), broken: { tags: [ "Party" ], group: { name: "Shops", tag_ids: [ 8 ] } })
          create(:saved_insight, id: 31, user: marta, name: "Food by Shops", query: Insight.new(tag_ids: [ 7 ]).to_h)
          create(:saved_insight, name: "Someone else's")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body["data"]).to match(
            [ {
              "id" => 31, "name" => "Food by Shops", "broken" => nil, "pinned" => false,
              "query" => { "metric" => "spend", "tag_ids" => [ 7 ], "untagged" => false, "split" => "none", "group_id" => nil, "split_tag_ids" => [],
                           "range" => "last_3_months", "interval" => "total", "forecast" => false }
            }, include("id" => 30, "broken" => { "tags" => [ "Party" ], "group" => { "name" => "Shops", "tag_ids" => [ 8 ] } }) ]
          )
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"

        run_test!
      end
    end

    post "Saves the plan on screen under a name" do
      tags "Insights"
      operationId "createSavedInsight"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :saved_insight, in: :body, schema: { "$ref" => "#/components/schemas/SavedInsightInput" }

      response "201", "saved, the name trimmed and the plan's defaults written out" do
        schema "$ref" => "#/components/schemas/SavedInsight"
        let(:saved_insight) { { name: "  Food by Shops ", query: { tag_ids: [ 7 ], split: "group", group_id: 2 } } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 7, user: marta, name: "Food")
          create(:tag_group, id: 2, user: marta, name: "Shops")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body).to include(
            "name" => "Food by Shops", "broken" => nil, "pinned" => false,
            "query" => { "metric" => "spend", "tag_ids" => [ 7 ], "untagged" => false, "split" => "group", "group_id" => 2, "split_tag_ids" => [],
                         "range" => "last_3_months", "interval" => "total", "forecast" => false }
          )
        end
      end

      response "422", "the name is taken, ignoring letter case and spaces around it" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:saved_insight) { { name: "food by shops ", query: {} } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:saved_insight, user: marta, name: "Food by Shops")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body["errors"], SavedInsight.count ]).to eq([ { "name" => [ "You already have an insight named “Food by Shops”." ] }, 1 ])
        end
      end

      response "400", "a plan the page doesn't offer, as GET /api/insight refuses it" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:saved_insight) { { name: "All time, weekly", query: { range: "all_time", interval: "week" } } }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! do |response|
          expect([ response.parsed_body["errors"], SavedInsight.count ]).to eq([ { "interval" => [ "isn’t one the page offers" ] }, 0 ])
        end
      end

      response "404", "a tag in the plan that is gone or another user's: type tag-not-found" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:saved_insight) { { name: "Food", query: { tag_ids: [ 4242 ] } } }

        before do
          create(:tag, id: 4242)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body["type"], SavedInsight.count ]).to eq([ "tag-not-found", 0 ])
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:saved_insight) { { name: "Food", query: {} } }

        run_test!
      end
    end
  end

  path "/api/saved_insights/{id}" do
    parameter name: :id, in: :path, schema: { type: :integer }

    patch "Renames, pins, unpins or fixes one of the signed-in user's saved insights" do
      tags "Insights"
      operationId "updateSavedInsight"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :saved_insight, in: :body, schema: { "$ref" => "#/components/schemas/SavedInsightUpdate" }

      response "200", "pinned" do
        schema "$ref" => "#/components/schemas/SavedInsight"
        let(:id) { 31 }
        let(:saved_insight) { { pinned: true } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:saved_insight, id: 31, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body["pinned"]).to be(true)
        end
      end

      response "422", "a fifth pin or an invalid or taken name" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }
        let(:saved_insight) { { pinned: true } }

        before do
          marta = create(:user, password: "correct horse battery")
          create_list(:saved_insight, 4, :pinned, user: marta)
          create(:saved_insight, id: 31, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body["errors"], SavedInsight.pinned.count ]).to eq([ { "pinned" => [ "Up to four insights can be pinned." ] }, 4 ])
        end
      end

      response "400", "missing change or a pin combined with another change" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }
        let(:saved_insight) { { pinned: true, query: {} } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:saved_insight, id: 31, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test!
      end

      response "404", "another user's saved insight" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }
        let(:saved_insight) { { pinned: true } }

        before do
          create(:saved_insight, id: 31)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do
          expect(SavedInsight.find(31).pinned?).to be(false)
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }
        let(:saved_insight) { { pinned: true } }

        run_test!
      end
    end

    delete "Deletes one of the signed-in user's saved insights; its transactions don't change" do
      tags "Insights"
      operationId "deleteSavedInsight"
      produces "application/problem+json"

      response "204", "deleted, gone from the list" do
        let(:id) { 31 }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:saved_insight, id: 31, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do
          get "/api/saved_insights"
          expect(response.parsed_body).to eq("data" => [])
        end
      end

      response "404", "another user's saved insight" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }

        before do
          create(:saved_insight, id: 31)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! do
          expect(SavedInsight.exists?(31)).to be(true)
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { 31 }

        run_test!
      end
    end
  end

  describe "GET /api/saved_insights" do
    it "lists the pinned first in the order they were pinned, then the rest newest first" do
      marta = create(:user, password: "correct horse battery")
      travel_to(Time.utc(2026, 10, 1)) { create(:saved_insight, user: marta, name: "Oldest") }
      travel_to(Time.utc(2026, 10, 2)) { create(:saved_insight, user: marta, name: "Pinned second", pinned_at: Time.utc(2026, 10, 9)) }
      travel_to(Time.utc(2026, 10, 3)) { create(:saved_insight, user: marta, name: "Newest") }
      travel_to(Time.utc(2026, 10, 4)) { create(:saved_insight, user: marta, name: "Pinned first", pinned_at: Time.utc(2026, 10, 8)) }
      sign_in_as marta, password: "correct horse battery"

      get "/api/saved_insights"

      expect(response.parsed_body["data"].pluck("name")).to eq([ "Pinned first", "Pinned second", "Newest", "Oldest" ])
    end
  end

  describe "POST /api/saved_insights" do
    def save(name, query)
      post "/api/saved_insights", params: { name:, query: }, as: :json
    end

    it "refuses a 51st" do
      marta = create(:user, password: "correct horse battery")
      create_list(:saved_insight, 50, user: marta)
      sign_in_as marta, password: "correct horse battery"

      save("One more", {})

      expect([ response.status, response.parsed_body["errors"], marta.saved_insights.count ])
        .to eq([ 422, { "base" => [ "You have 50 saved insights. Delete one to save another." ] }, 50 ])
    end

    it "refuses another user's group as tag-group-not-found" do
      create(:tag_group, id: 2)
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      save("Spend by Shops", { split: "group", group_id: 2 })

      expect([ response.status, response.parsed_body["type"], SavedInsight.count ]).to eq([ 404, "tag-group-not-found", 0 ])
    end

    it "refuses another user's split tag as tag-not-found" do
      marta = create(:user, password: "correct horse battery")
      create(:tag, id: 7, user: marta)
      create(:tag, id: 8)
      sign_in_as marta, password: "correct horse battery"

      save("Lidl vs Biedronka", { split: "tags", split_tag_ids: [ 7, 8 ] })

      expect([ response.status, response.parsed_body["type"] ]).to eq([ 404, "tag-not-found" ])
    end

    it "refuses a plan that isn't an object, or a key the plan doesn't have" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      statuses = [ "spend", { colour: "mint" } ].map { save("Food", it).then { response.status } }

      expect(statuses).to eq([ 400, 400 ])
    end

    it "refuses a name that is empty once trimmed, over 60 characters or holds a NUL, as a field error" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      refusals = [ "   ", "a" * 61, "a\u0000b" ].map { save(it, {}).then { [ response.status, response.parsed_body["errors"].keys ] } }

      expect(refusals).to eq([ [ 422, [ "name" ] ] ] * 3)
    end
  end

  describe "PATCH /api/saved_insights/:id" do
    def change(saved, **body)
      patch "/api/saved_insights/#{saved.id}", params: body, as: :json
    end

    it "renames in place, keeping a broken plan and its pin" do
      marta = create(:user, password: "correct horse battery")
      saved = create(:saved_insight, :pinned, user: marta, broken: { tags: [ "Party" ] })
      original = saved.attributes.slice("query", "broken", "pinned_at")
      sign_in_as marta, password: "correct horse battery"

      change(saved, name: "  Friday nights  ")

      expect([ response.status, response.parsed_body["name"], saved.reload.attributes ])
        .to match([ 200, "Friday nights", include(original.merge("name" => "Friday nights")) ])
    end

    it "refuses a rename to another of the user's names, ignoring case and surrounding spaces" do
      marta = create(:user, password: "correct horse battery")
      saved = create(:saved_insight, user: marta, name: "Food")
      create(:saved_insight, user: marta, name: "Groceries")
      sign_in_as marta, password: "correct horse battery"

      change(saved, name: " groceries ")

      expect([ response.status, response.parsed_body["errors"], saved.reload.name ])
        .to eq([ 422, { "name" => [ "You already have an insight named “Groceries”." ] }, "Food" ])
    end

    it "checks the same name rules on rename as on save" do
      marta = create(:user, password: "correct horse battery")
      saved = create(:saved_insight, user: marta, name: "Food")
      sign_in_as marta, password: "correct horse battery"

      statuses = [ " ", "a" * 61, "a\u0000b", false, nil ].map { change(saved, name: it).then { response.status } }

      expect([ statuses, saved.reload.name ]).to eq([ [ 422, 422, 422, 400, 400 ], "Food" ])
    end

    it "does not treat a malformed fix or pin as a rename" do
      marta = create(:user, password: "correct horse battery")
      saved = create(:saved_insight, user: marta, name: "Food")
      sign_in_as marta, password: "correct horse battery"

      statuses = [ { query: nil }, { pinned: nil }, { broken: nil } ].map { change(saved, name: "New", **it).then { response.status } }

      expect([ statuses, saved.reload.name ]).to eq([ [ 400, 400, 400 ], "Food" ])
    end

    it "cannot rename another user's insight" do
      saved = create(:saved_insight, name: "Food")
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      change(saved, name: "Groceries")

      expect([ response.status, saved.reload.name ]).to eq([ 404, "Food" ])
    end

    it "unpins a pinned one without checking its plan" do
      marta = create(:user, password: "correct horse battery")
      saved = create(:saved_insight, :pinned, user: marta, query: Insight.new(split: "tags", split_tag_ids: [ 4242 ]).to_h)
      sign_in_as marta, password: "correct horse battery"

      change(saved, pinned: false)

      expect([ response.status, response.parsed_body["pinned"] ]).to eq([ 200, false ])
    end

    it "unpins one a tag delete left splitting by nothing, keeping it broken" do
      marta = create(:user, password: "correct horse battery")
      party = create(:tag, user: marta, name: "Party")
      saved = create(:saved_insight, :pinned, user: marta, query: Insight.new(split: "tags", split_tag_ids: [ party.id ]).to_h)
      sign_in_as marta, password: "correct horse battery"
      delete "/api/tags/#{party.id}"

      change(saved, pinned: false)

      expect([ response.status, response.parsed_body.values_at("pinned", "broken") ]).to eq([ 200, [ false, { "split_tags" => [ "Party" ] } ] ])
    end

    it "keeps a pinned one's place when it is pinned again" do
      marta = create(:user, password: "correct horse battery")
      saved = create(:saved_insight, user: marta, pinned_at: Time.utc(2026, 10, 8))
      sign_in_as marta, password: "correct horse battery"

      change(saved, pinned: true)

      expect(saved.reload.pinned_at).to eq(Time.utc(2026, 10, 8))
    end

    it "replaces the plan with a fixed one, checked, and clears broken" do
      marta = create(:user, password: "correct horse battery")
      create(:tag, id: 7, user: marta)
      saved = create(:saved_insight, user: marta, broken: { tags: [ "Party" ] })
      sign_in_as marta, password: "correct horse battery"

      change(saved, query: { tag_ids: [ 7 ] })

      expect([ response.status, response.parsed_body["broken"], response.parsed_body.dig("query", "tag_ids") ]).to eq([ 200, nil, [ 7 ] ])
    end

    it "renames a fixed one when a name comes with its plan, keeping the old name when the new one is taken" do
      marta = create(:user, password: "correct horse battery")
      create(:tag, id: 7, user: marta)
      saved, other, = [ "Lidl, monthly", "Lidl, monthly 2", "Groceries" ].map { create(:saved_insight, user: marta, name: it, broken: { tags: [ "Lidl" ] }) }
      sign_in_as marta, password: "correct horse battery"

      change(saved, query: { tag_ids: [ 7 ] }, name: "Groceries, monthly", expected_name: saved.name)
      renamed = response.parsed_body["name"]
      change(other, query: { tag_ids: [ 7 ] }, name: "groceries", expected_name: other.name)

      expect([ renamed, response.status, response.parsed_body.values_at("name", "broken") ])
        .to eq([ "Groceries, monthly", 200, [ "Lidl, monthly 2", nil ] ])
    end

    it "refuses an automatic rename without the name the page saw" do
      marta = create(:user, password: "correct horse battery")
      saved = create(:saved_insight, user: marta, name: "Custom")
      sign_in_as marta, password: "correct horse battery"

      change(saved, query: {}, name: "Spend")

      expect([ response.status, saved.reload.name ]).to eq([ 400, "Custom" ])
    end

    it "refuses a name sent with a pin" do
      marta = create(:user, password: "correct horse battery")
      saved = create(:saved_insight, user: marta)
      sign_in_as marta, password: "correct horse battery"

      change(saved, pinned: true, name: "New")

      expect(response.status).to eq(400)
    end

    it "refuses a fixed plan naming another user's tag, and keeps the old one" do
      marta = create(:user, password: "correct horse battery")
      create(:tag, id: 8)
      saved = create(:saved_insight, user: marta)
      sign_in_as marta, password: "correct horse battery"

      change(saved, query: { tag_ids: [ 8 ] })

      expect([ response.status, saved.reload.query["tag_ids"] ]).to eq([ 404, [] ])
    end

    it "refuses pinned that isn't true or false" do
      marta = create(:user, password: "correct horse battery")
      saved = create(:saved_insight, user: marta)
      sign_in_as marta, password: "correct horse battery"

      change(saved, pinned: "yes")

      expect(response.status).to eq(400)
    end

    describe "concurrent edits" do
      self.use_transactional_tests = false

      after { [ SavedInsight, Session, User ].each(&:delete_all) }

      it "repairs the plan but keeps a custom name committed while waiting for the lock" do
        marta = create(:user, password: "correct horse battery")
        saved = create(:saved_insight, user: marta, name: "Party", broken: { tags: [ "Party" ] })
        sign_in_as marta, password: "correct horse battery"

        while_app_write(holds: -> { saved.rename!("Custom") }) do
          change(saved, query: {}, name: "Spend", expected_name: "Party")
        end

        expect([ response.status, saved.reload.name, saved.broken ]).to eq([ 200, "Custom", nil ])
      end

      it "waits for another pin to take the fourth place, then refuses the fifth" do
        marta = create(:user, password: "correct horse battery")
        create_list(:saved_insight, 3, :pinned, user: marta)
        fourth, fifth = create_list(:saved_insight, 2, user: marta)
        sign_in_as marta, password: "correct horse battery"
        pin_fourth = lambda do |holder|
          holder.select_value("SELECT id FROM users WHERE id = $1 FOR UPDATE", "Lock", [ marta.id ])
          holder.exec_query("UPDATE saved_insights SET pinned_at = now() WHERE id = $1", "Pin", [ fourth.id ])
        end

        while_another_write(holds: pin_fourth) { change(fifth, pinned: true) }

        expect([ response.status, SavedInsight.pinned.count ]).to eq([ 422, 4 ])
      end
    end
  end

  it "refuses a key that isn't part of a plan, so a plan can't switch off its own checks" do
    sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

    post "/api/saved_insights", params: { name: "All time, daily", query: { range: "all_time", interval: "day", runnable: false } }, as: :json

    expect([ response.status, response.parsed_body["errors"].keys, SavedInsight.count ]).to eq([ 400, [ "runnable" ], 0 ])
  end
end
