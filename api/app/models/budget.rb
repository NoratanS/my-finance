# GLOSSARY: Budget. The limit is `amount`, in minor units (ADR 0006); the UI calls it Limit.
class Budget < ApplicationRecord
  belongs_to :user
  belongs_to :tag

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
end
