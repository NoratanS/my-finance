# frozen_string_literal: true

require "swagger_helper"
require "net/http"

RSpec.describe "Import drafts", type: :request do
  before do
    travel_to Time.utc(2026, 6, 1, 22, 30)
    allow(Net::HTTP).to receive(:start).and_raise("unexpected network request")
    allow(ENV).to receive(:[]).and_call_original
    allow(ENV).to receive(:[]).with("OPENAI_FAKE").and_return("1")
    allow(ENV).to receive(:[]).with("OPENAI_API_KEY").and_return(nil)
  end

  def sign_in
    create(:user).tap { sign_in_as it, password: "correct horse battery" }
  end

  def account = create(:investment_account, id: 31, user: sign_in, kind: "broker")

  def screenshot
    { filename: "positions.png", file: Base64.strict_encode64("\x89PNG\r\n\x1a\nprivate") }
  end

  path "/api/investment_accounts/{investment_account_id}/import_draft" do
    parameter name: :investment_account_id, in: :path, schema: { type: :integer }
    let(:investment_account_id) { 31 }
    let(:upload) { screenshot }

    post "Reads a statement into an unsaved draft for review" do
      tags "Investments"
      operationId "createImportDraft"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :upload, in: :body, schema: { "$ref" => "#/components/schemas/ImportFile" }

      response "201", "review before sending selected rows to holding changes" do
        schema "$ref" => "#/components/schemas/ImportDraft"
        before do
          broker = account
          create(:holding, investment_account: broker, id: 41, name: "World", isin: "IE00B4L5Y983",
            paid_in: 100_000, paid_in_since: "2025-01-02", paid_in_regularly: true)
          create(:holding, investment_account: broker, id: 42, name: "Bonds")
          create(:holding, name: "Cash")
        end

        run_test! aggregate_failures: true do |response|
          expect(response.parsed_body).to include("currency" => "PLN", "untouched" => [ include("id" => 42, "name" => "Bonds") ], "rows" => [
            include("status" => "update", "id" => 41, "seen_version" => Holding.find(41).version,
              "name" => "World", "file_name" => "iShares Core MSCI World", "previous_value" => 100, "value" => 123_456, "paid_in" => 120_000,
              "valued_on" => "2026-06-02", "paid_in_since" => "2025-01-02", "paid_in_regularly" => true, "symbol" => "IWDA"),
            include("status" => "new", "name" => "Cash", "value" => 5000, "annual_rate_bps" => 425)
          ])
          expect(Holding.order(:id).pluck(:name, :value)).to eq([ [ "World", 100 ], [ "Bonds", 100 ], [ "Cash", 100 ] ])
        end
      end

      response "422", "mislabelled or unsupported file" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:upload) { screenshot.merge(filename: "statement.pdf") }

        before { account }

        run_test!
      end

      response "400", "missing or wrongly typed file" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:upload) { screenshot.merge(file: [ "two", "files" ]) }

        before { account }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        run_test!
      end

      response "404", "another user's account" do
        schema "$ref" => "#/components/schemas/Problem"
        before { sign_in; create(:investment_account, id: 31) }

        run_test!
      end

      response "502", "the provider failed or returned an invalid answer" do
        schema "$ref" => "#/components/schemas/Problem"
        before do
          account
          allow(HoldingExtraction).to receive(:call).and_raise(HoldingExtraction::Failed)
        end

        run_test!
      end

      response "504", "the provider timed out" do
        schema "$ref" => "#/components/schemas/Problem"
        before do
          account
          allow(HoldingExtraction).to receive(:call).and_raise(HoldingExtraction::TimedOut)
        end

        run_test!
      end

      response "503", "import is not configured" do
        schema "$ref" => "#/components/schemas/Problem"
        before do
          account
          allow(ENV).to receive(:[]).with("OPENAI_FAKE").and_return(nil)
        end

        run_test! { |response| expect(response.parsed_body["type"]).to eq("import-unavailable") }
      end

      response "429", "another import in progress or 20 attempts today" do
        schema "$ref" => "#/components/schemas/Problem"
        before { ImportQuota.create!(user: account.user, day: ImportQuota.today, attempts: 20) }

        run_test!
      end
    end
  end

  def etf(name, symbol, value, profit)
    { name:, symbol:, value:, profit:, asset_class: "stocks", currency: nil, isin: nil, rate: nil }
  end

  def xtb_answer
    rows = [
      etf(nil, "IWDA", "1 234,56", "+34,56"), etf("Core S&P 500", nil, "2,345.67", "−54.33"),
      etf("Emerging Markets", "EIMI", "3.100,20", "100,20"), etf(nil, "VWCE", "4,010.10", "+10.10"),
      etf("Global Bonds", nil, "590,05", "40,00"), etf("Europe", "IMEU", "705.43", "5.42")
    ]
    content = [ { type: "output_text", text: { rows:, warnings: [] }.to_json } ]
    { status: "completed", output: [ { type: "message", status: "completed", content: } ] }.to_json
  end

  def serve_screenshot
    allow(HoldingExtraction).to receive(:fake?).and_return(false)
    allow(ENV).to receive(:[]).with("OPENAI_API_KEY").and_return("private-key")
    client = instance_double(Net::HTTP, request: instance_double(Net::HTTPResponse, code: "200", body: xtb_answer))
    allow(Net::HTTP).to receive(:start).and_yield(client)
  end

  def expected_positions
    [
      [ "update", 41, 100_000, 123_456, 120_000 ], [ "update", 42, 250_000, 234_567, 240_000 ],
      [ "update", 43, 290_000, 310_020, 300_000 ], [ "new", nil, nil, 401_010, 400_000 ],
      [ "new", nil, nil, 59_005, 55_005 ], [ "new", nil, nil, 70_543, 70_001 ]
    ]
  end

  it "drafts six XTB ETFs without a printed currency or purchase dates", :aggregate_failures do
    broker = account
    create(:holding, investment_account: broker, id: 41, name: "World", symbol: "IWDA", value: 100_000, asset_class: "stocks")
    create(:holding, investment_account: broker, id: 42, name: "Core S&P 500", value: 250_000, asset_class: "stocks")
    create(:holding, investment_account: broker, id: 43, name: "EM", symbol: "EIMI", value: 290_000, asset_class: "stocks")
    serve_screenshot
    post "/api/investment_accounts/#{broker.id}/import_draft", params: screenshot, as: :json
    rows = response.parsed_body.fetch("rows")
    expect(rows.pluck("status", "id", "previous_value", "value", "paid_in")).to eq(expected_positions)
    expect(rows).to all(include("currency" => "PLN", "paid_in_since" => nil, "reason" => nil))
    expect(response.parsed_body.fetch("warnings")).to contain_exactly(match(/account currency.*PLN/i))
  end

  it "rejects oversized uploads before charging an attempt" do
    broker = account
    file = Base64.strict_encode64("\x89PNG\r\n\x1a\n" + "x" * 3.megabytes)
    post "/api/investment_accounts/#{broker.id}/import_draft", params: screenshot.merge(file:), as: :json
    expect([ response.status, response.parsed_body["type"], ImportQuota.count ]).to eq([ 422, "invalid-import-file", 0 ])
  end

  it "reports availability without a key and with the local fake" do
    sign_in
    get "/api/investments"
    fake = response.parsed_body["import_available"]
    allow(ENV).to receive(:[]).with("OPENAI_FAKE").and_return(nil)
    get "/api/investments"
    expect([ fake, response.parsed_body["import_available"] ]).to eq([ true, false ])
  end

  it "refuses a draft after a currency change on an empty account" do
    broker = account
    post "/api/investment_accounts/31/import_draft", params: screenshot, as: :json
    draft = response.parsed_body
    row = draft.fetch("rows").first.except("status", "reason", "currency")
    broker.edit!(currency: "EUR")
    batch = { seen_currency: draft.fetch("currency"), changes: [ row ] }
    post "/api/investment_accounts/31/holding_changes", params: batch, as: :json
    expect([ response.status, response.parsed_body["type"], response.parsed_body["currency"], Holding.count ])
      .to eq([ 409, "currency-changed", "EUR", 0 ])
  end

  it "rolls back the import after a rename and capital correction at the same value" do
    holding = create(:holding, investment_account: account, symbol: "IWDA", paid_in: 100_000)
    post "/api/investment_accounts/31/import_draft", params: screenshot, as: :json
    update, cash = response.parsed_body.fetch("rows")
    holding.update!(name: "My fund", paid_in: 130_000)
    changes = [ cash, update ].map { it.except("status", "reason", "currency", "file_name", "previous_value") }
    post "/api/investment_accounts/31/holding_changes", params: { seen_currency: "PLN", changes: }, as: :json
    expect([ response.status, response.parsed_body["type"], Holding.pluck(:name, :paid_in, :value) ])
      .to eq([ 409, "holding-changed", [ [ "My fund", 130_000, 100 ] ] ])
  end
end
