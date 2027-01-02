# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Holdings", type: :request do
  before { travel_to Time.utc(2026, 6, 1, 22, 30) }

  def sign_in
    create(:user).tap { sign_in_as it, password: "correct horse battery" }
  end

  path "/api/investment_accounts/{investment_account_id}/holdings" do
    parameter name: :investment_account_id, in: :path, schema: { type: :integer }
    let(:investment_account_id) { 31 }

    post "Adds a holding in the account currency" do
      tags "Investments"
      operationId "createHolding"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :holding, in: :body, schema: { "$ref" => "#/components/schemas/HoldingInput" }

      response "201", "created, using today in the user's time zone" do
        schema "$ref" => "#/components/schemas/Holding"
        let(:holding) do
          { seen_currency: "PLN", name: "ETF", asset_class: "stocks", value: 12_100, valued_on: "2026-06-02", paid_in: 10_000,
            paid_in_since: "2024-06-02", paid_in_regularly: true, symbol: "IWDA", isin: "IE00B4L5Y983", investment_account_id: 99 }
        end

        before { create(:investment_account, id: 31, user: sign_in) }

        run_test! do |response|
          expect(response.parsed_body).to include("investment_account_id" => 31, "symbol" => "IWDA", "isin" => "IE00B4L5Y983",
            "yearly_return" => include("rate" => be_within(1e-8).of(0.21)))
        end
      end

      response "409", "the account currency changed before the first holding was saved" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:holding) { { name: "Fund", asset_class: "stocks", value: 10_000, valued_on: "2026-06-01", seen_currency: "PLN" } }

        before { create(:investment_account, id: 31, user: sign_in).edit!(currency: "EUR") }

        run_test! do |response|
          expect([ response.parsed_body, Holding.count ]).to match([ include("type" => "currency-changed", "currency" => "EUR"), 0 ])
        end
      end

      response "422", "invalid fields" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:holding) { { seen_currency: "PLN", name: "ETF", asset_class: "stocks", value: 1, valued_on: "2026-06-03", isin: "IE00B4L5Y980" } }

        before { create(:investment_account, id: 31, user: sign_in) }

        run_test! do |response|
          expect(response.parsed_body.fetch("errors")).to include("isin", "valued_on")
        end
      end

      response "400", "missing field or wrong type" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:holding) { { seen_currency: "PLN", name: "ETF", asset_class: "stocks", value: "500", valued_on: "2026-06-01" } }

        before { create(:investment_account, id: 31, user: sign_in) }

        run_test!
      end

      response "404", "another user's account" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:holding) { { seen_currency: "PLN", name: "ETF", asset_class: "stocks", value: 500, valued_on: "2026-06-01" } }

        before { sign_in; create(:investment_account, id: 31) }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:holding) { {} }

        run_test!
      end
    end
  end

  it "accepts a payment without a date and explains the missing return" do
    holding = create(:holding, investment_account: create(:investment_account, user: sign_in))
    patch "/api/holdings/#{holding.id}", params: { seen_currency: "PLN", paid_in: 500 }, as: :json
    expect(response.parsed_body).to include("paid_in" => 500, "paid_in_since" => nil,
      "yearly_return" => { "rate" => nil, "reason" => "needs a start date" })
  end

  path "/api/holdings/{id}" do
    parameter name: :id, in: :path, schema: { type: :integer }
    let(:id) { 41 }

    patch "Updates a holding, clearing optional fields with null" do
      tags "Investments"
      operationId "updateHolding"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :holding, in: :body, schema: { "$ref" => "#/components/schemas/HoldingUpdate" }

      response "200", "updated" do
        schema "$ref" => "#/components/schemas/Holding"
        let(:holding) { { seen_currency: "PLN", value: 0, paid_in: nil, paid_in_since: nil, symbol: nil } }

        before do
          create(:holding, id: 41, investment_account: create(:investment_account, user: sign_in),
            paid_in: 100, paid_in_since: "2025-01-01", symbol: "ABC")
        end

        run_test! do |response|
          expect(response.parsed_body).to include("value" => 0, "paid_in" => nil, "symbol" => nil, "asset_class" => "cash")
        end
      end

      response "409", "the amount was entered in a different currency" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:holding) { { seen_currency: "EUR", paid_in: 500, name: "Different" } }

        before { create(:holding, id: 41, investment_account: create(:investment_account, user: sign_in)) }

        run_test! do |response|
          expect([ response.parsed_body["currency"], Holding.pluck(:name, :paid_in) ]).to eq([ "PLN", [ [ "Balance", nil ] ] ])
        end
      end

      response "422", "start date requires a payment" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:holding) { { paid_in_since: "2025-01-01" } }

        before { create(:holding, id: 41, investment_account: create(:investment_account, user: sign_in)) }

        run_test!
      end

      response "400", "empty change or wrong type" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:holding) { { paid_in_regularly: "no" } }

        before { create(:holding, id: 41, investment_account: create(:investment_account, user: sign_in)) }

        run_test!
      end

      response "404", "another user's holding" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:holding) { { value: 1 } }

        before { sign_in; create(:holding, id: 41) }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:holding) { {} }

        run_test!
      end
    end

    delete "Removes one holding" do
      tags "Investments"
      operationId "deleteHolding"
      produces "application/problem+json"

      response "204", "deleted" do
        before { create(:holding, id: 41, investment_account: create(:investment_account, user: sign_in)) }

        run_test! do
          expect([ Holding.count, InvestmentAccount.count ]).to eq([ 0, 1 ])
        end
      end

      response "404", "another user's holding" do
        schema "$ref" => "#/components/schemas/Problem"
        before { sign_in; create(:holding, id: 41) }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        run_test!
      end
    end
  end

  it "requires the displayed currency for a new holding" do
    account = create(:investment_account, user: sign_in)
    fields = { name: "Fund", asset_class: "stocks", value: 100, valued_on: "2026-06-01" }
    post "/api/investment_accounts/#{account.id}/holdings", params: fields, as: :json
    expect([ response.status, Holding.count ]).to eq([ 400, 0 ])
  end

  [ { value: 200 }, { paid_in: 200 }, { paid_in: nil } ].each do |change|
    it "requires the displayed currency for #{change}" do
      holding = create(:holding, investment_account: create(:investment_account, user: sign_in), paid_in: 100)
      patch "/api/holdings/#{holding.id}", params: change, as: :json
      expect([ response.status, holding.reload.value, holding.paid_in ]).to eq([ 400, 100, 100 ])
    end
  end

  it "refuses a date in the year 0, which a restore would refuse too" do
    marta = create(:user, password: "correct horse battery")
    account = create(:investment_account, user: marta)
    sign_in_as marta, password: "correct horse battery"

    post "/api/investment_accounts/#{account.id}/holdings",
         params: { name: "ETF", asset_class: "stocks", value: 100, valued_on: "0000-01-01", seen_currency: account.currency }, as: :json

    expect([ response.status, account.holdings.count ]).to eq([ 400, 0 ])
  end
end
