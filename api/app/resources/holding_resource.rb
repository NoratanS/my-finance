class HoldingResource
  include Alba::Resource

  attributes :id, :version, :investment_account_id, :name, :asset_class, :value, :valued_on, :symbol, :isin,
             :investment_plan_id, :share, :paid_in, :paid_in_since, :paid_in_regularly, :annual_rate_bps
  attribute(:yearly_return) { YearlyReturn.for(it).to_h }
end
