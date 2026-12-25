class ImportQuota < ApplicationRecord
  self.table_name = "import_quotas"
  belongs_to :user

  class Limited < ApplicationError
    problem :too_many_requests, "Only one import at a time and 20 per day.", type: "import-limit"
  end

  # One day for everyone, in UTC. A user can change their own time zone, which would start a new day.
  def self.today = Time.now.utc.to_date

  # Commit before HTTP. A crashed process leaves at most a minute's wait.
  def self.during(user)
    quota = user.with_lock { find_or_initialize_by(user:).claim! }
    yield
  ensure
    # A late release must never clear a subsequent claim.
    transaction { lock.find_by(id: quota.id, busy_until: quota.busy_until)&.update!(busy_until: nil) } if quota
  end

  def claim!
    today = ImportQuota.today
    used = day == today ? attempts : 0
    raise Limited if busy_until&.future? || used >= 20

    update!(day: today, attempts: used + 1, busy_until: 1.minute.from_now)
    self
  end
end
