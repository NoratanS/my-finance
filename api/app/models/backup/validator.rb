# In dependency order, so a foreign key can only name a row already checked in this file.
class Backup::Validator
  include Backup::Fields
  include Backup::Investments

  def initialize(file)
    @file = file
    @ids = {}
    @unique = Hash.new { |hash, key| hash[key] = Set.new }
  end

  def validate!
    header
    # Today where it starts first: an account that moved west holds rows dated its old zone's today.
    @today = Time.current.in_time_zone("Pacific/Kiritimati").to_date
    Backup::COLLECTIONS.each { |collection| check_rows(collection) }
    @path = "saved_insights"
    invalid(nil, "Too many pins") if @file["saved_insights"].count { it["pinned_at"] } > SavedInsight::MAX_PINNED
  end

  private
    def header
      keys!(@file, %w[ format version exported_at amounts account ] + Backup::COLLECTIONS)
      timestamp(@file["exported_at"], "exported_at")
      invalid("amounts", "Expected integer minor units") unless @file["amounts"] == Backup::AMOUNTS
      settings(@file["account"])
      invalid("saved_insights", "Too many insights") if @file["saved_insights"].size > SavedInsight::MAX_PER_USER
    end

    def settings(account)
      # Files from before the leading colour have none; restoring one keeps the user's.
      keys!(account, %w[ email currency time_zone ], %w[ accent ])
      text(account["email"], "email")
      choice(account, "currency", User::CURRENCIES)
      choice(account, "time_zone", User::TIME_ZONES)
      invalid("accent", "Expected a colour like #7fb0ff") if account.key?("accent") && !User::ACCENT.match?(text(account["accent"], "accent"))
    end

    def check_rows(collection)
      ids = @ids[collection] = Set.new
      keys = Backup.fields(collection)
      check = method(collection.singularize)
      @file[collection].each_with_index do |row, index|
        @path = "#{collection}[#{index}]"
        register_id(row, ids)
        keys!(row, keys)
        check.call(row)
      end
    end

    def tag_group(row) = tag_name(row, TagGroup)

    def tag(row)
      tag_name(row, Tag)
      choice(row, "colour", Tag::COLOURS) unless row["colour"].nil?
      reference("tag_groups", row["tag_group_id"], "tag_group_id") unless row["tag_group_id"].nil?
    end

    def tag_name(row, model)
      raw = text(row["name"], "name", 120)
      row["name"] = name(model.normalize_value_for(:name, raw), 40)
      row["normalized_name"] = row["name"].downcase
      invalid("name", "Duplicate name") unless @unique[model].add?(row["normalized_name"])
    end

    def budget(row)
      reference("tags", row["tag_id"], "tag_id")
      money(row, "amount")
      invalid("ends_on", "Cannot precede start") if date(row, "starts_on") > date(row, "ends_on")
      invalid("tag_id", "Duplicate budget") unless @unique[Budget].add?(row.values_at("tag_id", "starts_on", "ends_on"))
    end

    def subscription(row)
      row["name"] = name(row["name"])
      row["notes"] = text(row["notes"], "notes", 200).strip
      money(row, "price")
      schedule(row)
      links(row)
    end

    def schedule(row)
      choice(row, "cadence", Subscription.cadences.keys)
      choice(row, "status", Subscription.statuses.keys)
      choice(row, "cancelled_from", row["status"] == "cancelled" ? [ nil, "active", "paused" ] : [ nil ])
      invalid("charge_day") unless row["charge_day"].is_a?(Integer) && row["charge_day"].between?(1, 31)
      date(row, "next_charge_on", @today + 2.years)
    end

    def transaction(row)
      money(row, "amount")
      choice(row, "kind", Transaction.kinds.keys)
      date(row, "date", @today)
      row["description"] = text(row["description"], "description", 200).strip
      reference("subscriptions", row["subscription_id"], "subscription_id") unless row["subscription_id"].nil?
      links(row)
    end

    def links(row)
      links = row["tag_links"]
      invalid("tag_links", "Expected up to five tags") unless links.is_a?(Array) && links.size <= Taggable::MAX_TAGS
      seen = Set.new
      links.each do |link|
        keys!(link, %w[ tag_id created_at ])
        invalid("tag_links", "Duplicate tag") unless seen.add?(link["tag_id"])
        reference("tags", link["tag_id"], "tag_links.tag_id")
        link["created_at"] = timestamp(link["created_at"], "tag_links.created_at")
      end
    end

    def saved_insight(row)
      row["name"] = name(row["name"])
      invalid("name", "Duplicate name") unless @unique[SavedInsight].add?(row["name"].downcase)
      Backup::Plan.new(@ids, @path).validate!(row)
    end
end
