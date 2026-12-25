require "rails_helper"

RSpec.describe "Ledger amounts", type: :request do
  before { travel_to Time.utc(2026, 3, 10, 12) }

  it "requires the currency shown even on a first transaction" do
    sign_in_as create(:user), password: "correct horse battery"

    post "/api/transactions", params: { amount: 1500, kind: "expense", date: "2026-01-01" }, as: :json

    expect(response.status).to eq(400)
  end

  it "refuses the same stale transaction again until the tab confirms the new currency" do
    user = create(:user)
    sign_in_as user, password: "correct horse battery"
    user.update!(currency: "EUR")

    statuses = %w[ PLN PLN EUR ].map do |seen_currency|
      post "/api/transactions", params: { amount: 1500, kind: "expense", date: "2026-01-01", seen_currency: }, as: :json
    end

    expect([ statuses, user.transactions.pluck(:amount) ]).to eq([ [ 409, 409, 201 ], [ 1500 ] ])
  end

  %i[ budget subscription ].each do |resource|
    it "rejects a stale #{resource} amount on creation" do
      user = create(:user, currency: "EUR")
      sign_in_as user, password: "correct horse battery"
      fields = if resource == :budget
        { tag_id: create(:tag, user:).id, amount: 1000, starts_on: "2026-01-01", ends_on: "2026-01-31" }
      else
        { name: "Gym", price: 1000, cadence: "monthly", next_charge_on: "2026-01-01" }
      end

      post "/api/#{resource}s", params: fields.merge(seen_currency: "PLN"), as: :json

      expect(response.parsed_body).to include("status" => 409, "type" => "currency-changed", "currency" => "EUR")
    end

    it "rejects a stale #{resource} amount on edit" do
      user = create(:user)
      record = create(resource, user:)
      sign_in_as user, password: "correct horse battery"
      user.update!(currency: "EUR")
      field = resource == :budget ? :amount : :price

      patch "/api/#{resource}s/#{record.id}", params: { field => 2500, seen_currency: "PLN" }, as: :json

      expect(response.parsed_body).to include("status" => 409, "type" => "currency-changed", "currency" => "EUR")
    end
  end

  it "does not mark a payment paid in a different currency" do
    user = create(:user, currency: "EUR")
    gym = create(:subscription, user:)
    sign_in_as user, password: "correct horse battery"

    post "/api/subscriptions/#{gym.id}/payments", params: { charge_on: gym.next_charge_on, seen_price: gym.price, seen_currency: "PLN" }, as: :json

    expect([ response.status, response.parsed_body["type"], user.transactions.count ]).to eq([ 409, "currency-changed", 0 ])
  end

  it "keeps the other editor's amount, description and tags on a date edit" do
    user = create(:user)
    tag = create(:tag, user:)
    entry = create(:transaction, user:, amount: 2500, description: "New", tags: [ tag ])
    sign_in_as user, password: "correct horse battery"

    patch "/api/transactions/#{entry.id}", params: { date: "2026-01-01" }, as: :json

    expect([ response.status, entry.reload.amount, entry.description, entry.tags, entry.date.iso8601 ]).to eq([ 200, 2500, "New", [ tag ], "2026-01-01" ])
  end
end
