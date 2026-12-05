# The landing page's figures (GLOSSARY: Dashboard) over one ledger: one month's totals and count, the untagged nudge and the newest entries.
class Dashboard
  RECENT_COUNT = 8

  # The whole ledger, not just the month: the filter narrows it to the month itself.
  def initialize(transactions, month)
    @transactions = transactions
    @this_month = TransactionFilter.new(transactions, TransactionFilter::Query.new(period: month.to_s))
  end

  # The Transactions totals card's own sums, so the two can't drift.
  delegate :totals, to: :@this_month

  def transaction_count
    @this_month.transactions.count
  end

  # Over all time, as the Untagged list it links to: every untagged transaction counts, only expenses sum, in one query.
  def untagged
    table = Transaction.arel_table
    count, amount = @transactions.untagged.pick(table[:id].count, table[:amount].sum.filter(table[:kind].eq("expense")))
    { count:, amount: amount.to_i }
  end

  # Of any month, so the 1st still shows what was logged last; the list's own order.
  def recent
    @transactions.newest_first.limit(RECENT_COUNT).includes(:tags, :subscription)
  end
end
