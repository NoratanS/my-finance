class DepositsController < ApplicationController
  include InvestmentFields

  def create
    account = Current.user.investment_accounts.find(params.expect(:investment_account_id))
    parts = holding_rows(:parts) { |row| { amount: typed_field(row, :amount, Integer) } }
    HoldingChanges.new(account).deposit!(parts, seen_currency: expect_string(:seen_currency))
    render json: InvestmentAccountDetailResource.new(account).serialize, status: :created
  end
end
