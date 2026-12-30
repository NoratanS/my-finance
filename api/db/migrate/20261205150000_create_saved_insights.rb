# M6's one migration (GLOSSARY: Saved insight). No index serves `query`: a user has at most 50 (grilling 47, 51).
class CreateSavedInsights < ActiveRecord::Migration[8.1]
  def change
    create_table :saved_insights do |t|
      t.references :user, null: false, foreign_key: true
      t.string :name, null: false
      # The plan in the API's keys, every default written out.
      t.jsonb :query, null: false
      # Null unless a tag or group the plan named was deleted (M6-07).
      t.jsonb :broken
      t.datetime :pinned_at
      t.timestamps

      t.check_constraint "char_length(name) BETWEEN 1 AND 60", name: "saved_insights_name_length"
      t.check_constraint "jsonb_typeof(query) = 'object'", name: "saved_insights_query_object"
      t.check_constraint "broken IS NULL OR jsonb_typeof(broken) = 'object'", name: "saved_insights_broken_object"
      t.index "user_id, lower(name)", unique: true, name: "index_saved_insights_on_user_id_and_lower_name"
    end
  end
end
