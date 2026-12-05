# The answer to one Insight over one user's ledger: its total and count, each matching transaction once, summed by the database.
# Each reader is one query, run when first read, so a later slice changes the one it extends.
class InsightResult
  # Per metric, what a matching transaction adds: spend and income sum their own kind only, net is income minus expenses.
  # Raw SQL: ActiveRecord's sum can't sign by kind. Fixed strings, nothing sent.
  AMOUNTS = {
    "spend" => "transactions.amount",
    "income" => "transactions.amount",
    "net" => "CASE transactions.kind WHEN 'income' THEN transactions.amount ELSE -transactions.amount END"
  }.freeze
  KINDS = { "spend" => "expense", "income" => "income", "net" => nil }.freeze
  private_constant :AMOUNTS, :KINDS

  # Another user's or a gone tag is a 404 (Transaction::TagNotFound) rather than an answer of nothing.
  def initialize(user, insight)
    @user = user
    @insight = insight
    raise Transaction::TagNotFound if user.tags.where(id: insight.tag_ids).count < insight.tag_ids.size
  end

  def plan = @insight.to_h

  def from = dates.begin

  def to = dates.end

  def transaction_count = totals.first

  def total = totals.last

  # As one total: a single period over the whole range.
  def periods
    [ { key: "total", from:, to:, forecast: false } ]
  end

  # Unsplit: one series holding everything that matched.
  def series
    [ { kind: "all", tag: nil, total:, amounts: [ total ] } ]
  end

  # No split yet, so nothing can count in two rows.
  def overlap_count = 0

  # Nil: no forecast was asked.
  def forecast_months = nil

  private
    def dates
      @dates ||= @insight.dates(@user.transactions.minimum(:date))
    end

    # Count and sum in one aggregate, each matching transaction once.
    def totals
      @totals ||= matching.pick(Arel.sql("COUNT(*)"), Arel.sql("COALESCE(SUM(#{AMOUNTS.fetch(@insight.metric)}), 0)::bigint"))
    end

    # The user's transactions in range, of the metric's kind, carrying every tag or none.
    def matching
      scope = @user.transactions.where(date: dates)
      scope = scope.where(kind: KINDS.fetch(@insight.metric)) if KINDS.fetch(@insight.metric)
      return scope.untagged if @insight.untagged
      return scope.tagged_with_all(@insight.tag_ids) if @insight.tag_ids.any?

      scope
    end
end
