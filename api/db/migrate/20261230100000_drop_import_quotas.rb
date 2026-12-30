# Changes data: import_quotas
class DropImportQuotas < ActiveRecord::Migration[8.1]
  # Counted imports per day; no deployed release ever used it.
  def change
    drop_table :import_quotas do |t|
      t.references :user, null: false, index: { unique: true }, foreign_key: { on_delete: :cascade }
      t.date :day, null: false
      t.integer :attempts, null: false
      t.datetime :busy_until
      t.timestamps
      t.check_constraint "attempts BETWEEN 1 AND 20", name: "import_quotas_attempts"
    end
  end
end
