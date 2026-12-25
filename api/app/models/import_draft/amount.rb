class ImportDraft
  module Amount
    SYMBOLS = { "ZŁ" => "PLN", "€" => "EUR", "$" => "USD", "£" => "GBP" }.freeze
    LABEL = /[a-z]{3}|zł|\p{Sc}/i

    def self.currency(label) = SYMBOLS.fetch(label.upcase) { it }

    def self.printed(text)
      text = text.to_s.squish
      label = text[/\A[+−(-]? *(#{LABEL})/, 1] || text[/(#{LABEL}) *\)?\z/, 1]
      text = text.sub(/ *#{Regexp.escape(label)} */, "") if label
      [ normalize(text), label && currency(label) ]
    end

    # Match the entire printed number before removing thousands separators.
    NUMBER = /\A([+-]?)([1-9]\d{0,2}(?: \d{3})+|[1-9]\d{0,2}(?:'\d{3})+|\d+)(?:[.,](\d{1,2}))?\z/
    POLISH = /\A([+-]?)([1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d{1,2}))?\z/
    ENGLISH = /\A([+-]?)([1-9]\d{0,2}(?:,\d{3})+)(?:\.(\d{1,2}))?\z/
    AMBIGUOUS = /\A[+-]?\d+([.,])\d{3}\z/

    def self.decimals(rows)
      marks = rows.map { |row| row.values_at(:value, :profit).filter_map { decimal(it) }.uniq }
      file_marks = marks.flatten.uniq
      marks.map do |row_marks|
        evidence = row_marks.presence || file_marks
        evidence.first if evidence.one?
      end
    end

    def self.decimal(text)
      number, = printed(text)
      return if AMBIGUOUS.match?(number)
      return "," if POLISH.match?(number)
      return "." if ENGLISH.match?(number)

      number[/[.,]/] if NUMBER.match?(number)
    end

    def self.money(text, decimal)
      number, currency = printed(text)
      units = parse(number, decimal)
      [ units, currency, units.nil? && AMBIGUOUS.match?(number) ]
    end

    def self.parse(text, decimal = nil)
      number = normalize(text.to_s)
      if (mark = number[AMBIGUOUS, 1])
        return unless decimal
        return exact_decimal(number) if mark == decimal
      end
      parts = NUMBER.match(number) || POLISH.match(number) || ENGLISH.match(number)
      minor_units(parts) if parts
    end

    # Rates have no grouping. Extra decimal places must represent whole basis points.
    def self.rate(text)
      exact_decimal(normalize(text.to_s.delete_suffix("%")))
    end

    def self.exact_decimal(number)
      parts = /\A([+-]?)(\d+)(?:[.,](\d{1,2})0*)?\z/.match(number)
      minor_units(parts) if parts
    end

    def self.minor_units(parts)
      sign, whole, cents = parts.captures
      units = whole.delete(" .,'").to_i * 100 + cents.to_s.ljust(2, "0").to_i
      sign == "-" ? -units : units
    end

    def self.normalize(text)
      text.squish.tr("−’", "-'").sub(/\A\((.+)\)\z/, '-\1').sub(/\A([+-]) /, '\1')
    end
  end
end
