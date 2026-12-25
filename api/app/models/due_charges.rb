# GLOSSARY: Recorded charge. Records every charge a user's active subscriptions owe up to today, each on its own date, and
# moves the next charge past today. Nothing runs in the background (ADR 0002), so each signed-in request does this first
# (ADR 0024): one query when nothing is due.
class DueCharges
  def self.record(user)
    user.subscriptions.due.order(:id).each { new(it).record }
  end

  def initialize(subscription)
    @subscription = subscription
  end

  # Never fails the request it runs in: whatever stopped it (another write in the way, a tag gone meanwhile) rolls back
  # whole, and the next request tries again. The class only, since a message can carry the name and price.
  def record
    record!
  rescue ActiveRecord::ActiveRecordError, ApplicationError => error
    Rails.logger.warn("Charges of subscription #{@subscription.id} not recorded (#{error.class})")
  end

  # Tags, then the row, as Tag#merge_into! takes them, so a merge or delete waits for this or wins and leaves a tag missing.
  def record!
    @subscription.transaction do
      tag_ids = @subscription.user.tags.hold!(@subscription.subscription_tags.pluck(:tag_id))
      @subscription.lock!
      # An edit may have replaced the links while we waited. Taking new tags here would invert the lock order.
      raise Subscription::Changed unless tag_ids == @subscription.subscription_tags.order(:tag_id).pluck(:tag_id)

      record_each(tag_ids)
    end
  end

  private
    # Read after the row lock, so a request that got here first leaves nothing due.
    def record_each(tag_ids)
      return unless @subscription.due?

      schedule = ChargeSchedule.new(@subscription.cadence, @subscription.charge_day)
      date = @subscription.next_charge_on
      until date.after?(Date.current)
        charge_on(date, tag_ids)
        date = schedule.step(date)
      end
      @subscription.update!(next_charge_on: date)
    end

    def charge_on(date, tag_ids)
      attributes = { kind: "expense", amount: @subscription.price, date:, description: @subscription.name, subscription: @subscription }
      @subscription.user.transactions.new.save_with_tags!(attributes, tag_ids:)
    end
end
