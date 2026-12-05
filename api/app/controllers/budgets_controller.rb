# The signed-in user's budgets (GLOSSARY: Budget).
class BudgetsController < ApplicationController
  def index
    list = BudgetList.new(Current.user, timing: params[:timing])
    render json: { data: BudgetResource.new(list.budgets).to_h, meta: list.meta }
  end
end
