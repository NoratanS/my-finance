# Statements a block sends, without schema lookups or transaction bookkeeping, so an N+1 shows as growth.
module QueryCount
  def count_queries(&)
    count = 0
    counter = ->(*, payload) { count += 1 unless %w[ SCHEMA TRANSACTION ].include?(payload[:name]) }
    ActiveSupport::Notifications.subscribed(counter, "sql.active_record", &)
    count
  end
end

RSpec.configure { |config| config.include QueryCount, type: :request }
