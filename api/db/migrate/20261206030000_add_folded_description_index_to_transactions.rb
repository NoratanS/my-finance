# All-time search scanned every row of a ledger (~25 ms at five years); a trigram index answers a leading-% ILIKE.
class AddFoldedDescriptionIndexToTransactions < ActiveRecord::Migration[8.1]
  def change
    enable_extension "pg_trgm"
    # The opclass sits in the expression: add_index's opclass: names columns, not expressions.
    add_index :transactions, "#{DescriptionFold.sql("description")} gin_trgm_ops",
      using: :gin, name: "index_transactions_on_folded_description"
  end
end
