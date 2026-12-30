# One tag on one subscription; every charge recorded from it gets the subscription's tags.
class SubscriptionTag < ApplicationRecord
  belongs_to :subscription
  belongs_to :tag
end
