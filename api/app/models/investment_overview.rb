class InvestmentOverview
  attr_reader :accounts, :currency, :rates

  def initialize(user)
    @currency = user.currency
    @rates = rates_for(user)
    @accounts = user.investment_accounts.with_progress.order(:id).to_a
    @positions = InvestmentPositions.new(user, rates).all
    @per_account = @positions.group_by(&:investment_account_id)
    @converted = @positions.reject { it.converted.nil? }
  end

  def total = @positions.first&.total.to_i
  def incomplete = @converted.size < @positions.size
  def by_asset_class = split(:asset_class, :asset_value)
  def by_kind = split(:kind, :kind_value)

  def yearly_return
    result = YearlyReturn.new
    @converted.each { result.add(it, value: it.converted.to_i, capital: it.capital) }
    result.summary.to_h
  end

  def summary(account)
    rows = @per_account.fetch(account.id, [])
    first = rows.first
    { holding_count: rows.size, oldest_valued_on: first&.oldest_valued_on, native_value: first&.native_value.to_i,
      converted_value: first ? first.converted_value : 0, yearly_return: YearlyReturn.total(rows).to_h }
  end

  private
    def rates_for(user)
      ExchangeRate.for_conversion(user.holdings.distinct.pluck("investment_accounts.currency"), @currency)
    end

    # Largest first.
    def split(field, amount)
      @converted.index_by(&field).sort_by { |key, holding| [ -holding[amount], key ] }.map do |key, holding|
        value = holding[amount]
        { field => key, value:, share: total.zero? ? 0 : value.fdiv(total) }
      end
    end
end
