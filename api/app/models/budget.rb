# GLOSSARY: Budget. The limit is `amount`, in minor units (ADR 0006); the UI calls it Limit.
class Budget < ApplicationRecord
  # The tag_id sent is gone or another user's; the API answers it apart from a missing budget.
  class TagNotFound < StandardError; end

  belongs_to :user
  belongs_to :tag

  validates :amount, numericality: { only_integer: true, greater_than: 0, less_than_or_equal_to: Transaction::MAX_AMOUNT }
  # A date Rails can't read ("2026-02-30") arrives as nil, so it is a blank field.
  validates :starts_on, :ends_on, presence: true
  validate { errors.add(:starts_on, "can’t be before 2000") if starts_on&.before?(Transaction::FIRST_DATE) }
  validate { errors.add(:ends_on, "can’t be before the start") if starts_on && ends_on&.before?(starts_on) }
  validates :tag_id, uniqueness: { scope: %i[ starts_on ends_on ], message: ->(budget, _) { budget.duplicate_message } }

  # Against a day in the user's time zone: running on it, ended before it, or starting after it.
  scope :active_on, ->(day) { where(starts_on: ..day, ends_on: day..) }
  scope :past_on, ->(day) { where(ends_on: ...day) }
  scope :upcoming_on, ->(day) { where(starts_on: day.next_day..) }

  # Raw SQL: ActiveRecord can't put conditions in a LEFT JOIN. Kind and dates sit in the join, so a budget with nothing
  # spent still comes back, at zero; SUM of a bigint is numeric, so it is cast back. Fixed strings, nothing sent.
  scope :with_spent, lambda {
    joins(<<~SQL.squish).group(:id).select("budgets.*", "COALESCE(SUM(transactions.amount), 0)::bigint AS spent")
      LEFT JOIN transaction_tags ON transaction_tags.tag_id = budgets.tag_id
      LEFT JOIN transactions ON transactions.id = transaction_tags.transaction_id
        AND transactions.kind = 'expense' AND transactions.date BETWEEN budgets.starts_on AND budgets.ends_on
    SQL
  }

  # Create and update alike. Returns the budget with what it spent.
  def save_with_tag!(attributes)
    transaction do
      self.tag = owned_tag(attributes.fetch(:tag_id, tag_id))
      update!(attributes.except(:tag_id))
    end
    user.budgets.with_spent.find(id)
  rescue ActiveRecord::RecordNotUnique
    # Another save took these dates after the check: the index refuses it, answered as the check would.
    errors.add(:tag_id, duplicate_message)
    raise ActiveRecord::RecordInvalid, self
  end

  def duplicate_message
    "#{tag.name} already has a budget for exactly these dates."
  end

  private
    # A key-share lock, as Transaction#owned_tag_ids takes: a delete or merge of the tag waits for this save, or wins and leaves it missing.
    def owned_tag(id)
      user.tags.lock("FOR KEY SHARE").find_by(id:) || raise(TagNotFound)
    end
end
