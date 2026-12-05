# GLOSSARY: Insight. The plan of one question, as a value: what to sum, which transactions, split how, over which months, in which buckets.
Insight = Data.define(:metric, :tag_ids, :untagged, :split, :group_id, :split_tag_ids, :range, :interval)

# A class body, not the define block, so the constants are Insight's rather than top-level.
class Insight
  # A plan the page doesn't offer; the API answers it with a 400.
  class Unknown < ArgumentError; end

  METRICS = %w[ spend income net ].freeze
  RANGES = %w[ this_month last_3_months last_6_months last_12_months year_to_date all_time ].freeze
  INTERVALS = %w[ total day week month quarter year ].freeze
  # Nothing, a row per tag of one tag group, or a row per tag picked.
  SPLITS = %w[ none group tags ].freeze
  # As many as there are tag colours, so picked series can always differ.
  MAX_SPLIT_TAGS = Tag::COLOURS.size
  DEFAULTS = { metric: "spend", tag_ids: [], untagged: false, split: "none", group_id: nil, split_tag_ids: [], range: "last_3_months", interval: "total" }.freeze
  # What each field may hold.
  VALID = {
    metric: ->(value) { METRICS.include?(value) },
    tag_ids: ->(value) { ids?(value, Transaction::MAX_TAGS) },
    untagged: ->(value) { [ true, false ].include?(value) },
    split: ->(value) { SPLITS.include?(value) },
    group_id: ->(value) { value.nil? || (value.is_a?(Integer) && value.positive?) },
    split_tag_ids: ->(value) { ids?(value, MAX_SPLIT_TAGS) },
    range: ->(value) { RANGES.include?(value) },
    interval: ->(value) { INTERVALS.include?(value) }
  }.freeze
  private_constant :VALID
  # The calendar months each "last N" range covers, this one included.
  LAST_MONTHS = { "this_month" => 1, "last_3_months" => 3, "last_6_months" => 6, "last_12_months" => 12 }.freeze
  # How far one bucket of each interval reaches; weeks are ISO, quarters and years calendar ones.
  STEPS = { "day" => { days: 1 }, "week" => { weeks: 1 }, "month" => { months: 1 }, "quarter" => { months: 3 }, "year" => { years: 1 } }.freeze
  private_constant :LAST_MONTHS, :STEPS

  # Query values as sent (strings, the ids arrays of them), turned into the plan's own values; a missing one takes its default.
  def self.parse(params)
    sent = %i[ metric split range interval ].index_with { params[it] }
    READERS.each { |name, read| sent[name] = read.call(params[name]) unless params[name].nil? }
    new(**sent.compact)
  end

  # As TransactionFilter reads them: 1 to `most` ids as sent, repeats included, so the input stays bounded.
  def self.ids_from(values, name, most)
    raise Unknown, name unless values.is_a?(Array) && values.size.between?(1, most)
    raise Unknown, name unless values.all? { it.is_a?(String) && it.match?(TransactionFilter::ID) }

    values.map(&:to_i)
  end

  def self.ids?(value, most) = value.is_a?(Array) && value.size <= most && value.all? { it.is_a?(Integer) && it.positive? }

  def self.id_from(value)
    raise Unknown, :group_id unless value.is_a?(String) && value.match?(TransactionFilter::ID)

    value.to_i
  end

  # Only "true" is sent; leaving it out is false.
  def self.untagged_from(value) = value == "true" || raise(Unknown, :untagged)
  private_class_method :ids_from, :id_from, :untagged_from, :ids?

  # How each value that isn't a plain string is read from a query.
  READERS = {
    tag_ids: ->(values) { ids_from(values, :tag_ids, Transaction::MAX_TAGS) },
    group_id: ->(value) { id_from(value) },
    split_tag_ids: ->(values) { ids_from(values, :split_tag_ids, MAX_SPLIT_TAGS) },
    untagged: ->(value) { untagged_from(value) }
  }.freeze
  private_constant :READERS

  # Every way in (a query, a JSON body, a stored jsonb read back) passes here, so no plan the page doesn't offer exists;
  # a key it doesn't know is refused too, so a stored plan of another shape can't pass silently.
  def initialize(**fields)
    plan = DEFAULTS.merge(fields)
    plan.each { |name, value| raise Unknown, name unless VALID[name]&.call(value) }
    refuse_mismatched(plan)

    super(**plan, tag_ids: plan[:tag_ids].uniq, split_tag_ids: plan[:split_tag_ids].uniq)
  end

  # Month-aligned and ending with this month in the user's time zone; all time starts at the first transaction's month, or this one.
  # The block gives the first transaction's date, asked only for all time.
  def dates(&first_date)
    this_month = Month.current
    case range
    in "year_to_date" then this_month.first_day.beginning_of_year..this_month.dates.end
    in "all_time" then Month.from(first_date.call || Date.current).first_day..this_month.dates.end
    else TagTotals.last_months(LAST_MONTHS.fetch(range))
    end
  end

  # Every bucket the range touches, in order: keyed by its start as date_trunc gives it, its from and to clipped to the range.
  def periods(dates)
    return [ { key: "total", from: dates.begin, to: dates.end } ] if interval == "total"

    starts = [ bucket_start(dates.begin) ]
    starts << next_start(starts.last) while next_start(starts.last) <= dates.end
    starts.map { |start| { key: start, **clipped(start..next_start(start).prev_day, dates) } }
  end

  private
    # Each value is offered, but not together: tags with untagged could only match nothing, untagged split by tags
    # could only fill the rest row, a group or picked tags belong to their own split alone, and all time per day or per week could run
    # to thousands of buckets.
    def refuse_mismatched(plan)
      raise Unknown, :untagged if plan[:untagged] && (plan[:tag_ids].any? || plan[:split] != "none")
      refuse_stray_split_fields(plan)
      raise Unknown, :interval if plan[:range] == "all_time" && %w[ day week ].include?(plan[:interval])
    end

    # Each split needs its own field, and has no other's.
    def refuse_stray_split_fields(plan)
      raise Unknown, :group_id if plan[:group_id].nil? == (plan[:split] == "group")
      raise Unknown, :split_tag_ids if plan[:split_tag_ids].empty? == (plan[:split] == "tags")
    end

    # Date#beginning_of_day would be a time, so a day starts at itself.
    def bucket_start(date)
      case interval
      in "day" then date
      in "week" then date.beginning_of_week(:monday)
      else date.public_send(:"beginning_of_#{interval}")
      end
    end

    def next_start(start) = start.advance(STEPS.fetch(interval))

    def clipped(bucket, dates) = { from: [ bucket.begin, dates.begin ].max, to: [ bucket.end, dates.end ].min }
end
