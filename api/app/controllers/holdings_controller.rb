class HoldingsController < ApplicationController
  include InvestmentFields

  def create
    account = Current.user.investment_accounts.find(params.expect(:investment_account_id))
    holding = account.holdings.create!(money_fields_for_holding)
    render json: HoldingResource.new(holding).serialize, status: :created
  end

  def update
    holding = find_holding
    holding.edit!(money_fields_for_holding(partial: true))
    render json: HoldingResource.new(holding).serialize
  end

  def destroy
    find_holding.destroy!
    head :no_content
  end

  private
    def money_fields_for_holding(partial: false)
      fields = holding_fields(params, partial:)
      fields[:seen_currency] = expect_string(:seen_currency) if fields.key?(:value) || fields.key?(:paid_in)
      fields
    end

    def find_holding = Current.user.holdings.find(params.expect(:id))
end
