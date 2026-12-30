# GLOSSARY: Tag group. Starts empty; deleting it leaves its tags in no group (the foreign key nullifies them).
class TagGroup < ApplicationRecord
  # Another user's or a gone group named by a question, so the page can tell it from a missing tag.
  class NotFound < ApplicationError
    problem :not_found, "A tag group was deleted elsewhere", type: "tag-group-not-found"
  end

  belongs_to :user
  has_many :tags # rubocop:disable Rails/HasManyOrHasOneDependent

  include TagName

  # Before the foreign key moves its tags to no group, while they can still be named.
  before_destroy :break_saved_insights

  def taken_message
    "A group named “#{name}” already exists. Pick another name."
  end

  private
    # Locks as a merge does, tag rows before saved rows: the group (a save key-shares it), then its tags with the lock the
    # nullify takes, in id order, then the saved rows. Each plan splitting by it keeps its name and its tags A–Z (grilling 63).
    def break_saved_insights
      lock!
      former = { "name" => name, "tag_ids" => tag_ids_a_to_z(tags.order(:id).lock("FOR NO KEY UPDATE").ids) }
      user.saved_insights.splitting_by(id).order(:id).lock.each { it.forget_group(former) }
    end

    def tag_ids_a_to_z(ids) = Tag.where(id: ids).order(Arel.sql('normalized_name COLLATE "pl-x-icu"'), :id).ids
end
