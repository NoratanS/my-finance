FactoryBot.define do
  factory :investment_account do
    user
    name { "Savings" }
    currency { "PLN" }
    kind { "savings" }
  end

  factory :holding do
    investment_account
    name { "Balance" }
    asset_class { "cash" }
    value { 100 }
    valued_on { Date.current }
  end
end
