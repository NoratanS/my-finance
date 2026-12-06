# GLOSSARY: Backup. Everything the user entered, one query per table, never one per row (grilling 13).
# Amounts stay integer minor units (ADR 0006); secrets, sessions, invites and timestamps stay out.
class Backup
  AMOUNTS = "integer minor units (1/100 of the currency); a transaction’s kind gives its sign".freeze

  def initialize(user)
    @user = user
  end

  def to_h
    { format: "my-finance-backup", version: 1, exported_at: Time.current.iso8601, amounts: AMOUNTS, account: }.merge(ledger)
  end

  private
    def account = { email: @user.email, currency: @user.currency, time_zone: @user.time_zone }

    def ledger
      {
        tag_groups: rows(@user.tag_groups.order(:id), :id, :name),
        tags: rows(@user.tags.order(:id), :id, :name, :colour, :tag_group_id),
        transactions:,
        budgets: rows(@user.budgets.order(:id), :id, :tag_id, :starts_on, :ends_on, :amount),
        subscriptions:,
        saved_insights:
      }
    end

    def transactions
      with_tag_ids(rows(@user.transactions.order(:date, :id), :id, :date, :kind, :amount, :description, :subscription_id),
                   TransactionTag.where(transaction_id: @user.transactions.select(:id)), :transaction_id)
    end

    # charge_day stays out: it is how a step lands, not something the user sets.
    def subscriptions
      with_tag_ids(rows(@user.subscriptions.order(:id), :id, :name, :price, :cadence, :next_charge_on, :status, :cancelled_from, :notes),
                   SubscriptionTag.where(subscription_id: @user.subscriptions.select(:id)), :subscription_id)
    end

    # pinned as the API shows it; pinned_at is a timestamp, and timestamps stay out (grilling 25).
    def saved_insights
      rows(@user.saved_insights.order(:id), :id, :name, :query, :broken, :pinned_at)
        .each { it[:pinned] = !it.delete(:pinned_at).nil? }
        .each { it[:query] = SavedInsight.shown(it[:query]) }
    end

    # Each row gains its tag ids from the join table, sorted, so the same ledger always gives the same file.
    def with_tag_ids(records, joins, owner)
      tag_ids = joins.order(owner, :tag_id).pluck(owner, :tag_id).group_by(&:first).transform_values { it.map(&:last) }
      records.each { it[:tag_ids] = tag_ids.fetch(it[:id], []) }
    end

    def rows(scope, *columns)
      scope.pluck(*columns).map { columns.zip(it).to_h }
    end
end
