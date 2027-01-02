class IndexOneAdmin < ActiveRecord::Migration[8.1]
  def change
    add_index :users, :admin, unique: true, where: "admin"
  end
end
