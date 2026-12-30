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
    { name: "Fund", asset_class: "stocks", value: 500, valued_on: "2026-06-01", symbol: "IWDA",
      isin: "IE00B4L5Y983", annual_rate_bps: 250, paid_in: 300, paid_in_since: "2025-01-01", paid_in_regularly: true }
  end

  def two_holdings
    account = my_account
    [ 40, 41 ].each { create(:holding, investment_account: account, id: it) }
  end

  def update_of(id, fields) = { id:, seen_version: Holding.find(id).version, **fields }

  path "/api/investment_accounts/{investment_account_id}/holding_changes" do
    parameter name: :investment_account_id, in: :path, schema: { type: :integer }
    let(:investment_account_id) { 31 }

    post "Applies all changes together. Updates require id and seen_version. Error keys use zero-based changes.index.field." do
      tags "Investments"
      operationId "createHoldingChanges"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :batch, in: :body, schema: { "$ref" => "#/components/schemas/HoldingChanges" }

      response "201", "updated, with untouched holdings retained" do
        schema "$ref" => "#/components/schemas/InvestmentAccountDetail"
        let(:batch) { { seen_currency: "PLN", changes: [ fund.merge(id: 41, seen_version: Holding.find(41).version, value: 0, symbol: nil) ] } }

        before do
          account = my_account
          create(:holding, investment_account: account, id: 41, symbol: "OLD")
          create(:holding, investment_account: account, id: 42)
        end

        run_test! do |response|
          expect(response.parsed_body.fetch("holdings")).to contain_exactly(
            include(fund.merge(id: 41, value: 0, symbol: nil).stringify_keys),
            include("id" => 42, "value" => 100))
        end
      end

      response "409", "the holding or the account currency changed since review" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:batch) { { seen_currency: "PLN", changes: [ update_of(40, value: 200), { id: 41, seen_version: "earlier", value: 200 } ] } }

        before { two_holdings }

        run_test! do |response|
          expect([ response.parsed_body, Holding.pluck(:value) ]).to match(
            [ include("type" => "holding-changed", "errors" => include("changes.1.value")), [ 100, 100 ] ])
        end
      end

      response "422", "an invalid row rolls back earlier rows" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:batch) { { seen_currency: "PLN", changes: [ update_of(40, value: 0), update_of(41, value: -1, isin: "bad") ] } }

        before { two_holdings }

        run_test! do |response|
          expect([ response.parsed_body.fetch("errors"), Holding.pluck(:value) ]).to match(
            [ include("changes.1.value", "changes.1.isin"), [ 100, 100 ] ])
        end
      end

      response "400", "missing or wrongly typed field" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:batch) { { seen_currency: "PLN", changes: [ { id: 41, value: 5 } ] } }

        before { my_account }

        run_test! do |response|
          expect(response.parsed_body.fetch("errors")).to include("changes.0.seen_version")
        end
      end

      response "404", "holding outside the account" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:batch) { { seen_currency: "PLN", changes: [ update_of(40, value: 0), { id: 41, seen_version: "other", value: 0 } ] } }

        before { create(:holding, investment_account: my_account, id: 40); create(:holding, id: 41) }

        run_test! do
          expect(Holding.pluck(:value)).to eq([ 100, 100 ])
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
    holding = create(:holding)
    changes = [ update_of(holding.id, value: 0) ]
    post "/api/investment_accounts/#{holding.investment_account_id}/holding_changes", params: { seen_currency: "PLN", changes: }, as: :json
    expect(response).to have_http_status(:not_found)
  end

  it "rejects repeated updates even with the same version" do
    holding = create(:holding, investment_account: my_account, id: 41)
    row = { id: 41, seen_version: holding.version, name: "New" }
    post "/api/investment_accounts/31/holding_changes", params: { seen_currency: "PLN", changes: [ row, row ] }, as: :json
    expect([ response.status, Holding.first.name ]).to eq([ 422, "Balance" ])
  end

  [ [], [ nil ], [ "bad" ], [ { id: 1, seen_version: 1, value: 1 } ], [ { name: "New", value: 1 } ], Array.new(201, {}) ].each_with_index do |changes, i|
    it "refuses a malformed batch (case #{i})" do
      my_account
      post "/api/investment_accounts/31/holding_changes", params: { seen_currency: "PLN", changes: }, as: :json
      expect(response).to have_http_status(:bad_request)
    end
  end

  it "requires the currency" do
    two_holdings
    post "/api/investment_accounts/31/holding_changes", params: { changes: [ update_of(40, value: 0) ] }, as: :json
    expect([ response.status, Holding.pluck(:value) ]).to eq([ 400, [ 100, 100 ] ])
  end
end
