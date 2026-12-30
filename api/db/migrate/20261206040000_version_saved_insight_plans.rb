# Each stored plan carries the version of its shape (Insight::VERSION), so a later shape can migrate by it.
class VersionSavedInsightPlans < ActiveRecord::Migration[8.1]
  def up
    execute %(UPDATE saved_insights SET query = query || '{"v": 1}'::jsonb WHERE NOT query ? 'v')
  end

  def down
    execute "UPDATE saved_insights SET query = query - 'v'"
  end
end
