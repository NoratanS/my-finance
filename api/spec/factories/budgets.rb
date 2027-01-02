FactoryBot.define do
  factory :budget do
    user
    tag { association :tag, user: }
    starts_on { Date.current.beginning_of_month }
    ends_on { Date.current.end_of_month }
    amount { 100_000 }
  end
end
