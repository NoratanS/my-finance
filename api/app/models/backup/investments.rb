# Investment dates, unlike ledger transactions, can predate 2000.
module Backup::Investments
  private
    def investment_account(row)
      row["name"] = name(row["name"])
      choice(row, "kind", InvestmentAccount::KINDS)
      choice(row, "currency", User::CURRENCIES)
      pension_fields(row)
    end

    def pension_fields(row)
      choice(row, "self_employed", row["kind"] == "ikze" ? [ true, false ] : [ nil ])
      if %w[ ike ikze ].include?(row["kind"])
        integer_in(row, "contributions", 0..Transaction::MAX_AMOUNT)
        integer_in(row, "contributions_year", 1..@today.year)
      else
        choice(row, "contributions", [ nil ])
        choice(row, "contributions_year", [ nil ])
      end
    end

    def investment_plan(row)
      account = row["investment_account_id"]
      reference("investment_accounts", account, "investment_account_id")
      row["name"] = name(row["name"])
      @plan_accounts ||= {}
      @plan_counts ||= Hash.new(0)
      @plan_accounts[row["id"]] = account
      @plan_counts[account] += 1
      invalid("investment_account_id", "Too many plans") if @plan_counts[account] > InvestmentPlan::MAX_PER_ACCOUNT
    end

    # Deleting a holding can leave a shortfall, never an excess.
    def holding_share(row)
      id = row["investment_plan_id"]
      return choice(row, "share", [ nil ]) if id.nil?

      reference("investment_plans", id, "investment_plan_id")
      invalid("investment_plan_id") unless @plan_accounts[id] == row["investment_account_id"]
      integer_in(row, "share", 0..100)
      @shares ||= Hash.new(0)
      @shares[id] += row["share"]
      invalid("share", "Shares exceed 100%") if @shares[id] > 100
    end

    def holding(row)
      holding_account(row["investment_account_id"])
      row["name"] = name(row["name"], 120)
      choice(row, "asset_class", Holding::ASSET_CLASSES)
      integer_in(row, "value", 0..Transaction::MAX_AMOUNT)
      holding_share(row)
      integer_in(row, "annual_rate_bps", 0..10_000) unless row["annual_rate_bps"].nil?
      date(row, "valued_on", @today, earliest: Date.new(1))
      holding_codes(row)
      payments(row)
    end

    def holding_account(id)
      reference("investment_accounts", id, "investment_account_id")
      @holding_counts ||= Hash.new(0)
      @holding_counts[id] += 1
      invalid("investment_account_id", "Too many holdings") if @holding_counts[id] > Holding::MAX_PER_ACCOUNT
    end

    def holding_codes(row)
      row["symbol"] = optional_code(row["symbol"], "symbol", 32)
      row["isin"] = optional_code(row["isin"], "isin", 12)
      invalid("isin") if row["isin"] && !Holding.valid_isin?(row["isin"])
    end

    def optional_code(value, field, limit)
      text(value, field, limit).strip.presence unless value.nil?
    end

    def payments(row)
      choice(row, "paid_in_regularly", [ true, false ])
      return if row["paid_in"].nil? && row["paid_in_since"].nil?

      money(row, "paid_in")
      date(row, "paid_in_since", @today, earliest: Date.new(1)) unless row["paid_in_since"].nil?
    end

    def integer_in(row, field, range)
      invalid(field) unless row[field].is_a?(Integer) && range.cover?(row[field])
    end
end
