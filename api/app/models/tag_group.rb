# GLOSSARY: Tag group. Starts empty; deleting it leaves its tags in no group (the foreign key nullifies them).
class TagGroup < ApplicationRecord
  # Another user's or a gone group named by a question, so the page can tell it from a missing tag.
  class NotFound < StandardError; end

  belongs_to :user
  has_many :tags # rubocop:disable Rails/HasManyOrHasOneDependent

  include TagName

  def taken_message
    "A group named “#{name}” already exists. Pick another name."
  end
end
