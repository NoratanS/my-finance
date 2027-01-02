# X-08: the next charge a payment moved its subscription to, so Undo rolls back only what that payment did. Null on every
# other transaction and on charges recorded before this, whose delete never rolls back.
class AddAdvancedNextChargeToToTransactions < ActiveRecord::Migration[8.1]
  def change
    add_column :transactions, :advanced_next_charge_to, :date
  end
end
