# Only v1 may lack history. Upgrade its exact shape, then apply all the v2 integrity checks.
class Backup::Legacy
  include Backup::Fields

  WARNINGS = [
    "Billing anchors were inferred from the next charge dates.",
    "Historical payments cannot undo a subscription advance.",
    "Missing timestamps and pin order were reconstructed from export time and IDs."
  ].freeze

  def initialize(file)
    @file = file
  end

  def upgrade!
    @time = timestamp(@file["exported_at"], "exported_at")
    each_row("transactions") { upgrade_transaction(it) }
    each_row("subscriptions") { upgrade_subscription(it) }
    each_row("saved_insights") { upgrade_insight(it) }
    order_pins
    WARNINGS
  end

  private
    def order_pins
      pins = @file["saved_insights"].select { it["pinned_at"] }
      pins.sort_by { it["id"] }.each_with_index { |row, i| row["pinned_at"] = (@time + Rational(i, 1_000_000)).iso8601(6) }
    end

    def each_row(collection)
      @file[collection].each_with_index do |row, index|
        @path = "#{collection}[#{index}]"
        yield row
      end
    end

    def upgrade_transaction(row)
      keys!(row, %w[ id date kind amount description subscription_id tag_ids ])
      row["charge_due_on"] = row["advanced_next_charge_to"] = nil
      upgrade_links(row)
    end

    def upgrade_subscription(row)
      keys!(row, %w[ id name price cadence next_charge_on status notes tag_ids ], %w[ cancelled_from ])
      row["cancelled_from"] = nil unless row.key?("cancelled_from")
      row["charge_day"] = date(row, "next_charge_on").day
      upgrade_links(row)
    end

    def upgrade_links(row)
      ids = row.delete("tag_ids")
      invalid("tag_ids") unless ids.is_a?(Array) && ids.size <= Taggable::MAX_TAGS
      row["tag_links"] = ids.map { |id| { "tag_id" => id, "created_at" => @file["exported_at"] } }
    end

    def upgrade_insight(row)
      keys!(row, %w[ id name query broken pinned ])
      invalid("id") unless row["id"].is_a?(Integer)
      choice(row, "pinned", [ true, false ])
      keys!(row["query"], Insight.members.map(&:to_s))
      row["query"]["v"] = 1
      row["pinned_at"] = row.delete("pinned") ? @file["exported_at"] : nil
      row["created_at"] = @file["exported_at"]
    end
end
