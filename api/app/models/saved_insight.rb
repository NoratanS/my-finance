# GLOSSARY: Saved insight. `query` holds the plan in the API's keys, defaults written out; `broken` is set when a tag or group it
# named is deleted (M6-07). Only save_plan! and replan! check the plan, so a pin, or a merge or delete rewriting it, saves a plan
# that no longer runs as it stands.
class SavedInsight < ApplicationRecord
  MAX_PER_USER = 50
  MAX_PINNED = 4

  belongs_to :user

  scope :pinned, -> { where.not(pinned_at: nil) }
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

  # Create: the plan checked and its tags and group held, then the user locked so the count can't race past the cap.
  def save_plan!(name:, plan:)
    transaction do
      hold(plan)
      user.lock!
      refuse_past_the_cap
      update!(name:, query: plan.to_h, broken: nil)
    end
    self
  rescue ActiveRecord::RecordNotUnique
    # Another save took the name after the check: the index refuses it, answered as the check would.
    refused(:name, taken_message)
  end

  # A fix for a broken plan (grilling 64): checked and held as on create; it runs again, so it is no longer broken.
  def replan!(plan)
    transaction do
      hold(plan)
      lock!
      update!(query: plan.to_h, broken: nil)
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

    def refuse_past_the_cap
      return if user.saved_insights.count < MAX_PER_USER

      refused(:base, "You have #{MAX_PER_USER} saved insights. Delete one to save another.")
    end

    def refused(field, message)
      errors.add(field, message)
      raise ActiveRecord::RecordInvalid, self
    end
end
