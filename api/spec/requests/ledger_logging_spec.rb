require "rails_helper"

RSpec.describe "Ledger logging", type: :request do
  def capture_log
    log = StringIO.new
    Rails.logger.broadcast_to(capture = ActiveSupport::Logger.new(log))
    yield
    log.string
  ensure
    Rails.logger.stop_broadcasting_to(capture)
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
    fields = { description: "privatePurchase", amount: 987_654_321, date: "2025-02-01", kind: "expense" }

    log = capture_log { post "/api/transactions", params: fields, as: :json }

    expect(log).to include('"description" => "[FILTERED]"', '"amount" => "[FILTERED]"')
      .and not_include("privatePurchase").and not_include("987654321")
  end

  it "hides subscription names, notes and prices" do
    sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
    fields = { name: "privateName", notes: "privateNote", price: 876_543_219, cadence: "monthly", next_charge_on: "2026-02-01" }

    log = capture_log { post "/api/subscriptions", params: fields, as: :json }

    expect(log).to include('"name" => "[FILTERED]"', '"notes" => "[FILTERED]"', '"price" => "[FILTERED]"')
      .and not_include("privateName").and not_include("privateNote").and not_include("876543219")
  end
end
