# Mark as paid (GLOSSARY): the request carries the charge it showed, so a double press pays once.
module Subscriptions
  class PaymentsController < ApplicationController
    def create
      subscription = Current.user.subscriptions.find(params.expect(:subscription_id))
      payment = subscription.pay!(charge_on, seen_price: expect_integer(:seen_price), seen_currency: expect_string(:seen_currency))
      render json: SubscriptionPaymentResource.new(payment).serialize, status: :created
    end

    # Undo: the charge goes, and the next charge goes back when this payment made it.
    def destroy
      payment = Current.user.transactions.where.not(subscription_id: nil).find(params.expect(:id))
      render json: { next_charge_moved_back: payment.remove! }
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
