# Two connections only see each other's committed rows, so examples using this write for real and clean up.
module ConcurrentWrite
  # The other write (holds, on its own connection) commits only once the block's write is seen waiting, so the order is certain without sleeps.
  # then_holds runs on the other write's connection after that wait, before it commits: a second lock, as a statement taking rows one by one would.
  def while_another_write(holds:, then_holds: nil, &write)
    holder = ActiveRecord::Base.connection_pool.checkout.tap(&:begin_db_transaction)
    holds.call(holder)
    writer = write_in_thread(&write)
    wait_until_blocked_by(holder)
    then_holds&.call(holder)
    holder.commit_db_transaction
    writer.value
  ensure
    # Begun raw, so transaction_open? can't see it; ask Postgres, so a write that never waited still frees the held locks and cleanup doesn't hang.
    holder.rollback_db_transaction if holder && holder.raw_connection.transaction_status != PG::PQTRANS_IDLE
    ActiveRecord::Base.connection_pool.checkin(holder) if holder
  end

  # Its exception comes back through value, so the example reports it.
  def write_in_thread(&write)
    Thread.new { ActiveRecord::Base.connection_pool.with_connection(&write) }.tap { it.report_on_exception = false }
  end

  # A deadline, so a write that never waits fails the example instead of hanging it.
  def wait_until_blocked_by(holder)
    holder_pid = holder.select_value("SELECT pg_backend_pid()")
    deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + 5
    until ActiveRecord::Base.connection.select_value("SELECT EXISTS (SELECT 1 FROM pg_locks WHERE NOT granted AND $1 = ANY(pg_blocking_pids(pid)))", "Wait", [ holder_pid ])
      raise "the write never waited for the other one" if Process.clock_gettime(Process::CLOCK_MONOTONIC) > deadline

      Thread.pass
    end
  end
end

RSpec.configure do |config|
  config.include ConcurrentWrite, type: :model
  config.include ConcurrentWrite, type: :request
end
