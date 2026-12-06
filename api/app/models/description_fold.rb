# Search folds accents with translate(), an immutable built-in, so its trigram index can live in schema.rb: an
# immutable unaccent wrapper is a custom function, which schema.rb can't hold. Covers Latin-1 and Latin Extended-A
# letters that decompose to an ASCII letter, plus ł ø đ ħ ı. Changing either list needs a migration that rebuilds
# index_transactions_on_folded_description with the new expression.
module DescriptionFold
  ACCENTED = "ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöùúûüýÿĀāĂăĄąĆćĈĉĊċČčĎďĒēĔĕĖėĘęĚěĜĝĞğĠġĢģĤĥĨĩĪīĬĭĮįİĴĵĶķĹĺĻļĽľŃńŅņŇňŌōŎŏŐőŔŕŖŗŘřŚśŜŝŞşŠšŢţŤťŨũŪūŬŭŮůŰűŲųŴŵŶŷŸŹźŻżŽžłŁøØđĐħĦı"
  PLAIN = "AAAAAACEEEEIIIINOOOOOUUUUYaaaaaaceeeeiiiinooooouuuuyyAaAaAaCcCcCcCcDdEeEeEeEeEeGgGgGgGgHhIiIiIiIiIJjKkLlLlLlNnNnNnOoOoOoRrRrRrSsSsSsSsTtTtUuUuUuUuUuUuWwYyYZzZzZzlLoOdDhHi"

  # The SQL folding `operand` (a column or a bound placeholder), written the same way in the index and the query.
  def self.sql(operand)
    "translate(#{operand}, '#{ACCENTED}', '#{PLAIN}')"
  end
end
