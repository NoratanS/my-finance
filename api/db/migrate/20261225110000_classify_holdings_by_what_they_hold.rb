# Changes data: holdings.asset_class
# "Funds" named the wrapper, so a world ETF and a gold ETC had no clear class. A holding saved as funds says only that it
# is a fund, so it becomes a mixed one until its owner picks.
class ClassifyHoldingsByWhatTheyHold < ActiveRecord::Migration[8.1]
  BEFORE = %w[ cash bonds stocks funds crypto other ].freeze
  AFTER = %w[ stocks bonds commodities real_estate crypto cash mixed other ].freeze

  def up = reclassify(AFTER, "WHEN 'funds' THEN 'mixed' ELSE asset_class")
  def down = reclassify(BEFORE, "WHEN 'mixed' THEN 'funds' WHEN 'commodities' THEN 'other' WHEN 'real_estate' THEN 'other' ELSE asset_class")

  private
    def reclassify(classes, cases)
      remove_check_constraint :holdings, name: "holdings_asset_class"
      execute "UPDATE holdings SET asset_class = CASE asset_class #{cases} END"
      add_check_constraint :holdings, "asset_class IN (#{classes.map { "'#{it}'" }.join(",")})", name: "holdings_asset_class"
    end
end
