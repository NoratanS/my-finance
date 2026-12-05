class InsightResource
  include Alba::Resource

  attributes :plan, :from, :to, :transaction_count, :total, :overlap_count, :periods, :series, :forecast_months
end
