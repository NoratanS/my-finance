# The signed-in user's subscriptions (GLOSSARY: Subscription).
class SubscriptionsController < ApplicationController
  # Each field a subscription takes, with the check its value must pass.
  FIELDS = { name: :text, price: :expect_integer, cadence: :text, next_charge_on: :expect_date, notes: :optional_text }.freeze
  # A new one starts active; pause, resume, cancel and restore change it (GLOSSARY: Paused, Cancelled).
  EDIT_FIELDS = FIELDS.merge(status: :text).freeze

  def index
    subscriptions = Current.user.subscriptions.listed
    render json: { data: SubscriptionResource.new(subscriptions).to_h, meta: SubscriptionTotals.new(Current.user).to_h }
  end

  def create
    subscription = Current.user.subscriptions.new.save_with_tags!(money_fields(FIELDS), tag_ids:)
    render json: SubscriptionResource.new(subscription).serialize, status: :created
  end

  # The same rules as create; another user's subscription is a 404.
  def update
    subscription = find_subscription.edit!(changes, tag_ids: (tag_ids if params.key?(:tag_ids)), seen:)
    render json: SubscriptionResource.new(subscription).serialize
  end

  # Its recorded charges stay: the foreign key unlinks them.
  def destroy
    find_subscription.destroy_with_charges!
    head :no_content
  end

  private
    def find_subscription
      Current.user.subscriptions.find(params.expect(:id))
    end

    # Only the fields sent; none at all, tags included, is a 400.
    def changes
      money_changes(EDIT_FIELDS, :price).tap do
        raise ActionController::ParameterMissing, :subscription if it.empty? && !params.key?(:tag_ids)
      end
    end

    # Required and a string, but maybe blank: a blank name is the model's field error, not a 400.
    def text(name)
      params[name].tap { raise ActionController::ParameterMissing, name unless it.is_a?(String) }
    end

    # Every status change sends the status the tab showed.
    def seen
      { next_charge_on: seen_next_charge_on, status: (text(:seen_status) if params.key?(:status) || params.key?(:seen_status)) }.compact
    end

    # Sending a date, resuming or restoring to active can move the next charge.
    def seen_next_charge_on
      return unless params.key?(:next_charge_on) || params[:status] == "active" || params.key?(:seen_next_charge_on)

      Date.iso8601(expect_date(:seen_next_charge_on))
    rescue Date::Error
      raise ActionController::ParameterMissing, :seen_next_charge_on
    end

    # Absent or null is no tags; anything else is a list of ids.
    def tag_ids
      sent(:tag_ids).nil? ? [] : expect_ids(:tag_ids)
    end
end
