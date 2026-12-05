# Mark as paid's answer: the charge it recorded, for Undo, and the subscription with its next charge stepped on.
class SubscriptionPaymentResource
  include Alba::Resource

  attributes :transaction_id
  one :subscription, resource: SubscriptionResource
end
