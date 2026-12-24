# A broken plan must still obey every combination rule except the split its missing names explain.
class Backup::Plan
  include Backup::Fields

  def initialize(ids, path)
    @ids = ids
    @path = path
  end

  def validate!(row)
    row["created_at"] = timestamp(row["created_at"], "created_at")
    row["pinned_at"] = timestamp(row["pinned_at"], "pinned_at") unless row["pinned_at"].nil?
    validate_plan(row["query"], row["broken"])
  end

  private
    def validate_plan(query, broken)
      plan = stored_plan(query)
      check_references(plan)
      check_broken(plan, broken) unless broken.nil?
      Insight.new(**runnable_fields(plan, broken))
    rescue Insight::Unknown => error
      invalid("query.#{error.message}", "Invalid insight plan")
    end

    def stored_plan(query)
      keys!(query, [ "v", *Insight.members.map(&:to_s) ])
      invalid("query.v") unless query["v"].is_a?(Integer)
      plan = Insight.stored(query)
      invalid("query", "Duplicate tag") unless plan.to_stored.stringify_keys == query
      plan
    end

    def check_references(plan)
      (plan.tag_ids | plan.split_tag_ids).each { reference("tags", it, "query") }
      reference("tag_groups", plan.group_id, "query.group_id") if plan.group_id
    end

    def check_broken(plan, broken)
      keys!(broken, [], %w[ tags split_tags group ])
      invalid("broken") if broken.empty?
      deleted_tags(plan, broken)
      former_group(plan, broken["group"]) if broken.key?("group")
    end

    def deleted_tags(plan, broken)
      if broken.key?("tags")
        invalid("broken.tags") if plan.untagged
        deleted_names(broken["tags"], Transaction::MAX_TAGS - plan.tag_ids.size)
      end
      if broken.key?("split_tags")
        invalid("broken.split_tags") unless plan.split == "tags"
        deleted_names(broken["split_tags"], Insight::MAX_SPLIT_TAGS - plan.split_tag_ids.size)
      end
    end

    def deleted_names(names, limit)
      invalid("broken") unless names.is_a?(Array) && names.size.between?(1, limit)
      names.each { name(it, 40) }
    end

    def former_group(plan, group)
      invalid("broken.group") unless plan.split == "group" && plan.group_id.nil?
      keys!(group, %w[ name tag_ids ])
      name(group["name"], 40)
      ids = group["tag_ids"]
      invalid("broken.group.tag_ids") unless ids.is_a?(Array) && ids.uniq == ids
      ids.each { reference("tags", it, "broken.group.tag_ids") }
    end

    # Check the other fields as a plan without a split only when deletion removed its last target.
    def runnable_fields(plan, broken)
      missing = broken&.key?("group") || (broken&.key?("split_tags") && plan.split_tag_ids.empty?)
      invalid("broken") if missing && plan.untagged
      missing ? plan.to_h.merge(split: "none") : plan.to_h
    end
end
