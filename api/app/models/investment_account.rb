class InvestmentAccount < ApplicationRecord
  class CurrencyChanged < User::CurrencyChanged
    problem :conflict, "The investment account currency changed", type: "currency-changed"
  end

  KINDS = %w[ savings oki ike ikze broker ].freeze
  MAX_PER_USER = 50

  belongs_to :user
  has_many :investment_plans, dependent: :delete_all
  has_many :holdings, dependent: :delete_all

  normalizes :name, with: ->(name) { name.strip }
  validates :name, presence: true, length: { maximum: 60 }
  validate { errors.add(:name, :invalid) if name&.include?("\0") }
  validates :kind, inclusion: { in: KINDS }
  validates :currency, inclusion: { in: User::CURRENCIES }
  validate(if: :will_save_change_to_currency?) do
    errors.add(:currency, "can’t change while there are holdings") if persisted? && holdings.exists?
  end

  before_validation :pension_defaults
  validates :contributions, numericality: { only_integer: true, in: 0..Transaction::MAX_AMOUNT }, if: :pension?
  validates :contributions_year, numericality: { only_integer: true, in: 1..9999 }, if: :pension?
  validates :contributions, :contributions_year, inclusion: { in: [ nil ] }, unless: :pension?
  validates :self_employed, inclusion: { in: [ nil ] }, unless: -> { kind == "ikze" }
  validate :account_limit, on: :create

  # Keep individual payments editable alongside the owner's totals in one overview read.
  scope :with_progress, -> {
    select("*", Arel.sql(<<~SQL.squish, year: Date.current.year))
      BOOL_OR(self_employed) OVER (PARTITION BY user_id, kind) AS higher_limit,
      CASE WHEN COUNT(*) OVER (PARTITION BY user_id, kind) > 1 THEN
        SUM(CASE WHEN contributions_year = :year THEN contributions ELSE 0 END)
          OVER (PARTITION BY user_id, kind)::bigint END AS shared_payments
    SQL
  }

  def pension? = %w[ike ikze].include?(kind)

  def limit
    InvestmentLimits.for(Date.current.year, progress[:higher_limit] ? "self_employed" : kind) if pension?
  end

  def shared_contributions
    progress[:shared_payments] if pension?
  end

  def remaining
    [ limit - (shared_contributions || contributed_this_year), 0 ].max if limit
  end

  def contributed_this_year
    return unless pension?

    contributions_year == Date.current.year ? contributions : 0
  end

  def hold_currency!(seen_currency)
    lock!
    raise CurrencyChanged, currency if seen_currency && seen_currency != currency
  end

  def open!(attributes, holding:)
    transaction do
      check_year!(attributes)
      update!(attributes)
      holdings.create!(holding) if holding
    end
    self
  end

  def edit!(attributes)
    with_lock do
      check_year!(attributes)
      if attributes[:kind] && attributes[:kind] != kind
        self.contributions = self.contributions_year = self.self_employed = nil
      end
      apply_contribution_year(attributes)
      update!(attributes)
    end
    self
  end

  private
    def progress
      return self if has_attribute?(:shared_payments)

      @progress ||= user.investment_accounts.where(kind: kind).with_progress.take!
    end

    def check_year!(attributes)
      return if attributes.fetch(:contributions_year, Date.current.year) == Date.current.year

      errors.add(:contributions, "The year changed. Reopen the form to enter this year’s payments.")
      raise ActiveRecord::RecordInvalid, self
    end

    def apply_contribution_year(attributes)
      if attributes.key?(:contributions)
        self.contributions_year = Date.current.year
      elsif pension? && attributes.key?(:contributions_year) && attributes[:contributions_year] != contributions_year
        self.contributions = 0
      end
    end

    def pension_defaults
      return unless pension?

      self.contributions ||= 0
      self.contributions_year ||= Date.current.year
      self.self_employed = false if kind == "ikze" && self_employed.nil?
    end

    def account_limit
      return unless user&.persisted?

      # Serialize the count as well as checking for a stale ledger.
      user.hold_ledger!("FOR UPDATE")
      errors.add(:base, "Up to #{MAX_PER_USER} investment accounts.") if user.investment_accounts.count >= MAX_PER_USER
    end
end
