# The live FK closure guards both account deletion and the backup (ADR 0017).
module UserOwnedTables
  NOT_BACKED_UP = %w[ sessions invites exchange_rates exchange_rate_refreshes import_quotas ].freeze

  # No blanket exclusions. Even a new column on an excluded table needs a decision.
  # user_id comes from the session. updated_at is write bookkeeping, never displayed or sorted.
  EXEMPT = {
    "users" => %w[ id password_digest admin created_at updated_at ], # The destination keeps its login and account history.
    "sessions" => %w[ id user_id ip_address user_agent created_at updated_at ], # Device sign-ins stay with the login.
    "invites" => %w[ id email token_digest expires_at accepted_at created_by_id created_at updated_at ], # Admin credentials for others.
    "exchange_rates" => %w[ id currency pln_per_unit effective_on fetched_at created_at updated_at ], # Shared public NBP data.
    "exchange_rate_refreshes" => %w[ id retry_at created_at updated_at ], # Shared refresh schedule.
    "import_quotas" => %w[ id user_id day attempts busy_until created_at updated_at ], # Import rate limits stay with the destination login.
    "investment_accounts" => %w[ user_id created_at updated_at ], # The destination owns the account. IDs keep entry order.
    "holdings" => %w[ created_at updated_at ], # valued_on records the valuation date.
    "tag_groups" => %w[ user_id normalized_name created_at updated_at ], # Name determines uniqueness and list order.
    "tags" => %w[ user_id normalized_name created_at updated_at ], # Fold the name again. Links determine recent use.
    "transactions" => %w[ user_id created_at updated_at ], # Ordered by date and id, creation time never shown.
    "subscriptions" => %w[ user_id created_at updated_at ], # Listed by status, due date and id.
    "budgets" => %w[ user_id created_at updated_at ], # Only the budget period is shown.
    "saved_insights" => %w[ user_id updated_at ],
    "transaction_tags" => %w[ id ], # The transaction and tag identify the link.
    "subscription_tags" => %w[ id ] # The subscription and tag identify the link.
  }.freeze

  LINKS = { "transaction_tags" => "transactions", "subscription_tags" => "subscriptions" }.freeze

  def self.names(left_out: [])
    owned = [ "users" ]
    loop do
      more = (connection.tables - owned - left_out).select { |table| targets(table).intersect?(owned) }
      return (owned - [ "users" ]).sort if more.empty?

      owned += more
    end
  end

  def self.gaps(table, user, backup)
    if (owner = LINKS[table])
      held = count(table, owner.singularize.foreign_key => user.public_send(owner).ids)
      carried = links(backup, owner).size
    else
      held = count(table, ownership(table, user))
      carried = backup[table]&.size
    end
    carried == held && held.positive? ? [] : [ "#{table}: the backup carries #{carried} of the user's #{held}" ]
  end

  def self.ownership(table, user)
    return { "investment_account_id" => user.investment_accounts.ids } if table == "holdings"

    { "user_id" => user.id }
  end

  def self.column_gaps(table, backup)
    missing = connection.columns(table).map(&:name) - carried_columns(table, backup) - EXEMPT.fetch(table, [])
    missing.map { "#{table}.#{it}: not exported or explicitly exempted" }
  end

  def self.carried_columns(table, backup)
    return backup.fetch("account").keys if table == "users"
    return backup[table]&.first.to_h.keys unless (owner = LINKS[table])

    [ owner.singularize.foreign_key, *links(backup, owner).first.to_h.keys ]
  end

  def self.links(backup, owner) = backup.fetch(owner, []).flat_map { it.fetch("tag_links", []) }

  def self.targets(table) = connection.foreign_keys(table).map(&:to_table)

  def self.count(table, conditions) = Arel::Table.new(table).then { connection.select_value(it.project(Arel.star.count).where(where(it, conditions))) }

  def self.where(arel, conditions) = conditions.map { |column, value| arel[column].in(Array(value)) }.reduce(:and)

  def self.connection = ActiveRecord::Base.connection
end
