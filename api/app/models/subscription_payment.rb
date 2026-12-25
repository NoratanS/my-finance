# GLOSSARY: Mark as paid. Records one due charge as an expense and moves the next charge one step, in one DB transaction (ADR 0007).
class SubscriptionPayment
  # The charge the page showed is no longer the next one: a double press, or another tab paid it.
  class AlreadyPaid < ApplicationError
    problem :unprocessable_content, "This charge is already marked paid", type: "charge-already-paid"
  end

  # Deletes a charge Mark as paid recorded; when it was the payment that made the next charge, that goes back to the date it paid.
  # Returns whether it went back.
  # Tags (both records', one statement, id order), then the charge, then the row: a merge and a subscription delete take
  # transactions before subscriptions, so the row first would deadlock against them. All read again under the locks.
  def self.take_back!(charge)
    charge.transaction do
      hold_tags_of(charge)
      charge.lock!
      subscription = Subscription.lock.find_by(id: charge.subscription_id)
      going_back = subscription&.takes_back?(charge)
      charge.destroy!
      subscription.update!(next_charge_on: charge.charge_due_on) if going_back
      going_back || false
    end
  end

  # The charge's tags and its subscription's, in one statement so they come in id order.
  def self.hold_tags_of(charge)
    charge.user.tags.hold(charge.tag_ids | SubscriptionTag.where(subscription_id: charge.subscription_id).pluck(:tag_id))
  end
  private_class_method :hold_tags_of

  attr_reader :subscription

  def initialize(subscription, charge_on, seen_price:, seen_currency:)
    @subscription = subscription
    @charge_on = charge_on
    @seen_price = seen_price
    @seen_currency = seen_currency
  end

  def save!
    @subscription.transaction do
      tag_ids = lock_tags
      @subscription.lock!
      # An edit may have replaced the links while we waited. Taking new tags here would invert the lock order.
      raise Subscription::Changed unless tag_ids == @subscription.subscription_tags.order(:tag_id).pluck(:tag_id)

      refuse_unless_due
      next_on = ChargeSchedule.new(@subscription.cadence, @subscription.charge_day).step(@charge_on)
      @charge = record(tag_ids, next_on)
      advance_to(next_on)
    end
    self
  end

  # The recorded charge, which Undo deletes.
  def transaction_id
    @charge.id
  end

  private
    # Tags, then the row, as Tag#merge_into! takes them, so a merge or delete waits for this payment or wins and leaves a tag missing.
    def lock_tags
      @subscription.user.tags.hold!(@subscription.subscription_tags.pluck(:tag_id))
    end

    # Read after the row lock, so a payment that went first is seen.
    def refuse_unless_due
      raise Subscription::Changed unless @seen_price == @subscription.price
      raise AlreadyPaid unless @charge_on == @subscription.next_charge_on

      @subscription.errors.add(:charge_on, "isn’t due yet") if @charge_on.after?(Date.current)
      @subscription.errors.add(:status, "isn’t active") unless @subscription.active?
      raise ActiveRecord::RecordInvalid, @subscription if @subscription.errors.any?
    end

    def advance_to(next_on)
      @subscription.update!(next_charge_on: next_on)
      # Capture the paid name and price before another edit can change the response.
      @subscription = @subscription.user.subscriptions.with_monthly_equivalent.find(@subscription.id)
    end

    # The charge keeps the date it paid and the next charge it moved to, so Undo rolls back exactly what this payment did,
    # even after the charge's own date is edited.
    def record(tag_ids, next_on)
      attributes = { kind: "expense", amount: @subscription.price, date: @charge_on, description: @subscription.name, subscription: @subscription,
                     seen_currency: @seen_currency, charge_due_on: @charge_on, advanced_next_charge_to: next_on }
      @subscription.user.transactions.new.save_with_tags!(attributes, tag_ids:)
    end
end
