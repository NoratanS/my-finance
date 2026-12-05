# GLOSSARY: Cadence. Where the charge after a given one falls, without drift: months clamp to the anchor day or the month's
# last day, so 31 Jan → 28 Feb → 31 Mar, and 29 Feb comes back in leap years (grilling 6–9).
class ChargeSchedule < Data.define(:cadence, :charge_day)
  MONTHS = { "monthly" => 1, "quarterly" => 3, "yearly" => 12 }.freeze

  def step(date)
    return date + 7 if cadence == "weekly"

    month = date >> MONTHS.fetch(cadence)
    month.change(day: [ charge_day, month.end_of_month.day ].min)
  end
end
