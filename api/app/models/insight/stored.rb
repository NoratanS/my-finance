# A plan as a saved insight keeps it: versioned, read back, and rewritten when a tag or group it names changes. A stored or
# rewritten plan may not run as it stands (a deleted group or last split tag), so it is built with runnable: false.
module Insight::Stored
  extend ActiveSupport::Concern

  # The shape a stored plan has; a plan stored before versions has none, and is this one.
  VERSION = 1

  class_methods do
    # A saved insight's jsonb read back, string keys and all.
    def stored(query)
      plan = query.symbolize_keys
      raise Insight::Unknown, :v unless plan.delete(:v).in?([ nil, VERSION ])

      new(**plan, runnable: false)
    end
  end

  # With the version of its shape, so a later shape can be migrated to by version.
  def to_stored = to_h.merge(v: VERSION)

  # GLOSSARY: Merge. The source becomes the target in both lists, each tag once, in the order picked.
  def with_tag_swapped(source_id, target_id)
    swap = ->(ids) { ids.map { it == source_id ? target_id : it } }
    rewritten(tag_ids: swap.call(tag_ids), split_tag_ids: swap.call(split_tag_ids))
  end

  # A deleted tag leaves both lists, even the split's last one (grilling 62).
  def without_tag(id) = rewritten(tag_ids: tag_ids - [ id ], split_tag_ids: split_tag_ids - [ id ])

  # A deleted group leaves its split with no group (grilling 63).
  def without_group = rewritten(group_id: nil)

  private
    def rewritten(**changes) = self.class.new(**to_h, **changes, runnable: false)
end
