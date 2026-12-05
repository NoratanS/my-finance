class SavedInsightResource
  include Alba::Resource

  attributes :id, :name, :query, :broken
  attribute(:pinned) { it.pinned? }
end
