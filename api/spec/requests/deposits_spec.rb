# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Deposits", type: :request do
  before { travel_to Time.utc(2026, 6, 1, 12) }

  def my_account(**fields)
    user = create(:user)
    sign_in_as user, password: "correct horse battery"
    create(:investment_account, user:, id: 31, **fields)
  end

  def part(id, amount) = { id:, amount:, seen_version: Holding.find(id).version }

  def deposit(parts, currency: "PLN")
    post "/api/investment_accounts/31/deposits", params: { seen_currency: currency, parts: }, as: :json
  end

  path "/api/investment_accounts/{investment_account_id}/deposits" do
    parameter name: :investment_account_id, in: :path, schema: { type: :integer }
    let(:investment_account_id) { 31 }

    post "Adds money to holdings together. Error keys use zero-based parts.index.field." do
      tags "Investments"
      operationId "createDeposit"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :deposit, in: :body, schema: { "$ref" => "#/components/schemas/Deposit" }

      response "201", "money added without a new valuation or transaction" do
        schema "$ref" => "#/components/schemas/InvestmentAccountDetail"
        let(:deposit) { { seen_currency: "PLN", parts: [ part(40, 8000), part(41, 2000), part(42, 1) ] } }

        before do
          account = my_account(kind: "ike", contributions: 250)
          create(:holding, investment_account: account, id: 40, paid_in: 80, valued_on: Date.yesterday)
          create(:holding, investment_account: account, id: 41, value: 0)
          create(:holding, investment_account: account, id: 42)
          create(:holding, investment_account: account, id: 43)
        end

        run_test! do |response|
          expect([ Transaction.count, response.parsed_body ]).to match([ 0, include("contributions" => 10_251, "holdings" => [
            include("value" => 8100, "paid_in" => 8080, "valued_on" => "2026-05-31"),
            include("value" => 2000, "paid_in" => 2000, "paid_in_since" => nil),
            include("value" => 101, "paid_in" => nil),
            include("value" => 100, "paid_in" => nil)
          ]) ])
        end
      end

      response "409", "the holding or currency changed" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:deposit) { { seen_currency: "PLN", parts: [ part(40, 100), part(41, 25).merge(seen_version: "old") ] } }

        before do
          account = my_account(kind: "ikze")
          [ 40, 41 ].each { create(:holding, investment_account: account, id: it) }
        end

        run_test! do |response|
          expect([ response.parsed_body, Holding.pluck(:value), InvestmentAccount.sole.contributions ]).to match(
            [ include("type" => "holding-changed", "errors" => include("parts.1.amount")), [ 100, 100 ], 0 ])
        end
      end

      response "422", "an invalid amount rolls back the deposit" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:deposit) { { seen_currency: "PLN", parts: [ part(40, 1), part(41, 1) ] } }

        before do
          account = my_account
          create(:holding, investment_account: account, id: 40)
          create(:holding, investment_account: account, id: 41, paid_in: Transaction::MAX_AMOUNT)
        end

        run_test! do |response|
          expect([ response.parsed_body["errors"], Holding.pluck(:value) ]).to match([ include("parts.1.amount"), [ 100, 100 ] ])
        end
      end

      response "400", "missing or wrongly typed field" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:deposit) { { seen_currency: "PLN", parts: [ { id: 40, seen_version: "v", amount: 1.5 } ] } }

        before { my_account }

        run_test! do |response|
          expect(response.parsed_body.fetch("errors")).to include("parts.0.amount")
        end
      end

      response "404", "holding outside the account" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:deposit) { { seen_currency: "PLN", parts: [ part(40, 1) ] } }

        before { my_account; create(:holding, id: 40) }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:deposit) { {} }

        run_test!
      end
    end
  end

  it "refuses another user's account" do
    my_account
    h = create(:holding)
    post "/api/investment_accounts/#{h.investment_account_id}/deposits", params: { seen_currency: "PLN", parts: [ part(h.id, 1) ] }, as: :json
    expect(response).to have_http_status(:not_found)
  end

  it "refuses another currency" do
    h = create(:holding, investment_account: my_account)
    deposit([ part(h.id, 1) ], currency: "EUR")
    expect([ response.status, response.parsed_body["currency"], h.reload.value ]).to eq([ 409, "PLN", 100 ])
  end

  it "refuses a duplicate part" do
    h = create(:holding, investment_account: my_account)
    deposit([ part(h.id, 1) ] * 2)
    expect([ response.status, response.parsed_body["errors"], h.reload.value ]).to match([ 422, include("parts.1.id"), 100 ])
  end

  it "starts from zero at New Year in the user's zone" do
    travel_to Time.utc(2026, 12, 31, 23, 30)
    account = my_account(kind: "ikze", contributions: 900, contributions_year: 2026)
    h = create(:holding, investment_account: account)
    deposit([ part(h.id, 100) ])
    expect(account.reload).to have_attributes(contributions_year: 2027, contributions: 100)
  end

  it "leaves foreign pension payments alone" do
    account = my_account(kind: "ike", currency: "EUR", contributions: 50, contributions_year: 2025)
    h = create(:holding, investment_account: account)
    deposit([ part(h.id, 1) ], currency: "EUR")
    expect([ h.reload.value, account.reload.contributions_year, account.contributions ]).to eq([ 101, 2025, 50 ])
  end

  it "rolls back all parts when contributions would exceed the maximum" do
    account = my_account(kind: "ike", contributions: Transaction::MAX_AMOUNT)
    h = create(:holding, investment_account: account)
    deposit([ part(h.id, 1) ])
    expect([ response.status, h.reload.value ]).to eq([ 422, 100 ])
  end

  [ -1, 0, Transaction::MAX_AMOUNT ].each do |amount|
    it "refuses #{amount} on a nonzero holding" do
      h = create(:holding, investment_account: my_account)
      deposit([ part(h.id, amount) ])
      expect([ response.status, response.parsed_body["errors"], h.reload.value ]).to match([ 422, include("parts.0.amount"), 100 ])
    end
  end

  it "caps the total even when every individual holding fits" do
    holdings = create_list(:holding, 2, investment_account: my_account, value: 0)
    deposit(holdings.map { part(it.id, 50_000_000_000) })
    expect([ response.status, Holding.pluck(:value) ]).to eq([ 422, [ 0, 0 ] ])
  end

  [ [], [ nil ], [ { id: 40, amount: 1 } ], Array.new(201, {}) ].each_with_index do |parts, i|
    it "rejects a malformed deposit (case #{i})" do
      my_account
      deposit(parts)
      expect(response).to have_http_status(:bad_request)
    end
  end
end
