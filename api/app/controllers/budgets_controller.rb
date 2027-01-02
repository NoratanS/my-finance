# The signed-in user's budgets (GLOSSARY: Budget).
class BudgetsController < ApplicationController
  # Each field a budget takes, with the check its value must pass.
  FIELDS = { tag_id: :expect_integer, starts_on: :expect_date, ends_on: :expect_date, amount: :expect_integer }.freeze

  def index
    list = BudgetList.new(Current.user, timing: params[:timing])
    render json: { data: BudgetResource.new(list.budgets).to_h, meta: list.meta }
  end

  def create
    budget = Current.user.budgets.new.save_with_tag!(money_fields(FIELDS))
    render json: BudgetResource.new(budget).serialize, status: :created
  end

  # The same rules and tag lock as create; another user's budget is a 404.
  def update
    budget = Current.user.budgets.find(params.expect(:id)).save_with_tag!(changes)
    render json: BudgetResource.new(budget).serialize
  end

  # Its transactions stay: a budget only reads them.
  def destroy
    Current.user.budgets.find(params.expect(:id)).destroy!
    head :no_content
  end

  private
    # Only the fields sent; none at all is a 400.
    def changes
      money_changes(FIELDS, :amount).presence || raise(ActionController::ParameterMissing, :budget)
    end
end
