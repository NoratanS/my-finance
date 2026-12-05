namespace :dev do
  desc "Development only: rebuild heavy@example.com, a ledger five years deep, for measuring the API at scale (idempotent)"
  task heavy_seed: :environment do
    abort "dev:heavy_seed runs in development only." unless Rails.env.development?

    user = HeavySeed.new.run
    puts "Seeded #{user.email} (password: #{HeavySeed::PASSWORD}): " \
         "#{user.transactions.count} transactions, #{user.tags.count} tags, #{user.budgets.count} budgets, " \
         "#{user.subscriptions.count} subscriptions, #{user.saved_insights.count} saved insights."
  end
end

# The heavy user, rebuilt from nothing each run with a fixed random seed, so every run lands on the same ledger shape.
# Bulk inserts skip validations, so every row is built valid by hand; dates are relative to today.
# rubocop:disable Rails/SkipsModelValidations -- 20 000 rows one by one would take minutes; the rows are built valid.
class HeavySeed
  EMAIL = "heavy@example.com".freeze
  PASSWORD = "verify password 42".freeze
  TRANSACTIONS = 20_000
  SUBSCRIPTIONS = 25
  CHARGES_EACH = 24
  # A few left untagged, so the Untagged filter and the nudge measure a real list.
  UNTAGGED = 200
  WORDS = %w[ Biedronka Żabka Orlen Lidl Rossmann Allegro Uber Bolt Pyszne Empik Apteka Kawiarnia Czynsz Prąd Wypłata Zwrot ].freeze

  def initialize
    @random = Random.new(42)
    @today = Date.current
  end

  def run
    user = User.find_or_create_by!(email: EMAIL) { it.password = PASSWORD }
    ActiveRecord::Base.transaction { rebuild(user) }
    # Fresh statistics, so the plans measured against this ledger are the ones it gets.
    ActiveRecord::Base.connection.execute("ANALYZE")
    user
  end

  private
    def rebuild(user)
      wipe(user)
      tags = seed_tags(user)
      seed_transactions(user, tags, seed_subscriptions(user, tags))
      seed_budgets(user, tags)
      seed_saved_insights(user, tags)
    end

    # Its links and charges go with them through the foreign keys.
    def wipe(user)
      %i[ saved_insights budgets transactions subscriptions tags tag_groups ].each { user.public_send(it).delete_all }
    end

    # 12 groups of 10.
    def seed_tags(user)
      (1..12).flat_map do |group_number|
        group = user.tag_groups.create!(name: "Group #{group_number}")
        (1..10).map { user.tags.create!(name: "Tag #{group_number}.#{it}", colour: Tag::COLOURS.sample(random: @random), tag_group: group) }
      end
    end

    def seed_subscriptions(user, tags)
      (1..SUBSCRIPTIONS).map do |number|
        subscription = user.subscriptions.create!(name: "Service #{number}", price: @random.rand(999..9_999), cadence: "monthly",
                                                  next_charge_on: @today + @random.rand(0..27), status: number <= 20 ? "active" : "paused")
        subscription.subscription_tags.create!(tag: tags.sample(random: @random))
        subscription
      end
    end

    def seed_transactions(user, tags, subscriptions)
      rows = ledger_rows(user) + charge_rows(user, subscriptions)
      ids = Transaction.insert_all!(rows, returning: %i[ id created_at ]).rows
      links = ids.each_with_index.flat_map do |(id, created_at), index|
        next [] if index < UNTAGGED

        tags.sample(@random.rand(1..5), random: @random).map { { transaction_id: id, tag_id: it.id, created_at: } }
      end
      TransactionTag.insert_all!(links)
    end

    def ledger_rows(user)
      (TRANSACTIONS - SUBSCRIPTIONS * CHARGES_EACH).times.map do
        income = @random.rand < 0.08
        { user_id: user.id, kind: income ? "income" : "expense", amount: @random.rand(income ? 100_000..900_000 : 500..60_000),
          date: @today - @random.rand(0..(5 * 365)), description: "#{WORDS.sample(random: @random)} #{@random.rand(1..999)}", subscription_id: nil }
      end
    end

    def charge_rows(user, subscriptions)
      subscriptions.flat_map do |subscription|
        (1..CHARGES_EACH).map do |months_ago|
          { user_id: user.id, kind: "expense", amount: subscription.price, date: subscription.next_charge_on << months_ago,
            description: subscription.name, subscription_id: subscription.id }
        end
      end
    end

    # 30 monthly budgets: this month's and the two before, on ten tags.
    def seed_budgets(user, tags)
      rows = tags.first(10).product([ 0, 1, 2 ]).map do |tag, months_ago|
        month = @today.beginning_of_month << months_ago
        { user_id: user.id, tag_id: tag.id, starts_on: month, ends_on: month.end_of_month, amount: 100_000 }
      end
      Budget.insert_all!(rows)
    end

    # 40 plans of every shape; four pinned, the most the app allows.
    def seed_saved_insights(user, tags)
      groups = user.tag_groups.order(:id).ids
      rows = (1..40).map do |number|
        { user_id: user.id, name: "Insight #{number}", query: plan(number, tags, groups).to_h, pinned_at: (number.days.ago if number <= SavedInsight::MAX_PINNED) }
      end
      SavedInsight.insert_all!(rows)
    end

    def plan(number, tags, groups)
      case number % 4
      in 0 then Insight.new(range: "all_time", interval: "month", forecast: true)
      in 1 then Insight.new(split: "group", group_id: groups[number % groups.size], interval: "month", range: "last_12_months")
      in 2 then Insight.new(split: "tags", split_tag_ids: tags.sample(4, random: @random).map(&:id), interval: "week")
      in 3 then Insight.new(tag_ids: [ tags.sample(random: @random).id ], metric: "net", range: "year_to_date", interval: "quarter")
      end
    end
end
# rubocop:enable Rails/SkipsModelValidations
