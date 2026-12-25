# GLOSSARY: Backup. One snapshot, one query per table. Only timestamps that carry ledger history survive.
class Backup
  FORMAT = "my-finance-backup".freeze
  AMOUNTS = "integer minor units (1/100 of the currency); a transaction’s kind gives its sign".freeze
  # Export and import share a column allowlist in dependency order. IDs and links are always assigned separately.
  COLUMNS = {
    "tag_groups" => %w[ name ],
    "tags" => %w[ name colour tag_group_id ],
    "subscriptions" => %w[ name price cadence next_charge_on charge_day status cancelled_from notes ],
    "transactions" => %w[ date kind amount description subscription_id charge_due_on advanced_next_charge_to ],
    "budgets" => %w[ tag_id starts_on ends_on amount ],
    "saved_insights" => %w[ name query broken pinned_at created_at ],
    "investment_accounts" => %w[ name kind currency contributions_year contributions self_employed ],
    "holdings" => %w[ investment_account_id name asset_class value valued_on symbol isin annual_rate_bps paid_in paid_in_since paid_in_regularly ]
  }.freeze
  COLLECTIONS = COLUMNS.keys.freeze
  LINKS = { "subscriptions" => [ SubscriptionTag, "subscription_id" ], "transactions" => [ TransactionTag, "transaction_id" ] }.freeze

  def self.fields(collection)
    fields = [ "id", *COLUMNS.fetch(collection) ]
    fields << "tag_links" if LINKS.key?(collection)
    fields
  end

  def initialize(user)
    @user = user
  end

  def to_h
    User.transaction(isolation: :repeatable_read) do
      # ActiveRecord supports isolation levels but has no read-only transaction option.
      User.connection.execute("SET TRANSACTION READ ONLY")
      @user.reload
      { format: FORMAT, version: 2, exported_at: Time.current.utc.iso8601(6), amounts: AMOUNTS, account: }.merge(ledger)
    end
  end

  private
    def account = { email: @user.email, currency: @user.currency, time_zone: @user.time_zone }

    def ledger
      COLLECTIONS.index_with do |table|
        scope = @user.public_send(table)
        order = table == "transactions" ? %i[ date id ] : [ :id ]
        records = rows(scope.order(*order), table)
        add_links(records, scope, table) if LINKS.key?(table)
        records
      end.symbolize_keys
    end

    def rows(scope, table)
      columns = [ :id, *COLUMNS.fetch(table).map(&:to_sym) ]
      scope.pluck(*columns).map do |values|
        row = columns.zip(values).to_h
        %i[ created_at pinned_at ].each { |key| row[key] = row[key].utc.iso8601(6) if row[key] }
        clear_unknown_history(row) if table == "transactions"
        row
      end
    end

    def clear_unknown_history(row)
      return if Transaction.known_payment?(row[:charge_due_on], row[:advanced_next_charge_to])

      row[:charge_due_on] = row[:advanced_next_charge_to] = nil
    end

    def add_links(records, scope, table)
      model, owner = LINKS.fetch(table)
      links = tag_links(model.where(owner => scope.select(:id)), owner)
      records.each { it[:tag_links] = links[it[:id]] }
    end

    def tag_links(joins, owner)
      links = Hash.new { |hash, id| hash[id] = [] }
      joins.order(owner, :tag_id).pluck(owner, :tag_id, :created_at).each do |id, tag_id, time|
        links[id] << { tag_id:, created_at: time.utc.iso8601(6) }
      end
      links
    end
end
