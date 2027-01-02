# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Tag merge previews", type: :request do
  # Restaurant (4242) into Eating out (77): one transaction and one subscription already carry both, the October budgets
  # clash, the November one moves, and one saved insight filters by Restaurant.
  def create_merge_fixture
    marta = create(:user, password: "correct horse battery")
    restaurant, eating_out, wine = [ 4242, 77, 78 ].map { create(:tag, id: it, user: marta) }
    create(:transaction, id: 501, user: marta, tags: [ restaurant, wine ])
    create(:transaction, id: 502, user: marta, tags: [ restaurant, eating_out ])
    [ [ restaurant ], [ restaurant, eating_out ] ].each { create(:subscription, user: marta, tags: it) }
    create(:budget, id: 41, user: marta, tag: restaurant, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 20_000)
    create(:budget, id: 42, user: marta, tag: restaurant, starts_on: "2026-11-01", ends_on: "2026-11-30", amount: 25_000)
    create(:budget, id: 51, user: marta, tag: eating_out, starts_on: "2026-10-01", ends_on: "2026-10-31", amount: 60_000)
    create(:saved_insight, id: 31, user: marta, query: Insight.new(tag_ids: [ 4242 ]).to_h)
    sign_in_as marta, password: "correct horse battery"
  end

  path "/api/tags/{tag_id}/merge_preview" do
    parameter name: :tag_id, in: :path, schema: { type: :integer }, description: "The tag merged away"
    parameter name: :into, in: :query, schema: { type: :integer }, description: "The tag kept"

    get "What merging one of the signed-in user's tags into another would do, without doing it: what moves (rows already carrying the target gain nothing) and the source budgets the target's own replace" do
      tags "Tags"
      operationId "previewTagMerge"
      produces "application/json", "application/problem+json"

      response "200", "what the merge would move and drop" do
        schema "$ref" => "#/components/schemas/TagMergePreview"
        let(:tag_id) { 4242 }
        let(:into) { 77 }

        before { create_merge_fixture }

        run_test! do |response|
          expect(response.parsed_body).to eq(
            "transaction_count" => 1, "subscription_count" => 1, "saved_insight_count" => 1,
            "budgets" => [ { "id" => 42, "starts_on" => "2026-11-01", "ends_on" => "2026-11-30", "amount" => 25_000 } ],
            "budget_clashes" => [ {
              "kept" => { "id" => 51, "starts_on" => "2026-10-01", "ends_on" => "2026-10-31", "amount" => 60_000 },
              "removed" => { "id" => 41, "starts_on" => "2026-10-01", "ends_on" => "2026-10-31", "amount" => 20_000 }
            } ]
          )
        end
      end

      response "404", "the tag kept is another user's" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:tag_id) { 4242 }
        let(:into) { 77 }

        before do
          create(:tag, id: 77)
          marta = create(:user, password: "correct horse battery")
          create(:tag, id: 4242, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test!
      end

      response "422", "a tag can't merge into itself" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:tag_id) { 4242 }
        let(:into) { 4242 }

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
        let(:into) { 77 }

        run_test!
      end
    end
  end

  describe "previewing a merge" do
    it "counts what the merge then does" do
      create_merge_fixture
      before = [ TransactionTag.where(tag_id: 77).count, SubscriptionTag.where(tag_id: 77).count ]

      get "/api/tags/4242/merge_preview", params: { into: 77 }
      preview = response.parsed_body.values_at("transaction_count", "subscription_count", "saved_insight_count", "budgets", "budget_clashes")
      post "/api/tags/4242/merges", params: { target_id: 77 }, as: :json

      moved = [ TransactionTag.where(tag_id: 77).count - before[0], SubscriptionTag.where(tag_id: 77).count - before[1], SavedInsight.counting_tag(77).count ]
      expect([ *moved, Budget.where(tag_id: 77).where.not(id: 51).ids, Budget.exists?(41) ])
        .to eq([ *preview.first(3), preview[3].pluck("id"), preview[4].none? { it["removed"]["id"] == 41 } ])
    end

    it "moves every budget, and names no clash, when the target has none" do
      marta = create(:user, password: "correct horse battery")
      restaurant, eating_out = create_list(:tag, 2, user: marta)
      create(:budget, id: 41, user: marta, tag: restaurant, starts_on: "2026-10-01", ends_on: "2026-10-31")
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags/#{restaurant.id}/merge_preview", params: { into: eating_out.id }

      expect(response.parsed_body.values_at("budgets", "budget_clashes").map { it.pluck("id") }).to eq([ [ 41 ], [] ])
    end

    it "is a 404 when the tag merged away is another user's" do
      create(:tag, id: 4242)
      marta = create(:user, password: "correct horse battery")
      create(:tag, id: 77, user: marta)
      sign_in_as marta, password: "correct horse battery"

      get "/api/tags/4242/merge_preview", params: { into: 77 }

      expect(response).to have_http_status(:not_found)
    end
  end

  it "doesn't take ids with text after the number for those tags" do
    marta = create(:user, password: "correct horse battery")
    source, target = create_list(:tag, 2, user: marta)
    sign_in_as marta, password: "correct horse battery"

    statuses = [ "#{source.id}old/merge_preview?into=#{target.id}", "#{source.id}/merge_preview?into=#{target.id}old" ]
      .map { get("/api/tags/#{it}") && response.status }

    expect(statuses).to eq([ 404, 404 ])
  end
end
