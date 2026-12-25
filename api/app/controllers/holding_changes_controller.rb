class HoldingChangesController < ApplicationController
  include InvestmentFields

  def create
    account = Current.user.investment_accounts.find(params.expect(:investment_account_id))
    HoldingChanges.new(account).apply!(changes)
    render json: InvestmentAccountDetailResource.new(account).serialize, status: :created
  end

  private
    def changes
      rows = sent(:changes)
      unless rows.is_a?(Array) && rows.size.between?(1, Holding::MAX_PER_ACCOUNT) && rows.all?(Hash)
        raise ActionController::ParameterMissing, :changes
      end

      rows.map.with_index { |row, index| change(ActionController::Parameters.new(row), index) }
    end

    def change(row, index)
      fields = holding_fields(row, partial: row.key?(:id))
      return fields unless row.key?(:id) || row.key?(:seen_value)

      fields.merge(id: typed_field(row, :id, Integer), seen_value: typed_field(row, :seen_value, Integer))
    rescue ActionController::ParameterMissing => error
      raise HoldingChanges::Malformed, "changes.#{index}.#{error.param}"
    end
end
