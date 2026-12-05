class TransactionResource
  include Alba::Resource

  attributes :id, :amount, :kind, :date, :description
  many :tags, resource: TagChipResource
  # Set by Mark as paid; null for every other transaction, and once the subscription is deleted.
  one :subscription do
    attributes :id, :name
  end
end
