class HoldingsController < ApplicationController
  include InvestmentFields

  def create
    account = Current.user.investment_accounts.find(params.expect(:investment_account_id))
    holding = account.holdings.create!(holding_fields(params))
    render json: HoldingResource.new(holding).serialize, status: :created
  end

  def update
    holding = find_holding
    holding.update!(holding_fields(params, partial: true))
    render json: HoldingResource.new(holding).serialize
  end

  def destroy
    find_holding.destroy!
    head :no_content
  end

  private
    def find_holding = Current.user.holdings.find(params.expect(:id))
end
