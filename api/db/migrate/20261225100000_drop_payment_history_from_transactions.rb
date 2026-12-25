# Changes data: transactions.advanced_next_charge_to, transactions.charge_due_on
# Undo on Mark as paid read these. Charges now record themselves and a deleted one stays deleted (ADR 0024).
class DropPaymentHistoryFromTransactions < ActiveRecord::Migration[8.1]
  def change
    change_table :transactions, bulk: true do |t|
      t.remove :charge_due_on, :advanced_next_charge_to, type: :date
    end
  end
end
