class ExchangeRate < ApplicationRecord
  def self.cutoff(now)
    warsaw = now.in_time_zone("Europe/Warsaw")
    publication = warsaw.change(hour: 12, min: 15)
    warsaw < publication ? publication.yesterday : publication
  end

  def self.for_conversion(currencies, target)
    foreign = currencies - [ target ]
    return {} if foreign.empty?

    needed = (foreign | [ target ]) - [ "PLN" ]
    cached = cached_rates(needed)
    now = Time.current
    return cached if needed.all? { cached[it] && !cached[it].due?(now) }
    return cached unless ExchangeRateRefresh.claim(now)

    refresh(now) ? cached_rates(needed) : cached
  end

  def self.cached_rates(needed)
    where(currency: needed).order(:currency).index_by(&:currency)
  end

  def self.refresh(now)
    rows = NbpTable.fetch(now)
    effective_on = rows&.first&.fetch(:effective_on)
    if !effective_on || exists?(effective_on: (effective_on + 1)..)
      ExchangeRateRefresh.find(1).update!(retry_at: 15.minutes.from_now)
      return
    end

    transaction do
      # The complete supported table was checked before replacing any row.
      upsert_all(rows, unique_by: :currency) # rubocop:disable Rails/SkipsModelValidations -- validated together in NbpTable
      ExchangeRateRefresh.find(1).update!(retry_at: retry_at(now, effective_on))
    end
  end

  def self.delayed?(now, effective_on)
    return false if now.in_time_zone("Europe/Warsaw").on_weekend?

    expected = cutoff(now).to_date
    expected = expected.prev_weekday if expected.on_weekend?
    effective_on < expected
  end

  def self.retry_at(now, effective_on)
    delayed?(now, effective_on) ? now + 1.hour : cutoff(now).tomorrow
  end

  def due?(now) = unchecked?(now) || ExchangeRate.delayed?(now, effective_on)

  # The newest published rate isn't stale over a holiday. The longest break between tables is five days.
  def stale?(now = Time.current)
    unchecked?(now) || effective_on < now.to_date - 5
  end

  private
    def unchecked?(now) = fetched_at < ExchangeRate.cutoff(now)
end
