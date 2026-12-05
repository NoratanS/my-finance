# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Backup", type: :request do
  path "/api/backup" do
    get "Returns the signed-in user's whole ledger in one read, for the Settings downloads" do
      tags "Backup"
      operationId "showBackup"
      produces "application/json", "application/problem+json"

      response "200", "the caller's ledger, amounts in minor units" do
        schema "$ref" => "#/components/schemas/Backup"

        before do
          travel_to Time.utc(2026, 12, 5, 23, 30)
          marta = create(:user, email: "marta@example.com", currency: "PLN", time_zone: "Europe/Warsaw")
          bills = create(:tag_group, user: marta, name: "Bills")
          spotify = create(:tag, user: marta, name: "Spotify", colour: "mint", tag_group: bills)
          create(:transaction, user: marta, amount: 2_399, kind: "expense", date: Date.new(2026, 10, 8), description: "Spotify Premium", tags: [ spotify ])
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          group_id, tag_id = response.parsed_body.values_at("tag_groups", "tags").map { it.sole["id"] }
          expect(response.parsed_body).to include(
            "format" => "my-finance-backup", "version" => 1, "exported_at" => "2026-12-06T00:30:00+01:00",
            "account" => { "email" => "marta@example.com", "currency" => "PLN", "time_zone" => "Europe/Warsaw" },
            "tag_groups" => [ { "id" => group_id, "name" => "Bills" } ],
            "tags" => [ { "id" => tag_id, "name" => "Spotify", "colour" => "mint", "tag_group_id" => group_id } ],
            "transactions" => [ include("date" => "2026-10-08", "kind" => "expense", "amount" => 2_399, "description" => "Spotify Premium", "tag_ids" => [ tag_id ]) ]
          )
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"

        run_test!
      end
    end
  end

  describe "details" do
    it "holds only my tags, groups and transactions" do
      ola = create(:user)
      create(:transaction, user: ola, tags: [ create(:tag, user: ola, tag_group: create(:tag_group, user: ola)) ])
      marta = create(:user)
      rent = create(:transaction, user: marta, tags: [ create(:tag, user: marta, name: "Home", tag_group: create(:tag_group, user: marta, name: "Flat")) ])
      sign_in_as marta, password: "correct horse battery"

      get "/api/backup"

      expect(response.parsed_body).to include(
        "tag_groups" => [ include("name" => "Flat") ], "tags" => [ include("name" => "Home") ], "transactions" => [ include("id" => rent.id) ]
      )
    end

    it "gives empty lists for an empty ledger" do
      sign_in_as create(:user), password: "correct horse battery"

      get "/api/backup"

      expect(response.parsed_body).to include("tag_groups" => [], "tags" => [], "transactions" => [])
    end

    it "lists transactions oldest first, by date then entry" do
      marta = create(:user)
      late = create(:transaction, user: marta, date: Date.new(2026, 10, 9))
      first = create(:transaction, user: marta, date: Date.new(2026, 10, 8))
      second = create(:transaction, user: marta, date: Date.new(2026, 10, 8))
      sign_in_as marta, password: "correct horse battery"

      get "/api/backup"

      expect(response.parsed_body["transactions"].pluck("id")).to eq([ first.id, second.id, late.id ])
    end

    it "gives each transaction its tag ids, and none for an untagged one" do
      marta = create(:user)
      home, food = create(:tag, user: marta), create(:tag, user: marta)
      create(:transaction, user: marta, date: Date.new(2026, 10, 8), tags: [ food, home ])
      create(:transaction, user: marta, date: Date.new(2026, 10, 9))
      sign_in_as marta, password: "correct horse battery"

      get "/api/backup"

      expect(response.parsed_body["transactions"].pluck("tag_ids")).to eq([ [ home.id, food.id ], [] ])
    end

    # ~136 bytes a row; Vercel refuses a non-streamed body over 4.5 MB (grilling 10–12).
    it "keeps 20 000 transactions under 3.5 MB, in as many queries as 2" do
      marta = create(:user)
      sign_in_as marta, password: "correct horse battery"
      seed_ledger(marta, 2)
      few = count_queries { get "/api/backup" }
      seed_ledger(marta, 19_998)

      many = count_queries { get "/api/backup" }

      expect([ response.parsed_body["transactions"].size, response.body.bytesize, many ]).to match([ 20_000, be < 3_500_000, few ])
    end
  end

  # Straight to the tables: 20 000 records through the models would take minutes.
  def seed_ledger(user, count)
    tags = Tag.insert_all(Array.new(2) { { user_id: user.id, name: "Tag #{SecureRandom.hex(4)}", normalized_name: SecureRandom.hex(8) } }, returning: :id).pluck("id") # rubocop:disable Rails/SkipsModelValidations
    rows = Array.new(count) { { user_id: user.id, amount: 123_456, kind: "expense", date: Date.new(2026, 10, 8), description: "x" * 30 } }
    ids = Transaction.insert_all(rows, returning: :id).pluck("id") # rubocop:disable Rails/SkipsModelValidations
    TransactionTag.insert_all(ids.product(tags).map { |transaction_id, tag_id| { transaction_id:, tag_id: } }) # rubocop:disable Rails/SkipsModelValidations
  end

  def count_queries(&)
    count = 0
    counter = ->(*, payload) { count += 1 unless payload[:name] == "SCHEMA" || payload[:name] == "TRANSACTION" }
    ActiveSupport::Notifications.subscribed(counter, "sql.active_record", &)
    count
  end
end
