# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Investment plans", type: :request do
  before { travel_to Time.utc(2026, 6, 1, 23) }

  def sign_in
    create(:user).tap { sign_in_as it, password: "correct horse battery" }
  end

  def my_account = create(:investment_account, id: 31, user: sign_in)

  def input
    { name: " Future ", seen_currency: "PLN", holdings: [
      { name: "World", asset_class: "stocks", share: 80, value: 8001, paid_in: 8000 },
      { name: "Local", asset_class: "bonds", share: 20, value: 2000, paid_in: 2000 }
    ] }
  end

  def existing(account = my_account)
    plan = account.investment_plans.create!(id: 42, name: "Before")
    create(:holding, investment_account: account, investment_plan: plan, share: 100, id: 40)
    plan
  end

  path "/api/investment_accounts/{investment_account_id}/investment_plans" do
    parameter name: :investment_account_id, in: :path, schema: { type: :integer }
    let(:investment_account_id) { 31 }

    post "Creates a plan with its holdings, valued today" do
      tags "Investments"
      operationId "createInvestmentPlan"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :plan, in: :body, schema: { "$ref" => "#/components/schemas/InvestmentPlanInput" }

      response "201", "created beside other plans and individual holdings" do
        schema "$ref" => "#/components/schemas/InvestmentAccountDetail"
        let(:plan) { input }

        before { create(:holding, investment_account: existing.investment_account) }

        run_test! do |response|
          id = InvestmentPlan.find_by!(name: "Future").id
          expect(response.parsed_body).to include(
            "plans" => contain_exactly(include("name" => "Before"), include("id" => id, "name" => "Future")),
            "holdings" => contain_exactly(include("investment_plan_id" => 42), include("share" => nil),
              include("investment_plan_id" => id, "share" => 80, "value" => 8001, "paid_in" => 8000, "valued_on" => "2026-06-02"),
              include("investment_plan_id" => id, "share" => 20)))
        end
      end

      response "422", "an invalid holding rolls back the plan" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:plan) { input.tap { it[:holdings].last[:name] = " " } }

        before { my_account }

        run_test! do |response|
          expect([ InvestmentPlan.count, Holding.count, response.parsed_body["errors"] ]).to match([ 0, 0, include("holdings.1.name") ])
        end
      end

      response "409", "the currency changed" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:plan) { input.merge(seen_currency: "EUR") }

        before { my_account }

        run_test! { expect(InvestmentPlan.count).to eq(0) }
      end

      response "404", "another user's account" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:plan) { input }

        before { sign_in; create(:investment_account, id: 31) }

        run_test!
      end

      response "400", "missing name" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:plan) { input.except(:name) }

        before { my_account }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:plan) { {} }

        run_test!
      end
    end
  end

  path "/api/investment_plans/{id}" do
    parameter name: :id, in: :path, schema: { type: :integer }
    let(:id) { 42 }

    patch "Renames a plan and sets every share, including any new holdings" do
      tags "Investments"
      operationId "updateInvestmentPlan"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :plan, in: :body, schema: { "$ref" => "#/components/schemas/InvestmentPlanInput" }

      response "200", "a zero share keeps its balance" do
        schema "$ref" => "#/components/schemas/InvestmentAccountDetail"
        let(:plan) { input.merge(holdings: [ { id: 40, share: 0 }, { name: "Gold", asset_class: "commodities", share: 100 } ]) }

        before { existing }

        run_test! do |response|
          expect(response.parsed_body).to include("plans" => [ include("name" => "Future") ],
            "holdings" => contain_exactly(include("id" => 40, "share" => 0, "value" => 100), include("share" => 100, "value" => 0, "paid_in" => nil)))
        end
      end

      response "422", "invalid shares" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:plan) { input.merge(holdings: [ { id: 40, share: 99 } ]) }

        before { existing }

        run_test! do |response|
          expect([ response.parsed_body.dig("errors", "shares", 0), Holding.sole.share, InvestmentPlan.sole.name ]).to match([ /100%/, 100, "Before" ])
        end
      end

      response "404", "another user's plan" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:plan) { input }

        before { sign_in; existing(create(:investment_account)) }

        run_test!
      end

      response "409", "the currency changed" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:plan) { input.merge(seen_currency: "EUR") }

        before { existing }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:plan) { {} }

        run_test!
      end
    end

    delete "Deletes a plan and its holdings" do
      tags "Investments"
      operationId "deleteInvestmentPlan"
      produces "application/problem+json"

      response "204", "deleted" do
        before { create(:holding, investment_account: existing.investment_account, name: "Other") }

        run_test! { expect([ InvestmentPlan.count, Holding.sole.name ]).to eq([ 0, "Other" ]) }
      end

      response "404", "another user's plan" do
        schema "$ref" => "#/components/schemas/Problem"
        before { sign_in; existing(create(:investment_account)) }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        run_test!
      end
    end
  end

  it "keeps a short plan after a deletion" do
    plan = existing
    plan.holdings.sole.update!(share: 40)
    removed = create(:holding, investment_plan: plan, investment_account: plan.investment_account, share: 60)
    delete "/api/holdings/#{removed.id}"

    get "/api/investment_accounts/31"

    expect(response.parsed_body).to include("plans" => [ include("id" => 42) ], "holdings" => [ include("share" => 40) ])
  end

  it "refuses another user's holding" do
    existing
    other = create(:holding)
    patch "/api/investment_plans/42", params: input.merge(holdings: [ { id: other.id, share: 100 } ]), as: :json
    expect(response).to have_http_status(:not_found)
  end

  it "limits each account to ten plans" do
    account = my_account
    10.times { account.investment_plans.create!(name: "Future") }
    post "/api/investment_accounts/31/investment_plans", params: input, as: :json
    expect([ response.status, InvestmentPlan.count ]).to eq([ 422, 10 ])
  end

  [ [], [ nil ], [ "100" ], [ 101, -1 ], [ 49.5, 50.5 ], [ 100, 1 ], [ 50, 50 ] ].each do |parts|
    it "refuses invalid or duplicated shares #{parts.inspect}" do
      existing
      rows = parts.map { |share| { id: 40, share: } }
      patch "/api/investment_plans/42", params: input.merge(holdings: rows), as: :json
      expect([ response.status, Holding.sole.share ]).to eq([ 422, 100 ])
    end
  end

  it "does not omit a holding added by someone else" do
    existing
    patch "/api/investment_plans/42", params: input, as: :json
    expect([ response.status, Holding.count ]).to eq([ 422, 1 ])
  end
end
