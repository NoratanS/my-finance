require "rails_helper"
require "net/http"

RSpec.describe "Ledger logging", type: :request do
  def capture_log(level: Logger::DEBUG)
    log = StringIO.new
    Rails.logger.broadcast_to(capture = ActiveSupport::Logger.new(log, level:))
    yield
    log.string
  ensure
    Rails.logger.stop_broadcasting_to(capture)
  end

  it "logs the handled domain error class without the private tag in its message" do
    user = create(:user)
    create(:tag, user:, name: "privateTag")
    sign_in_as user, password: "correct horse battery"

    log = capture_log { post "/api/tags", params: { name: "privateTag" }, as: :json }

    expect(log).to include("rescue_from handled TagName::Taken").and not_include("privateTag")
  end

  it "logs a handled validation error without the invite email" do
    member = create(:user)
    sign_in_as create(:user, :admin), password: "correct horse battery"

    log = capture_log { post "/api/invites", params: { email: member.email }, as: :json }

    expect(log).to include("rescue_from handled ActiveRecord::RecordInvalid").and not_include(member.email)
  end

  it "keeps the message and backtrace of an unhandled exception", :aggregate_failures do
    sign_in_as create(:user), password: "correct horse battery"
    allow(Backup).to receive(:new).and_raise("unexpected backup failure")

    # Exercise production exception reporting. Test mode ordinarily reraises before logging.
    config = Rails.application.env_config.merge("action_dispatch.show_exceptions" => :all)
    allow(Rails.application).to receive(:env_config).and_return(config)
    log = capture_log { get "/api/backup", as: :json }

    expect(response).to have_http_status(:internal_server_error)
    expect(log).to include("RuntimeError (unexpected backup failure)", "backups_controller.rb")
  end

  it "hides search text in the request path and parameters" do
    sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

    log = capture_log { get "/api/transactions", params: { q: "privateSearch" } }

    expect(log).to include('Started GET "/api/transactions?q=[FILTERED]"', '"q" => "[FILTERED]"').and not_include("privateSearch")
  end

  it "hides the search even when the query key is percent-encoded" do
    sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

    log = capture_log { get "/api/transactions?period=all&%71=privateSearch" }

    expect(log).to include('Started GET "/api/transactions?period=all&%71=[FILTERED]"').and not_include("privateSearch")
  end

  it "hides the transaction description and amount" do
    sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
    fields = { seen_currency: "PLN", description: "privatePurchase", amount: 987_654_321, date: "2025-02-01", kind: "expense" }

    log = capture_log { post "/api/transactions", params: fields, as: :json }

    expect(log).to include('"description" => "[FILTERED]"', '"amount" => "[FILTERED]"')
      .and not_include("privatePurchase").and not_include("987654321")
  end

  it "hides subscription names, notes, prices and charge dates" do
    sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
    fields = { seen_currency: "PLN", name: "privateName", notes: "privateNote", price: 876_543_219, cadence: "monthly", next_charge_on: "2026-02-01" }

    log = capture_log { post "/api/subscriptions", params: fields, as: :json }

    expect(log).to include('"name" => "[FILTERED]"', '"notes" => "[FILTERED]"', '"price" => "[FILTERED]"', '"next_charge_on" => "[FILTERED]"')
      .and not_include("privateName").and not_include("privateNote").and not_include("876543219")
  end

  it "hides contributions and the first holding's amounts, identifiers and rate", :aggregate_failures do
    sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
    holding = { name: "Fund", asset_class: "stocks", value: 987_654_321, valued_on: "2025-02-01", symbol: "PRIVATE", isin: "IE00B4L5Y983",
                paid_in: 876_543_219, paid_in_since: "2024-02-01", annual_rate_bps: 9876 }
    fields = { name: "Pension", kind: "ike", currency: "PLN", contributions: 765_432_198, holding: }

    log = capture_log { post "/api/investment_accounts", params: fields, as: :json }

    expect(response).to have_http_status(:created)
    expect(log).to include(*%w[contributions value paid_in symbol isin annual_rate_bps].map { %("#{it}" => "[FILTERED]") })
    expect(log).not_to match(/765432198|987654321|876543219|PRIVATE|IE00B4L5Y983|\b9876\b/)
  end

  it "keeps plan shares out of the request log" do
    account = create(:investment_account)
    sign_in_as account.user, password: "correct horse battery"
    fields = { name: "privatePlan", seen_currency: "PLN", holdings: [ { name: "privateFund", asset_class: "cash", share: 100 } ] }

    log = capture_log { post "/api/investment_accounts/#{account.id}/investment_plans", params: fields, as: :json }

    expect(log).to include('"share" => "[FILTERED]"').and not_include("privatePlan").and not_include("privateFund")
  end

  it "answers a value only the database refuses without logging the row", :aggregate_failures do
    account = create(:investment_account)
    sign_in_as account.user, password: "correct horse battery"
    fields = { name: "\u2003privateFund", asset_class: "cash", value: 7_654_321, valued_on: "2020-01-01", seen_currency: account.currency }

    log = capture_log { post "/api/investment_accounts/#{account.id}/holdings", params: fields, as: :json }

    expect(response).to have_http_status(:unprocessable_content)
    expect(log).to include("rescue_from handled ActiveRecord::CheckViolation").and not_include("privateFund").and not_include("7654321")
  end
end
