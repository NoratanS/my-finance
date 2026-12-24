class TransactionResource
  include Alba::Resource

  attributes :id, :amount, :kind, :date, :description
  many :tags, resource: TagChipResource
  # Set by Mark as paid; null for every other transaction, and once the subscription is deleted.
  attribute :subscription do |transaction|
    transaction.subscription&.then { { id: it.id, name: it.name, next_charge_goes_back_to: transaction.next_charge_goes_back_to } }
  end
end
