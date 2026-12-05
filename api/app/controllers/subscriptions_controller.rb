# The signed-in user's subscriptions (GLOSSARY: Subscription).
class SubscriptionsController < ApplicationController
  def index
    subscriptions = Current.user.subscriptions.listed
    render json: { data: SubscriptionResource.new(subscriptions).to_h, meta: SubscriptionTotals.new(Current.user).to_h }
  end

  def create
    subscription = Current.user.subscriptions.new.save_with_tags!(subscription_params, tag_ids:)
    render json: SubscriptionResource.new(subscription).serialize, status: :created
  end

  private
    def subscription_params
      { name: text(:name), price: expect_integer(:price), cadence: text(:cadence), next_charge_on: expect_date(:next_charge_on), notes: }
    end

    # Required and a string, but maybe blank: a blank name is the model's field error, not a 400.
    def text(name)
      params[name].tap { raise ActionController::ParameterMissing, name unless it.is_a?(String) }
    end

    # Optional, so absent or null is "", but a hash, array or number is a 400, not stored as text.
    def notes
      params[:notes].tap { raise ActionController::ParameterMissing, :notes unless it.nil? || it.is_a?(String) }.to_s
    end

    # Absent or null is no tags; anything else is a list of ids.
    def tag_ids
      sent(:tag_ids).nil? ? [] : expect_ids(:tag_ids)
    end
end
