# Runs the pending migrations on a copy of real data and names every table and column whose existing data they changed or
# removed (ADR 0025). A migration that means to says so in its file, and only what it names may change:
#
#   # Changes data: holdings.asset_class, tags
class MigrationRehearsal
  class Refused < StandardError; end

  LOCAL = %w[ 127.0.0.1 localhost ].freeze
  DECLARED = /^\s*# Changes data: (\w+(?:\.\w+)?(?:, \w+(?:\.\w+)?)*)/

  def initialize(pool = ActiveRecord::Base.connection_pool, migrations: pool.migration_context)
    @pool, @migrations = pool, migrations
  end

  # Returns how many migrations ran. Refused lists names only, never values: the deploy's log is public.
  def run!
    refuse_unless_local
    pending, before = unapplied, fingerprint
    migrate
    undeclared = changed(before, fingerprint) - declared(pending, before.keys)
    raise Refused, "These would change or lose existing data: #{undeclared.join(", ")}. If that's meant, say so in the migration: # Changes data: …" if undeclared.any?

    pending.size
  end

  # Per table its row count, and per column a sum of hashes, each of a row's key and value. A sum has no order, so only
  # another value, or another row holding it, changes it.
  def fingerprint
    connection.schema_cache.clear!
    connection.tables.excluding("schema_migrations", "ar_internal_metadata").flat_map { prints_of(it) }.to_h
  end

  private
    def connection = @pool.lease_connection

    def unapplied
      done = @migrations.get_all_versions
      @migrations.migrations.reject { done.include?(it.version) }
    end

    # The class only: Postgres quotes the row a statement failed on.
    def migrate
      @migrations.migrate
    rescue StandardError => error
      raise Refused, "A migration fails on real data (#{(error.cause || error).class}). To see why, rehearse it on your own machine: docs/data-safety.md", cause: nil
    end

    def refuse_unless_local
      host = @pool.db_config.host || URI(@pool.db_config.url.to_s).host
      raise Refused, "Only on a copy on this machine, not #{host}" unless LOCAL.include?(host)
    end

    def prints_of(name)
      columns = connection.columns(name).map(&:name)
      count, *sums = connection.select_rows(counts_and_sums(Arel::Table.new(name), columns)).first
      [ [ name, count ], *columns.map { "#{name}.#{it}" }.zip(sums) ]
    end

    def counts_and_sums(table, columns)
      key = connection.primary_keys(table.name).map { table[it] }
      table.project(Arel.star.count, *columns.map { hash_sum(key, table[it]) })
    end

    # CONCAT_WS skips a NULL, so whether there is one goes in too.
    def hash_sum(key, column)
      text = function("CONCAT_WS", Arel.sql("'|'"), *key, column.eq(nil), column)
      hash = function("hashtextextended", text, Arel.sql("0"))
      function("SUM", function("CAST", Arel::Nodes::As.new(hash, Arel.sql("numeric"))))
    end

    def function(name, *arguments) = Arel::Nodes::NamedFunction.new(name, arguments)

    # A dropped table takes its columns with it, so it is named alone.
    def changed(before, after)
      names = before.keys.reject { after.key?(it) && after[it] == before[it] }
      names.reject { |name| name.include?(".") && names.include?(name.split(".").first) }
    end

    def declared(pending, names)
      stated = pending.flat_map { File.read(it.filename).scan(DECLARED).flatten }.flat_map { it.split(", ") }
      names.select { |name| stated.include?(name) || stated.include?(name.split(".").first) }
    end
end
