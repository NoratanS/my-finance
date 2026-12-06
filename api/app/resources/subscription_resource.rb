# charge_day stays inside: it is how a step lands, not something the user sets.
class SubscriptionResource
  include Alba::Resource

  attributes :id, :name, :price, :cadence, :next_charge_on, :status, :notes
  many :tags, resource: TagChipResource
  # read_attribute: only Subscription.with_monthly_equivalent selects it.
  attribute(:monthly_equivalent) { it.read_attribute(:monthly_equivalent) }
  attribute(:overdue, &:overdue?)
  attribute(:restores_to, &:restores_to)
end
