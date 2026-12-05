# One user's budgets for a timing (active, past or upcoming against today in their time zone), each with what it spent.
class BudgetList
  # A timing the page doesn't offer; the API answers it with a 400.
  class Unknown < ArgumentError; end

  TIMINGS = %w[ active past upcoming ].freeze

  # Arel.sql: ActiveRecord's order hash can't take a collation; a fixed string, nothing sent.
  TAG_A_TO_Z = Arel.sql('tags.normalized_name COLLATE "pl-x-icu"')
  private_constant :TAG_A_TO_Z

  attr_reader :timing

  def initialize(user, timing:)
    raise Unknown, :timing unless timing.nil? || TIMINGS.include?(timing)

    @user = user
    @timing = timing || TIMINGS.first
    @today = Date.current
  end

  # Active: most spent first, then tag A–Z. Past: latest ended first, then most spent. Upcoming: soonest first, then tag A–Z.
  def budgets
    # A subquery, so the order can use spent by name.
    list = Budget.from(of(timing, @user.budgets).with_spent, :budgets).joins(:tag).preload(:tag)
    case timing
    in "active" then list.order(spent: :desc).order(TAG_A_TO_Z, :id)
    in "past" then list.order(ends_on: :desc, spent: :desc, id: :asc)
    in "upcoming" then list.order(:starts_on).order(TAG_A_TO_Z, :id)
    end
  end

  def meta
    { timing:, counts: TIMINGS.index_with { of(it, @user.budgets).count } }
  end

  private
    def of(timing, budgets)
      budgets.public_send(:"#{timing}_on", @today)
    end
end
