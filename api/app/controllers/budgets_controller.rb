# The signed-in user's budgets (GLOSSARY: Budget).
class BudgetsController < ApplicationController
  def index
    list = BudgetList.new(Current.user, timing: params[:timing])
    render json: { data: BudgetResource.new(list.budgets).to_h, meta: list.meta }
  end

  def create
    budget = Current.user.budgets.new.save_with_tag!(budget_params)
    render json: BudgetResource.new(budget).serialize, status: :created
  end

  private
    def budget_params
      { tag_id: expect_integer(:tag_id), starts_on: expect_date(:starts_on), ends_on: expect_date(:ends_on), amount: expect_integer(:amount) }
    end
end
