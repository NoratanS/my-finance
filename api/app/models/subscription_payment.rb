# GLOSSARY: Mark as paid. Records one due charge as an expense and moves the next charge one step, in one DB transaction (ADR 0007).
class SubscriptionPayment
  # The charge the page showed is no longer the next one: a double press, or another tab paid it.
  class AlreadyPaid < StandardError; end

  def initialize(subscription, charge_on)
    @subscription = subscription
    @charge_on = charge_on
  end

  def save!
    @subscription.transaction do
      tag_ids = lock_tags
      @subscription.lock!
      refuse_unless_due
      record(tag_ids)
      @subscription.update!(next_charge_on: ChargeSchedule.new(@subscription.cadence, @subscription.charge_day).step(@charge_on))
    end
  end

  private
    # Tags, then the row, as Tag#merge_into! takes them, so a merge or delete waits for this payment or wins and leaves a tag missing.
    def lock_tags
      wanted = @subscription.subscription_tags.pluck(:tag_id)
      @subscription.user.tags.where(id: wanted).order(:id).lock("FOR KEY SHARE").ids.tap { raise Transaction::TagNotFound if it.size < wanted.size }
    end

    # Read after the row lock, so a payment that went first is seen.
    def refuse_unless_due
      raise AlreadyPaid unless @charge_on == @subscription.next_charge_on

      @subscription.errors.add(:charge_on, "isn’t due yet") if @charge_on.after?(Date.current)
      @subscription.errors.add(:status, "isn’t active") unless @subscription.active?
      raise ActiveRecord::RecordInvalid, @subscription if @subscription.errors.any?
    end

    def record(tag_ids)
      attributes = { kind: "expense", amount: @subscription.price, date: @charge_on, description: @subscription.name, subscription: @subscription }
      @subscription.user.transactions.new.save_with_tags!(attributes, tag_ids:)
    end
end
