require "rails_helper"
require "net/http"

RSpec.describe ExchangeRateRefresh, type: :model do
  self.use_transactional_tests = false

  before { travel_to Time.utc(2026, 6, 12, 12) }

  after do
    ExchangeRate.delete_all
    described_class.delete_all
  end

  it "holds no transaction during HTTP and another connection immediately gets yesterday's table" do
    ExchangeRate.create!(currency: "EUR", effective_on: Date.yesterday, fetched_at: 1.day.ago, pln_per_unit: 4)
    reader = nil
    allow(Net::HTTP).to receive(:start) do
      raise "fetch during transaction" if described_class.connection.transaction_open?
      raise "duplicate fetch" unless Thread.current == Thread.main

      reader = write_in_thread { ExchangeRate.for_conversion([ "EUR" ], "PLN").fetch("EUR") }.value
      raise Net::ReadTimeout
    end
    ExchangeRate.for_conversion([ "EUR" ], "PLN")
    expect(reader).to have_attributes(stale?: true, pln_per_unit: 4)
  end
end
