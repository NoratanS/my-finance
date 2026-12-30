class InvestmentPlansController < ApplicationController
  include InvestmentFields

  def create
    account = Current.user.investment_accounts.find(params.expect(:investment_account_id))
    saved = account.investment_plans.new.configure!(**plan_fields)
    render json: InvestmentAccountDetailResource.new(saved).serialize, status: :created
  end

  def update
    account = find_plan.configure!(**plan_fields)
    render json: InvestmentAccountDetailResource.new(account).serialize
  end

  def destroy
    find_plan.destroy!
    head :no_content
  end

  private
    def find_plan = Current.user.investment_plans.find(params.expect(:id))

    def plan_fields
      rows = sent(:holdings)
      unless rows.is_a?(Array) && rows.size <= Holding::MAX_PER_ACCOUNT && rows.all?(Hash)
        raise ActionController::ParameterMissing, :holdings
      end

      { name: expect_string(:name), seen_currency: expect_string(:seen_currency), rows: rows.map { plan_holding(it) } }
    end

    def plan_holding(fields)
      row = ActionController::Parameters.new(fields)
      share = row[:share]
      return { id: typed_field(row, :id, Integer), share: } if row.key?(:id)

      { name: typed_field(row, :name, String), asset_class: typed_field(row, :asset_class, String), share:,
        value: row.key?(:value) ? typed_field(row, :value, Integer) : 0, paid_in: optional_field(row, :paid_in, Integer) }
    end
end
