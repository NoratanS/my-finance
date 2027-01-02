# One atomic claim shared by all processes, with no row lock held over HTTP.
class ExchangeRateRefresh < ApplicationRecord
  def self.claim(now)
    retry_at = now + 15.minutes
    # Conditional upsert: ActiveRecord's upsert cannot add a WHERE to ON CONFLICT.
    sql = <<~SQL.squish
      INSERT INTO exchange_rate_refreshes (id, retry_at) VALUES (1, $1)
      ON CONFLICT (id) DO UPDATE SET retry_at = EXCLUDED.retry_at
      WHERE exchange_rate_refreshes.retry_at <= $2 RETURNING id
    SQL
    with_connection { it.select_value(sql, "Claim NBP refresh", [ retry_at.utc, now.utc ]) }.present?
  end
end
