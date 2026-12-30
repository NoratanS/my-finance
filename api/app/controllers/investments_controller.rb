class InvestmentsController < ApplicationController
  def index
    render json: InvestmentOverviewResource.new(InvestmentOverview.new(Current.user)).serialize
  end
end
