class InvestmentPlan < ApplicationRecord
  MAX_PER_ACCOUNT = 10

  class Invalid < ApplicationError
    problem :unprocessable_content, "Check the plan", type: "about:blank"

    def members = { errors: { shares: [ message ] } }
  end

  belongs_to :investment_account
  has_many :holdings, dependent: :delete_all

  normalizes :name, with: ->(name) { name.strip }
  validates :name, presence: true, length: { maximum: 60 }
  validate { errors.add(:name, :invalid) if name&.include?("\0") }
  validate :plan_limit, on: :create

  def configure!(name:, rows:, seen_currency:)
    transaction do
      investment_account.user.hold_ledger!
      investment_account.hold_currency!(seen_currency)
      lock! if persisted?
      members = reviewed_holdings(rows)
      check_shares(rows)
      update!(name:)
      rows.each_with_index { |row, i| save_holding(members[row[:id]], row, i) }
    end
    investment_account
  end

  private
    def plan_limit
      return unless investment_account&.persisted?

      investment_account.lock!
      errors.add(:base, "Up to #{MAX_PER_ACCOUNT} plans per account.") if investment_account.investment_plans.count >= MAX_PER_ACCOUNT
    end

    def reviewed_holdings(rows)
      members = persisted? ? holdings.order(:id).lock.index_by(&:id) : {}
      check_members(members, rows.filter_map { it[:id] })
      members
    end

    def check_members(members, ids)
      raise ActiveRecord::RecordNotFound unless (ids - members.keys).empty?
      raise Invalid, "Include each holding only once." if ids.uniq.size != ids.size
      raise Invalid, "Holdings changed. Reopen the plan." if members.size != ids.size
    end

    def check_shares(rows)
      shares = rows.pluck(:share)
      unless shares.all? { it.is_a?(Integer) && it.between?(0, 100) }
        raise Invalid, "Enter a whole percent from 0 to 100."
      end
      raise Invalid, "Shares must add up to 100%." unless shares.sum == 100
    end

    def save_holding(member, row, index)
      if member
        member.update!(share: row[:share])
      else
        holdings.create!(row.merge(investment_account:, valued_on: Date.current))
      end
    rescue ActiveRecord::RecordInvalid => error
      raise HoldingChanges::Invalid.new("holdings.#{index}", error.record.errors.to_hash)
    end
end
