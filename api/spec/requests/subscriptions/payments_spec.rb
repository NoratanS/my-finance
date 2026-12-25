# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Subscription payments", type: :request do
  path "/api/subscriptions/{subscription_id}/payments" do
    parameter name: :subscription_id, in: :path, type: :integer

    # rswag reads the path and body from `let`; each holds only the literal it sends.
    post "Marks the subscription's due charge paid: records it as an expense and moves the next charge one step" do
      tags "Subscriptions"
      operationId "createSubscriptionPayment"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :payment, in: :body, schema: { "$ref" => "#/components/schemas/SubscriptionPaymentInput" }

      response "201", "recorded: the transaction id for Undo and the subscription at payment time, including the recorded name and price" do
        schema "$ref" => "#/components/schemas/SubscriptionPayment"
        let(:subscription_id) { 31 }
        let(:payment) { { seen_currency: "PLN", charge_on: "2026-12-05", seen_price: 5_988 } }

        before do
          travel_to Time.utc(2026, 12, 5, 12)
          marta = create(:user, password: "correct horse battery")
          bills = create(:tag, id: 7, user: marta, name: "Bills", colour: "sky")
          create(:subscription, id: 31, user: marta, name: "OVH domain", price: 5_988, cadence: "yearly", next_charge_on: "2026-12-05", tags: [ bills ])
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body["transaction_id"], response.parsed_body["subscription"].slice("next_charge_on", "overdue", "monthly_equivalent"),
                   Transaction.sole.slice(:kind, :amount, :date, :description, :subscription_id), Transaction.sole.tag_ids ])
            .to eq([ Transaction.sole.id, { "next_charge_on" => "2027-12-05", "overdue" => false, "monthly_equivalent" => 499 },
                     { "kind" => "expense", "amount" => 5_988, "date" => Date.new(2026, 12, 5), "description" => "OVH domain", "subscription_id" => 31 }, [ 7 ] ])
        end
      end

      response "409", "subscription-changed or currency-changed; nothing is recorded" do
        schema "$ref" => "#/components/schemas/Problem"
        self.use_transactional_tests = false

        after { [ TransactionTag, Transaction, SubscriptionTag, Subscription, Tag, Session, User ].each(&:delete_all) }

        it "checks the price after waiting for a price-only edit, leaving the charge due" do |example|
          travel_to Time.utc(2026, 12, 5, 12)
          marta = create(:user, password: "correct horse battery")
          gym = create(:subscription, user: marta, price: 4_500)
          sign_in_as marta, password: "correct horse battery"
          editing = -> { Subscription.find(gym.id).edit!({ price: 6_500 }, tag_ids: nil) }

          while_app_write(holds: editing) { post "/api/subscriptions/#{gym.id}/payments", params: { seen_currency: "PLN", charge_on: "2026-12-05", seen_price: 4_500 }, as: :json }

          assert_response_matches_metadata(example.metadata)
          expect([ response.parsed_body["type"], Transaction.count, gym.reload.next_charge_on ]).to eq([ "subscription-changed", 0, Date.current ])
        end

        it "refuses to record the edited price with the old tags" do |example|
          travel_to Time.utc(2026, 12, 5, 12)
          marta = create(:user, password: "correct horse battery")
          bills, health = create_list(:tag, 2, user: marta)
          gym = create(:subscription, user: marta, price: 1_000, tags: [ bills ])
          sign_in_as marta, password: "correct horse battery"
          editing = -> { Subscription.find(gym.id).edit!({ price: 1_200 }, tag_ids: [ health.id ]) }

          while_app_write(holds: editing) { post "/api/subscriptions/#{gym.id}/payments", params: { seen_currency: "PLN", charge_on: "2026-12-05", seen_price: 1_200 }, as: :json }

          assert_response_matches_metadata(example.metadata)
          expect([ response.parsed_body["type"], Transaction.count, gym.reload.next_charge_on ]).to eq([ "subscription-changed", 0, Date.current ])
        end
      end

      response "422", "already paid (type charge-already-paid), not due yet (charge_on) or not active (status)" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription_id) { 31 }
        let(:payment) { { seen_currency: "PLN", charge_on: "2026-12-04", seen_price: 1_000 } }

        before do
          travel_to Time.utc(2026, 12, 5, 12)
          marta = create(:user, password: "correct horse battery")
          create(:subscription, id: 31, user: marta, next_charge_on: "2026-12-05")
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.media_type, response.parsed_body["type"], Transaction.count ]).to eq([ "application/problem+json", "charge-already-paid", 0 ])
        end
      end

      response "400", "missing field, invalid charge_on date or non-integer seen_price" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription_id) { 31 }
        let(:payment) { { seen_currency: "PLN", charge_on: "2027-02-31", seen_price: 1_000 } }

        before do
          marta = create(:user, password: "correct horse battery")
          create(:subscription, id: 31, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription_id) { create(:subscription).id }
        let(:payment) { { seen_currency: "PLN", charge_on: Date.current.iso8601, seen_price: 1_000 } }

        run_test! { expect(Transaction.count).to eq(0) }
      end

      response "404", "another user's subscription, or a tag that is gone or another user's (type tag-not-found)" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:subscription_id) { create(:subscription, next_charge_on: "2026-12-05").id }
        let(:payment) { { seen_currency: "PLN", charge_on: "2026-12-05", seen_price: 1_000 } }

        before do
          travel_to Time.utc(2026, 12, 5, 12)
          sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"
        end

        run_test! { expect(Transaction.count).to eq(0) }
      end
    end
  end

  path "/api/payments/{id}" do
    parameter name: :id, in: :path, type: :integer, description: "The transaction Mark as paid recorded"

    delete "Undo: deletes a payment's charge, and moves the next charge back when that payment made it" do
      tags "Subscriptions"
      operationId "deleteSubscriptionPayment"
      produces "application/json", "application/problem+json"

      response "200", "deleted, saying whether the next charge went back" do
        schema "$ref" => "#/components/schemas/SubscriptionPaymentUndo"
        let(:id) { Transaction.sole.id }

        before do
          travel_to Time.utc(2026, 12, 5, 12)
          marta = create(:user, password: "correct horse battery")
          create(:subscription, id: 31, user: marta, next_charge_on: "2026-12-05").pay!(Date.new(2026, 12, 5))
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do |response|
          expect([ response.parsed_body, Transaction.count, Subscription.find(31).next_charge_on.iso8601 ])
            .to eq([ { "next_charge_moved_back" => true }, 0, "2026-12-05" ])
        end
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { create(:transaction, subscription: create(:subscription)).id }

        run_test! { expect(Transaction.count).to eq(1) }
      end

      response "404", "another user's payment, or a transaction no subscription recorded" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:id) { create(:transaction, subscription: create(:subscription)).id }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! { expect(Transaction.count).to eq(1) }
      end
    end
  end

  describe "DELETE /api/payments/:id" do
    it "says the next charge stayed when the subscription was paused since, and deletes the charge" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-12-05")
      payment = gym.pay!(Date.new(2026, 12, 5))
      gym.reload.edit!({ status: "paused" }, tag_ids: nil)
      sign_in_as marta, password: "correct horse battery"

      delete "/api/payments/#{payment.transaction_id}"

      expect([ response.parsed_body, Transaction.count, gym.reload.next_charge_on.iso8601 ]).to eq([ { "next_charge_moved_back" => false }, 0, "2027-01-05" ])
    end

    it "answers a transaction no subscription recorded as a 404, and keeps it" do
      marta = create(:user, password: "correct horse battery")
      lidl = create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      delete "/api/payments/#{lidl.id}"

      expect([ response.status, Transaction.exists?(lidl.id) ]).to eq([ 404, true ])
    end
  end

  describe "POST /api/subscriptions/:subscription_id/payments" do
    def pay(subscription, charge_on)
      post "/api/subscriptions/#{subscription.id}/payments", params: { seen_currency: "PLN", charge_on:, seen_price: subscription.price }, as: :json
    end

    def refusal
      [ response.status, response.parsed_body["type"], response.parsed_body["errors"] ]
    end

    it "refuses a stale price from another tab without recording or advancing the charge" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, price: 6_500)
      sign_in_as marta, password: "correct horse battery"

      post "/api/subscriptions/#{gym.id}/payments", params: { seen_currency: "PLN", charge_on: "2026-12-05", seen_price: 4_500 }, as: :json

      expect([ refusal.first(2), Transaction.count, gym.reload.next_charge_on ]).to eq([ [ 409, "subscription-changed" ], 0, Date.current ])
    end

    [ {}, { seen_price: "4500" } ].each do |price|
      it "requires the displayed price in integer minor units with #{price.inspect}" do
        travel_to Time.utc(2026, 12, 5, 12)
        marta = create(:user, password: "correct horse battery")
        gym = create(:subscription, user: marta, price: 4_500)
        sign_in_as marta, password: "correct horse battery"

        post "/api/subscriptions/#{gym.id}/payments", params: { seen_currency: "PLN", charge_on: "2026-12-05", **price }, as: :json

        expect([ response.status, Transaction.count, gym.reload.next_charge_on ]).to eq([ 400, 0, Date.current ])
      end
    end

    it "pays a charge 3 periods behind in 3 presses, each dated on its own charge day, overdue until the last" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, cadence: "monthly", next_charge_on: "2026-09-30")
      sign_in_as marta, password: "correct horse battery"

      answers = %w[ 2026-09-30 2026-10-30 2026-11-30 ].map { pay(gym, it) && response.parsed_body["subscription"].values_at("next_charge_on", "overdue") }

      expect([ answers, Transaction.order(:date).pluck(:date).map(&:iso8601) ])
        .to eq([ [ [ "2026-10-30", true ], [ "2026-11-30", true ], [ "2026-12-30", false ] ], %w[ 2026-09-30 2026-10-30 2026-11-30 ] ])
    end

    it "refuses a second press with the same charge as already paid, and records nothing more" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, next_charge_on: "2026-11-05")
      sign_in_as marta, password: "correct horse battery"
      pay(gym, "2026-11-05")

      pay(gym, "2026-11-05")

      expect([ refusal, Transaction.count, gym.reload.next_charge_on.iso8601 ]).to eq([ [ 422, "charge-already-paid", nil ], 1, "2026-12-05" ])
    end

    it "refuses a charge due tomorrow on charge_on" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      netflix = create(:subscription, user: marta, next_charge_on: "2026-12-06")
      sign_in_as marta, password: "correct horse battery"

      pay(netflix, "2026-12-06")

      expect([ refusal, Transaction.count ]).to eq([ [ 422, "about:blank", { "charge_on" => [ "isn’t due yet" ] } ], 0 ])
    end

    it "refuses a paused one on status" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      gym = create(:subscription, user: marta, status: "paused", next_charge_on: "2026-11-05")
      sign_in_as marta, password: "correct horse battery"

      pay(gym, "2026-11-05")

      expect([ refusal, Transaction.count ]).to eq([ [ 422, "about:blank", { "status" => [ "isn’t active" ] } ], 0 ])
    end

    it "answers a link to another user's tag as tag-not-found and records nothing" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      netflix = create(:subscription, user: marta, next_charge_on: "2026-12-05")
      SubscriptionTag.create!(subscription: netflix, tag: create(:tag))
      sign_in_as marta, password: "correct horse battery"

      pay(netflix, "2026-12-05")

      expect([ refusal.first(2), Transaction.count, netflix.reload.next_charge_on.iso8601 ]).to eq([ [ 404, "tag-not-found" ], 0, "2026-12-05" ])
    end

    it "counts the payment in Charged this month" do
      travel_to Time.utc(2026, 12, 5, 12)
      marta = create(:user, password: "correct horse battery")
      spotify = create(:subscription, user: marta, price: 2_399, next_charge_on: "2026-12-01")
      sign_in_as marta, password: "correct horse battery"
      pay(spotify, "2026-12-01")

      get "/api/subscriptions"

      expect(response.parsed_body["meta"]["charged_this_month"]).to eq(2_399)
    end

    describe "while a tag is being deleted" do
      self.use_transactional_tests = false

      after do
        [ TransactionTag, Transaction, SubscriptionTag, Subscription, Tag, Session, User ].each(&:delete_all)
      end

      it "waits for the delete, then answers tag-not-found and records nothing" do
        travel_to Time.utc(2026, 12, 5, 12)
        marta = create(:user, password: "correct horse battery")
        bills = create(:tag, user: marta)
        netflix = create(:subscription, user: marta, next_charge_on: "2026-12-05", tags: [ bills ])
        sign_in_as marta, password: "correct horse battery"
        delete_tag = ->(holder) { holder.exec_query("DELETE FROM tags WHERE id = $1", "Delete", [ bills.id ]) }

        while_another_write(holds: delete_tag) { pay(netflix, "2026-12-05") }

        expect([ refusal.first(2), Transaction.count, netflix.reload.next_charge_on.iso8601 ]).to eq([ [ 404, "tag-not-found" ], 0, "2026-12-05" ])
      end
    end
  end
end
