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
          create(:budget, user: marta, tag: spotify)
          create(:subscription, user: marta, tags: [ spotify ])
          create(:saved_insight, user: marta)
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
    it "holds only my rows, in every list" do
      seed_everything(create(:user))
      marta = create(:user)
      mine = seed_everything(marta)
      sign_in_as marta, password: "correct horse battery"

      get "/api/backup"

      ids = response.parsed_body.slice(*mine.keys).transform_values { it.pluck("id") }
      expect(ids).to eq(mine.transform_values { it.map(&:id) })
    end

    it "gives empty lists for an empty ledger, whatever others hold" do
      seed_everything(create(:user))
      sign_in_as create(:user), password: "correct horse battery"

      get "/api/backup"

      expect(response.parsed_body).to include(
        "tag_groups" => [], "tags" => [], "transactions" => [], "budgets" => [], "subscriptions" => [], "saved_insights" => []
      )
    end

    it "holds my budgets and saved insights" do
      marta = create(:user)
      music = create(:tag, user: marta)
      budget = create(:budget, user: marta, tag: music, starts_on: Date.new(2026, 12, 1), ends_on: Date.new(2026, 12, 31), amount: 5_000)
      insight = create(:saved_insight, :pinned, user: marta, name: "Music by month")
      sign_in_as marta, password: "correct horse battery"

      get "/api/backup"

      expect(response.parsed_body).to include(
        "budgets" => [ { "id" => budget.id, "tag_id" => music.id, "starts_on" => "2026-12-01", "ends_on" => "2026-12-31", "amount" => 5_000 } ],
        "saved_insights" => [ { "id" => insight.id, "name" => "Music by month", "query" => insight.query, "broken" => nil, "pinned" => true } ]
      )
    end

    it "holds my subscriptions with their tags, and links a paid charge to its subscription" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user)
      music, family = create(:tag, user: marta), create(:tag, user: marta)
      spotify = create(:subscription, user: marta, name: "Spotify", price: 2_399, next_charge_on: Date.new(2026, 12, 3), notes: "Family plan", tags: [ music, family ])
      SubscriptionPayment.new(spotify, Date.new(2026, 12, 3)).save!
      sign_in_as marta, password: "correct horse battery"

      get "/api/backup"

      expect(response.parsed_body).to include("transactions" => [ include("description" => "Spotify", "amount" => 2_399, "subscription_id" => spotify.id) ],
                                              "subscriptions" => [ { "id" => spotify.id, "name" => "Spotify", "price" => 2_399, "cadence" => "monthly", "next_charge_on" => "2027-01-03", "status" => "active", "cancelled_from" => nil, "notes" => "Family plan", "tag_ids" => [ music.id, family.id ] } ])
    end

    it "leaves subscription_id empty on a transaction entered by hand" do
      marta = create(:user)
      create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      get "/api/backup"

      expect(response.parsed_body["transactions"].sole).to include("subscription_id" => nil)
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

    # ~158 bytes a row with subscription_id; Vercel refuses a non-streamed body over 4.5 MB (grilling 10–12).
    it "keeps 20 000 transactions under 3.5 MB, in as many queries as 2" do
      marta = create(:user)
      sign_in_as marta, password: "correct horse battery"
      charges = create(:subscription, user: marta)
      seed_ledger(charges, 2)
      few = count_queries { get "/api/backup" }
      seed_ledger(charges, 19_998)

      many = count_queries { get "/api/backup" }

      expect([ response.parsed_body["transactions"].size, response.body.bytesize, many ]).to match([ 20_000, be < 3_500_000, few ])
    end
  end

  # One row in every list, each tagged where it can be, a charge paid; returns the rows by backup key.
  def seed_everything(user)
    group = create(:tag_group, user:)
    tag = create(:tag, user:, tag_group: group)
    subscription = create(:subscription, user:, tags: [ tag ])
    charge = create(:transaction, user:, subscription:, tags: [ tag ])
    { "tag_groups" => [ group ], "tags" => [ tag ], "transactions" => [ charge ], "budgets" => [ create(:budget, user:, tag:) ],
      "subscriptions" => [ subscription ], "saved_insights" => [ create(:saved_insight, user:) ] }
  end

  # Straight to the tables: 20 000 records through the models would take minutes. Every row is a charge of the
  # subscription, as a set subscription_id is the larger row.
  def seed_ledger(subscription, count)
    rows = Array.new(count) { { user_id: subscription.user_id, amount: 123_456, kind: "expense", date: Date.new(2026, 10, 8), description: "x" * 30, subscription_id: subscription.id } }
    ids = Transaction.insert_all(rows, returning: :id).pluck("id") # rubocop:disable Rails/SkipsModelValidations
    TransactionTag.insert_all(ids.product(seed_tags(subscription.user_id)).map { |transaction_id, tag_id| { transaction_id:, tag_id: } }) # rubocop:disable Rails/SkipsModelValidations
  end

  def seed_tags(user_id)
    Tag.insert_all(Array.new(2) { { user_id:, name: "Tag #{SecureRandom.hex(4)}", normalized_name: SecureRandom.hex(8) } }, returning: :id).pluck("id") # rubocop:disable Rails/SkipsModelValidations
  end
end
