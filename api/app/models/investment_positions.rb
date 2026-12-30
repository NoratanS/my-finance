# The window sums keep each holding available for its individual yearly return. SQL numeric
# takes BigDecimal inputs and rounds ties away from zero, once per holding before summing.
class InvestmentPositions
  TOTALS = <<~SQL.squish.freeze
    priced.*,
    SUM(converted) OVER ()::bigint AS total,
    SUM(converted) OVER (PARTITION BY asset_class)::bigint AS asset_value,
    SUM(converted) OVER (PARTITION BY kind)::bigint AS kind_value,
    SUM(converted) OVER (PARTITION BY investment_account_id)::bigint AS converted_value,
    SUM(value) OVER (PARTITION BY investment_account_id)::bigint AS native_value,
    MIN(valued_on) OVER (PARTITION BY investment_account_id) AS oldest_valued_on
  SQL

  # Multiply before dividing to preserve exact half-unit ties for repeating cross-rates.
  CONVERSION = <<~SQL.squish.freeze
    CASE WHEN investment_accounts.currency = :target THEN value
         ELSE ROUND(value * (:units::jsonb ->> investment_accounts.currency)::numeric / :denominator::numeric)
    END AS converted,
    CASE WHEN investment_accounts.currency = :target THEN COALESCE(paid_in, value)
         ELSE COALESCE(paid_in, value) * (:units::jsonb ->> investment_accounts.currency)::numeric / :denominator::numeric
    END AS capital
  SQL

  def initialize(user, rates)
    @user = user
    @rates = rates
  end

  def all
    # ActiveRecord has no window definition for these overlapping groups.
    Holding.from(priced, :priced).select(TOTALS).order("priced.investment_account_id", "priced.id").to_a
  end

  private
    def priced
      @user.holdings.select("holdings.id, investment_account_id, kind, asset_class, value, valued_on, annual_rate_bps,
        paid_in, paid_in_since, paid_in_regularly", conversion)
    end

    # Cross through PLN. A missing side gives NULL, never a zero or an assumed 1:1 rate.
    def conversion
      units = @rates.transform_values(&:pln_per_unit).merge("PLN" => BigDecimal("1"))
      Arel.sql(CONVERSION, target: @user.currency, units: units.to_json, denominator: units[@user.currency])
    end
end
