# One question over the signed-in user's transactions (GLOSSARY: Insight); a read with no record behind it.
class InsightsController < ApplicationController
  def show
    result = InsightResult.new(Current.user, Insight.parse(params))
    render json: InsightResource.new(result).serialize
  end
end
