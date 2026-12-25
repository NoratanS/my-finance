class ImportDraftResource
  include Alba::Resource

  attributes :currency, :rows, :warnings
  attribute(:untouched) { |draft| draft.untouched.map { it.slice(:id, :name, :value) } }
end
