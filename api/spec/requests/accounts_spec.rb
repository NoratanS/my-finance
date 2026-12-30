# frozen_string_literal: true

require "swagger_helper"

RSpec.describe "Account", type: :request do
  path "/api/account" do
    # rswag reads request bodies from `let`; each holds only the literal it sends.
    patch "Changes the signed-in user's own settings: their ledger's currency, time zone and leading colour, or any of them" do
      tags "Account"
      operationId "updateAccount"
      consumes "application/json"
      produces "application/json", "application/problem+json"
      parameter name: :account, in: :body, schema: {
        type: :object,
        properties: { currency: { "$ref" => "#/components/schemas/Currency" }, time_zone: { "$ref" => "#/components/schemas/TimeZone" }, accent: { "$ref" => "#/components/schemas/Accent" } },
        minProperties: 1
      }

      response "200", "the settings sent changed; the rest stay as they were" do
        schema "$ref" => "#/components/schemas/Session"
        let(:account) { { currency: "EUR" } }

        before do
          sign_in_as create(:user, email: "marta@example.com", password: "correct horse battery"), password: "correct horse battery"
        end

        # No block argument: it would shadow `response`, which the follow-up request replaces.
        run_test! do
          changed = response.parsed_body
          get "/api/session"

          expect([ changed, response.parsed_body ]).to all(
            eq("id" => User.sole.id, "email" => "marta@example.com", "admin" => false, "currency" => "EUR", "currency_locked" => false, "time_zone" => "Europe/Warsaw", "accent" => "#7fb0ff")
          )
        end
      end

      response "422", "a currency the ledger can't use, any currency change once the ledger has a transaction, an unknown time zone, or not a colour" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:account) { { currency: "JPY" } }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! do |response|
          expect(response.parsed_body["errors"]).to eq("currency" => [ "is not included in the list" ])
        end
      end

      response "400", "no setting sent, or one blank or not a string" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:account) { {} }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test!
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:account) { { currency: "EUR" } }

        run_test!
      end
    end

    delete "Deletes the signed-in user's account and everything in their ledger, then signs them out (not the admin)" do
      tags "Account"
      operationId "deleteAccount"
      consumes "application/json"
      produces "application/problem+json"
      parameter name: :deletion, in: :body, schema: {
        type: :object,
        properties: { current_password: { type: :string } },
        required: %w[ current_password ]
      }

      response "204", "the account, its ledger and its sessions are gone, and the cookie is cleared" do
        let(:deletion) { { current_password: "correct horse battery" } }

        before do
          marta = create(:user, email: "marta@example.com", password: "correct horse battery")
          create(:transaction, user: marta)
          sign_in_as marta, password: "correct horse battery"
        end

        run_test! do
          cleared = cookies[:session_id]
          post "/api/session", params: { email: "marta@example.com", password: "correct horse battery" }, as: :json

          expect([ cleared, User.exists?(email: "marta@example.com"), Session.count, Transaction.count, response.status ])
            .to eq([ "", false, 0, 0, 401 ])
        end
      end

      response "422", "the current password is wrong, or the account is the admin's; nothing is deleted" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:deletion) { { current_password: "wrong horse battery" } }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! do |response|
          expect([ response.parsed_body["errors"], User.count ]).to eq([ { "current_password" => [ "That’s not your current password." ] }, 1 ])
        end
      end

      response "400", "the current password is missing, blank or not a string" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:deletion) { {} }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        run_test! { expect(User.count).to eq(1) }
      end

      response "401", "no session" do
        schema "$ref" => "#/components/schemas/Problem"
        let(:deletion) { { current_password: "correct horse battery" } }

        run_test!
      end

      response "429", "too many attempts from this address" do
        let(:deletion) { { current_password: "correct horse battery" } }

        before { sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery" }

        it_behaves_like "an attempt limit", -> { delete "/api/account", params: { current_password: "guess" }, as: :json }
      end
    end
  end

  describe "deleting, in detail" do
    it "refuses the admin, keeping the account and the session" do
      sign_in_as create(:user, :admin, password: "correct horse battery"), password: "correct horse battery"

      delete "/api/account", params: { current_password: "correct horse battery" }, as: :json
      refusal = [ response.status, response.parsed_body["errors"] ]
      get "/api/session"

      expect([ *refusal, response.status ]).to eq([ 422, { "base" => [ "The admin account can’t be deleted." ] }, 200 ])
    end

    it "signs out the account's other devices too" do
      marta = create(:user, password: "correct horse battery")
      sign_in_as marta, password: "correct horse battery"
      other_device = cookies[:session_id]
      sign_in_as marta, password: "correct horse battery"

      delete "/api/account", params: { current_password: "correct horse battery" }, as: :json
      cookies[:session_id] = other_device
      get "/api/session"

      expect(response).to have_http_status(:unauthorized)
    end

    it "keeps the account once the attempts run out, even with the right password" do
      sign_in_as create(:user, email: "marta@example.com", password: "correct horse battery"), password: "correct horse battery"
      10.times { delete "/api/account", params: { current_password: "guess" }, as: :json }

      delete "/api/account", params: { current_password: "correct horse battery" }, as: :json

      expect([ response.status, User.exists?(email: "marta@example.com") ]).to eq([ 429, true ])
    end

    it "frees the email, so the admin can invite it again" do
      admin = create(:user, :admin)
      create(:invite, :accepted, email: "marta@example.com", created_by: admin)
      sign_in_as create(:user, email: "marta@example.com", password: "correct horse battery"), password: "correct horse battery"

      delete "/api/account", params: { current_password: "correct horse battery" }, as: :json

      expect(Invite.issue!(email: "marta@example.com", by: admin)).to be_persisted
    end

    it "leaves another user's account and ledger alone" do
      ola = create(:user, password: "ola's own long password")
      create(:transaction, user: ola)
      sign_in_as ola, password: "ola's own long password"
      olas_session = cookies[:session_id]
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      delete "/api/account", params: { current_password: "correct horse battery" }, as: :json
      cookies[:session_id] = olas_session
      get "/api/session"

      expect([ response.status, ola.transactions.count ]).to eq([ 200, 1 ])
    end
  end

  describe "details" do
    it "locks the currency once the ledger has a transaction" do
      marta = create(:user, password: "correct horse battery")
      create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/account", params: { currency: "EUR" }, as: :json

      expect(response).to have_attributes(status: 422, parsed_body: include("errors" => { "currency" => [ "can’t change after your first transaction" ] }))
    end

    it "keeps my currency open while only another user has transactions" do
      create(:transaction)
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      patch "/api/account", params: { currency: "EUR" }, as: :json

      expect(response.parsed_body).to include("currency" => "EUR", "currency_locked" => false)
    end

    it "changes only my time zone, keeping the currency, even once the ledger has a transaction" do
      marta = create(:user, password: "correct horse battery", currency: "EUR")
      create(:transaction, user: marta)
      sign_in_as marta, password: "correct horse battery"

      patch "/api/account", params: { time_zone: "Pacific/Auckland" }, as: :json

      expect(response).to have_attributes(status: 200, parsed_body: include("currency" => "EUR", "time_zone" => "Pacific/Auckland"))
    end

    it "takes a legacy zone name a browser may offer" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      patch "/api/account", params: { time_zone: "Europe/Kiev" }, as: :json

      expect(response.parsed_body).to include("time_zone" => "Europe/Kiev")
    end

    it "refuses an unknown time zone with a field error" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      patch "/api/account", params: { time_zone: "Mars/Olympus" }, as: :json

      expect(response).to have_attributes(status: 422, parsed_body: include("errors" => { "time_zone" => [ "is not included in the list" ] }))
    end

    it "changes the leading colour alone, in lower case" do
      sign_in_as create(:user, currency: "EUR", password: "correct horse battery"), password: "correct horse battery"

      patch "/api/account", params: { accent: "#02736F" }, as: :json

      expect(response).to have_attributes(status: 200, parsed_body: include("currency" => "EUR", "accent" => "#02736f"))
    end

    [ "green", "#02736", "#027363; }", "#027363\n", "url(https://example.com)" ].each do |accent|
      it "refuses #{accent.inspect} as a colour" do
        sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

        patch "/api/account", params: { accent: }, as: :json

        expect([ response.status, response.parsed_body["errors"], User.sole.accent ]).to eq([ 422, { "accent" => [ "must be a colour like #7fb0ff" ] }, "#7fb0ff" ])
      end
    end

    it "refuses a blank currency" do
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      patch "/api/account", params: { currency: "" }, as: :json

      expect(response).to have_attributes(status: 400, parsed_body: include("title" => "Send every required field"))
    end

    it "leaves another user's currency alone" do
      ola = create(:user, currency: "PLN")
      sign_in_as create(:user, password: "correct horse battery"), password: "correct horse battery"

      patch "/api/account", params: { currency: "EUR" }, as: :json

      expect(ola.reload.currency).to eq("PLN")
    end
  end
end
