# A user's tag groups with what each cost, earned and counted over a span (TagTotals' dates).
# A transaction counts once in a group, however many of the group's tags it carries.
class TagGroupTotals
  def initialize(user, dates)
    @user = user
    @dates = dates
  end

  # A–Z the Polish way; an empty group, or one with nothing in the span, comes back at zero.
  # Arel.sql: a fixed collation string, nothing sent.
  def groups
    @user.tag_groups.joins(join_links).group(:id).select("tag_groups.*", *TagTotals.totals_columns(@dates), saved_insight_count)
      .order(Arel.sql('tag_groups.normalized_name COLLATE "pl-x-icu"'), :id)
  end

  private
    # Saved plans splitting by the group: what deleting it breaks. Raw SQL: a correlated count in the select, keyed by a column,
    # which ActiveRecord can't express; nothing sent.
    def saved_insight_count
      "(SELECT COUNT(*) FROM saved_insights WHERE saved_insights.user_id = tag_groups.user_id " \
        "AND saved_insights.query @> jsonb_build_object('group_id', tag_groups.id)) AS saved_insight_count"
    end

    # Raw SQL: ActiveRecord can't LEFT JOIN a subquery. Left, so a group with no tags still comes back.
    def join_links
      "LEFT JOIN (#{links.to_sql}) group_links ON group_links.tag_group_id = tag_groups.id " \
        "LEFT JOIN transactions ON transactions.id = group_links.transaction_id"
    end

    # Each (group, transaction) pair once, not each tag link: summing distinct amounts instead would merge equal ones.
    # Only the span's, so the totals aggregate this period's links rather than all time's (X-17).
    def links
      TransactionTag.joins(:tag, :ledger_transaction).where(tags: { user_id: @user.id }, transactions: { date: @dates })
        .where.not(tags: { tag_group_id: nil }).distinct.select("tags.tag_group_id", :transaction_id)
    end
end
