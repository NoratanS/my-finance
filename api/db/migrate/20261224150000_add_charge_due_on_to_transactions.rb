# The due date Mark as paid recorded a charge for, so Undo restores it even after the charge's own date is edited. Null
# where advanced_next_charge_to is. A charge recorded before this takes its date, the best that is known of it.
class AddChargeDueOnToTransactions < ActiveRecord::Migration[8.1]
  def up
    add_column :transactions, :charge_due_on, :date
    execute "UPDATE transactions SET charge_due_on = date WHERE advanced_next_charge_to IS NOT NULL"
  end

  def down
    remove_column :transactions, :charge_due_on
  end
end
