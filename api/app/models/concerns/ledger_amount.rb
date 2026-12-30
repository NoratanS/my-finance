# The form's currency is evidence about the amount, never a setting to persist.
module LedgerAmount
  extend ActiveSupport::Concern

  included do
    attr_accessor :seen_currency

    before_save { user.hold_ledger!(seen_currency:) if new_record? || seen_currency }
  end
end
