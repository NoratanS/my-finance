class ClearImpossiblePaymentHistory < ActiveRecord::Migration[8.1]
  def up
    # The old backfill used an editable date. There is no reliable due date to infer in its place.
    execute <<~SQL.squish
      UPDATE transactions SET charge_due_on = NULL, advanced_next_charge_to = NULL
      WHERE (charge_due_on IS NULL) <> (advanced_next_charge_to IS NULL)
         OR charge_due_on >= advanced_next_charge_to
    SQL
  end
end
