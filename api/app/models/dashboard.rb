# The landing page's figures (GLOSSARY: Dashboard) over one ledger: one month's totals and count.
class Dashboard
  # The whole ledger, not just the month: the filter narrows it to the month itself.
  def initialize(transactions, month)
    @this_month = TransactionFilter.new(transactions, TransactionFilter::Query.new(period: month.to_s))
  end

  # The Transactions totals card's own sums, so the two can't drift.
  delegate :totals, to: :@this_month

  def transaction_count
    @this_month.transactions.count
  end
end
