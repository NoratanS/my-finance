# A broker's screen shows the gain, so what was paid in, but not since when.
class AllowPaidInWithoutAStartDate < ActiveRecord::Migration[8.1]
  AMOUNT = "paid_in BETWEEN 1 AND 99999999999"

  def up = replace("(paid_in_since IS NULL OR paid_in IS NOT NULL) AND #{AMOUNT}")
  def down = replace("(paid_in IS NULL) = (paid_in_since IS NULL) AND #{AMOUNT}")

  private
    def replace(rule)
      remove_check_constraint :holdings, name: "holdings_paid_in"
      add_check_constraint :holdings, rule, name: "holdings_paid_in"
    end
end
