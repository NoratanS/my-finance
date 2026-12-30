require "rails_helper"

RSpec.describe "Account shown by the tab", type: :request do
  it "refuses another account’s draft before writing to the cookie owner's ledger" do
    shown = create(:user)
    owner = create(:user)
    sign_in_as owner, password: "correct horse battery"

    post "/api/transactions", params: { amount: 100, kind: "expense", date: "2020-01-01" },
                              headers: { "X-Account-Id" => shown.id.to_s }, as: :json

    expect([ response.status, response.media_type, response.parsed_body, Transaction.count ])
      .to match([ 409, "application/problem+json", include("type" => "account-changed", "status" => 409), 0 ])
  end

  it "requires the account even for a download" do
    user = create(:user)
    post "/api/session", params: { email: user.email, password: "correct horse battery" }, as: :json

    get "/api/backup"

    expect(response.parsed_body).to include("type" => "account-changed", "status" => 409)
  end

  it "refuses the wrong account before reading a restore" do
    sign_in_as create(:user), password: "correct horse battery"

    post "/api/restore", params: "not gzip", headers: { "Content-Type" => "application/gzip", "X-Account-Id" => "0" }

    expect(response.parsed_body).to include("type" => "account-changed", "status" => 409)
  end

  it "does not sign the other account out" do
    user = create(:user)
    sign_in_as user, password: "correct horse battery"

    delete "/api/session", headers: { "X-Account-Id" => "0" }

    expect([ response.status, user.sessions.count ]).to eq([ 409, 1 ])
  end

  it "checks the cookie even when the session request names the previous account" do
    user = create(:user)
    sign_in_as user, password: "correct horse battery"

    get "/api/session", headers: { "X-Account-Id" => "0" }

    expect(response.parsed_body).to include("id" => user.id)
  end
end
