# GLOSSARY: Merge. What merging source into target would do, read without writing: each of Tag::DEPENDENTS counted
# under its TagDetail name, but only the rows that move, and the source budgets the target's own replace.
class TagMergePreview
  Clash = Data.define(:kept, :removed)

  def initialize(source, target)
    @source = source
    @target = target
  end

  # A transaction already carrying the target gains nothing.
  def transaction_count
    @source.transaction_tags.where.not(transaction_id: @target.transaction_tags.select(:transaction_id)).count
  end

  # As transactions: a subscription with both keeps one link.
  def subscription_count
    @source.subscription_tags.where.not(subscription_id: @target.subscription_tags.select(:subscription_id)).count
  end

  # The source budgets that move, as TagDetail lists them.
  def budgets
    @source.budgets.where.not(id: clashing.select(:id)).order(:starts_on, :ends_on, :id)
  end

  # As TagDetail counts them: the plans filtering or splitting by it.
  def saved_insight_count
    @source.user.saved_insights.counting_tag(@source.id).count
  end

  def budget_clashes
    kept = @target.budgets.index_by { [ it.starts_on, it.ends_on ] }
    clashing.order(:starts_on, :ends_on).map { Clash.new(kept: kept[[ it.starts_on, it.ends_on ]], removed: it) }
  end

  private
    def clashing
      @source.budgets_clashing(@target.budgets.pluck(:starts_on, :ends_on))
    end
end
