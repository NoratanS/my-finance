# The signed-in user's saved insights (GLOSSARY: Saved insight).
class SavedInsightsController < ApplicationController
  # A PATCH is identified by its exact JSON keys.
  wrap_parameters false

  def index
    render json: { data: SavedInsightResource.new(Current.user.saved_insights.in_list_order).to_h }
  end

  def create
    saved = Current.user.saved_insights.new.save_plan!(name: expect_name, plan: expect_plan)
    render json: SavedInsightResource.new(saved).serialize, status: :created
  end

  def update
    saved = Current.user.saved_insights.find(params.expect(:id))
    apply_change(saved)
    render json: SavedInsightResource.new(saved).serialize
  end

  # Only the plan goes; the transactions it read stay.
  def destroy
    Current.user.saved_insights.find(params.expect(:id)).destroy!
    head :no_content
  end

  private
    def apply_change(saved)
      case request.request_parameters.keys.sort
      when %w[ pinned ] then saved.pin!(expect_pinned)
      when %w[ name ] then saved.rename!(expect_name)
      when %w[ query ] then saved.replan!(expect_plan)
      when %w[ expected_name name query ] then saved.replan!(expect_plan, name: expect_name, expected_name: expect_name(:expected_name))
      else raise ActionController::ParameterMissing, :saved_insight
      end
    end

    # Any string, so a blank one is the name's own 422 rather than a missing field.
    def expect_name(field = :name)
      sent(field).tap { raise ActionController::ParameterMissing, field unless it.is_a?(String) }
    end

    # The plan as JSON (numbers, booleans, null), read through Insight's own checks, so it is refused as GET /api/insight refuses it.
    def expect_plan
      query = sent(:query)
      raise ActionController::ParameterMissing, :query unless query.is_a?(Hash)

      # Insight.new's own switch, not a plan field: sent, it would skip the checks.
      raise Insight::Unknown, :runnable if query.key?("runnable")

      Insight.new(**query.symbolize_keys)
    end

    def expect_pinned
      sent(:pinned).tap { raise ActionController::ParameterMissing, :pinned unless [ true, false ].include?(it) }
    end
end
