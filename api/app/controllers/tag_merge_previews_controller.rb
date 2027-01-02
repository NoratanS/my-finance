# What folding one of the signed-in user's tags into another would do (GLOSSARY: Merge). Either tag being another
# user's is a 404.
class TagMergePreviewsController < ApplicationController
  def show
    source = Current.user.tags.find(params.expect(:tag_id))
    preview = source.merge_preview(Current.user.tags.find(whole_id(params.expect(:into))))
    render json: TagMergePreviewResource.new(preview).serialize
  end
end
