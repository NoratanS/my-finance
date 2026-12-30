class SavedInsightResource
  include Alba::Resource

  attributes :id, :name
  attribute(:query) { SavedInsight.shown(it.query) }
  attributes :broken
  attribute(:pinned) { it.pinned? }
end
