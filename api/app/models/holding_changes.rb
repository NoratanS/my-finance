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

    def initialize(index, errors)
      @errors = errors.transform_keys { |field| "changes.#{index}.#{field}" }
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
      ids = changes.filter_map { it[:id] }
      holdings = @account.holdings.where(id: ids).order(:id).lock.index_by(&:id)
      raise ActiveRecord::RecordNotFound unless holdings.size == ids.uniq.size

      changes.each_with_index { |row, index| write(row, index, holdings) }
    end
  end

  private
    def write(row, index, holdings)
      return @account.holdings.create!(row) unless row[:id]

      update(holdings.delete(row[:id]), row, index)
    rescue ActiveRecord::RecordInvalid => error
      raise Invalid.new(index, error.record.errors.to_hash)
    end

    def update(holding, row, index)
      raise Invalid.new(index, id: [ "appears twice" ]) unless holding
      raise Stale, "changes.#{index}.value" unless holding.version == row[:seen_version]

      holding.update!(row.except(:id, :seen_version))
    end
end
