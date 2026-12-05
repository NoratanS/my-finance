# The signed-in user's subscriptions (GLOSSARY: Subscription).
class SubscriptionsController < ApplicationController
  def index
    subscriptions = Current.user.subscriptions.listed
    render json: { data: SubscriptionResource.new(subscriptions).to_h, meta: SubscriptionTotals.new(Current.user).to_h }
  end
end
