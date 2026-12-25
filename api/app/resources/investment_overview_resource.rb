class InvestmentOverviewResource
  include Alba::Resource

  attributes :currency, :total, :incomplete, :by_asset_class, :by_kind, :yearly_return
  attribute(:import_available) { HoldingExtraction.available? }

  attribute :accounts do |overview|
    overview.accounts.map { InvestmentAccountResource.new(it).to_h.merge(overview.summary(it)) }
  end

  attribute :rates do |overview|
    overview.rates.values.map do |rate|
      { currency: rate.currency, pln_per_unit: rate.pln_per_unit.to_f, effective_on: rate.effective_on, stale: rate.stale? }
    end
  end
end
