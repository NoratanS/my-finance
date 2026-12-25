require "rails_helper"

RSpec.describe ApplicationController, type: :controller do
  controller do
    allow_unauthenticated_access
    attr_accessor :error

    def index
      raise error || ActiveRecord::Deadlocked.new("deadlock detected")
    end
  end

  it "answers a deadlock Postgres broke as a 409 try-again, so the client can send it again" do
    get :index

    expect([ response.status, response.media_type, response.parsed_body.slice("type", "status") ])
      .to eq([ 409, "application/problem+json", { "type" => "try-again", "status" => 409 } ])
  end

  it "answers a cancelled statement as a retryable 503" do
    controller.error = ActiveRecord::QueryCanceled.new("statement timeout")

    get :index

    expect([ response.status, response.media_type, response.parsed_body.slice("type", "status") ])
      .to eq([ 503, "application/problem+json", { "type" => "try-again", "status" => 503 } ])
  end

  # Every domain error, built as its raisers build it, and the problem+json it answers with today.
  # A domain error missing here fails the walk below, so none ships without its problem.
  def self.domain_errors # rubocop:disable Metrics/AbcSize, Metrics/MethodLength -- a table, one row per error
    filter = [ "Pick a filter the list offers", { "period" => [ "isn’t one the list offers" ] } ]
    {
      "User::CurrencyChanged" => -> { [ User::CurrencyChanged.new("EUR"), 409, "currency-changed", "The ledger currency changed", nil, { "currency" => "EUR" } ] },
      "User::LedgerChanged" => -> { [ User::LedgerChanged.new, 409, "ledger-changed", "The ledger changed. Reload before saving." ] },
      "Restore::NotEmpty" => -> { [ Restore::NotEmpty.new, 409, "ledger-not-empty", "Restore requires an empty ledger" ] },
      "Backup::Invalid" => -> { [ Backup::Invalid.new("file", "Invalid"), 422, "invalid-backup", "Check the backup file", { "file" => [ "Invalid" ] } ] },
      "Backup::Reader::Malformed" => lambda {
        [ Backup::Reader::Malformed.new("file", "Invalid"), 400, "malformed-backup", "Send a gzip-compressed JSON backup", { "file" => [ "Invalid" ] } ]
      },
      "Backup::Reader::TooLarge" => lambda {
        [ Backup::Reader::TooLarge.new("file", "Limit"), 413, "backup-too-large", "The backup is too large", { "file" => [ "Limit" ] } ]
      },
      "TransactionFilter::Unknown" => -> { [ TransactionFilter::Unknown.new(:period), 400, "about:blank", *filter ] },
      "TagTotals::Unknown" => -> { [ TagTotals::Unknown.new(:period), 400, "about:blank", *filter ] },
      "BudgetList::Unknown" => -> { [ BudgetList::Unknown.new(:period), 400, "about:blank", *filter ] },
      "Insight::Unknown" => lambda {
        [ Insight::Unknown.new(:range), 400, "about:blank", "Pick a plan the page offers", { "range" => [ "isn’t one the page offers" ] } ]
      },
      "ImportFile::Invalid" => lambda {
        title = "Send a PNG, JPEG, WebP, PDF, XLSX or CSV up to 3 MB."
        [ ImportFile::Invalid.new, 422, "invalid-import-file", title, { "file" => [ title ] } ]
      },
      "ImportQuota::Limited" => -> { [ ImportQuota::Limited.new, 429, "import-limit", "Only one import at a time and 20 per day." ] },
      "HoldingExtraction::Unavailable" => -> { [ HoldingExtraction::Unavailable.new, 503, "import-unavailable", "Investment import is not configured." ] },
      "HoldingExtraction::Unreadable" => lambda {
        [ HoldingExtraction::Unreadable.new, 422, "import-unreadable", "Couldn’t read this statement. Try a smaller, clearer file." ]
      },
      "HoldingExtraction::Failed" => -> { [ HoldingExtraction::Failed.new, 502, "import-failed", "The import provider couldn’t process the request." ] },
      "HoldingExtraction::TimedOut" => -> { [ HoldingExtraction::TimedOut.new, 504, "import-timeout", "The import timed out." ] },
      "InvestmentAccount::CurrencyChanged" => lambda {
        [ InvestmentAccount::CurrencyChanged.new("EUR"), 409, "currency-changed", "The investment account currency changed", nil, { "currency" => "EUR" } ]
      },
      "HoldingChanges::Malformed" => lambda {
        [ HoldingChanges::Malformed.new("changes.0.id"), 400, "about:blank", "Check the holding fields",
          { "changes.0.id" => [ "is missing or has the wrong type" ] } ]
      },
      "HoldingChanges::Invalid" => lambda {
        [ HoldingChanges::Invalid.new(1, name: [ "is invalid" ]), 422, "about:blank", "Check the highlighted fields",
          { "changes.1.name" => [ "is invalid" ] } ]
      },
      "HoldingChanges::Stale" => lambda {
        [ HoldingChanges::Stale.new("changes.0.value"), 409, "holding-changed", "A holding changed. Reload the values and try again.",
          { "changes.0.value" => [ "has changed" ] } ]
      },
      "Tag::NotFound" => -> { [ Tag::NotFound.new, 404, "tag-not-found", "A tag was deleted elsewhere" ] },
      "TagGroup::NotFound" => -> { [ TagGroup::NotFound.new, 404, "tag-group-not-found", "A tag group was deleted elsewhere" ] },
      "SubscriptionPayment::AlreadyPaid" => lambda {
        [ SubscriptionPayment::AlreadyPaid.new, 422, "charge-already-paid", "This charge is already marked paid" ]
      },
      "Session::InvalidCredentials" => -> { [ Session::InvalidCredentials.new, 401, "about:blank", "That email and password don’t match" ] },
      "Subscription::Changed" => -> { [ Subscription::Changed.new, 409, "subscription-changed", "This subscription changed meanwhile" ] },
      "Invite::NotPending" => -> { [ Invite::NotPending.new("This invite has expired"), 422, "about:blank", "This invite has expired" ] },
      "TagName::Taken" => lambda {
        tag = create(:tag, name: "Food")
        [ TagName::Taken.new(tag), 422, "tag-name-taken", "You already have a tag with this name", { "name" => [ tag.taken_message ] },
          { "existing_id" => tag.id } ]
      }
    }
  end

  domain_errors.each do |name, sample|
    it "answers #{name} with its own problem" do
      error, status, type, title, errors, extensions = instance_exec(&sample)
      controller.error = error

      get :index

      expect([ response.status, response.media_type, response.parsed_body ]).to eq(
        [ status, "application/problem+json", { "type" => type, "title" => title, "status" => status, "errors" => errors, **extensions.to_h }.compact ]
      )
    end
  end

  it "has a sample for every domain error, and every error the app defines is one" do
    Rails.application.eager_load!
    app = Rails.root.join("app").to_s
    defined_in_app = StandardError.descendants.select { it.name && Object.const_source_location(it.name)&.first&.start_with?(app) }

    expect([ ApplicationError.descendants.map(&:name).sort, defined_in_app.reject { it <= ApplicationError } ])
      .to eq([ self.class.domain_errors.keys.sort, [] ])
  end

  it "names a taken tag group's name with the group's own type" do
    group = create(:tag_group, name: "Home")
    controller.error = TagName::Taken.new(group)

    get :index

    expect(response.parsed_body).to eq(
      "type" => "tag-group-name-taken", "title" => "You already have a tag group with this name", "status" => 422,
      "errors" => { "name" => [ group.taken_message ] }, "existing_id" => group.id
    )
  end
end
