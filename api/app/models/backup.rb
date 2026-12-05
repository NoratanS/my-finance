# GLOSSARY: Backup. Everything the user entered, one query per table, never one per row (grilling 13).
# Amounts stay integer minor units (ADR 0006); secrets, sessions, invites and timestamps stay out.
class Backup
  def initialize(user)
    @user = user
  end

  def to_h
    {
      format: "my-finance-backup",
      version: 1,
      exported_at: Time.current.iso8601,
      amounts: "integer minor units (1/100 of the currency); kind gives the sign",
      account: { email: @user.email, currency: @user.currency, time_zone: @user.time_zone },
      tag_groups: rows(@user.tag_groups.order(:id), :id, :name),
      tags: rows(@user.tags.order(:id), :id, :name, :colour, :tag_group_id),
      transactions:
    }
  end

  private
    def transactions
      tag_ids = tag_ids_by_transaction
      rows(@user.transactions.order(:date, :id), :id, :date, :kind, :amount, :description)
        .each { it[:tag_ids] = tag_ids.fetch(it[:id], []) }
    end

    # Sorted, so the same ledger always gives the same file.
    def tag_ids_by_transaction
      TransactionTag.where(transaction_id: @user.transactions.select(:id)).order(:transaction_id, :tag_id)
        .pluck(:transaction_id, :tag_id).group_by(&:first).transform_values { it.map(&:last) }
    end

    def rows(scope, *columns)
      scope.pluck(*columns).map { columns.zip(it).to_h }
    end
end
