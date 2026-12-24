# GLOSSARY: Transaction. Amount in minor units, always positive; kind carries the sign (ADR 0006).
class Transaction < ApplicationRecord
  MAX_AMOUNT = 99_999_999_999
  # An older date would sit outside every list yet still lock the currency.
  FIRST_DATE = Date.new(2000, 1, 1)

  include Taggable

  belongs_to :user
  # Set when recorded by Mark as paid; deleting the subscription keeps the transaction.
  belongs_to :subscription, -> { with_latest_charge_id }, optional: true, inverse_of: :charges
  # The database cascades a deleted transaction or tag to its links.
  has_many :transaction_tags, inverse_of: :ledger_transaction # rubocop:disable Rails/HasManyOrHasOneDependent
  has_many :tags, through: :transaction_tags

  enum :kind, { expense: "expense", income: "income" }, validate: true

  # Raw SQL: ActiveRecord has no ILIKE. With three letters in a row, both sides fold as the trigram index does
  # (DescriptionFold); shorter, no trigram can narrow the rows and unaccent is the cheaper fold per row. Either way the
  # search's own % _ \ are escaped after folding, so they match only themselves.
  SEARCH_SQL = ->(fold) {
    "#{fold.call("description")} ILIKE " \
      "'%' || replace(replace(replace(#{fold.call("?")}, '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%'"
  }
  INDEXED_SEARCH = SEARCH_SQL.call(DescriptionFold.method(:sql)).freeze
  SHORT_SEARCH = SEARCH_SQL.call(->(operand) { "unaccent(#{operand})" }).freeze
  private_constant :SEARCH_SQL
  scope :matching, ->(text) { where(text.match?(/[[:alnum:]]{3}/) ? INDEXED_SEARCH : SHORT_SEARCH, text) }
  # An id subquery, not a join, so a transaction carrying several of the tags is still one row in counts and totals.
  scope :tagged_with_all, lambda { |tag_ids|
    where(id: TransactionTag.where(tag_id: tag_ids).group(:transaction_id).having("COUNT(*) = ?", tag_ids.size).select(:transaction_id))
  }
  scope :untagged, -> { where.missing(:transaction_tags) }
  scope :newest_first, -> { order(date: :desc, id: :desc) }

  # "2026-10", newest first, with this month in the user's time zone even before it has a transaction.
  def self.months
    with_dates = distinct.pluck(Arel.sql("to_char(date, 'YYYY-MM')")).map { Month.parse(it) }
    (with_dates | [ Month.current ]).sort.reverse
  end

  normalizes :description, with: ->(description) { description.strip }

  validates :amount, numericality: { only_integer: true, greater_than: 0, less_than_or_equal_to: MAX_AMOUNT }
  validates :date, presence: true
  # Today in the user's time zone; no check constraint, since now() isn't immutable.
  validate { errors.add(:date, "can’t be after today") if date&.after?(Date.current) }
  validate { errors.add(:date, "can’t be before 2000") if date&.before?(FIRST_DATE) }
  validates :description, length: { maximum: 200 }
  # Postgres text can't hold NUL; refuse it as a field error instead of a 500, as User does for passwords.
  validate { errors.add(:description, "can’t contain a NUL character") if description&.include?("\u0000") }

  # Take the foreign key's own lock early. A restore or currency change that won the lock invalidates this write.
  # A missing row still reaches the FK, so account deletion gets the usual 401.
  before_create do
    seen = [ user.updated_at, user.currency ]
    current = User.where(id: user_id).lock("FOR KEY SHARE").pick(:updated_at, :currency)
    raise User::LedgerChanged if current && current != seen
  end

  # A charge from Mark as paid may take its payment back (SubscriptionPayment.take_back!). Returns whether it did.
  def remove!
    return SubscriptionPayment.take_back!(self) if subscription_id

    destroy!
    false
  end

  # Where deleting it puts its subscription's next charge, nil when it stays. For the delete confirmation; the delete
  # itself decides under its locks.
  def next_charge_goes_back_to
    due_on if subscription&.takes_back?(self)
  end

  # The date Mark as paid paid, whatever date the charge was edited to since.
  def due_on = charge_due_on || date

  # Create and update alike.
  def save_with_tags!(attributes, tag_ids:)
    write_with_tags!(tag_ids) { update!(attributes) }
    self
  end
end
