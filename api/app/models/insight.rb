# GLOSSARY: Insight. The plan of one question, as a value: what to sum, which transactions, over which months, in which buckets.
Insight = Data.define(:metric, :tag_ids, :untagged, :range, :interval)

# A class body, not the define block, so the constants are Insight's rather than top-level.
class Insight
  # A plan the page doesn't offer; the API answers it with a 400.
  class Unknown < ArgumentError; end

  METRICS = %w[ spend income net ].freeze
  RANGES = %w[ this_month last_3_months last_6_months last_12_months year_to_date all_time ].freeze
  INTERVALS = %w[ total day week month quarter year ].freeze
  DEFAULTS = { metric: "spend", tag_ids: [], untagged: false, range: "last_3_months", interval: "total" }.freeze
  # What each field may hold.
  VALID = {
    metric: ->(value) { METRICS.include?(value) },
    tag_ids: ->(value) { value.is_a?(Array) && value.size <= Transaction::MAX_TAGS && value.all? { it.is_a?(Integer) && it.positive? } },
    untagged: ->(value) { [ true, false ].include?(value) },
    range: ->(value) { RANGES.include?(value) },
    interval: ->(value) { INTERVALS.include?(value) }
  }.freeze
  private_constant :VALID
  # The calendar months each "last N" range covers, this one included.
  LAST_MONTHS = { "this_month" => 1, "last_3_months" => 3, "last_6_months" => 6, "last_12_months" => 12 }.freeze
  # How far one bucket of each interval reaches; weeks are ISO, quarters and years calendar ones.
  STEPS = { "day" => { days: 1 }, "week" => { weeks: 1 }, "month" => { months: 1 }, "quarter" => { months: 3 }, "year" => { years: 1 } }.freeze
  private_constant :LAST_MONTHS, :STEPS

  # Query values as sent (strings, tag_ids an array of them), turned into the plan's own values; a missing one takes its default.
  def self.parse(params)
    sent = { metric: params[:metric], range: params[:range], interval: params[:interval] }
    sent[:tag_ids] = ids_from(params[:tag_ids]) unless params[:tag_ids].nil?
    sent[:untagged] = params[:untagged] == "true" || raise(Unknown, :untagged) unless params[:untagged].nil?
    new(**sent.compact)
  end

  # As TransactionFilter reads them: 1–5 ids as sent, repeats included, so the input stays bounded.
  def self.ids_from(values)
    raise Unknown, :tag_ids unless values.is_a?(Array) && values.size.between?(1, Transaction::MAX_TAGS)
    raise Unknown, :tag_ids unless values.all? { it.is_a?(String) && it.match?(TransactionFilter::ID) }

    values.map(&:to_i)
  end
  private_class_method :ids_from

  # Every way in (a query, a JSON body, a stored jsonb read back) passes here, so no plan the page doesn't offer exists;
  # a key it doesn't know is refused too, so a stored plan of another shape can't pass silently.
  def initialize(**fields)
    plan = DEFAULTS.merge(fields)
    plan.each { |name, value| raise Unknown, name unless VALID[name]&.call(value) }
    refuse_mismatched(plan)

    super(**plan, tag_ids: plan[:tag_ids].uniq)
  end

  # Month-aligned and ending with this month in the user's time zone; all time starts at the first transaction's month, or this one.
  def dates(first_date)
    case range
    in "year_to_date" then Month.current.first_day.beginning_of_year..Month.current.dates.end
    in "all_time" then Month.from(first_date || Date.current).first_day..Month.current.dates.end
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
    # Each value is offered, but not together: tags with untagged could only match nothing,
    # and all time per day or per week could run to thousands of buckets.
    def refuse_mismatched(plan)
      raise Unknown, :untagged if plan[:untagged] && plan[:tag_ids].any?
      raise Unknown, :interval if plan[:range] == "all_time" && %w[ day week ].include?(plan[:interval])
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
