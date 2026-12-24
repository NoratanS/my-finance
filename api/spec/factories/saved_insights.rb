FactoryBot.define do
  factory :saved_insight do
    user
    sequence(:name) { |n| "Insight #{n}" }
    query { Insight.new.to_stored }

    trait :pinned do
      pinned_at { Time.current }
    end
  end
end
