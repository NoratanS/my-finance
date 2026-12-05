# Mark as paid (GLOSSARY): the request carries the charge it showed, so a double press pays once.
module Subscriptions
  class PaymentsController < ApplicationController
    def create
      subscription = Current.user.subscriptions.find(params.expect(:subscription_id))
      render json: SubscriptionResource.new(subscription.pay!(charge_on)).serialize, status: :created
    end

    private
      # A real calendar date: 2027-02-31 has the shape but no day, so it is a 400, not a charge that never matches.
      def charge_on
        Date.iso8601(expect_date(:charge_on))
      rescue Date::Error
        raise ActionController::ParameterMissing, :charge_on
      end
  end
end
