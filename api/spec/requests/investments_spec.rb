# frozen_string_literal: true

require "swagger_helper"
require "net/http"

RSpec.describe "Investments", type: :request do
  before do
    travel_to Time.utc(2026, 6, 2, 14)
    allow(Net::HTTP).to receive(:start).and_raise("unexpected network request")
  end

  def sign_in(currency: "PLN")
    create(:user, currency:).tap { sign_in_as it, password: "correct horse battery" }
  end

  def rate(currency, amount, at: Time.current)
    ExchangeRate.create!(currency:, pln_per_unit: amount, effective_on: at.to_date, fetched_at: at)
  end

  path "/api/investments" do
    get "Summarizes the signed-in user's investments in their display currency" do
      tags "Investments"
      operationId "listInvestments"
      produces "application/json", "application/problem+json"

      response "200", "valuation, allocation, rates, return and per-account progress" do
        schema "$ref" => "#/components/schemas/Investments"
        before do
          user = sign_in
          bank = create(:investment_account, user:, id: 21, kind: "ike", contributions: 50)
          broker = create(:investment_account, user:, id: 22, kind: "broker", currency: "EUR")
          create(:holding, investment_account: bank, value: 50_000, annual_rate_bps: 500)
          create(:holding, investment_account: broker, asset_class: "stocks", value: 3_025, paid_in: 2_500,
                 paid_in_since: "2024-06-02", valued_on: "2026-03-01")
          create(:holding, investment_account: broker, value: 15_525)
          create(:holding, value: 1_000_000)
          rate("EUR", 4)
        end

        run_test! do |response|
          expect(response.parsed_body).to include(
            "total" => 124_200, "currency" => "PLN", "incomplete" => false,
            "yearly_return" => { "rate" => 0.0609, "coverage" => 0.5, "reason" => nil },
            "accounts" => [ include("id" => 21, "limit" => 2_826_000, "remaining" => 2_825_950),
              include("id" => 22, "native_value" => 18_550, "converted_value" => 74_200, "holding_count" => 2,
                "oldest_valued_on" => "2026-03-01", "yearly_return" => include("rate" => 0.1154)) ],
            "rates" => [ { "currency" => "EUR", "pln_per_unit" => 4, "effective_on" => "2026-06-02", "stale" => false } ]
          )
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        run_test!
      end
    end
  end

  it "rounds each holding half up through PLN and sums those values in each split" do
    user = sign_in(currency: "USD")
    account = create(:investment_account, user:, kind: "oki", currency: "EUR")
    create_list(:holding, 2, investment_account: account, value: 1)
    create(:holding, investment_account: create(:investment_account, user:, currency: "USD"), value: 6, asset_class: "bonds")
    rate("EUR", 5)
    rate("USD", 2)
    get "/api/investments"
    expect(response.parsed_body).to include("total" => 12, "by_asset_class" => split("asset_class", "bonds", "cash"),
      "by_kind" => split("kind", "oki", "savings"), "rates" => [ include("currency" => "EUR"), include("currency" => "USD") ])
  end

  it "splits the total with the largest class first" do
    account = create(:investment_account, user: sign_in(currency: "PLN"))
    { "bonds" => 200, "commodities" => 100, "stocks" => 700 }.each { |asset_class, value| create(:holding, investment_account: account, asset_class:, value:) }

    get "/api/investments"

    expect(response.parsed_body["by_asset_class"].pluck("asset_class")).to eq(%w[ stocks bonds commodities ])
  end

  it "multiplies before division so 6 PLN minor units at 12 per unit round to one" do
    user = sign_in(currency: "USD")
    create(:holding, investment_account: create(:investment_account, user:), value: 6)
    rate("USD", 12)
    get "/api/investments"
    expect(response.parsed_body).to include("total" => 1)
  end

  it "does not fetch an unused currency for an empty account" do
    create(:investment_account, user: sign_in, currency: "USD")
    get "/api/investments"
    expect(response.parsed_body).to include("total" => 0, "rates" => [], "incomplete" => false)
  end

  it "does not drop native target balances when the target rate is unavailable" do
    user = sign_in(currency: "USD")
    create(:holding, investment_account: create(:investment_account, user:), value: 6)
    create(:holding, investment_account: create(:investment_account, user:, currency: "USD"), value: 300)
    allow(Net::HTTP).to receive(:start).and_raise(SocketError)
    get "/api/investments"
    expect(response.parsed_body).to include("total" => 300, "incomplete" => true,
      "accounts" => [ include("converted_value" => nil), include("converted_value" => 300) ])
  end

  def split(field, *names)
    names.map { { field => it, "value" => 6, "share" => 0.5 } }
  end

  it "keeps known accounts, marks stale rates and omits unavailable conversions on outage" do
    user = sign_in
    create(:holding, investment_account: create(:investment_account, user:, currency: "EUR"), value: 10)
    create(:holding, investment_account: create(:investment_account, user:, currency: "CHF"), annual_rate_bps: 200)
    rate("EUR", 4, at: 1.day.ago)
    allow(Net::HTTP).to receive(:start).and_raise(Net::ReadTimeout)
    get "/api/investments"
    expect(response.parsed_body).to include("total" => 40, "incomplete" => true, "rates" => [ include("stale" => true) ],
      "accounts" => [ include("converted_value" => 40), include("native_value" => 100, "converted_value" => nil,
        "yearly_return" => include("rate" => 0.02)) ], "yearly_return" => include("rate" => nil))
  end

  it "keeps a null return and reason with nothing covered" do
    account = create(:investment_account, user: sign_in)
    create(:holding, investment_account: account, paid_in: 500, paid_in_since: Date.current - 100)
    get "/api/investments"
    expect(response.parsed_body["yearly_return"]).to eq("rate" => nil, "coverage" => 0, "reason" => "too early")
  end

  it "returns zero and empty splits when no money is held" do
    create(:investment_account, user: sign_in)
    get "/api/investments"
    expect(response.parsed_body).to include("total" => 0, "by_kind" => [], "by_asset_class" => [],
      "accounts" => [ include("holding_count" => 0, "native_value" => 0, "converted_value" => 0, "oldest_valued_on" => nil) ])
  end

  it "does not divide by zero on a total loss" do
    create(:holding, investment_account: create(:investment_account, user: sign_in), value: 0, paid_in: 100, paid_in_since: Date.current - 365)
    get "/api/investments"
    expect(response.parsed_body).to include("total" => 0, "yearly_return" => include("rate" => -1), "by_kind" => [ include("share" => 0) ])
  end

  it "serves 50 accounts × 40 holdings in at most seven queries and under 300 ms" do
    accounts = create_list(:investment_account, 50, user: sign_in, currency: "EUR")
    rate("EUR", 4)
    seed_holdings(accounts)
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    queries = count_queries { get "/api/investments" }
    ms = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000
    RSpec.current_example.reporter.message("Investments 50 × 40: #{queries} queries, #{ms.round(1)} ms")
    expect([ queries, ms, response.parsed_body["total"], response.parsed_body["accounts"].size ]).to match(
      [ be <= 7, be < 300, 800_000, 50 ])
  end

  def seed_holdings(accounts)
    rows = accounts.flat_map do |account|
      Array.new(40) do
        { investment_account_id: account.id, name: "Fund", value: 100, asset_class: "stocks",
          valued_on: Date.current, paid_in: 90, paid_in_since: Date.current - 730 }
      end
    end
    Holding.insert_all!(rows) # rubocop:disable Rails/SkipsModelValidations -- bulk fixture for the read budget
  end

  it "counts this year's IKE payments across currencies only for the signed-in user" do
    user = sign_in
    create(:investment_account, user:, kind: "ike", contributions: 1_500_000)
    create(:investment_account, user:, kind: "ike", currency: "EUR", contributions: 1_500_000)
    create(:investment_account, user:, kind: "ike", contributions: 200, contributions_year: 2025)
    create(:investment_account, kind: "ike", contributions: 200)
    get "/api/investments"
    expect(response.parsed_body["accounts"]).to match([
      include("contributions" => 1_500_000, "shared_contributions" => 3_000_000, "remaining" => 0),
      include("contributions" => 1_500_000, "shared_contributions" => 3_000_000, "remaining" => 0),
      include("contributions" => 0, "shared_contributions" => 3_000_000, "remaining" => 0) ])
  end
end
