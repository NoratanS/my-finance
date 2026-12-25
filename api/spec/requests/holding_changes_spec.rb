# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Holding changes", type: :request do
  before { travel_to Time.utc(2026, 6, 1, 12) }

  def my_account
    user = create(:user)
    sign_in_as user, password: "correct horse battery"
    create(:investment_account, id: 31, user:)
  end

  def fund
    { name: "Fund", asset_class: "funds", value: 500, valued_on: "2026-06-01", symbol: "IWDA",
      isin: "IE00B4L5Y983", annual_rate_bps: 250, paid_in: 300, paid_in_since: "2025-01-01", paid_in_regularly: true }
  end

  path "/api/investment_accounts/{investment_account_id}/holding_changes" do
    parameter name: :investment_account_id, in: :path, schema: { type: :integer }
    let(:investment_account_id) { 31 }

    post "Applies all changes together. Updates require id and seen_value. Error keys use zero-based changes.index.field." do
      tags "Investments"
      operationId "createHoldingChanges"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :batch, in: :body, schema: { "$ref" => "#/components/schemas/HoldingChanges" }

      response "201", "created and updated, with untouched holdings retained" do
        schema "$ref" => "#/components/schemas/InvestmentAccountDetail"
        let(:batch) { { changes: [ fund, fund.merge(id: 41, seen_value: 100, value: 0, symbol: nil) ] } }

        before do
          account = my_account
          create(:holding, investment_account: account, id: 41, symbol: "OLD")
          create(:holding, investment_account: account, id: 42)
        end

        run_test! do |response|
          expect(response.parsed_body.fetch("holdings")).to contain_exactly(
            include(fund.stringify_keys), include(fund.merge(id: 41, value: 0, symbol: nil).stringify_keys),
            include("id" => 42, "value" => 100))
        end
      end

      response "409", "the value changed since the user saw it" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:batch) { { changes: [ fund, { id: 41, seen_value: 90, value: 200 } ] } }

        before { create(:holding, investment_account: my_account, id: 41) }

        run_test! do |response|
          expect([ response.parsed_body, Holding.pluck(:value) ]).to match(
            [ include("type" => "holding-value-changed", "errors" => include("changes.1.value")), [ 100 ] ])
        end
      end

      response "422", "an invalid row rolls back earlier rows" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:batch) { { changes: [ { id: 41, seen_value: 100, value: 0 }, fund.merge(value: -1, isin: "bad") ] } }

        before { create(:holding, investment_account: my_account, id: 41) }

        run_test! do |response|
          expect([ response.parsed_body.fetch("errors"), Holding.pluck(:value) ]).to match(
            [ include("changes.1.value", "changes.1.isin"), [ 100 ] ])
        end
      end

      response "400", "missing or wrongly typed field" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:batch) { { changes: [ { id: 41, value: 5 } ] } }

        before { my_account }

        run_test! do |response|
          expect(response.parsed_body.fetch("errors")).to include("changes.0.seen_value")
        end
      end

      response "404", "holding outside the account" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:batch) { { changes: [ fund, { id: 41, seen_value: 100, value: 0 } ] } }

        before { my_account; create(:holding, id: 41) }

        run_test! do
          expect(Holding.pluck(:value)).to eq([ 100 ])
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:batch) { {} }

        run_test!
      end
    end
  end

  it "refuses another user's account" do
    my_account
    account = create(:investment_account)
    post "/api/investment_accounts/#{account.id}/holding_changes", params: { changes: [ fund ] }, as: :json
    expect(response).to have_http_status(:not_found)
  end

  it "rolls back both creates when only one place is left" do
    create_list(:holding, 199, investment_account: my_account)
    post "/api/investment_accounts/31/holding_changes", params: { changes: [ fund, fund ] }, as: :json
    expect([ response.status, response.parsed_body["errors"], Holding.count ]).to match([ 422, include("changes.1.base"), 199 ])
  end

  it "rejects repeated updates even with the same seen value" do
    create(:holding, investment_account: my_account, id: 41)
    row = { id: 41, seen_value: 100, name: "New" }
    post "/api/investment_accounts/31/holding_changes", params: { changes: [ row, row ] }, as: :json
    expect([ response.status, Holding.first.name ]).to eq([ 422, "Balance" ])
  end

  [ [], [ nil ], [ "bad" ], [ { id: 1, seen_value: "1", value: 1 } ], Array.new(201, {}) ].each_with_index do |changes, i|
    it "refuses a malformed batch (case #{i})" do
      my_account
      post "/api/investment_accounts/31/holding_changes", params: { changes: }, as: :json
      expect(response).to have_http_status(:bad_request)
    end
  end
end
