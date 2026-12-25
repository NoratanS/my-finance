# Rates and coverage are fractions. Capital and value are in the same currency within each total.
class YearlyReturn
  Figure = Data.define(:rate, :reason)
  Summary = Data.define(:rate, :coverage, :reason)

  def self.for(holding, today: Date.current)
    bps = holding.annual_rate_bps
    return Figure.new(bps.fdiv(10_000), nil) if bps
    paid_in = holding.paid_in
    return Figure.new(nil, "needs what you paid in") unless paid_in
    return Figure.new(nil, "needs a start date") unless holding.paid_in_since

    years = invested_years(holding, today)
    return Figure.new(nil, "too early") if years < 0.5

    growth = holding.value.fdiv(paid_in)
    Figure.new(growth**(1 / years) - 1, nil)
  end

  def self.invested_years(holding, today)
    years = (today - holding.paid_in_since).fdiv(365)
    holding.paid_in_regularly ? years / 2 : years
  end

  def self.total(holdings)
    total = new
    holdings.each { total.add(it, value: it.value, capital: it.paid_in || it.value) }
    total.summary
  end

  def initialize
    @capital = @weighted = @covered = @value = 0
    @today = Date.current
  end

  def add(holding, value:, capital:)
    figure = YearlyReturn.for(holding, today: @today)
    @value += value
    return @reason ||= figure.reason unless figure.rate

    @capital += capital
    @weighted += capital * figure.rate
    @covered += value
  end

  def summary
    coverage = @value.zero? ? 0 : @covered.fdiv(@value)
    return Summary.new(nil, coverage, @reason || "no capital") if @capital.zero?

    Summary.new(@weighted.fdiv(@capital).round(4).to_f, coverage, nil)
  end
end
