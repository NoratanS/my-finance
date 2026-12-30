class Holding < ApplicationRecord
  # GLOSSARY: Asset class. What it holds, never its wrapper, so there is no class for an ETF or a fund.
  ASSET_CLASSES = %w[ stocks bonds commodities real_estate crypto cash mixed other ].freeze
  MAX_PER_ACCOUNT = 200

  belongs_to :investment_account
  belongs_to :investment_plan, optional: true
  attr_accessor :seen_currency
  normalizes :name, with: ->(name) { name.strip }
  normalizes :symbol, :isin, with: ->(text) { text.strip.presence }

  validates :name, presence: true, length: { maximum: 120 }
  validates :symbol, length: { maximum: 32 }
  validate { errors.add(:name, :invalid) if name&.include?("\0") }
  validate { errors.add(:symbol, :invalid) if symbol&.include?("\0") }
  validate { errors.add(:isin, :invalid) if isin && !Holding.valid_isin?(isin) }
  validates :asset_class, inclusion: { in: ASSET_CLASSES }
  validates :value, numericality: { only_integer: true, in: 0..Transaction::MAX_AMOUNT }
  validates :share, numericality: { only_integer: true, in: 0..100 }, if: :investment_plan_id
  validates :share, inclusion: { in: [ nil ] }, unless: :investment_plan_id
  validates :annual_rate_bps, numericality: { only_integer: true, in: 0..10_000 }, allow_nil: true
  validates :paid_in, numericality: { only_integer: true, in: 1..Transaction::MAX_AMOUNT }, allow_nil: true
  validates :paid_in_regularly, inclusion: { in: [ true, false ] }
  validates :paid_in, presence: true, if: :paid_in_since
  validates :valued_on, presence: true
  validate { errors.add(:valued_on, "can’t be after today") if valued_on&.after?(Date.current) }
  validate { errors.add(:paid_in_since, "can’t be after today") if paid_in_since&.after?(Date.current) }
  validate :holding_limit, on: :create

  # Include every stored field, even when two edits share a timestamp.
  def version = Digest::SHA256.hexdigest(attributes_for_database.sort.to_json)

  def edit!(attributes)
    transaction do
      investment_account.hold_currency!(attributes[:seen_currency])
      lock!
      update!(attributes)
    end
  end

  def self.valid_isin?(isin)
    return false unless isin.match?(/\A[A-Z]{2}[A-Z0-9]{9}[0-9]\z/)

    digits = isin.chars.map { it.to_i(36) }.join.reverse
    digits.chars.each_with_index.sum { |digit, i| luhn_digit(digit.to_i, i) } % 10 == 0
  end

  def self.luhn_digit(digit, index)
    index.even? ? digit : (digit * 2).digits.sum
  end
  private_class_method :luhn_digit

  private
    def holding_limit
      return unless investment_account&.persisted?

      investment_account.user.hold_ledger!
      investment_account.hold_currency!(seen_currency)
      errors.add(:base, "Up to #{MAX_PER_ACCOUNT} holdings.") if investment_account.holdings.count >= MAX_PER_ACCOUNT
    end
end
