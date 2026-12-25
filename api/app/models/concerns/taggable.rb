# A record carrying up to MAX_TAGS of its user's tags through a link table: a transaction or a subscription.
module Taggable
  extend ActiveSupport::Concern

  MAX_TAGS = 5

  # Tags, then the row, as Tag.hold takes them; the row lock makes a concurrent write wait, so the re-count sees its links too.
  def retag!(tag_ids)
    write_with_tags!(tag_ids) { nil }
    self
  end

  private
    # Tags, then the row once it exists, then the block's field writes and the links, in one DB transaction, so a refused
    # tag set saves no field either. Writing the row first would deadlock against a merge, which locks tags, then rows.
    def write_with_tags!(tag_ids)
      transaction do
        wanted = user.tags.hold!(tag_ids) unless tag_ids.nil?
        lock! if persisted?
        yield
        relink!(wanted) unless wanted.nil?
      end
    end

    # Call with the tags held and the row locked. Only changed links are written, so a kept tag's created_at (its last
    # use) survives an edit; the limit is counted after, so links a concurrent write added count too.
    def relink!(wanted)
      current = tag_links.pluck(:tag_id)
      tag_links.where(tag_id: current - wanted).delete_all
      (wanted - current).each { tag_links.create!(tag_id: it) }
      refuse_tags_over_limit
      tags.reset
    end

    # The links :tags goes through (transaction_tags, subscription_tags), so each model names its table once.
    def tag_links
      public_send(self.class.reflect_on_association(:tags).options.fetch(:through))
    end

    def refuse_tags_over_limit
      return if tag_links.count <= MAX_TAGS

      errors.add(:tag_ids, "can’t be more than #{MAX_TAGS}")
      raise ActiveRecord::RecordInvalid, self
    end
end
