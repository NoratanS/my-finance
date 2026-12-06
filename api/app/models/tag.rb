# GLOSSARY: Tag. The name is kept as typed; normalized_name is what makes two names one tag.
class Tag < ApplicationRecord
  COLOURS = %w[ lavender mint sky peach rose butter lilac seafoam ].freeze

  # A table holding a tag: the private step that moves its rows in a merge, what a delete does to them (its FK's
  # :cascade, or with no FK, as tag ids in jsonb, the private step that lets go of them), and the TagDetail method
  # counting them for the confirmations (TagMergePreview counts what a merge moves under the same name).
  Dependent = Data.define(:table, :merge_step, :on_delete, :detail)
  # Every one of them, in merge order (merge_into! runs the steps from here, and the lock order needs transaction rows
  # before subscription rows). spec/models/tag_dependents_spec.rb fails, naming the table, on one the schema has and
  # this misses; a table holding tag ids in jsonb has no FK to find, so it fails until listed here or in TAG_FREE_JSONB.
  DEPENDENTS = [
    Dependent.new(table: "transaction_tags", merge_step: :move_links_to, on_delete: :cascade, detail: :transaction_count),
    Dependent.new(table: "subscription_tags", merge_step: :move_subscriptions_to, on_delete: :cascade, detail: :subscription_count),
    Dependent.new(table: "budgets", merge_step: :move_budgets_to, on_delete: :cascade, detail: :budgets),
    Dependent.new(table: "saved_insights", merge_step: :move_saved_insights_to, on_delete: :forget_in_saved_insights, detail: :saved_insight_count)
  ].freeze
  # A table that holds tags before the slice covering it lands, by that slice: its guard example runs as pending, so the
  # trunk stays green between the two and an unexpected pass still fails. A table in neither list fails.
  PENDING_DEPENDENTS = {}.freeze
  # "table.column" for each jsonb column that holds no tag ids.
  TAG_FREE_JSONB = [].freeze

  # An id sent is gone or another user's; the API answers it apart from a missing record.
  class NotFound < ApplicationError
    problem :not_found, "A tag was deleted elsewhere", type: "tag-not-found"
  end

  belongs_to :user
  # None is No group.
  belongs_to :tag_group, optional: true
  # The database cascades a deleted tag to its links.
  has_many :transaction_tags # rubocop:disable Rails/HasManyOrHasOneDependent
  has_many :transactions, through: :transaction_tags, source: :ledger_transaction
  # The database cascades a deleted tag to its subscription links.
  has_many :subscription_tags # rubocop:disable Rails/HasManyOrHasOneDependent
  # The database cascades a deleted tag to its budgets.
  has_many :budgets # rubocop:disable Rails/HasManyOrHasOneDependent

  include TagName

  # The delete steps of dependents no FK cascades to, before the row goes.
  before_destroy { DEPENDENTS.reject { it.on_delete == :cascade }.each { send(it.on_delete) } }

  validates :colour, inclusion: { in: COLOURS }, allow_nil: true

  # Called on a user's tags (user.tags.hold(ids)); ids may be a subquery. Key-share locks in id order, as merge_into! takes
  # them, before any row they go on: a delete or merge waits for the write, or wins and leaves the tag missing.
  # Returns the ids it got, so one deleted or merged away meanwhile drops out.
  def self.hold(ids)
    where(id: ids).order(:id).lock("FOR KEY SHARE").ids
  end

  # As hold, but refuses when any asked for is gone or another user's.
  def self.hold!(ids)
    wanted = ids.uniq
    hold(wanted).tap { raise NotFound if it.size < wanted.size }
  end

  # Changes only what is given; a new name follows the name rule. Returns the tag with this month's totals.
  def edit!(**changes)
    assign_attributes(changes.except(:name))
    changes.key?(:name) ? rename!(changes[:name]) : save!
    with_totals
  end

  # GLOSSARY: Merge. Everything the tag holds moves to the target, one step each, before the tag goes.
  # Returns the target with this month's totals.
  def merge_into!(target)
    refuse_merging_into_itself(target)
    transaction do
      lock_with(target)
      DEPENDENTS.each { send(it.merge_step, target) }
      destroy!
    end
    target.with_totals
  end

  # What merge_into! would do, read without writing.
  def merge_preview(target)
    refuse_merging_into_itself(target)
    TagMergePreview.new(self, target)
  end

  # The budgets a merge removes: the target keeps its own for exactly the same dates. No dates is none (an empty
  # composite IN is invalid SQL).
  def budgets_clashing(dates)
    dates.empty? ? budgets.none : budgets.where([ :starts_on, :ends_on ] => dates)
  end

  # As the tags index shows it this month, totals and all.
  def with_totals
    TagTotals.new(user, period: nil).tags.find(id)
  end

  def taken_message
    "You already have “#{name}”. Letter case and spaces don’t make a new tag."
  end

  private
    # Both tags in id order, as hold takes them: a link or budget save on either (which key-share locks it)
    # lands first or waits.
    def lock_with(target)
      raise ActiveRecord::RecordNotFound if self.class.where(id: [ id, target.id ]).order(:id).lock.ids.size < 2
    end

    # Rows locked in id order first, so a tag write in flight lands before the links are read. A moved link keeps when the
    # tag was put on, so the target's recently used holds; a row with the target already is skipped.
    def move_links_to(target)
      ids = Transaction.where(id: transaction_tags.select(:transaction_id)).order(:id).lock.ids
      links = transaction_tags.where(transaction_id: ids).map { { transaction_id: it.transaction_id, tag_id: target.id, created_at: it.created_at } }
      TransactionTag.insert_all(links) if links.any? # rubocop:disable Rails/SkipsModelValidations -- one insert for every row; the unique index skips duplicates
    end

    # As move_links_to, after the transaction rows: each subscription swaps the source for the target, or drops it when it
    # has both, so none grows past 5 tags.
    def move_subscriptions_to(target)
      ids = Subscription.where(id: subscription_tags.select(:subscription_id)).order(:id).lock.ids
      links = subscription_tags.where(subscription_id: ids).map { { subscription_id: it.subscription_id, tag_id: target.id, created_at: it.created_at } }
      SubscriptionTag.insert_all(links) if links.any? # rubocop:disable Rails/SkipsModelValidations -- one insert for every row; the unique index skips duplicates
    end

    # The target keeps its own budget for dates both have; the rest move. Its budgets are locked, so a delete in flight
    # lands first and its dates no longer clash.
    def move_budgets_to(target)
      dates = Budget.where(tag_id: target.id).order(:id).lock.pluck(:starts_on, :ends_on)
      budgets_clashing(dates).delete_all
      Budget.where(tag_id: id).update_all(tag_id: target.id, updated_at: Time.current) # rubocop:disable Rails/SkipsModelValidations -- the clashes are gone, so the unique index holds
    end

    # Last, after every tag row the merge takes: saved rows in id order, each plan naming the target where it named this.
    def move_saved_insights_to(target)
      user.saved_insights.naming_tag(id).order(:id).lock.each { it.swap_tag(id, target.id) }
    end

    # Before the row goes. The tag is locked first, as merge_into! locks it (destroy! locks it only at the DELETE), so a save
    # holding it lands first and is rewritten, or waits and finds it gone; the lock reloads the name it is recorded under.
    def forget_in_saved_insights
      lock!
      user.saved_insights.naming_tag(id).order(:id).lock.each { it.forget_tag(self) }
    end

    def refuse_merging_into_itself(target)
      return unless target == self

      errors.add(:target_id, "can’t be the tag itself")
      raise ActiveRecord::RecordInvalid, self
    end
end
