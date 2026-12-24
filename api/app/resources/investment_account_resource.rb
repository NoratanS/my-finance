class InvestmentAccountResource
  include Alba::Resource

  attributes :id, :name, :kind, :currency, :self_employed, :limit, :remaining
  attribute(:contributions_year) { Date.current.year if it.pension? }
  attribute(:contributions, &:contributed_this_year)
end
