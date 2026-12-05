# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Tag merges", type: :request do
  path "/api/tags/{tag_id}/merges" do
    parameter name: :tag_id, in: :path, schema: { type: :integer }, description: "The tag merged away"

    # rswag reads request bodies from `let`; each holds only the literal it sends.
    post "Merges one of the signed-in user's tags into another: its transactions, budgets and subscriptions get the target (which keeps its own budget for the same dates), then it is deleted" do
      tags "Tags"
      operationId "mergeTag"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :merge, in: :body, schema: { "$ref" => "#/components/schemas/TagMergeInput" }

      response "201", "merged: the target, with its totals this month" do
        schema "$ref" => "#/components/schemas/Tag"
        let(:tag_id) { 4242 }
        let(:merge) { { target_id: 77 } }

        before do
          marta = create(:user, password: "correct horse battery")
          restaurant, eating_out, wine = [ 4242, 77, 78 ].map { create(:tag, id: it, user: marta) }
          create(:transaction, id: 501, user: marta, amount: 3_000, tags: [ restaurant, wine ])
          create(:transaction, id: 502, user: marta, amount: 1_000, tags: [ restaurant, eating_out ])
          create(:transaction, id: 503, user: marta, amount: 500, tags: [ eating_out ])
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body.values_at("id", "expense", "transaction_count"), Tag.exists?(4242),
                   [ 501, 502, 503 ].map { Transaction.find(it).tag_ids.sort } ])
            .to eq([ [ 77, 4_500, 3 ], false, [ [ 77, 78 ], [ 77 ], [ 77 ] ] ])
        end
      end

      response "404", "the tag merged away is another user's" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:tag_id) { 4242 }
        let(:merge) { { target_id: 77 } }

        before do
          create(:tag, id: 4242)
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 77, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do
          expect(Tag.exists?(4242)).to be(true)
        end
      end

      response "422", "a tag can't merge into itself" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:tag_id) { 4242 }
        let(:merge) { { target_id: 4242 } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:transaction, user: marta, tags: [ create(:tag, id: 4242, user: marta) ])
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body["errors"].keys, Tag.find(4242).transaction_tags.count ]).to eq([ [ "target_id" ], 1 ])
        end
      end

      response "400", "target_id is missing or not an integer" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:tag_id) { 4242 }
        let(:merge) { { target_id: "77" } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 4242, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:tag_id) { 4242 }
        let(:merge) { { target_id: 77 } }

        run_test!
      end
    end
  end

  describe "merging a tag" do
    it "keeps both tags when the target is another user's" do
      theirs = create(:tag)
      marta = create(:user, password: "correct horse battery")
      party = create(:tag, user: marta, name: "Party")
      create(:transaction, user: marta, tags: [ party ])
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{party.id}/merges", params: { target_id: theirs.id }, as: :json

      expect([ response.status, party.reload.transaction_tags.count, theirs.reload.transaction_tags.count ]).to eq([ 404, 1, 0 ])
    end

    it "keeps when each moved transaction got the source as when it got the target, so recently used holds" do
      marta = create(:user, password: "correct horse battery")
      restaurant, eating_out = [ "Restaurant", "Eating out" ].map { create(:tag, user: marta, name: it) }
      travel_to(Time.utc(2026, 10, 1, 12)) { create(:transaction, user: marta, tags: [ restaurant ]) }
      travel_to Time.utc(2026, 11, 14, 12)
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{restaurant.id}/merges", params: { target_id: eating_out.id }, as: :json

      expect(eating_out.transaction_tags.sole.created_at).to eq(Time.utc(2026, 10, 1, 12))
    end

    it "moves the source's budgets to the target, which then count the merged transactions" do
      travel_to Time.utc(2026, 10, 20, 12)
      marta = create(:user, password: "correct horse battery")
      restaurant, eating_out = [ create(:tag, user: marta), create(:tag, user: marta, name: "Eating out") ]
      [ [ 41, "2026-10-01", "2026-10-31" ], [ 42, "2026-11-01", "2026-11-30" ] ]
        .each { |id, starts_on, ends_on| create(:budget, id:, user: marta, tag: restaurant, starts_on:, ends_on:) }
      create(:transaction, user: marta, amount: 4_500, date: "2026-10-12", tags: [ restaurant ])
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{restaurant.id}/merges", params: { target_id: eating_out.id }, as: :json
      get "/api/budgets"

      expect([ Budget.where(id: [ 41, 42 ]).pluck(:tag_id).uniq, response.parsed_body["data"].map { it.values_at("id", "tag", "spent") } ]).to eq([ [ eating_out.id ], [ [ 41, { "id" => eating_out.id, "name" => "Eating out", "colour" => nil }, 4_500 ] ] ])
    end

    it "keeps the target's budget when both have one for the same dates, and removes the source's" do
      marta = create(:user, password: "correct horse battery")
      restaurant, eating_out = create_list(:tag, 2, user: marta)
      create(:budget, id: 41, user: marta, tag: restaurant, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 20_000)
      create(:budget, id: 51, user: marta, tag: eating_out, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 60_000)
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{restaurant.id}/merges", params: { target_id: eating_out.id }, as: :json

      expect([ response.status, Budget.pluck(:id, :tag_id, :amount) ]).to eq([ 201, [ [ 51, eating_out.id, 60_000 ] ] ])
    end

    it "moves a budget sharing only its start with one of the target's and only its end with another" do
      marta = create(:user, password: "correct horse battery")
      restaurant, eating_out = create_list(:tag, 2, user: marta)
      create(:budget, id: 41, user: marta, tag: restaurant, starts_on: "2026-10-01", ends_on: "2026-12-31")
      create(:budget, id: 51, user: marta, tag: eating_out, starts_on: "2026-10-01", ends_on: "2026-10-31")
      create(:budget, id: 52, user: marta, tag: eating_out, starts_on: "2026-12-01", ends_on: "2026-12-31")
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{restaurant.id}/merges", params: { target_id: eating_out.id }, as: :json

      expect(Budget.order(:id).pluck(:id, :tag_id)).to eq([ [ 41, eating_out.id ], [ 51, eating_out.id ], [ 52, eating_out.id ] ])
    end

    it "gives the target to the source's subscriptions, keeping one link where a subscription has both" do
      marta = create(:user, password: "correct horse battery")
      restaurant, eating_out, wine = [ "Restaurant", "Eating out", "Wine" ].map { create(:tag, user: marta, name: it) }
      dinners = create(:subscription, user: marta, tags: [ restaurant, wine ])
      both = create(:subscription, user: marta, tags: [ restaurant, eating_out ])
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{restaurant.id}/merges", params: { target_id: eating_out.id }, as: :json

      expect([ response.status, [ dinners, both ].map { it.subscription_tags.pluck(:tag_id).sort } ])
        .to eq([ 201, [ [ eating_out.id, wine.id ].sort, [ eating_out.id ] ] ])
    end

    it "leaves a subscription at 5 tags when it swaps the source for the target" do
      marta = create(:user, password: "correct horse battery")
      restaurant, eating_out, *others = create_list(:tag, 6, user: marta)
      full = create(:subscription, user: marta, tags: [ restaurant, *others ])
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{restaurant.id}/merges", params: { target_id: eating_out.id }, as: :json

      expect(full.subscription_tags.pluck(:tag_id).sort).to eq([ eating_out, *others ].map(&:id).sort)
    end

    it "leaves another user's subscriptions alone" do
      their_tag = create(:tag)
      theirs = create(:subscription, user: their_tag.user, tags: [ their_tag ])
      marta = create(:user, password: "correct horse battery")
      restaurant, eating_out = create_list(:tag, 2, user: marta)
      create(:subscription, user: marta, tags: [ restaurant ])
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{restaurant.id}/merges", params: { target_id: eating_out.id }, as: :json

      expect([ response.status, theirs.subscription_tags.pluck(:tag_id) ]).to eq([ 201, [ their_tag.id ] ])
    end

    it "leaves the tag's budgets where they were when the target is another user's" do
      theirs = create(:tag)
      marta = create(:user, password: "correct horse battery")
      party = create(:tag, user: marta)
      create(:budget, id: 41, user: marta, tag: party)
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{party.id}/merges", params: { target_id: theirs.id }, as: :json

      expect([ response.status, Budget.find(41).tag_id ]).to eq([ 404, party.id ])
    end

    it "leaves the tag's budgets where they were when it is merged into itself" do
      marta = create(:user, password: "correct horse battery")
      party = create(:tag, user: marta)
      create(:budget, id: 41, user: marta, tag: party)
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{party.id}/merges", params: { target_id: party.id }, as: :json

      expect([ response.status, Budget.find(41).tag_id ]).to eq([ 422, party.id ])
    end
  end

  describe "merging a tag named by saved insights" do
    it "moves the saved plans' tags to the target, in the place the source had" do
      marta = create(:user, password: "correct horse battery")
      wine, restaurant, eating_out = [ "Wine", "Restaurant", "Eating out" ].map { create(:tag, user: marta, name: it) }
      saved = create(:saved_insight, user: marta, query: Insight.new(tag_ids: [ wine.id, restaurant.id ]).to_h)
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{restaurant.id}/merges", params: { target_id: eating_out.id }, as: :json

      expect([ response.status, saved.reload.query["tag_ids"], saved.broken ]).to eq([ 201, [ wine.id, eating_out.id ], nil ])
    end

    it "keeps one target in a plan holding both" do
      marta = create(:user, password: "correct horse battery")
      restaurant, eating_out, wine = create_list(:tag, 3, user: marta)
      saved = create(:saved_insight, user: marta, query: Insight.new(tag_ids: [ restaurant.id, wine.id, eating_out.id ]).to_h)
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{restaurant.id}/merges", params: { target_id: eating_out.id }, as: :json

      expect(saved.reload.query["tag_ids"]).to eq([ eating_out.id, wine.id ])
    end

    it "rewrites the tags a plan splits by the same way" do
      marta = create(:user, password: "correct horse battery")
      restaurant, eating_out, wine = create_list(:tag, 3, user: marta)
      saved = create(:saved_insight, user: marta, query: Insight.new(split: "tags", split_tag_ids: [ wine.id, restaurant.id, eating_out.id ]).to_h)
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{restaurant.id}/merges", params: { target_id: eating_out.id }, as: :json

      expect(saved.reload.query.values_at("split", "split_tag_ids")).to eq([ "tags", [ wine.id, eating_out.id ] ])
    end

    it "leaves another user's saved insights alone" do
      theirs = create(:saved_insight, query: { "tag_ids" => [ 4242 ] })
      marta = create(:user, password: "correct horse battery")
      create(:tag, id: 4242, user: marta)
      eating_out = create(:tag, user: marta)
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/4242/merges", params: { target_id: eating_out.id }, as: :json

      expect([ response.status, theirs.reload.query ]).to eq([ 201, { "tag_ids" => [ 4242 ] } ])
    end

    it "keeps a broken plan broken, and moves the source in the deleted group's former tags too" do
      marta = create(:user, password: "correct horse battery")
      restaurant, eating_out, wine = create_list(:tag, 3, user: marta)
      broken = { "tags" => [ "Party" ], "group" => { "name" => "Food", "tag_ids" => [ restaurant.id, wine.id ] } }
      saved = create(:saved_insight, user: marta, query: Insight.new(tag_ids: [ restaurant.id, eating_out.id ]).to_h.merge(split: "group"), broken:)
      sign_in_as marta, password: "correct horse battery"

      post "/api/tags/#{restaurant.id}/merges", params: { target_id: eating_out.id }, as: :json

      expect([ saved.reload.query["tag_ids"], saved.broken ])
        .to eq([ [ eating_out.id ], { "tags" => [ "Party" ], "group" => { "name" => "Food", "tag_ids" => [ eating_out.id, wine.id ] } } ])
    end
  end
end
