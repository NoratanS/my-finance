# The signed-in user's own tags (GLOSSARY: Tag).
class TagsController < ApplicationController
  # Each field a tag takes, with the check its value must pass; group_id is read as the group itself.
  FIELDS = { name: :expect_string, colour: :colour, group_id: :optional_group }.freeze

  def index
    totals = TagTotals.new(Current.user, period: params[:period])
    # By hand, not Alba's root_key: the groups sit beside the tags, and Alba offers only data and meta.
    render json: { data: TagResource.new(totals.tags).to_h, groups: TagGroupSummaryResource.new(totals.groups).to_h, meta: totals.meta }
  end

  # Another user's tag is a 404; the period only steers Often with.
  def show
    period = params[:period]
    detail = TagDetail.find(Current.user, params.expect(:id), period:)
    render json: TagDetailResource.new(detail).serialize
  end

  def create
    tag = Current.user.tags.add!(**grouped(fields(FIELDS)))
    render json: TagResource.new(tag).serialize, status: :created
  end

  # The answer carries this month's totals, as the index would.
  def update
    tag = Current.user.tags.find(params.expect(:id)).edit!(**changes)
    render json: TagResource.new(tag).serialize
  end

  # Its transactions stay: the foreign key drops only their links to it.
  def destroy
    Current.user.tags.find(params.expect(:id)).destroy!
    head :no_content
  end

  private
    # Optional, so absent or null is no colour, but a hash, array or number is a 400, not a 422.
    def colour(name)
      params[name].tap { raise ActionController::ParameterMissing, name unless it.nil? || it.is_a?(String) }
    end

    # Absent or null is no group; another user's group is a 404, and anything but an integer a 400.
    def optional_group(name)
      params[name].then do |id|
        raise ActionController::ParameterMissing, name unless id.nil? || id.is_a?(Integer)

        id && Current.user.tag_groups.find(id)
      end
    end

    # Only the fields sent, so a sent null colour or group_id clears it.
    def changes
      grouped(changed(FIELDS)).presence || raise(ActionController::ParameterMissing, :tag)
    end

    # A tag holds its group, not the id sent.
    def grouped(fields)
      fields.transform_keys(group_id: :tag_group)
    end
end
