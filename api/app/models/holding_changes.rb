class HoldingChanges
  class Malformed < ApplicationError
    problem :bad_request, "Check the holding fields", type: "about:blank"

    def members = { errors: { message => [ "is missing or has the wrong type" ] } }
  end

  class Stale < ApplicationError
    problem :conflict, "A holding changed. Reload the values and try again.", type: "holding-changed"

    def members = { errors: { message => [ "has changed" ] } }
  end

  class Invalid < ApplicationError
    problem :unprocessable_content, "Check the highlighted fields", type: "about:blank"

    def initialize(path, errors)
      @errors = errors.transform_keys { |field| "#{path}.#{field}" }
      super()
    end

    def members = { errors: @errors }
  end

  def initialize(account)
    @account = account
  end

  def apply!(changes, seen_currency:)
    @account.transaction do
      @account.hold_currency!(seen_currency)
      each_holding(changes, :changes, :value) do |holding, row, path|
        holding.update!(row.except(:id, :seen_version))
      rescue ActiveRecord::RecordInvalid => error
        raise Invalid.new(path, error.record.errors.to_hash)
      end
    end
  end

  def deposit!(parts, seen_currency:)
    @account.transaction do
      @account.hold_currency!(seen_currency)
      total = 0
      each_holding(parts, :parts, :amount) do |holding, row, path|
        total += row[:amount]
        raise Invalid.new(path, amount: [ "The deposit is too large." ]) if total > Transaction::MAX_AMOUNT
        add_money(holding, row[:amount], path)
      end
      record_contributions(total)
    end
  end

  private
    def locked_holdings(ids)
      holdings = @account.holdings.where(id: ids).order(:id).lock.index_by(&:id)
      raise ActiveRecord::RecordNotFound unless holdings.size == ids.uniq.size

      holdings
    end

    def each_holding(rows, name, field)
      holdings = locked_holdings(rows.pluck(:id))
      rows.each_with_index do |row, index|
        path = "#{name}.#{index}"
        holding = holdings.delete(row[:id])
        raise Invalid.new(path, id: [ "appears twice" ]) unless holding
        raise Stale, "#{path}.#{field}" unless holding.version == row[:seen_version]
        yield holding, row, path
      end
    end

    def add_money(holding, amount, path)
      raise Invalid.new(path, amount: [ "Enter an amount above 0." ]) unless amount.positive?

      paid_in = holding.paid_in
      paid_in = 0 if paid_in.nil? && holding.value.zero?
      holding.update!(value: holding.value + amount, paid_in: paid_in && paid_in + amount)
    rescue ActiveRecord::RecordInvalid
      raise Invalid.new(path, amount: [ "This would put the holding over the maximum amount." ])
    end

    def record_contributions(total)
      return unless @account.pension? && @account.currency == "PLN"

      @account.update!(contributions: @account.contributed_this_year + total, contributions_year: Date.current.year)
    end
end
