# Restore brings a subscription back as Cancel found it; rows cancelled before this have none and restore to active.
class AddCancelledFromToSubscriptions < ActiveRecord::Migration[8.1]
  def change
    add_column :subscriptions, :cancelled_from, :string
    add_check_constraint :subscriptions, "cancelled_from IN ('active', 'paused')", name: "subscriptions_cancelled_from"
  end
end
