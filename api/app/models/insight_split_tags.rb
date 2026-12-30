# The tags one Insight splits by ({id, name, colour}, A–Z the Polish way), read through its user, with the check that its
# filter tags are the user's too, in one statement whichever the split. Another user's or a gone tag or group is a 404
# (Tag::NotFound, TagGroup::NotFound) rather than an answer of nothing.
class InsightSplitTags
  def initialize(user, insight)
    @user = user
    @insight = insight
  end

  def load
    case @insight.split
    in "none"
      refuse_foreign_tags(@user.tags.where(id: @insight.tag_ids).count) if @insight.tag_ids.any?
      []
    in "group" then group_tags
    in "tags" then picked_tags
    in "all_tags" then all_tags
    end
  end

  private
    # The group's tags, read at each run so a tag moved in or out counts from the next one, each row carrying how many filter
    # tags are the user's. No row: the group is gone or not the user's; an empty group is one row of NULLs.
    def group_tags
      rows = in_polish_order(@user.tag_groups.where(id: @insight.group_id).left_joins(:tags)).pluck(owned_tag_count, "tags.id", "tags.name", "tags.colour")
      raise TagGroup::NotFound if rows.empty?

      refuse_foreign_tags(rows.first.first)
      rows.filter_map { |_, id, name, colour| { id:, name:, colour: } if id }
    end

    # The picked tags through the user, each row carrying how many filter tags are the user's; one missing is a 404.
    def picked_tags
      rows = in_polish_order(@user.tags.where(id: @insight.split_tag_ids)).pluck(owned_tag_count, :id, :name, :colour)
      raise Tag::NotFound if rows.size < @insight.split_tag_ids.size

      refuse_foreign_tags(rows.first.first)
      rows.map { |_, id, name, colour| { id:, name:, colour: } }
    end

    # Every tag the user has, read at each run so a new tag counts from the next one. No row carries no count, but a user
    # with no tags owns none of the filter's either.
    def all_tags
      rows = in_polish_order(@user.tags).pluck(owned_tag_count, :id, :name, :colour)
      refuse_foreign_tags(rows.first&.first || 0)
      rows.map { |_, id, name, colour| { id:, name:, colour: } }
    end

    # Arel.sql: a fixed collation string, nothing sent.
    def in_polish_order(tags) = tags.order(Arel.sql('tags.normalized_name COLLATE "pl-x-icu"'), "tags.id")

    # Raw SQL: a scalar subquery ActiveRecord can't select alongside. sanitize_sql_array quotes the ids into it; none is IN (NULL), 0.
    def owned_tag_count
      Arel.sql(ActiveRecord::Base.sanitize_sql_array([ "(SELECT COUNT(*) FROM tags WHERE tags.user_id = :user AND tags.id IN (:ids))",
                                                       { user: @user.id, ids: @insight.tag_ids } ]))
    end

    def refuse_foreign_tags(owned)
      raise Tag::NotFound if owned < @insight.tag_ids.size
    end
end
