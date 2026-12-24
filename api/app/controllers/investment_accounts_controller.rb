class InvestmentAccountsController < ApplicationController
  include InvestmentFields

  REQUIRED = { name: :expect_string, kind: :expect_string, currency: :expect_string }.freeze
  OPTIONAL = { contributions: :expect_integer, contributions_year: :expect_integer, self_employed: :expect_boolean }.freeze

  def show
    render json: InvestmentAccountDetailResource.new(find_account).serialize
  end

  def create
    holding = holding_fields(params[:holding]) if params.key?(:holding)
    account = Current.user.investment_accounts.new.open!(fields(REQUIRED).merge(changed(OPTIONAL)), holding:)
    render json: InvestmentAccountDetailResource.new(account).serialize, status: :created
  end

  def update
    account = find_account.edit!(changed(REQUIRED.merge(OPTIONAL)).presence || raise(ActionController::ParameterMissing, :account))
    render json: InvestmentAccountDetailResource.new(account).serialize
  end

  def destroy
    find_account.destroy!
    head :no_content
  end

  private
    def find_account = Current.user.investment_accounts.find(params.expect(:id))
end
