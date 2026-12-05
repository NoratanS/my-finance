FactoryBot.define do
  factory :subscription do
    user
    sequence(:name) { |n| "Service #{n}" }
    price { 1_000 }
    cadence { "monthly" }
    next_charge_on { Date.current }
  end
end
