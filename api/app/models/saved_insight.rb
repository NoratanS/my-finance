# GLOSSARY: Saved insight. `query` holds the plan in the API's keys, defaults written out, with its version (`v`, Insight#to_stored);
# `broken` is set when a tag or group it
# named is deleted (M6-07). Only save_plan! and replan! check the plan, so a pin, or a merge or delete rewriting it, saves a plan
# that no longer runs as it stands.
class SavedInsight < ApplicationRecord
  MAX_PER_USER = 50
  MAX_PINNED = 4
  # Each list of tag ids a plan holds, by the key broken names its deleted tags under.
  TAG_LISTS = { "tags" => "tag_ids", "split_tags" => "split_tag_ids" }.freeze

  belongs_to :user

  scope :pinned, -> { where.not(pinned_at: nil) }
  # What a tag's details count: plans filtering or splitting by it (grilling 66). Bound jsonb containment, which
  # ActiveRecord can't express.
  scope :counting_tag, ->(id) { where("query @> ?", { tag_ids: [ id ] }.to_json).or(where("query @> ?", { split_tag_ids: [ id ] }.to_json)) }
  # What a group delete breaks.
  scope :splitting_by, ->(group_id) { where("query @> ?", { group_id: }.to_json) }
  # What a merge or delete of the tag rewrites: those, and a broken plan whose deleted group held it.
  scope :naming_tag, ->(id) { counting_tag(id).or(where("broken @> ?", { group: { tag_ids: [ id ] } }.to_json)) }
  # Pinned first in pin order, as the dashboard shows them, then the rest newest first (grilling 53).
  scope :in_list_order, -> { order(arel_table[:pinned_at].asc.nulls_last, created_at: :desc, id: :desc) }

  normalizes :name, with: ->(name) { name.strip }

  validates :name, presence: true, length: { maximum: 60 }
  # Postgres text can't hold NUL; refuse it as a field error instead of a 500, as Subscription does.
  validate { errors.add(:name, "can’t contain a NUL character") if name&.include?("\u0000") }
  # Skipped for a NUL, which the lookup itself would raise on.
  validates :name, uniqueness: { scope: :user_id, case_sensitive: false, message: ->(saved, _) { saved.taken_message } },
                   unless: -> { name&.include?("\u0000") }

  def pinned? = pinned_at.present?

  # The stored plan as the API shows it: the version is how the row is kept, not part of the plan.
  def self.shown(query) = query.except("v")

  def plan = Insight.stored(query)

  # Create: the plan checked and its tags and group held, then the user locked so the count can't race past the cap.
  def save_plan!(name:, plan:)
    transaction do
      hold(plan)
      user.lock!
      refuse_past_the_cap
      update!(name:, query: plan.to_stored, broken: nil)
    end
    self
  rescue ActiveRecord::RecordNotUnique
    # Another save took the name after the check: the index refuses it, answered as the check would.
    refused(:name, taken_message)
  end

  def rename!(name)
    with_lock { update!(name:) }
  rescue ActiveRecord::RecordNotUnique
    refused(:name, taken_message)
  end

  # A fix for a broken plan (grilling 64): checked and held as on create; it runs again, so it is no longer broken. A name
  # sent with it (the fixed plan's title, for a name that was the old one's) is taken only if valid and free: the fix never
  # fails on its name.
  def replan!(plan, name: nil)
    transaction do
      hold(plan)
      lock!
      self.name = name if name && renamable?(name)
      update!(query: plan.to_stored, broken: nil)
    end
    self
  end

  # The plan isn't checked, so a broken insight can still be unpinned. The user is locked first, so two pins racing for
  # the last place are counted one after the other. Pinning a pinned one keeps its place.
  def pin!(pinned)
    transaction do
      user.lock!
      lock!
      next if pinned == pinned?

      refused(:pinned, "Up to four insights can be pinned.") if pinned && user.saved_insights.pinned.count >= MAX_PINNED
      update!(pinned_at: pinned ? Time.current : nil)
    end
    self
  end

  # GLOSSARY: Merge. The plan swaps the source for the target (Insight#with_tag_swapped); broken or not, it stays so.
  def swap_tag(source_id, target_id)
    swap = ->(ids) { ids.map { it == source_id ? target_id : it }.uniq }
    update!(query: plan.with_tag_swapped(source_id, target_id).to_stored, broken: broken && broken.merge(former_group(swap)))
  end

  # The tag is deleted: it leaves the plan and is named in broken (tags or split_tags, by the list that held it); a deleted
  # group's former tags drop it unnamed (grilling 62).
  def forget_tag(tag)
    lose = ->(ids) { ids - [ tag.id ] }
    update!(query: plan.without_tag(tag.id).to_stored, broken: naming(tag, (broken || {}).merge(former_group(lose))).presence)
  end

  # The group it splits by is deleted: the plan keeps its split with no group, and broken keeps what the group was (grilling 63).
  def forget_group(former)
    update!(query: plan.without_group.to_stored, broken: (broken || {}).merge("group" => former))
  end

  # Names the insight already saved, as it was typed, rather than the attempt that differs only in letter case.
  def taken_message
    taken = user.saved_insights.where.not(id:).find_by(self.class.arel_table[:name].lower.eq(name.downcase))
    "You already have an insight named “#{taken&.name || name}”."
  end

  private
    # Key-shares the plan's tags in one id-ordered pass (as Tag#merge_into! takes them), then its group, so a delete or merge
    # waits for this write or wins and leaves the id missing: another user's or a gone one is a 404.
    def hold(plan)
      user.tags.hold!(plan.tag_ids | plan.split_tag_ids)
      return if plan.group_id.nil?

      raise TagGroup::NotFound unless user.tag_groups.where(id: plan.group_id).lock("FOR KEY SHARE").exists?
    end

    # What is broken, with the tag's name added under each list of the plan that held it.
    def naming(tag, gone)
      TAG_LISTS.each { |name, list| gone[name] = [ *gone[name], tag.name ] if Array(query[list]).include?(tag.id) }
      gone
    end

    # A deleted group's former tags passed through change; none when no group was deleted.
    def former_group(change)
      group = broken&.dig("group")
      group ? { "group" => group.merge("tag_ids" => change.call(group["tag_ids"])) } : {}
    end

    def renamable?(name)
      SavedInsight.new(user:, name:, query:).tap(&:validate).errors[:name].empty? &&
        !user.saved_insights.where.not(id:).exists?([ "lower(name) = lower(?)", name.strip ])
    end

    def refuse_past_the_cap
      return if user.saved_insights.count < MAX_PER_USER

      refused(:base, "You have #{MAX_PER_USER} saved insights. Delete one to save another.")
    end

    def refused(field, message)
      errors.add(field, message)
      raise ActiveRecord::RecordInvalid, self
    end
end
