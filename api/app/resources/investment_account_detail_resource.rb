class InvestmentAccountDetailResource < InvestmentAccountResource
  many :plans, resource: InvestmentPlanResource, source: proc { investment_plans.order(:id) }
  many :holdings, resource: HoldingResource, source: proc { holdings.order(:id) }
end
