require "rails_helper"
require "net/http"

RSpec.describe ExchangeRate do
  before do
    travel_to Time.utc(2026, 6, 12, 10, 15)
    allow(Net::HTTP).to receive(:start).and_raise("unexpected network request")
  end

  def table
    rates = { "EUR" => 4.5, "USD" => 4, "GBP" => 5, "CHF" => 4.2, "AUD" => 2.5 }
    { table: "A", effectiveDate: "2026-06-12", rates: rates.map { |code, mid| { code:, mid: } } }
  end

  def serve(body = [ table ], status: "200")
    response = instance_double(Net::HTTPResponse, code: status, body: body.to_json)
    client = instance_double(Net::HTTP)
    allow(client).to receive(:get).with("/api/exchangerates/tables/a/?format=json").and_return(response)
    allow(Net::HTTP).to receive(:start).with("api.nbp.pl", 443, use_ssl: true, open_timeout: 2, read_timeout: 3, max_retries: 0).and_yield(client)
  end

  def yesterday
    described_class.create!(currency: "EUR", effective_on: Date.yesterday, fetched_at: 1.day.ago, pln_per_unit: 4.1)
  end

  it "avoids a fetch for PLN or no conversion" do
    described_class.for_conversion([ "PLN" ], "PLN")
    described_class.for_conversion([ "EUR" ], "EUR")
    expect(Net::HTTP).not_to have_received(:start)
  end

  it "requests NBP table A once, replaces yesterday and shares it for other conversions", :aggregate_failures do
    yesterday
    serve
    described_class.for_conversion([ "EUR" ], "PLN")
    rates = described_class.for_conversion([ "PLN" ], "USD")
    expect([ rates.keys, described_class.count, described_class.find_by!(currency: "EUR").pln_per_unit ]).to eq([ [ "USD" ], 4, 4.5 ])
    expect(Net::HTTP).to have_received(:start).once
  end

  it "waits for Warsaw 12:15 after a morning fetch, including in summer" do
    travel_to Time.utc(2026, 6, 12, 10, 14)
    described_class.create!(currency: "EUR", effective_on: Date.yesterday, fetched_at: 4.hours.ago, pln_per_unit: 4.1)
    rates = described_class.for_conversion([ "EUR" ], "PLN")
    expect(rates.fetch("EUR")).not_to be_stale
  end

  it "refreshes at Warsaw 12:15 in winter even after a morning fetch" do
    travel_to Time.utc(2026, 12, 1, 11, 15)
    described_class.create!(currency: "EUR", effective_on: Date.yesterday, fetched_at: 4.hours.ago, pln_per_unit: 4.1)
    serve([ table.merge(effectiveDate: Date.current.iso8601) ])
    expect(described_class.for_conversion([ "EUR" ], "PLN").fetch("EUR").pln_per_unit).to eq(4.5)
  end

  it "lets a concurrent reader see stale rates during a refresh", :aggregate_failures do
    yesterday
    during_fetch = nil
    allow(Net::HTTP).to receive(:start) do
      during_fetch = described_class.for_conversion([ "EUR" ], "PLN").fetch("EUR")
      raise Net::ReadTimeout
    end
    described_class.for_conversion([ "EUR" ], "PLN")
    expect(during_fetch).to be_stale
    expect(Net::HTTP).to have_received(:start).once
  end

  it "backs off across currencies for 15 minutes even without any rates" do
    allow(Net::HTTP).to receive(:start).and_raise(SocketError)
    described_class.for_conversion([ "USD" ], "PLN")
    travel 14.minutes
    described_class.for_conversion([ "EUR" ], "PLN")
    travel 1.minute
    described_class.for_conversion([ "EUR" ], "PLN")
    expect(Net::HTTP).to have_received(:start).twice
  end

  it "starts the wait after the failure, including time spent waiting for NBP" do
    allow(Net::HTTP).to receive(:start) do
      travel 4.seconds
      raise Net::ReadTimeout
    end
    described_class.for_conversion([ "EUR" ], "PLN")
    travel 899.seconds
    described_class.for_conversion([ "EUR" ], "PLN")
    expect(Net::HTTP).to have_received(:start).once
  end

  it "keeps the previous rate and flags it after a timeout" do
    yesterday
    allow(Net::HTTP).to receive(:start).and_raise(Net::OpenTimeout)
    rate = described_class.for_conversion([ "EUR" ], "PLN").fetch("EUR")
    expect(rate).to have_attributes(pln_per_unit: 4.1, stale?: true)
  end

  it "caps the entire GET including a trickling response", :aggregate_failures do
    allow(Timeout).to receive(:timeout).with(5).and_raise(Timeout::Error)
    expect(described_class.for_conversion([ "EUR" ], "PLN")).to be_empty
    expect(Timeout).to have_received(:timeout).with(5)
  end

  it "ignores a non-success status" do
    serve(status: "503")
    expect(described_class.for_conversion([ "EUR" ], "PLN")).to be_empty
  end

  it "ignores malformed JSON" do
    response = instance_double(Net::HTTPResponse, code: "200", body: "{")
    client = instance_double(Net::HTTP, get: response)
    allow(Net::HTTP).to receive(:start).and_yield(client)
    expect(described_class.for_conversion([ "EUR" ], "PLN")).to be_empty
  end

  [ { table: "B" }, { effectiveDate: "2026-06-13" }, { effectiveDate: "2026-02-31" }, { rates: [] },
    { rates: nil } ].each do |change|
    it "does not replace cached data for #{change}" do
      yesterday
      serve([ table.merge(change) ])
      expect(described_class.for_conversion([ "EUR" ], "PLN").fetch("EUR")).to be_stale
    end
  end

  [ 0, -1, "4", nil, 1e20 ].each do |mid|
    it "rejects the whole table if one rate is #{mid.inspect}" do
      broken = table
      broken[:rates][1][:mid] = mid
      serve([ broken ])
      expect(described_class.for_conversion([ "EUR" ], "PLN")).to be_empty
    end
  end

  it "refuses an older publication even when the response is otherwise valid" do
    yesterday
    serve([ table.merge(effectiveDate: "2026-06-10") ])
    expect(described_class.for_conversion([ "EUR" ], "PLN").fetch("EUR")).to be_stale
  end

  it "allows only one rate for a currency in the database" do
    yesterday
    expect { yesterday }.to raise_error(ActiveRecord::RecordNotUnique)
  end

  [ { currency: "PLN" }, { pln_per_unit: 0 }, { pln_per_unit: -1 }, { effective_on: "2026-06-12" } ].each do |attributes|
    it "rejects #{attributes} in the database" do
      rate = yesterday
      expect { rate.update_columns(attributes) }.to raise_error(ActiveRecord::StatementInvalid, /CheckViolation/) # rubocop:disable Rails/SkipsModelValidations -- exercise the database directly
    end
  end

  it "rejects repeated currencies" do
    broken = table
    broken[:rates] << broken[:rates].first
    serve([ broken ])
    expect(described_class.for_conversion([ "EUR" ], "PLN")).to be_empty
  end

  it "uses Monday's table on Tuesday afternoon but tries again on the first visit an hour later", :aggregate_failures do
    travel_to Time.utc(2026, 6, 16, 11)
    serve([ table.merge(effectiveDate: "2026-06-15") ])
    rate = described_class.for_conversion([ "EUR" ], "PLN").fetch("EUR")
    expect(rate).to have_attributes(pln_per_unit: 4.5, stale?: false)
    travel 59.minutes
    described_class.for_conversion([ "USD" ], "PLN")
    expect(Net::HTTP).to have_received(:start).once
    travel 1.minute
    serve([ table.merge(effectiveDate: "2026-06-16") ])
    expect(described_class.for_conversion([ "EUR" ], "PLN").fetch("EUR")).to have_attributes(effective_on: Date.current, stale?: false)
  end

  it "calls the last table before Christmas stale only when it is over five days old" do
    travel_to Time.utc(2026, 12, 25, 11, 30)
    rate = described_class.new(effective_on: "2026-12-23", fetched_at: Time.current)
    expect([ rate.stale?(Time.utc(2026, 12, 25, 11, 30)), rate.tap { it.fetched_at = "2026-12-29 11:20" }.stale?(Time.utc(2026, 12, 29, 11, 30)) ])
      .to eq([ false, true ])
  end

  it "does not retry a Friday publication hourly over the weekend" do
    travel_to Time.utc(2026, 6, 13, 11)
    serve
    described_class.for_conversion([ "EUR" ], "PLN")
    travel 2.hours
    described_class.for_conversion([ "EUR" ], "PLN")
    expect(Net::HTTP).to have_received(:start).once
  end

  it "waits over Saturday morning when Friday was a holiday" do
    travel_to Time.utc(2026, 6, 13, 6)
    serve([ table.merge(effectiveDate: "2026-06-11") ])
    described_class.for_conversion([ "EUR" ], "PLN")
    travel 2.hours
    described_class.for_conversion([ "EUR" ], "PLN")
    expect(Net::HTTP).to have_received(:start).once
  end

  it "expects Friday's table on a Monday morning" do
    travel_to Time.utc(2026, 6, 15, 6)
    serve([ table.merge(effectiveDate: "2026-06-11") ])
    described_class.for_conversion([ "EUR" ], "PLN")
    travel 1.hour
    serve
    expect(described_class.for_conversion([ "EUR" ], "PLN").fetch("EUR").effective_on).to eq(Date.new(2026, 6, 12))
  end
end
