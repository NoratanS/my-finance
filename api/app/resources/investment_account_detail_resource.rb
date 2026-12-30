class InvestmentAccountDetailResource < InvestmentAccountResource
  many :holdings, resource: HoldingResource, source: proc { holdings.order(:id) }
end
