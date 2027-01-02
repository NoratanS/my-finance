require "rails_helper"

RSpec.describe "Backup validation", type: :request do
  {
    "a gzip bomb" => [ 413, -> { Zlib.gzip(" " * (32.megabytes + 1)) } ],
    "a truncated footer" => [ 400, -> { Zlib.gzip("{}").chop } ],
    "trailing bytes" => [ 400, -> { Zlib.gzip("{}") + "x" } ],
    "trailing whitespace" => [ 400, -> { Zlib.gzip("{}") + " " } ],
    "a second gzip member" => [ 400, -> { Zlib.gzip("{}") * 2 } ],
    "a 300-digit number after an escaped quote" => [ 400, -> { Zlib.gzip([ 'a"b', 10**299 ].to_json) } ],
    "over a million containers" => [ 400, -> { Zlib.gzip("[" + "{},[]," * 500_000 + "0]") } ],
    "non-JSON" => [ 400, -> { Zlib.gzip("no") } ],
    "duplicate keys" => [ 400, -> { Zlib.gzip('{"a":1,"a":2}') } ],
    "invalid UTF-8" => [ 400, -> { Zlib.gzip("\xff".b) } ],
    "excessive nesting" => [ 400, -> { Zlib.gzip("[" * 17 + "]" * 17) } ]
  }.each do |name, (status, body)|
    it "refuses #{name}" do
      user = signed_in_user

      upload(body.call)

      expect_refusal(user, status)
    end
  end

  {
    "an unknown version" => ->(b) { b["version"] = 3 },
    "a fractional version" => ->(b) { b["version"] = 2.0 },
    "an unknown key" => ->(b) { b["account"]["admin"] = true },
    "an injected owner" => ->(b) { b["tags"].first["user_id"] = 1 },
    "a duplicate id" => ->(b) { b["tags"] << b["tags"].first.merge("name" => "Other") },
    "an overlong name after NFC" => ->(b) { b["tags"].first["name"] = "\u0344" * 40 },
    "duplicate names after NFC" => ->(b) { b["tags"] << b["tags"].first.merge("name" => " Z\u0307 ", "id" => 8) },
    "a dangling reference" => ->(b) { b["tags"].first["tag_group_id"] = 123 },
    "a dangling subscription" => ->(b) { b["transactions"].first["subscription_id"] = 123 },
    "six tags" => ->(b) { b["transactions"].first["tag_links"] *= 6 },
    "a duplicate link" => ->(b) { b["subscriptions"].first["tag_links"] *= 2 },
    "money as text" => ->(b) { b["transactions"].first["amount"] = "500" },
    "money as a float" => ->(b) { b["transactions"].first["amount"] = 500.0 },
    "negative money" => ->(b) { b["transactions"].first["amount"] = -1 },
    "a NUL" => ->(b) { b["transactions"].first["description"] = "a\u0000" },
    "a future date" => ->(b) { b["transactions"].first["date"] = "2099-12-01" },
    "a malformed date" => ->(b) { b["transactions"].first["date"] = "2024-02-31" },
    "a missing anchor" => ->(b) { b["subscriptions"].first.delete("charge_day") },
    "inconsistent cancellation" => ->(b) { b["subscriptions"].first["cancelled_from"] = "paused" },
    "a duplicate budget" => ->(b) { b["budgets"] << b["budgets"].first.merge("id" => 8) },
    "a bad timestamp" => ->(b) { b["saved_insights"].first["created_at"] = "2026-02-31T12:00:00Z" },
    "an impossible UTC offset" => ->(b) { b["saved_insights"].first["created_at"] = "2026-02-01T12:00:00+35:60" },
    "a plan override" => ->(b) { b["saved_insights"].first["query"]["runnable"] = false },
    "an unresolved plan tag" => ->(b) { b["saved_insights"].first["query"]["tag_ids"] = [ 123 ] },
    "an unknown query version" => ->(b) { b["saved_insights"].first["query"]["v"] = 3 },
    "a missing split" => ->(b) { b["saved_insights"].first["query"]["split"] = "group" },
    "spurious breakage" => ->(b) { b["saved_insights"].first["broken"] = { "split_tags" => [ "Lost" ] } },
    "51 insights" => ->(b) { b["saved_insights"] = insights(b, 51, false) },
    "five pins" => ->(b) { b["saved_insights"] = insights(b, 5, true) }
  }.each do |name, change|
    it "refuses #{name} with a field error" do
      user = signed_in_user
      file = sample
      instance_exec(file, &change)

      upload(Zlib.gzip(file.to_json))

      expect_refusal(user, 422)
    end
  end

  {
    "investment_accounts" => [
      { "user_id" => 1 }, { "name" => "\u2003Bank" }, { "name" => "x" * 61 }, { "kind" => "bank" }, { "currency" => "JPY" },
      { "contributions" => 0 }, { "self_employed" => false }, { "kind" => "ike" },
      { "kind" => "ike", "contributions" => -1, "contributions_year" => 2025 },
      { "kind" => "ike", "contributions" => 0, "contributions_year" => 10_000 },
      { "kind" => "ike", "contributions" => 0, "contributions_year" => Date.current.year + 2 },
      { "kind" => "ikze", "contributions" => 20, "contributions_year" => 2026, "self_employed" => "true" }
    ],
    "holdings" => [
      { "share" => 0 }, { "share" => 101 }, { "share" => 50.5 },
      { "name" => " " }, { "name" => "Fund\u2003" }, { "investment_account_id" => nil }, { "asset_class" => "equity" },
      { "isin" => "IE00B4L5Y980" }, { "symbol" => "x" * 33 }, { "value" => -1 }, { "value" => 1.0 },
      { "value" => 100_000_000_000 }, { "annual_rate_bps" => 10_001 }, { "annual_rate_bps" => "300" },
      { "paid_in_since" => "2020-01-01" }, { "paid_in_regularly" => 1 },
      { "paid_in" => 0, "paid_in_since" => "2020-01-01" }, { "valued_on" => "2026-02-30" }
    ]
  }.each do |collection, changes|
    changes.each do |attributes|
      it "refuses #{collection} with #{attributes}" do
        user = signed_in_user
        file = sample
        file[collection].first.merge!(attributes)

        upload(Zlib.gzip(file.to_json))

        expect_refusal(user, 422)
      end
    end
  end

  { "investment_accounts" => 51, "holdings" => 201 }.each do |collection, count|
    it "refuses #{count} #{collection} for one owner" do
      user = signed_in_user
      file = sample
      row = file[collection].first
      file[collection] = Array.new(count) { |i| row.merge("id" => row["id"] + i) }

      upload(Zlib.gzip(file.to_json))

      expect_refusal(user, 422)
    end
  end

  it "accepts the 50th account and counts holdings separately for each account" do
    user = signed_in_user
    file = sample
    account, holding = file["investment_accounts"].first, file["holdings"].first
    file["investment_accounts"] = Array.new(50) { |i| account.merge("id" => i + 1) }
    file["holdings"] = Array.new(201) { |i| holding.merge("id" => i + 1, "investment_account_id" => i < 200 ? 1 : 50) }

    upload(Zlib.gzip(file.to_json))

    expect([ response.status, user.investment_accounts.count, user.holdings.group(:investment_account_id).count.values.sort ]).to eq([ 201, 50, [ 1, 200 ] ])
  end

  it "keeps the user's leading colour when the file is from before there was one" do
    user = signed_in_user
    user.update!(accent: "#027363")
    file = sample
    file["account"].delete("accent")

    upload(Zlib.gzip(file.to_json))

    expect([ response.status, user.reload.accent ]).to eq([ 201, "#027363" ])
  end

  [ "#027363;", "#ABCDEF", nil, 7 ].each do |accent|
    it "refuses #{accent.inspect} as a leading colour" do
      user = signed_in_user
      file = sample
      file["account"]["accent"] = accent

      upload(Zlib.gzip(file.to_json))

      expect_refusal(user, 422)
    end
  end

  it "restores version 2 holdings from before plans" do
    user = signed_in_user
    file = sample.except("investment_plans")
    file["holdings"].first.except!("investment_plan_id", "share")

    upload(Zlib.gzip(file.to_json))

    expect([ response.status, user.holdings.sole.share ]).to eq([ 201, nil ])
  end

  [ [ 11, 0 ], [ 1, 101 ], [ 1, nil ], [ 1, 0.5 ], [ 1, 60 ] ].each do |count, share|
    it "rejects #{count} plans with two shares of #{share.inspect}" do
      user = signed_in_user
      file = sample
      account = file["investment_accounts"].first
      file["investment_plans"] = Array.new(count) { |i| { "id" => i + 1, "name" => "Fund", "investment_account_id" => account["id"] } }
      file["holdings"] = [ 1, 2 ].map { |id| file["holdings"].first.merge("id" => id, "investment_plan_id" => 1, "share" => share) }
      upload(Zlib.gzip(file.to_json))
      expect_refusal(user, 422)
    end
  end

  it "rejects a holding linked to a different account's plan" do
    user = signed_in_user
    file = sample
    other = file["investment_accounts"].first["id"] + 1
    file["investment_accounts"] << file["investment_accounts"].first.merge("id" => other)
    file["investment_plans"] = [ { "id" => 1, "name" => "Fund", "investment_account_id" => other } ]
    file["holdings"].first.merge!("investment_plan_id" => 1, "share" => 100)
    upload(Zlib.gzip(file.to_json))
    expect_refusal(user, 422)
  end

  it "restores a holding the first version 2 files called funds as a mixed fund" do
    user = signed_in_user
    file = sample
    file["holdings"].first["asset_class"] = "funds"

    upload(Zlib.gzip(file.to_json))

    expect([ response.status, user.holdings.sole.asset_class ]).to eq([ 201, "mixed" ])
  end

  it "never attaches a holding to an existing account outside the file" do
    user = signed_in_user
    file = sample
    file["holdings"].first["investment_account_id"] = create(:investment_account).id

    upload(Zlib.gzip(file.to_json))

    expect_refusal(user, 422)
  end

  it "names the missing collection in a pre-investment version 2 file" do
    signed_in_user
    file = sample.except("investment_accounts", "holdings")

    upload(Zlib.gzip(file.to_json))

    expect([ response.status, response.parsed_body["errors"] ]).to eq([ 422, { "investment_accounts" => [ "Expected a list" ] } ])
  end

  it "does not accept investment data in a version 1 file" do
    user = signed_in_user
    file = JSON.parse(file_fixture("backup_v1.json").read).merge(sample.slice("investment_accounts", "holdings"))

    upload(Zlib.gzip(file.to_json))

    expect_refusal(user, 422)
  end

  %w[ valued_on paid_in_since ].each do |field|
    it "refuses #{field} when that day hasn't started anywhere yet" do
      travel_to Time.utc(2026, 3, 10, 23, 30)
      user = signed_in_user
      file = sample
      file["holdings"].first.merge!("paid_in" => 1, "paid_in_since" => "2026-03-10", field => "2026-03-12")

      upload(Zlib.gzip(file.to_json))

      expect_refusal(user, 422)
    end
  end

  it "allows both holding dates through today in the file even when ahead of the recipient" do
    travel_to Time.utc(2026, 3, 10, 23, 30)
    signed_in_user.update!(time_zone: "America/New_York")
    file = sample
    file["account"]["time_zone"] = "Europe/Warsaw"
    file["holdings"].first.merge!("valued_on" => "2026-03-11", "paid_in" => 1, "paid_in_since" => "2026-03-11")

    upload(Zlib.gzip(file.to_json))

    expect([ response.status, response.parsed_body["counts"] ]).to match([ 201, include("investment_accounts" => 1, "holdings" => 1) ])
  end

  it "keeps what was paid in without a start date" do
    user = signed_in_user
    file = sample
    file["holdings"].first.merge!("paid_in" => 1, "paid_in_since" => nil)

    upload(Zlib.gzip(file.to_json))

    expect([ response.status, user.holdings.pick(:paid_in, :paid_in_since) ]).to eq([ 201, [ 1, nil ] ])
  end

  it "ignores long runs inside strings, including after escaped quotes and backslashes" do
    signed_in_user
    file = sample
    file["account"]["email"] = 'a\"' + "9" * 300 + "@example.com"

    upload(Zlib.gzip(file.to_json))

    expect(response).to have_http_status(:created)
  end

  it "leaves long quoted digits in notes to field validation" do
    signed_in_user
    file = sample
    file["subscriptions"].first["notes"] = "1" * 300

    upload(Zlib.gzip(file.to_json))

    expect(response.parsed_body).to include("status" => 422, "errors" => { "subscriptions[0].notes" => [ "Maximum 200 characters" ] })
  end

  it "rejects over 50,000 transactions before validating individual rows" do
    user = signed_in_user

    upload(Zlib.gzip(sample.merge("transactions" => Array.new(50_001) { {} }).to_json))

    expect_refusal(user, 413)
  end

  it "rolls back earlier inserts and settings when PostgreSQL folds two insight names together" do
    user = signed_in_user
    file = sample
    file["saved_insights"] = insights(file, 2, false)
    file["saved_insights"].first["name"] = "İ"
    file["saved_insights"].last["name"] = "i"

    upload(Zlib.gzip(file.to_json))

    expect_refusal(user, 422)
  end

  it "never resolves tag ids against another ledger" do
    user = signed_in_user
    other = create(:tag)
    file = sample
    file["transactions"].first["tag_links"].first["tag_id"] = other.id

    upload(Zlib.gzip(file.to_json))

    expect_refusal(user, 422)
  end

  def signed_in_user
    create(:user).tap { sign_in_as it, password: "correct horse battery" }
  end

  def sample
    user = create(:user, currency: "USD", time_zone: "America/New_York")
    tag = create(:tag, user:, name: "ż")
    create(:subscription, user:, tags: [ tag ])
    create(:budget, user:, tag:)
    create(:transaction, user:, date: Date.new(2020, 1, 1), tags: [ tag ])
    create(:saved_insight, user:)
    create(:holding, investment_account: create(:investment_account, user:), valued_on: Date.new(2020, 1, 1))
    Backup.new(user).to_h.as_json
  end

  def insights(file, count, pinned)
    Array.new(count) { |i| file["saved_insights"].first.merge("id" => i + 1, "name" => "Plan #{i}", "pinned_at" => pinned ? file["exported_at"] : nil) }
  end

  def upload(bytes)
    post "/api/restore", params: bytes, headers: { "Content-Type" => "application/gzip" }
  end

  def ledger_empty?(user)
    %i[ transactions subscriptions tags tag_groups saved_insights budgets investment_accounts investment_plans holdings ].none? { user.public_send(it).exists? }
  end

  def expect_refusal(user, status)
    settings = user.reload.attributes.values_at("currency", "time_zone")
    expect([ response.status, response.media_type, response.parsed_body, *settings, ledger_empty?(user) ])
      .to match([ status, "application/problem+json", include("status" => status, "title" => be_present, "errors" => be_present), "PLN", "Europe/Warsaw", true ])
  end
end
