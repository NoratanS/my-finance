# Where a user's rows live, read afresh from the schema, so a table added later can't be left out of the backup or
# outlive an account deletion.
module UserOwnedTables
  # Not entered by the user: a sign-in, and the admin's invites naming other people's emails (grilling 25).
  NOT_BACKED_UP = %w[ sessions invites ].freeze

  # Columns a backup row leaves out, as they aren't entered by the user: a new column fails the spec until the
  # backup carries it or it is listed here.
  DERIVED_COLUMNS = {
    "tags" => %w[ normalized_name ], # the name, folded for uniqueness
    "tag_groups" => %w[ normalized_name ],
    "subscriptions" => %w[ charge_day ], # where a step lands, read from the first next charge
    "transactions" => %w[ advanced_next_charge_to ], # where Mark as paid moved the next charge, to undo it
    "saved_insights" => %w[ pinned_at ], # carried as pinned
    "transaction_tags" => %w[ id ], # a join row is its pair of ids
    "subscription_tags" => %w[ id ]
  }.freeze
  # Left out of every row: the user's key (the backup is theirs) and timestamps (grilling 25).
  DERIVED_EVERYWHERE = %w[ user_id created_at updated_at ].freeze

  # Tables with an FK to users, then tables with an FK to one of those, and so on, so join tables count too.
  def self.names(left_out: [])
    owned = [ "users" ]
    loop do
      more = (connection.tables - owned - left_out).select { |table| targets(table).intersect?(owned) }
      return (owned - [ "users" ]).sort if more.empty?

      owned += more
    end
  end

  # What the backup misses for the table: a list of its own holding exactly the user's rows, or, for a table hanging off
  # another one (a join table), `<other>_ids` on the owner's rows adding up to its rows.
  def self.gaps(table, user, backup)
    user_key = connection.foreign_keys(table).find { it.to_table == "users" }
    user_key ? own_list_gaps(table, user_key.column, user, backup) : nested_gaps(table, backup)
  end

  # Columns of the table neither carried by the backup nor derived: a list's row keys, or a join table's pair of ids.
  def self.column_gaps(table, backup)
    carried = backup.key?(table) ? backup[table].first.to_h.keys : placement(table, backup).to_a.map(&:column)
    left_out = connection.columns(table).map(&:name) - carried - DERIVED_EVERYWHERE - DERIVED_COLUMNS.fetch(table, [])
    left_out.map { "#{table}.#{it}: not in the backup, nor on the derived list" }
  end

  def self.own_list_gaps(table, column, user, backup)
    return [ "#{table}: the backup has no #{table} list" ] unless backup.key?(table)

    held = count(table, column => user.id)
    return [ "#{table}: seed a row for this check" ] if held.zero?

    backup[table].size == held ? [] : [ "#{table}: the backup lists #{backup[table].size} of the user's #{held}" ]
  end

  def self.nested_gaps(table, backup)
    owner, other = placement(table, backup)
    return [ "#{table}: no backup list carries its ids (#{targets(table).join(', ')})" ] unless owner

    held = count(table, owner.column => backup[owner.to_table].pluck("id"))
    carried = backup[owner.to_table].sum { it[ids_key(other)].size }
    carried == held && held.positive? ? [] : [ "#{table}: the backup carries #{carried} of the user's #{held}" ]
  end

  # The FK to the list whose rows carry the table's ids, and the FK those ids follow: transaction_tags → transactions, tags.
  def self.placement(table, backup)
    keys = connection.foreign_keys(table).select { names.include?(it.to_table) }
    keys.permutation(2).find { |owner, other| backup[owner.to_table]&.first&.key?(ids_key(other)) }
  end

  def self.ids_key(foreign_key) = "#{foreign_key.to_table.singularize}_ids"

  def self.targets(table) = connection.foreign_keys(table).map(&:to_table)

  def self.count(table, conditions) = Arel::Table.new(table).then { connection.select_value(it.project(Arel.star.count).where(where(it, conditions))) }

  def self.where(arel, conditions) = conditions.map { |column, value| arel[column].in(Array(value)) }.reduce(:and)

  def self.connection = ActiveRecord::Base.connection
end
