class HoldingChangesController < ApplicationController
  include InvestmentFields

  def create
    account = Current.user.investment_accounts.find(params.expect(:investment_account_id))
    changes = holding_rows(:changes) { holding_fields(it, partial: true) }
    HoldingChanges.new(account).apply!(changes, seen_currency: expect_string(:seen_currency))
    render json: InvestmentAccountDetailResource.new(account).serialize, status: :created
  end
end
