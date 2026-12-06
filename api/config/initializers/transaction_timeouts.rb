# Every transaction sets its own limits as it begins: Neon's pooled URL drops session SETs (database.yml variables),
# since the next transaction may run on another server connection; a transaction-local setting always holds.
# A wait on a held lock ends in 5 s (a 409 try-again) and a statement in 15 s, so a Puma thread is never held until
# the platform times out. "0" turns a limit off, e.g. DB_STATEMENT_TIMEOUT=0 bin/rails db:migrate for a long backfill.
module TransactionTimeouts
  LIMITS = { lock_timeout: ENV.fetch("DB_LOCK_TIMEOUT", "5s"), statement_timeout: ENV.fetch("DB_STATEMENT_TIMEOUT", "15s") }.freeze

  def begin_db_transaction
    super
    set_transaction_limits
  end

  def begin_isolated_db_transaction(isolation)
    super
    set_transaction_limits
  end

  private
    def set_transaction_limits
      internal_execute(@transaction_limits_sql ||= "SELECT " + LIMITS.map { |name, value| "set_config('#{name}', #{quote(value)}, true)" }.join(", "),
                       "TRANSACTION", allow_retry: false, materialize_transactions: false)
    end
end

ActiveSupport.on_load(:active_record_postgresqladapter) { prepend TransactionTimeouts }
