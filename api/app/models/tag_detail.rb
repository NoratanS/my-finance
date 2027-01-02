# One tag as its details panel shows it (GLOSSARY: Tag): its last 6 months, the tags it is often with over a tag period,
# its newest transactions, its budgets, and how many subscriptions carry it.
class TagDetail
  CHART_MONTHS = 6
  RECENT_COUNT = 3

  # One of the user's tags, with what its confirmations count, in one statement (X-17); another user's is a 404.
  # The counts are scalar subqueries keyed by the id as find casts it, so a malformed id can't count another tag.
  def self.find(user, id, period:)
    id = Tag.type_for_attribute(:id).cast(id)
    new(user.tags.select(Tag.arel_table[Arel.star], *count_columns(user, id)).find(id), period:)
  end

  def self.count_columns(user, id)
    { transaction_count: TransactionTag.where(tag_id: id), subscription_count: SubscriptionTag.where(tag_id: id),
      saved_insight_count: user.saved_insights.counting_tag(id) }
      .map { |name, rows| Arel::Nodes::Grouping.new(rows.select(Arel.star.count).arel).as(name.to_s) }
  end
  private_class_method :count_columns

  # A period the Tags page doesn't offer raises TagTotals::Unknown; no period is this month.
  def initialize(tag, period:)
    @tag = tag
    @dates = TagTotals.dates(period)
  end

  # Oldest first, "2026-06" to this month, whatever the tag period; a month with nothing comes back at zero.
  def months
    totals = monthly_totals
    (0...CHART_MONTHS).map { (Month.from(chart_dates.begin) >> it).to_s }.map do |month|
      { month:, expense: totals[month]&.expense || 0, income: totals[month]&.income || 0 }
    end
  end

  # Tags sharing a transaction with this one over the period, with how many: most first, then A–Z the Polish way.
  # Arel.sql: the order hash can't take an aggregate or a collation, and both are fixed strings, nothing sent.
  def often_with
    shared = @tag.transactions.where(date: @dates).select(:id)
    Tag.joins(:transaction_tags).where(transaction_tags: { transaction_id: shared }).where.not(id: @tag.id)
      .group(:id).select("tags.*", "COUNT(*) AS transaction_count")
      .order(Arel.sql("COUNT(*) DESC"), Arel.sql('tags.normalized_name COLLATE "pl-x-icu"'), :id)
  end

  # Each with its full set of tags, so a row can name the others.
  def recent
    @tag.transactions.newest_first.limit(RECENT_COUNT).includes(:tags, :subscription)
  end

  # Every timing, oldest start first: what a delete removes and a merge moves.
  def budgets
    @tag.budgets.order(:starts_on, :ends_on, :id)
  end

  # All time, whatever the period: what View all opens. Read with the tag (find).
  def transaction_count = @tag[:transaction_count]

  # Any status: a paused or cancelled subscription loses or moves the tag too.
  def subscription_count = @tag[:subscription_count]

  # Saved plans filtering or splitting by it: what a delete breaks and a merge moves.
  def saved_insight_count = @tag[:saved_insight_count]

  private
    def chart_dates
      TagTotals.last_months(CHART_MONTHS)
    end

    # By "YYYY-MM", only months with a transaction. Raw SQL: ActiveRecord has no date formatting; a fixed string, nothing sent.
    def monthly_totals
      @tag.transactions.where(date: chart_dates).group(:month)
        .select("to_char(transactions.date, 'YYYY-MM') AS month", *TagTotals.totals_columns(chart_dates)).index_by(&:month)
    end
end
