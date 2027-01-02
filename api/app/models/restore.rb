class Restore
  class NotEmpty < ApplicationError
    problem :conflict, "Restore requires an empty ledger", type: "ledger-not-empty"
  end

  def initialize(user)
    @user = user
  end

  def call(body)
    reader = Backup::Reader.new(body)
    file = reader.read
    write(file)
    tell_planner
    { counts: Backup::COLLECTIONS.index_with { file[it].size }, warnings: reader.warnings }
  end

  private
    def write(file)
      seen = @user.updated_at
      @user.with_lock do
        raise NotEmpty unless empty?
        raise User::LedgerChanged if @user.updated_at != seen

        adopt_settings(file["account"])
        Backup::Writer.new(@user, file).write!
      end
    rescue ActiveRecord::RecordNotUnique, ActiveRecord::CheckViolation => error
      invalid_name(error)
    end

    # Until autovacuum looks, Postgres plans for the few rows it knew before, and reads of a large restored ledger
    # run into the statement timeout.
    def tell_planner
      User.transaction(requires_new: true) do
        User.connection.execute("SET LOCAL statement_timeout = '2s'")
        User.connection.execute(<<~SQL.squish)
          ANALYZE tag_groups, tags, subscriptions, transactions, budgets, saved_insights,
                  subscription_tags, transaction_tags, investment_accounts, investment_plans, holdings
        SQL
      end
    rescue StandardError => error
      Rails.logger.warn("Restore committed but ANALYZE failed (#{error.class})")
    end

    # PostgreSQL can fold names and classify whitespace differently from Ruby. The entire write has rolled back.
    def invalid_name(error)
      constraint = error.cause.result.error_field(PG::Result::PG_DIAG_CONSTRAINT_NAME)
      case constraint
      when "index_saved_insights_on_user_id_and_lower_name"
        raise Backup::Invalid.new("saved_insights", "Duplicate name")
      when "investment_accounts_name", "investment_plans_name", "holdings_name"
        raise Backup::Invalid.new(constraint.delete_suffix("_name"), "Name cannot start or end with whitespace")
      else
        raise error
      end
    end

    def empty?
      Backup::COLLECTIONS.none? { @user.public_send(it).exists? }
    end

    # Change the revision even for matching settings, so a first write waiting on our lock retries.
    def adopt_settings(account)
      revision = [ Time.current, @user.updated_at + Rational(1, 1_000_000) ].max
      @user.update!(currency: account["currency"], time_zone: account["time_zone"], accent: account.fetch("accent", @user.accent), updated_at: revision)
    end
end
