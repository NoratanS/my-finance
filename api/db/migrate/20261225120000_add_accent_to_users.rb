class AddAccentToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :accent, :string, null: false, default: "#7fb0ff"
    add_check_constraint :users, "accent ~ '^#[0-9a-f]{6}$'", name: "users_accent"
  end
end
