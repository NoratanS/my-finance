require "rails_helper"

RSpec.describe "Backup validation", type: :request do
  {
    "a gzip bomb" => [ 413, -> { Zlib.gzip(" " * (32.megabytes + 1)) } ],
    "a truncated footer" => [ 400, -> { Zlib.gzip("{}").chop } ],
    "trailing bytes" => [ 400, -> { Zlib.gzip("{}") + "x" } ],
    "trailing whitespace" => [ 400, -> { Zlib.gzip("{}") + " " } ],
    "a second gzip member" => [ 400, -> { Zlib.gzip("{}") * 2 } ],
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
    "half a payment history" => ->(b) { b["transactions"].first["charge_due_on"] = "2020-01-01" },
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
    Backup.new(user).to_h.as_json
  end

  def insights(file, count, pinned)
    Array.new(count) { |i| file["saved_insights"].first.merge("id" => i + 1, "name" => "Plan #{i}", "pinned_at" => pinned ? file["exported_at"] : nil) }
  end

  def upload(bytes)
    post "/api/restore", params: bytes, headers: { "Content-Type" => "application/gzip" }
  end

  def ledger_empty?(user)
    %i[ transactions subscriptions tags tag_groups saved_insights budgets ].none? { user.public_send(it).exists? }
  end

  def expect_refusal(user, status)
    settings = user.reload.attributes.values_at("currency", "time_zone")
    expect([ response.status, response.media_type, response.parsed_body, *settings, ledger_empty?(user) ])
      .to match([ status, "application/problem+json", include("status" => status, "title" => be_present, "errors" => be_present), "PLN", "Europe/Warsaw", true ])
  end
end
