class ImportDraft::Row
  FIELDS = %i[name asset_class value valued_on symbol isin annual_rate_bps paid_in paid_in_since paid_in_regularly].freeze

  def initialize(account, row, existing = nil, decimal:)
    @account = account
    @row = row.transform_values { it&.squish&.presence }
    @existing = existing
    @currency = ImportDraft::Amount.currency(@row[:currency] || account.currency)
    read_amounts(decimal)
    @rate = ImportDraft::Amount.rate(@row[:rate])
  end

  def build(reason = nil)
    holding = Holding.new(investment_account: @account, asset_class: "other")
    holding.assign_attributes(@existing.slice(*FIELDS)) if @existing
    holding.assign_attributes(attributes)
    reason ||= review_reason(holding)
    status = reason ? "needs_review" : action
    result = holding.slice(*FIELDS).symbolize_keys.merge(status:, reason:, currency: @currency)
    @existing ? matched(result) : result
  end

  private
    def read_amounts(decimal)
      @value, @value_currency, value_unclear = ImportDraft::Amount.money(@row[:value], decimal)
      @profit, @profit_currency, profit_unclear = ImportDraft::Amount.money(@row[:profit], decimal)
      @ambiguous = value_unclear || profit_unclear
    end

    def matched(result)
      result[:file_name] = @row[:name] if @row[:name] && @row[:name] != @existing.name
      result.merge(id: @existing.id, previous_value: @existing.value, seen_version: @existing.version)
    end

    def action = @existing ? "update" : "new"

    def attributes
      fields = @row.slice(:symbol, :asset_class).merge(isin: @row[:isin]&.upcase, annual_rate_bps: @rate).compact
      fields[:name] = @row[:name] || fields[:symbol] unless @existing
      fields[:paid_in] = @value - @profit if @value && @profit && !conflicting_labels?
      fields.merge(value: @value, valued_on: Date.current)
    end

    def conflicting_labels?
      [ @value_currency, @profit_currency ].compact.any? { it != @currency }
    end

    def review_reason(holding)
      return "currency_differs" if @currency != @account.currency || conflicting_labels?
      return "ambiguous_amount" if @ambiguous
      return "no_value" unless @value
      number_error || validation_error(holding)
    end

    def number_error
      return "profit" if @row[:profit] && !@profit
      "annual_rate_bps" if @row[:rate] && !@rate
    end

    def validation_error(holding)
      # Run field rules without taking the account lock reserved for a real insert.
      holding.errors.attribute_names.first.to_s unless holding.valid?(:draft)
    end
end
