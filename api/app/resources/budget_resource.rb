class BudgetResource
  include Alba::Resource

  attributes :id, :starts_on, :ends_on, :amount
  one :tag, resource: TagChipResource
  # read_attribute: only Budget.with_spent selects it.
  attribute(:spent) { it.read_attribute(:spent) }
end
