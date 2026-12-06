# What a merge would do (TagMergePreview), matching the TagMergePreview schema.
class TagMergePreviewResource
  include Alba::Resource

  TAG_BUDGET = %i[ id starts_on ends_on amount ].freeze

  attributes :transaction_count, :subscription_count, :saved_insight_count
  many :budgets do
    attributes(*TAG_BUDGET)
  end
  many :budget_clashes do
    one(:kept) { attributes(*TAG_BUDGET) }
    one(:removed) { attributes(*TAG_BUDGET) }
  end
end
