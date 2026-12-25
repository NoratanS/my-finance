class ImportDraft
  module Amount
    SYMBOLS = { "ZŁ" => "PLN", "€" => "EUR", "$" => "USD", "£" => "GBP" }.freeze
    LABEL = /[a-z]{3}|zł|\p{Sc}/i

    def self.currency(label) = SYMBOLS.fetch(label.upcase) { it }

    def self.money(text)
      return unless text

      label = text[/\A[+−(-]? *(#{LABEL})/, 1] || text[/(#{LABEL}) *\)?\z/, 1]
      return [ parse(text), nil ] unless label

      [ parse(text.sub(/ *#{Regexp.escape(label)} */, "")), currency(label) ]
    end

    # Match the entire printed number before removing thousands separators.
    NUMBER = /\A([+-]?)(\d{1,3}(?: \d{3})+|\d+)(?:[.,](\d{1,2}))?\z/
    POLISH = /\A([+-]?)(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?\z/
    ENGLISH = /\A([+-]?)(\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?\z/

    def self.parse(text)
      return if text.blank?

      number = normalize(text)
      parts = NUMBER.match(number) || POLISH.match(number) || ENGLISH.match(number)
      return unless parts

      sign, whole, cents = parts.captures
      units = whole.delete(" .,").to_i * 100 + cents.to_s.ljust(2, "0").to_i
      sign == "-" ? -units : units
    end

    def self.normalize(text)
      text.squish.tr("−", "-").sub(/\A\((.+)\)\z/, '-\1').sub(/\A([+-]) /, '\1')
    end
  end
end
