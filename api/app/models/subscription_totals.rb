# A user's subscription figures (GLOSSARY: Monthly equivalent, Charged this month), summed by the database.
class SubscriptionTotals
  def initialize(user)
    @user = user
  end

  def to_h
    { monthly_equivalent:, charged_this_month: }
  end

  # Active only; each row rounded first, so the Per month column adds up to it. SUM of a bigint is numeric, so it is cast back.
  def monthly_equivalent
    @user.subscriptions.active.pick(Arel.sql("COALESCE(SUM(#{Subscription::MONTHLY_EQUIVALENT}), 0)::bigint"))
  end

  # Whatever the subscription's status now: the money left this month (grilling 31).
  def charged_this_month
    @user.transactions.expense.where.not(subscription_id: nil).where(date: Month.current.dates).sum(:amount)
  end
end
