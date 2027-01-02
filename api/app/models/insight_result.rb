# The answer to one Insight over one user's ledger: its total and count, each matching transaction once, summed by the database.
# Each reader is one query, run when first read, so a later slice changes the one it extends. Budget (grilling 38): the plan's
# tags and split tags checked in one, then total, split sums and overlap, plus the first date for all time or a forecast;
# the forecast adds one.
class InsightResult
  # Per metric, what a matching transaction adds: spend and income sum their own kind only, net is income minus expenses.
  # Raw SQL: ActiveRecord's sum can't sign by kind. Fixed strings, nothing sent.
  AMOUNTS = {
    "spend" => "transactions.amount",
    "income" => "transactions.amount",
    "net" => "CASE transactions.kind WHEN 'income' THEN transactions.amount ELSE -transactions.amount END"
  }.freeze
  KINDS = { "spend" => "expense", "income" => "income", "net" => nil }.freeze
  # Each period's start, as Insight#periods keys it: on the plain date, without a zone, so the session's zone can't move a day.
  # Raw SQL: ActiveRecord has no date_trunc. Fixed strings, nothing sent.
  BUCKETS = %w[ day week month quarter year ].index_with { "date_trunc('#{it}', transactions.date::timestamp)::date" }.freeze
  # The split's row key: a tag of the split, or NULL for the rest.
  SPLIT_TAG = Arel.sql("transaction_tags.tag_id")
  private_constant :AMOUNTS, :KINDS, :BUCKETS, :SPLIT_TAG

  # Another user's or a gone tag or group is a 404 (Tag::NotFound, TagGroup::NotFound) rather than an answer of nothing.
  def initialize(user, insight)
    @user = user
    @insight = insight
    @split_tags = InsightSplitTags.new(user, insight).load
  end

  def plan = @insight.to_h

  def from = dates.begin

  def to = dates.end

  def transaction_count = totals.first

  def total = totals.last

  # Every period of the range in order, zero-filled; as one total, a single period over the whole range. Then, forecasting
  # from any history, the three months after this one.
  def periods = buckets.map { it.merge(forecast: false) } + forecast_periods

  # Unsplit: one series holding everything that matched. Split: a series per split tag (a picked one always, another only when anything in range carries it,
  # or it has a forecast), by total, largest first, then A–Z, and last the rest, carrying none of them; a transaction counts in full
  # in every series whose tag it carries.
  def series
    return [ { kind: "all", tag: nil, total:, amounts: buckets.map { sums.fetch(it[:key], 0) } + ahead(nil) } ] if @insight.split == "none"

    tag_series + rest_series
  end

  # The matching transactions carrying two or more of the split's tags, so the rows add up to more than the total.
  def overlap_count
    return 0 if @insight.split == "none"

    matching.where(id: TransactionTag.where(tag_id: split_tag_ids).group(:transaction_id).having("COUNT(*) >= 2").select(:transaction_id)).count
  end

  # Nil: no forecast was asked.
  def forecast_months = (@insight.forecast_months(first_date) if @insight.forecast)

  private
    def dates
      @dates ||= @insight.dates { first_date }
    end

    def buckets
      @buckets ||= @insight.periods(dates)
    end

    # Asked once, for all time and for the forecast alike.
    def first_date = defined?(@first_date) ? @first_date : (@first_date = @user.transactions.minimum(:date))

    def forecast_periods = forecast_months.to_i.positive? ? @insight.forecast_periods.map { it.merge(forecast: true) } : []

    # A series' forecast, the same for each of the three months; nothing without one.
    def ahead(tag_id) = forecast_periods.map { forecast_sums.fetch(tag_id, 0) }

    def forecast?(tag_id) = ahead(tag_id).any?(&:nonzero?)

    # Each series' forecast by its split tag (nil for all or the rest): its sum over the months averaged, divided by
    # how many there are, so a month with nothing in it counts as 0. One statement whatever the split.
    # The division happens here, not in SQL: Rational#round rounds half away from zero, as Postgres' ROUND does.
    def forecast_sums
      @forecast_sums ||= forecast_rows(Arel.sql("SUM(#{AMOUNTS.fetch(@insight.metric)})"), @insight.forecast_history(forecast_months))
                         .transform_values { |sum| sum.to_r./(forecast_months).round }
    end

    def forecast_rows(average, history)
      return { nil => matching(history).pick(average) }.compact if @insight.split == "none"

      split_rows(history).group(SPLIT_TAG).pluck(SPLIT_TAG, average).to_h
    end

    # Indexed A–Z first, so equal totals keep that order.
    def tag_series
      @split_tags.each_with_index.select { |tag, _| kept?(tag[:id]) }
        .sort_by { |tag, index| [ -split_sums.fetch([ tag[:id], nil ], 0), index ] }
        .map { |tag, _| split_series("tag", tag, tag[:id]) }
    end

    # A tag not picked by hand with nothing in range and no forecast is left out; a picked one stays, at 0, as it was asked for (grilling 13).
    def kept?(tag_id) = @insight.split == "tags" || split_sums.key?([ tag_id, nil ]) || forecast?(tag_id)

    # The rest row shows unless it is 0 (grilling 13) in every period, with no forecast (grilling 32). Net that cancels out
    # there still shows when it is the only row, so the answer is never blank.
    def rest_series = rest? ? [ split_series("rest", nil, nil) ] : []

    def rest? = rest_amounts.any?(&:nonzero?) || forecast?(nil) || (rest_amounts.any? && tag_series.empty?)

    # Its total and each period that has any.
    def rest_amounts = split_sums.filter_map { |(tag_id, _), amount| amount if tag_id.nil? }

    def split_series(kind, tag, tag_id)
      { kind:, tag:, total: split_sums.fetch([ tag_id, nil ], 0), amounts: buckets.map { split_sums.fetch([ tag_id, it[:key] ], 0) } + ahead(tag_id) }
    end

    # One statement for every split row: by [tag id, period start], and by [tag id, nil] the row's total (the rollup's);
    # the rest is the nil tag id. A tag or the rest with nothing in range has no key at all. As one total, the total is the one period.
    def split_sums
      @split_sums ||=
        if @insight.interval == "total"
          split_rows.group(SPLIT_TAG).pluck(SPLIT_TAG, sum).flat_map { |id, amount| [ [ [ id, nil ], amount ], [ [ id, "total" ], amount ] ] }.to_h
        else
          split_sums_by_period(Arel.sql(BUCKETS.fetch(@insight.interval)))
        end
    end

    def split_sums_by_period(bucket)
      split_rows.group(Arel.sql("#{SPLIT_TAG}, ROLLUP(#{bucket})")).pluck(SPLIT_TAG, bucket, sum).to_h { |id, start, amount| [ [ id, start ], amount ] }
    end

    # Each matching transaction once per split tag it carries, or once with no tag when it carries none of them (the rest).
    # Raw SQL: ActiveRecord can't put a condition in a LEFT JOIN's ON. sanitize_sql_array quotes the ids into the string
    # (integers, read from the database); no ids becomes IN (NULL), which matches nothing.
    def split_rows(within = dates)
      matching(within).joins(ActiveRecord::Base.sanitize_sql_array([
        "LEFT JOIN transaction_tags ON transaction_tags.transaction_id = transactions.id AND transaction_tags.tag_id IN (:ids)", { ids: split_tag_ids }
      ]))
    end

    def split_tag_ids
      @split_tags.pluck(:id)
    end

    # Count and sum in one aggregate, each matching transaction once.
    def totals
      @totals ||= matching.pick(Arel.sql("COUNT(*)"), sum)
    end

    # The sum of each period that has any, by its start; as one total that is the total, so nothing more is asked.
    def sums
      @sums ||=
        if @insight.interval == "total"
          { "total" => total }
        else
          bucket = Arel.sql(BUCKETS.fetch(@insight.interval))
          matching.group(bucket).pluck(bucket, sum).to_h
        end
    end

    def sum = Arel.sql("COALESCE(SUM(#{AMOUNTS.fetch(@insight.metric)}), 0)::bigint")

    # The user's transactions in range (or `within` other dates), of the metric's kind, carrying every tag or none.
    def matching(within = dates)
      scope = @user.transactions.where(date: within)
      scope = scope.where(kind: KINDS.fetch(@insight.metric)) if KINDS.fetch(@insight.metric)
      return scope.untagged if @insight.untagged
      return scope.tagged_with_all(@insight.tag_ids) if @insight.tag_ids.any?

      scope
    end
end
