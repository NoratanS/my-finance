FactoryBot.define do
  factory :subscription do
    user
    sequence(:name) { |n| "Service #{n}" }
    price { 1_000 }
    cadence { "monthly" }
    # Not due, so only an example that asks for a due one records a charge.
    next_charge_on { Date.current + 10 }
  end
end
