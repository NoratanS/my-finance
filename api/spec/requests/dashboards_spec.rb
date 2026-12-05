# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Dashboard", type: :request do
  path "/api/dashboard" do
    get "Shows the signed-in user's dashboard for a month" do
      tags "Dashboard"
      operationId "showDashboard"
      produces "application/json", "application/problem+json"
      parameter name: :month, in: :query, required: true, schema: { type: :string, pattern: "^\\d{4}-(0[1-9]|1[0-2])$" },
                description: "The month the figures cover, as YYYY-MM: the client sends this month in the user's time zone"

      response "200", "the month's totals and transaction count, the 1st and the last day included, and the newest transactions" do
        schema "$ref" => "#/components/schemas/Dashboard"
        let(:month) { "2026-10" }

        before do
          travel_to Time.utc(2026, 11, 10, 12)
          marta = create(:user, password: "correct horse battery")
          create(:transaction, user: marta, date: "2026-10-01", amount: 4_000)
          create(:transaction, user: marta, date: "2026-10-31", amount: 210_000, kind: "income")
          create(:transaction, user: marta, date: "2026-10-15", amount: 500)
          create(:transaction, user: marta, date: "2026-11-01", amount: 99_900)
          create(:transaction, user: marta, date: "2026-09-30", amount: 99_900, kind: "income")
          create(:transaction, date: "2026-10-10", amount: 77_700)
          create(:transaction, date: "2026-10-10", amount: 77_700, kind: "income")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect(response.parsed_body.except("recent", "untagged")).to eq(
            "totals" => { "expense" => 4_500, "income" => 210_000, "net" => 205_500 }, "transaction_count" => 3
          )
        end
      end

      response "400", "the month is missing, all, or not a month as YYYY-MM" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:month) { "all" }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! do |response|
          expect(response.media_type).to eq("application/problem+json")
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:month) { "2026-10" }

        run_test!
      end
    end
  end

  it "signs a net below zero" do
    travel_to Time.utc(2026, 10, 10, 12)
    marta = create(:user, password: "correct horse battery")
    create(:transaction, user: marta, date: "2026-10-02", amount: 14_260)
    sign_in_as marta, password: "correct horse battery"

    get "/api/dashboard", params: { month: "2026-10" }

    expect(response.parsed_body.except("recent", "untagged")).to eq("totals" => { "expense" => 14_260, "income" => 0, "net" => -14_260 }, "transaction_count" => 1)
  end

  it "counts a month with nothing in it at zero" do
    travel_to Time.utc(2026, 10, 10, 12)
    marta = create(:user, password: "correct horse battery")
    create(:transaction, user: marta, date: "2026-08-02", amount: 1_000, kind: "income")
    sign_in_as marta, password: "correct horse battery"

    get "/api/dashboard", params: { month: "2026-09" }

    expect(response.parsed_body.except("recent", "untagged")).to eq("totals" => { "expense" => 0, "income" => 0, "net" => 0 }, "transaction_count" => 0)
  end

  it "lists the 8 newest transactions of any month, the newer entry first within a day, and never another user's" do
    travel_to Time.utc(2026, 10, 10, 12)
    marta = create(:user, password: "correct horse battery")
    create(:transaction, user: marta, date: "2025-12-31")
    older = (1..6).map { |month| create(:transaction, user: marta, date: "2026-0#{month}-01") }
    earlier_entry, later_entry = create_list(:transaction, 2, user: marta, date: "2026-10-09")
    create(:transaction, date: "2026-10-10")
    sign_in_as marta, password: "correct horse battery"

    get "/api/dashboard", params: { month: "2026-10" }

    expect(response.parsed_body["recent"].pluck("id")).to eq([ later_entry.id, earlier_entry.id, *older.reverse.map(&:id) ])
  end

  it "lists each recent transaction as the list does, with its tags" do
    marta = create(:user, password: "correct horse battery")
    tags = [ "Groceries", "Biedronka" ].map { create(:tag, user: marta, name: it) }
    create(:transaction, user: marta, date: "2026-10-09", description: "Weekly groceries", amount: 8_640, tags:)
    sign_in_as marta, password: "correct horse battery"

    get "/api/dashboard", params: { month: "2026-10" }

    expect(response.parsed_body["recent"]).to match([ include(
      "description" => "Weekly groceries", "amount" => 8_640, "kind" => "expense", "date" => "2026-10-09",
      "tags" => contain_exactly(include("name" => "Groceries"), include("name" => "Biedronka"))
    ) ])
  end

  it "counts untagged transactions of both kinds in every month, sums only their expenses, and never a tagged one or another user's" do
    marta = create(:user, password: "correct horse battery")
    create(:transaction, user: marta, date: "2026-10-02", amount: 4_230)
    create(:transaction, user: marta, date: "2025-03-14", amount: 10_000)
    create(:transaction, user: marta, date: "2026-09-30", amount: 820_000, kind: "income")
    create(:transaction, user: marta, date: "2026-10-03", amount: 5_000, tags: [ create(:tag, user: marta, name: "Groceries") ])
    create(:transaction, date: "2026-10-04", amount: 7_700)
    sign_in_as marta, password: "correct horse battery"

    get "/api/dashboard", params: { month: "2026-10" }

    expect(response.parsed_body["untagged"]).to eq("count" => 3, "amount" => 14_230)
  end

  it "matches the Untagged list over all time: its count, and its Expenses total" do
    marta = create(:user, password: "correct horse battery")
    create(:transaction, user: marta, date: "2025-03-14", amount: 10_000)
    create(:transaction, user: marta, date: "2026-09-30", amount: 820_000, kind: "income")
    sign_in_as marta, password: "correct horse battery"

    get "/api/dashboard", params: { month: "2026-10" }
    untagged = response.parsed_body["untagged"]
    get "/api/transactions", params: { period: "all", untagged: "true" }

    expect(untagged).to eq("count" => response.parsed_body["meta"]["untagged_count"], "amount" => response.parsed_body["meta"]["totals"]["expense"])
  end

  it "counts nothing untagged at zero in an empty ledger" do
    sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

    get "/api/dashboard", params: { month: "2026-10" }

    expect(response.parsed_body["untagged"]).to eq("count" => 0, "amount" => 0)
  end

  it "sums untagged income to no expenses at zero" do
    marta = create(:user, password: "correct horse battery")
    create(:transaction, user: marta, date: "2026-10-02", amount: 1_000, kind: "income")
    sign_in_as marta, password: "correct horse battery"

    get "/api/dashboard", params: { month: "2026-10" }

    expect(response.parsed_body["untagged"]).to eq("count" => 1, "amount" => 0)
  end

  it "answers a missing month with a 400" do
    sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

    get "/api/dashboard"

    expect(response).to have_attributes(status: 400, media_type: "application/problem+json")
  end

  it "answers a malformed month with a 400" do
    sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

    get "/api/dashboard", params: { month: "2026-1" }

    expect(response).to have_attributes(status: 400, media_type: "application/problem+json")
  end
end
