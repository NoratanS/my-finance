# The signed-in user's saved insights (GLOSSARY: Saved insight).
class SavedInsightsController < ApplicationController
  def index
    render json: { data: SavedInsightResource.new(Current.user.saved_insights.in_list_order).to_h }
  end

  def create
    saved = Current.user.saved_insights.new.save_plan!(name: expect_name, plan: expect_plan)
    render json: SavedInsightResource.new(saved).serialize, status: :created
  end

  # Either a pin or a fixed plan (grilling 64), the plan maybe with a new name; another user's saved insight is a 404.
  def update
    saved = Current.user.saved_insights.find(params.expect(:id))
    fixing_plan? ? saved.replan!(expect_plan, name: fixed_name) : saved.pin!(expect_pinned)
    render json: SavedInsightResource.new(saved).serialize
  end

  # Only the plan goes; the transactions it read stay.
  def destroy
    Current.user.saved_insights.find(params.expect(:id)).destroy!
    head :no_content
  end

  private
    # One change at a time: neither, or both, is a 400.
    def fixing_plan?
      fixing = !sent(:query).nil?
      raise ActionController::ParameterMissing, :saved_insight if fixing == !sent(:pinned).nil?
      raise ActionController::ParameterMissing, :query unless fixing || sent(:name).nil?

      fixing
    end

    # Any string, so a blank one is the name's own 422 rather than a missing field.
    def expect_name
      sent(:name).tap { raise ActionController::ParameterMissing, :name unless it.is_a?(String) }
    end

    # The plan as JSON (numbers, booleans, null), read through Insight's own checks, so it is refused as GET /api/insight refuses it.
    def expect_plan
      query = sent(:query)
      raise ActionController::ParameterMissing, :query unless query.is_a?(Hash)

      # Insight.new's own switch, not a plan field: sent, it would skip the checks.
      raise Insight::Unknown, :runnable if query.key?("runnable")

      Insight.new(**query.symbolize_keys)
    end

    # A name comes only with a fixed plan.
    def fixed_name
      name = sent(:name)
      raise ActionController::ParameterMissing, :name unless name.nil? || name.is_a?(String)

      name
    end

    def expect_pinned
      sent(:pinned).tap { raise ActionController::ParameterMissing, :pinned unless [ true, false ].include?(it) }
    end
end
