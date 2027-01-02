# Only after Validator and the empty-ledger check. Never look up a file ID in the database.
class Backup::Writer
  def initialize(user, file)
    @user = user
    @file = file
    @ids = {}
    @forgotten = Set.new
  end

  def write!
    Backup::COLLECTIONS.each { write_collection(it) }
  end

  private
    def write_collection(table)
      records = @file.fetch(table).sort_by { it["id"] }
      scope = insertion_scope(table)
      @ids[table] = id_map(scope.klass, records.pluck("id"))
      records.each_slice(1_000) do |batch|
        insert(scope, batch.map { attributes(table, it) })
        write_links(table, batch) if Backup::LINKS.key?(table)
      end
    end

    # A connection that knew only a tiny ledger would keep checking each link's foreign key with a full scan.
    def forget_plans(table)
      User.connection.execute("DISCARD PLANS") if @forgotten.add?(table)
    end

    def insertion_scope(table)
      # Rails cannot bulk insert through an association. Both tables get their reserved account IDs below.
      case table
      when "holdings" then Holding.all
      when "investment_plans" then InvestmentPlan.all
      else @user.public_send(table)
      end
    end

    # ActiveRecord cannot reserve sequence values in bulk. Allocate in source ID order for date and pin tie-breaks.
    def id_map(model, ids)
      return {} if ids.empty?

      sql = "SELECT nextval($1::regclass) FROM generate_series(1, $2::integer)"
      reserved = model.connection.select_values(sql, "Reserve backup IDs", [ model.sequence_name, ids.size ])
      ids.zip(reserved).to_h
    end

    def attributes(table, row)
      attrs = row.slice(*Backup::COLUMNS.fetch(table))
      attrs["id"] = @ids.fetch(table).fetch(row["id"])
      attrs["normalized_name"] = row["normalized_name"] if row.key?("normalized_name")
      remap(attrs, "investment_account_id", "investment_accounts")
      remap(attrs, "investment_plan_id", "investment_plans")
      remap(attrs, "subscription_id", "subscriptions")
      remap(attrs, "tag_group_id", "tag_groups")
      remap(attrs, "tag_id", "tags")
      remap_plan(attrs) if table == "saved_insights"
      attrs
    end

    def remap(row, key, table)
      row[key] = @ids.fetch(table).fetch(row[key]) if row[key]
    end

    def remap_plan(row)
      query = row["query"]
      remap(query, "group_id", "tag_groups")
      lists = [ query["tag_ids"], query["split_tag_ids"], row.dig("broken", "group", "tag_ids") ]
      lists.compact.each { |ids| ids.map! { @ids.fetch("tags").fetch(it) } }
    end

    def write_links(table, batch)
      forget_plans(table)
      model, key = Backup::LINKS.fetch(table)
      links = batch.flat_map do |row|
        id = @ids.fetch(table).fetch(row["id"])
        row["tag_links"].map do |link|
          { key => id, "tag_id" => @ids.fetch("tags").fetch(link["tag_id"]), "created_at" => link["created_at"] }
        end
      end
      insert(model, links) if links.any?
    end

    def insert(scope, rows)
      # Bulk statements contain literal descriptions and names. Keep them out of the SQL log.
      Rails.logger.silence do
        scope.insert_all!(rows, returning: false) # rubocop:disable Rails/SkipsModelValidations -- validated together before locking
      end
    end
end
