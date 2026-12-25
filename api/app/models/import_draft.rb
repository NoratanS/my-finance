class ImportDraft
  attr_reader :rows, :untouched, :warnings
  delegate :currency, to: :@account

  def self.read(account, filename:, file:)
    raise HoldingExtraction::Unavailable unless HoldingExtraction.available?

    upload = ImportFile.new(filename, file)
    ImportQuota.during(account.user) do
      answer = HoldingExtraction.call(upload)
      new(account.reload, answer)
    end
  end

  def initialize(account, answer)
    @account = account
    holdings = account.holdings.order(:id).to_a
    @index = %i[isin symbol name].index_with { |key| holdings.group_by { normalize(it[key]) } }
    @warnings = answer.fetch("warnings").dup
    @rows = build_rows(answer.fetch("rows"))
    flag_duplicates
    @untouched = missing(holdings)
  end

  private
    def build_rows(rows)
      @warnings << "Used the account currency (#{@account.currency}) where none was shown." if rows.any? { it["currency"].blank? }
      rows = rows.map(&:symbolize_keys)
      duplicates = repeated_identifiers(rows)
      rows.zip(Amount.decimals(rows)).map { |row, decimal| build_row(row, duplicates.include?(row), decimal) }
    end

    def repeated_identifiers(rows)
      %i[isin symbol].flat_map do |key|
        groups = rows.group_by { normalize(it[key]) }.except(nil)
        groups.values.select(&:many?).flatten
      end.to_set
    end

    def missing(holdings)
      matched = @rows.pluck(:id).to_set
      holdings.reject { matched.include?(it.id) }
    end

    def normalize(text) = text&.unicode_normalize&.squish&.downcase&.presence

    def matches(row)
      @index.each do |key, holdings|
        value = normalize(row[key])
        return holdings[value] if value && holdings.key?(value)
      end
      []
    end

    def build_row(row, duplicate, decimal)
      return Row.new(@account, row, decimal:).build("duplicate_row") if duplicate

      candidates = matches(row)
      if candidates.many? || (candidates.one? && !same_position?(row, candidates.first))
        return Row.new(@account, row, decimal:).build("ambiguous_match")
      end

      Row.new(@account, row, candidates.first, decimal:).build
    end

    def flag_duplicates
      @rows.combination(2) do |left, right|
        next unless same_position?(left, right)

        [ left, right ].each { it.merge!(status: "needs_review", reason: "duplicate_row") }
      end
    end

    # Compare the strongest identifier present on both sides. A name match
    # cannot override conflicting symbols, nor a symbol conflicting ISINs.
    def same_position?(left, right)
      return left[:id] == right[:id] if left[:id] && right[:id]

      @index.each_key do |key|
        a = normalize(left[key])
        b = normalize(right[key])
        return a == b if a && b
      end
      false
    end
end
