class TransactionResource
  include Alba::Resource

  attributes :id, :amount, :kind, :date, :description
  many :tags, resource: TagChipResource
  # Set on a subscription's recorded charge; null for every other transaction, and once the subscription is deleted.
  attribute :subscription do |transaction|
    transaction.subscription&.then { { id: it.id, name: it.name } }
  end
end
