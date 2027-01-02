class SessionResource
  include Alba::Resource

  attributes :id, :email, :admin, :currency, :time_zone, :accent
  attribute(:currency_locked, &:currency_locked?)
end
