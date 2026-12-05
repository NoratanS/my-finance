# The landing page's figures (Dashboard), matching the Dashboard schema.
class DashboardResource
  include Alba::Resource

  attributes :totals, :transaction_count
end
