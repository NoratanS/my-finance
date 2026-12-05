# One tag's details panel (TagDetail), matching the TagDetail schema.
class TagDetailResource
  include Alba::Resource

  attributes :months, :transaction_count, :subscription_count, :saved_insight_count
  many :often_with do
    attributes :id, :name, :colour, :transaction_count
  end
  many :recent, resource: TransactionResource
  many :budgets do
    attributes :id, :starts_on, :ends_on, :amount
  end
end
