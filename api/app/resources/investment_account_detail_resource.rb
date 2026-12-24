class InvestmentAccountDetailResource < InvestmentAccountResource
  many :holdings, resource: HoldingResource
end
