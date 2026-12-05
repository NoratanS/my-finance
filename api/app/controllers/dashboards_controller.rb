# The signed-in user's landing page (GLOSSARY: Dashboard), for the month the client names.
class DashboardsController < ApplicationController
  # The client sends its header's month, so the header and the figures always name the same one.
  def show
    dashboard = Dashboard.new(Current.user.transactions, expect_month(:month))
    render json: DashboardResource.new(dashboard).serialize
  end
end
