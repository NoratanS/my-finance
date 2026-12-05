# GLOSSARY: Subscription. Price in minor units (ADR 0006); charge_day is the anchor a step clamps to, never sent to the API.
class Subscription < ApplicationRecord
  # The form was opened on another next charge: a payment or another tab moved it since.
  class Changed < StandardError; end

  # Weekly ×52⁄12, quarterly ÷3, yearly ÷12, rounded half-up per row (ROUND of a numeric), so the rows add up to the total.
  # Raw SQL: ActiveRecord has no CASE; a fixed string, nothing sent.
  MONTHLY_EQUIVALENT = <<~SQL.squish.freeze
    ROUND(CASE subscriptions.cadence
      WHEN 'weekly' THEN subscriptions.price::numeric * 52 / 12
      WHEN 'quarterly' THEN subscriptions.price::numeric / 3
      WHEN 'yearly' THEN subscriptions.price::numeric / 12
      ELSE subscriptions.price END)::bigint
  SQL
  STATUS_ORDER = %w[ active paused cancelled ].freeze

  belongs_to :user
  # The database cascades a deleted subscription or tag to its links.
  has_many :subscription_tags # rubocop:disable Rails/HasManyOrHasOneDependent
  # A–Z the Polish way, as every tag list reads.
  has_many :tags, -> { order(Arel.sql('tags.normalized_name COLLATE "pl-x-icu"'), :id) }, through: :subscription_tags

  enum :cadence, { weekly: "weekly", monthly: "monthly", quarterly: "quarterly", yearly: "yearly" }, validate: true
  enum :status, { active: "active", paused: "paused", cancelled: "cancelled" }, validate: true

  # Every rendered subscription loads through this, so the API's monthly_equivalent is never missing.
  scope :with_monthly_equivalent, -> { select("subscriptions.*", "#{MONTHLY_EQUIVALENT} AS monthly_equivalent").preload(:tags) }
  # Active first by next charge, then paused, then cancelled; the string order would put cancelled before paused.
  scope :listed, -> { with_monthly_equivalent.in_order_of(:status, STATUS_ORDER).order(:next_charge_on, :id) }

  normalizes :name, :notes, with: ->(text) { text.strip }

  # Only when unset: a payment's step keeps the anchor (grilling 10).
  before_validation { self.charge_day ||= next_charge_on&.day }

  validates :name, presence: true, length: { maximum: 60 }
  validates :price, numericality: { only_integer: true, greater_than: 0, less_than_or_equal_to: Transaction::MAX_AMOUNT }
  validates :next_charge_on, presence: true
  validate { errors.add(:next_charge_on, "can’t be before 2000") if next_charge_on&.before?(Transaction::FIRST_DATE) }
  # A year typo (2062); no check constraint, since now() isn't immutable.
  validate { errors.add(:next_charge_on, "can’t be more than 2 years away") if next_charge_on&.after?(Date.current + 2.years) }
  validates :notes, length: { maximum: 200 }
  # Postgres text can't hold NUL; refuse it as a field error instead of a 500, as Transaction does.
  validate { %i[ name notes ].each { errors.add(it, "can’t contain a NUL character") if self[it]&.include?("\u0000") } }

  # GLOSSARY: Overdue. Today in the user's time zone; a charge due today isn't late yet.
  def overdue?
    active? && next_charge_on.before?(Date.current)
  end

  # In one DB transaction, so a refused tag set saves no field either. Returns it as the API renders it.
  def save_with_tags!(attributes, tag_ids:)
    transaction do
      update!(attributes)
      retag!(tag_ids)
    end
    user.subscriptions.with_monthly_equivalent.find(id)
  end

  # Only the attributes given change; tag_ids nil leaves the tags. Tags, then the row, as a payment takes them.
  # seen_next_charge_on is the next charge the form showed: a stale one would write a paid charge back (Changed).
  # Returns it as the API renders it.
  def edit!(attributes, tag_ids:, seen_next_charge_on: nil)
    transaction do
      wanted = owned_tag_ids(tag_ids.uniq) unless tag_ids.nil?
      lock!
      raise Changed if seen_next_charge_on && seen_next_charge_on != next_charge_on
      assign_edit(attributes)
      save!
      relink!(wanted) unless wanted.nil?
    end
    user.subscriptions.with_monthly_equivalent.find(id)
  end

  # Its charges stay, unlinked by the foreign key. A merge locks tags, then their transactions, then subscriptions; so
  # this takes its tags and its charges (each in id order) before its row, and a merge in flight is waited for.
  def destroy_with_charges!
    transaction do
      user.tags.where(id: subscription_tags.select(:tag_id)).order(:id).lock("FOR KEY SHARE").ids
      Transaction.where(subscription_id: id).order(:id).lock.ids
      lock!
      destroy!
    end
  end

  # Mark as paid; returns it as the API renders it.
  def pay!(charge_on)
    SubscriptionPayment.new(self, charge_on).save!
    user.subscriptions.with_monthly_equivalent.find(id)
  end

  # Transaction#retag!'s lock-and-recount: the row lock makes a concurrent write wait, so the re-count sees its links too.
  def retag!(tag_ids)
    transaction do
      wanted = owned_tag_ids(tag_ids.uniq)
      lock!
      relink!(wanted)
    end
    self
  end

  private
    # A next charge moved to another date re-anchors the day; the same date sent back, as the form sends every field,
    # keeps it (grilling 10).
    def assign_edit(attributes)
      assign_attributes(attributes)
      self.charge_day = next_charge_on.day if next_charge_on_changed? && next_charge_on
    end

    def relink!(wanted)
      replace_links(wanted)
      refuse_tags_over_limit
      tags.reset
    end

    # Key-share locks before the row lock, as Transaction#owned_tag_ids takes them; only the user's own tags.
    def owned_tag_ids(wanted)
      user.tags.where(id: wanted).order(:id).lock("FOR KEY SHARE").ids.tap { raise Transaction::TagNotFound if it.size < wanted.size }
    end

    def replace_links(wanted)
      current = subscription_tags.pluck(:tag_id)
      subscription_tags.where(tag_id: current - wanted).delete_all
      (wanted - current).each { subscription_tags.create!(tag_id: it) }
    end

    def refuse_tags_over_limit
      return if subscription_tags.count <= Transaction::MAX_TAGS

      errors.add(:tag_ids, "can’t be more than #{Transaction::MAX_TAGS}")
      raise ActiveRecord::RecordInvalid, self
    end
end
