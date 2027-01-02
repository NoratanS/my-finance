module InvestmentLimits
  YEARS = YAML.safe_load_file(Rails.root.join("config/investment_limits.yml")).freeze

  def self.for(year, kind) = YEARS.dig(year, kind, "amount")
end
