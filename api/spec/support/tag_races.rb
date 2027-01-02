# What the other write holds in a tag race (see ConcurrentWrite), in the order the app takes the same locks.
module TagRaces
  # As Tag#merge_into! does once it has moved the links: both tags locked in id order, the source gone.
  def merge_away(holder, tag, into:)
    holder.select_values("SELECT id FROM tags WHERE id IN ($1, $2) ORDER BY id FOR UPDATE", "Lock", [ tag.id, into.id ])
    holder.exec_query("DELETE FROM tags WHERE id = $1", "Delete", [ tag.id ])
  end

  # A merge's first step: both tags locked in id order.
  def lock_tags(holder, *tags)
    holder.select_values("SELECT id FROM tags WHERE id = ANY($1::bigint[]) ORDER BY id FOR UPDATE", "Lock", [ "{#{tags.map(&:id).join(",")}}" ])
  end

  # Then, as Tag#merge_into! moves a record's links: its row locked and linked to the target, the source gone.
  def carry(holder, record, source, target)
    lock_and_add(holder, target, record)
    holder.exec_query("DELETE FROM tags WHERE id = $1", "Merge", [ source.id ])
  end

  # A tag write on a transaction or subscription: its row locked, then the tag linked through the table :tags goes through.
  # Table and column names come from the models, so the interpolation sends nothing.
  def lock_and_add(holder, tag, record)
    links = record.class.reflect_on_association(:tags).through_reflection
    holder.select_value("SELECT id FROM #{record.class.table_name} WHERE id = $1 FOR UPDATE", "Lock", [ record.id ])
    holder.exec_query("INSERT INTO #{links.klass.table_name} (#{links.foreign_key}, tag_id, created_at) VALUES ($1, $2, now())", "Link", [ record.id, tag.id ])
  end
end

RSpec.configure { |config| config.include TagRaces, type: :model }
