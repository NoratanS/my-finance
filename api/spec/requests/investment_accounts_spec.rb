# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Investment accounts", type: :request do
  before { travel_to Time.utc(2026, 6, 1, 12) }

  def sign_in
    create(:user).tap { sign_in_as it, password: "correct horse battery" }
  end

  path "/api/investment_accounts" do
    post "Opens an investment account, optionally with its first holding" do
      tags "Investments"
      operationId "createInvestmentAccount"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :account, in: :body, schema: { "$ref" => "#/components/schemas/InvestmentAccountInput" }

      response "201", "created with a first holding" do
        schema "$ref" => "#/components/schemas/InvestmentAccountDetail"
        let(:account) do
          { name: "  Bank  ", kind: "savings", currency: "EUR", user_id: 17,
            holding: { name: "Balance", asset_class: "cash", value: 100, annual_rate_bps: 250, valued_on: "2026-06-01" } }
        end

        before { sign_in }

        run_test! do |response|
          expect(response.parsed_body).to include("name" => "Bank", "currency" => "EUR", "limit" => nil,
            "holdings" => [ include("value" => 100, "yearly_return" => { "rate" => 0.025, "reason" => nil }) ])
        end
      end

      response "201", "created empty with pension progress in PLN minor units" do
        schema "$ref" => "#/components/schemas/InvestmentAccountDetail"
        let(:account) { { name: "Pension", kind: "ikze", currency: "USD", self_employed: true, contributions: 100 } }

        before { sign_in }

        run_test! do |response|
          expect(response.parsed_body).to include("holdings" => [], "contributions_year" => 2026,
            "contributions" => 100, "self_employed" => true, "limit" => 1_695_600, "remaining" => 1_695_500)
        end
      end

      response "422", "invalid account or holding saves neither" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:account) do
          { name: "Bank", kind: "savings", currency: "PLN",
            holding: { name: "Balance", asset_class: "cash", value: -1, valued_on: "2026-06-01" } }
        end

        before { sign_in }

        run_test! do |response|
          expect([ InvestmentAccount.count, Holding.count, response.parsed_body["errors"] ]).to match([ 0, 0, include("value") ])
        end
      end

      response "400", "missing or wrongly typed field" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:account) { { name: "Bank", kind: "savings", currency: "PLN", holding: [] } }

        before { sign_in }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:account) { {} }

        run_test!
      end
    end
  end

  path "/api/investment_accounts/{id}" do
    parameter name: :id, in: :path, schema: { type: :integer }
    let(:id) { 31 }

    get "Shows the signed-in user's account and all its holdings" do
      tags "Investments"
      operationId "getInvestmentAccount"
      produces "application/json", "application/problem+json"

      response "200", "account with holdings" do
        schema "$ref" => "#/components/schemas/InvestmentAccountDetail"
        before do
          account = create(:investment_account, id: 31, user: sign_in, kind: "ike")
          older = create(:holding, investment_account: account, asset_class: "stocks")
          create(:holding, investment_account: account, asset_class: "bonds")
          older.update!(name: "Renamed")
          create(:holding)
        end

        run_test! do |response|
          expect(response.parsed_body).to include("id" => 31, "limit" => 2_826_000,
            "holdings" => [
              include("asset_class" => "stocks", "yearly_return" => { "rate" => nil, "reason" => "needs what you paid in" }),
              include("asset_class" => "bonds")
            ])
        end
      end

      response "404", "another user's account" do
        schema "$ref" => "#/components/schemas/Problem"
        before { sign_in; create(:investment_account, id: 31) }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        run_test!
      end
    end

    patch "Changes only the supplied fields" do
      tags "Investments"
      operationId "updateInvestmentAccount"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :account, in: :body, schema: { "$ref" => "#/components/schemas/InvestmentAccountUpdate" }

      response "200", "updated" do
        schema "$ref" => "#/components/schemas/InvestmentAccountDetail"
        let(:account) { { contributions: 50, currency: "CHF" } }

        before { create(:investment_account, id: 31, user: sign_in, kind: "ikze", contributions_year: 2025) }

        run_test! do |response|
          expect(response.parsed_body).to include("contributions" => 50, "contributions_year" => 2026, "currency" => "CHF", "limit" => 1_130_400)
        end
      end

      response "422", "cannot change currency with holdings" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:account) { { currency: "EUR" } }

        before { create(:holding, investment_account: create(:investment_account, id: 31, user: sign_in)) }

        run_test!
      end

      response "400", "no fields or wrong type" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:account) { { self_employed: "false" } }

        before { create(:investment_account, id: 31, user: sign_in) }

        run_test!
      end

      response "404", "another user's account" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:account) { { name: "Changed" } }

        before { sign_in; create(:investment_account, id: 31) }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:account) { {} }

        run_test!
      end
    end

    delete "Deletes an investment account and all its holdings" do
      tags "Investments"
      operationId "deleteInvestmentAccount"
      produces "application/problem+json"

      response "204", "deleted" do
        before { create(:holding, investment_account: create(:investment_account, id: 31, user: sign_in)) }

        run_test! do
          expect([ InvestmentAccount.count, Holding.count ]).to eq([ 0, 0 ])
        end
      end

      response "404", "another user's account" do
        schema "$ref" => "#/components/schemas/Problem"
        before { sign_in; create(:investment_account, id: 31) }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        run_test!
      end
    end
  end

  it "reads the current year in the user's zone without overwriting the old contribution" do
    travel_to Time.utc(2026, 12, 31, 23, 30)
    account = create(:investment_account, user: sign_in, kind: "ike", contributions_year: 2026, contributions: 500)
    get "/api/investment_accounts/#{account.id}"
    expect([ response.parsed_body, account.reload.contributions ]).to match(
      [ include("contributions_year" => 2027, "contributions" => 0, "limit" => 3_009_900), 500 ])
  end

  it "shows null when the year's limits are missing" do
    travel_to Time.utc(2035, 6, 6, 12)
    account = create(:investment_account, user: sign_in, kind: "ikze")
    get "/api/investment_accounts/#{account.id}"
    expect(response.parsed_body).to include("limit" => nil, "remaining" => nil)
  end

  it "uses the higher IKZE limit and excludes IKE on the account page" do
    user = sign_in
    account = create(:investment_account, user:, kind: "ikze", contributions: 100)
    create(:investment_account, user:, kind: "ikze", contributions: 200, self_employed: true)
    create(:investment_account, user:, kind: "ike", contributions: 500)
    get "/api/investment_accounts/#{account.id}"
    expect(response.parsed_body).to include("limit" => 1_695_600, "remaining" => 1_695_300, "shared_contributions" => 300,
      "self_employed" => false, "contributions" => 100)
  end

  it "refuses last year's form without overwriting January's payments" do
    travel_to Time.utc(2026, 12, 31, 23, 30)
    account = create(:investment_account, user: sign_in, kind: "ike", contributions_year: 2027, contributions: 250)
    patch "/api/investment_accounts/#{account.id}", params: { contributions: 120_000, contributions_year: 2026 }, as: :json
    expect([ response.status, response.parsed_body["errors"], account.reload.contributions ]).to match([ 422, include("contributions"), 250 ])
  end

  it "also refuses a stale payment when opening an account" do
    sign_in
    post "/api/investment_accounts", params: { name: "Fund", kind: "ike", currency: "PLN", contributions: 200,
      contributions_year: 2025 }, as: :json
    expect([ response.status, InvestmentAccount.count ]).to eq([ 422, 0 ])
  end
end
