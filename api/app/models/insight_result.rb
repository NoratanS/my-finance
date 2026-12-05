# The answer to one Insight over one user's ledger: its total and count, each matching transaction once, summed by the database.
# Each reader is one query, run when first read, so a later slice changes the one it extends. Budget (grilling 38): the plan's
# tags and split tags checked in one, then total, split sums and overlap, plus the first date for all time; the forecast adds one.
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

  # Another user's or a gone tag or group is a 404 (Transaction::TagNotFound, TagGroup::NotFound) rather than an answer of nothing.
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

  # Every period of the range in order, zero-filled; as one total, a single period over the whole range.
  def periods = buckets.map { it.merge(forecast: false) }

  # Unsplit: one series holding everything that matched. Split: a series per split tag (a group's only when anything in range carries it), by total, largest first,
  # then A–Z, and last the rest, carrying none of them; a transaction counts in full in every series whose tag it carries.
  def series
    return [ { kind: "all", tag: nil, total:, amounts: buckets.map { sums.fetch(it[:key], 0) } } ] if @insight.split == "none"

    # The rest row shows unless it is 0 (grilling 13), so Net that cancels out there hides it too.
    rest = split_sums.fetch([ nil, nil ], 0).zero? ? [] : [ split_series("rest", nil, nil) ]
    tag_series + rest
  end

  # The matching transactions carrying two or more of the split's tags, so the rows add up to more than the total.
  def overlap_count
    return 0 if @insight.split == "none"

    matching.where(id: TransactionTag.where(tag_id: split_tag_ids).group(:transaction_id).having("COUNT(*) >= 2").select(:transaction_id)).count
  end

  # Nil: no forecast was asked.
  def forecast_months = nil

  private
    def dates
      @dates ||= @insight.dates { @user.transactions.minimum(:date) }
    end

    def buckets
      @buckets ||= @insight.periods(dates)
    end

    # Indexed A–Z first, so equal totals keep that order.
    # A group tag with nothing in range is left out; a picked one stays, at 0, as it was asked for (grilling 13).
    def tag_series
      @split_tags.each_with_index.select { |tag, _| @insight.split == "tags" || split_sums.key?([ tag[:id], nil ]) }
        .sort_by { |tag, index| [ -split_sums.fetch([ tag[:id], nil ], 0), index ] }
        .map { |tag, _| split_series("tag", tag, tag[:id]) }
    end

    def split_series(kind, tag, tag_id)
      { kind:, tag:, total: split_sums.fetch([ tag_id, nil ], 0), amounts: buckets.map { split_sums.fetch([ tag_id, it[:key] ], 0) } }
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
    def split_rows
      matching.joins(ActiveRecord::Base.sanitize_sql_array([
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

    # The user's transactions in range, of the metric's kind, carrying every tag or none.
    def matching
      scope = @user.transactions.where(date: dates)
      scope = scope.where(kind: KINDS.fetch(@insight.metric)) if KINDS.fetch(@insight.metric)
      return scope.untagged if @insight.untagged
      return scope.tagged_with_all(@insight.tag_ids) if @insight.tag_ids.any?

      scope
    end
end
