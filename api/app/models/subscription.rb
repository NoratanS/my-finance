# GLOSSARY: Subscription. Price in minor units (ADR 0006); charge_day is the anchor a step clamps to, never sent to the API.
class Subscription < ApplicationRecord
  # The form was opened on another next charge: a payment or another tab moved it since.
  class Changed < ApplicationError
    problem :conflict, "This subscription changed meanwhile", type: "subscription-changed"
  end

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
  # Where each status may go; cancelled comes back only through Restore, to the status it was cancelled from (restores_to).
  STATUS_MOVES = { "active" => %w[ paused cancelled ], "paused" => %w[ active cancelled ], "cancelled" => %w[ active paused ] }.freeze

  include Taggable

  belongs_to :user
  # The database cascades a deleted subscription or tag to its links.
  has_many :subscription_tags # rubocop:disable Rails/HasManyOrHasOneDependent
  # What Mark as paid recorded; the database unlinks them when the subscription goes.
  has_many :charges, class_name: "Transaction", inverse_of: :subscription # rubocop:disable Rails/HasManyOrHasOneDependent
  # A–Z the Polish way, as every tag list reads.
  has_many :tags, -> { order(Arel.sql('tags.normalized_name COLLATE "pl-x-icu"'), :id) }, through: :subscription_tags

  enum :cadence, { weekly: "weekly", monthly: "monthly", quarterly: "quarterly", yearly: "yearly" }, validate: true
  enum :status, { active: "active", paused: "paused", cancelled: "cancelled" }, validate: true

  # Every rendered subscription loads through this, so the API's monthly_equivalent is never missing.
  scope :with_monthly_equivalent, -> { select("subscriptions.*", "#{MONTHLY_EQUIVALENT} AS monthly_equivalent").preload(:tags) }
  # Each with its latest charge's id, so a list of charges asks takes_back? without a query per subscription.
  scope :with_latest_charge_id, lambda {
    latest = Transaction.select(:id).where(Transaction.arel_table[:subscription_id].eq(arel_table[:id])).order(date: :desc, id: :desc).limit(1)
    select(arel_table[Arel.star], Arel::Nodes::Grouping.new(latest.arel).as("latest_charge_id"))
  }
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
  # Only on an edit: the seeds and the factories set a status outright.
  validate :status_move_allowed, on: :edit, if: -> { status_changed? && self.class.statuses.key?(status) }
  # Postgres text can't hold NUL; refuse it as a field error instead of a 500, as Transaction does.
  validate { %i[ name notes ].each { errors.add(it, "can’t contain a NUL character") if self[it]&.include?("\u0000") } }

  # GLOSSARY: Overdue. Today in the user's time zone; a charge due today isn't late yet.
  # Where Restore takes a cancelled one: the status Cancel left, or active for a row cancelled before Cancel kept it.
  def restores_to = (cancelled_from || "active" if cancelled?)

  def overdue?
    active? && next_charge_on.before?(Date.current)
  end

  # Whether deleting the charge takes its payment back: its payment set the next charge, nothing moved it since, it is the
  # latest, and the subscription is active (a paused or cancelled one moved back would hold a past charge that resume and
  # restore roll past). A charge recorded before Undo knows no next charge, so it never takes back.
  def takes_back?(charge)
    active? && charge.advanced_next_charge_to == next_charge_on && latest_charge_id == charge.id
  end

  # Selected by with_latest_charge_id, else read now.
  def latest_charge_id
    has_attribute?(:latest_charge_id) ? self[:latest_charge_id] : charges.order(date: :desc, id: :desc).pick(:id)
  end

  # Returns it as the API renders it.
  def save_with_tags!(attributes, tag_ids:)
    write_with_tags!(tag_ids) { update!(attributes) }
    user.subscriptions.with_monthly_equivalent.find(id)
  end

  # Only the attributes given change; tag_ids nil leaves the tags. Tags, then the row, as a payment takes them.
  # seen is what the tab showed, next_charge_on and status: a stale next charge would write a paid charge back, a stale
  # status would resume a row cancelled meanwhile (Changed). Returns it as the API renders it.
  def edit!(attributes, tag_ids:, seen: {})
    transaction do
      wanted = user.tags.hold!(tag_ids) unless tag_ids.nil?
      lock!
      refuse_if_moved(seen)
      assign_edit(attributes)
      save!(context: :edit)
      relink!(wanted) unless wanted.nil?
    end
    user.subscriptions.with_monthly_equivalent.find(id)
  end

  # Its charges stay, unlinked by the foreign key. A merge locks tags, then their transactions, then subscriptions; so
  # this takes its tags and its charges (each in id order) before its row, and a merge in flight is waited for.
  def destroy_with_charges!
    transaction do
      user.tags.hold(subscription_tags.select(:tag_id))
      Transaction.where(subscription_id: id).order(:id).lock.ids
      lock!
      destroy!
    end
  end

  # Mark as paid; returns the payment: the charge recorded and the subscription stepped on.
  def pay!(charge_on)
    SubscriptionPayment.new(self, charge_on).save!
  end

  private
    # Read after the row lock, so a payment that went first is seen.
    def refuse_if_moved(seen)
      raise Changed if seen.any? { |field, value| value != public_send(field) }
    end

    def status_move_allowed
      if !move_allowed?
        errors.add(:status, "can’t go from #{status_was} to #{status}")
      elsif pausing_overdue?
        errors.add(:status, "Mark the overdue charge paid, or change its next charge, before pausing.")
      end
    end

    # A cancelled one goes back only to where Restore takes it, as it stood before this edit.
    def move_allowed?
      return status == (cancelled_from_was || "active") if status_was == "cancelled"

      STATUS_MOVES.fetch(status_was).include?(status)
    end

    # Pausing an overdue one would let a resume roll past the charge owed, so that charge is settled first. A restore
    # to paused keeps its past next charge: Resume is what rolls it.
    def pausing_overdue? = paused? && status_was == "active" && next_charge_on&.before?(Date.current)

    # A next charge moved to another date re-anchors the day; the same date sent back, as the form sends every field,
    # keeps it (grilling 10). Leaving weekly re-anchors too: weekly steps move the date without the anchor.
    def assign_edit(attributes)
      assign_attributes(attributes)
      self.charge_day = next_charge_on.day if next_charge_on && (next_charge_on_changed? || (cadence_changed? && cadence_was == "weekly"))
      moved_status if status_changed?
    end

    # Resume and restore to active roll the next charge on; Cancel keeps the status it left, for Restore, and any other
    # move forgets it.
    def moved_status
      roll_forward if active? && !next_charge_on_changed?
      self.cancelled_from = (status_was if cancelled?)
    end

    # Resume and restore: the charges a paused or cancelled one skipped weren't made, so none is owed (grilling 22, 24).
    # Only the stored date rolls; one sent with the resume is taken as given, so its rules still apply. The anchor is kept,
    # so 29 Feb comes back. A broken cadence is left to the 422.
    def roll_forward
      return unless self.class.cadences.key?(cadence)

      self.next_charge_on = ChargeSchedule.new(cadence, charge_day).first_on_or_after(next_charge_on, Date.current)
    end
end
