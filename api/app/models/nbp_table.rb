require "net/http"

# NBP's single latest A table. Reject a partial response to keep cross-rates on one date.
class NbpTable
  URL = URI("https://api.nbp.pl/api/exchangerates/tables/a/?format=json")
  CURRENCIES = User::CURRENCIES - [ "PLN" ]

  def self.fetch(now)
    response = Timeout.timeout(5) do
      Net::HTTP.start(URL.host, URL.port, use_ssl: true, open_timeout: 2, read_timeout: 3, max_retries: 0) { it.get(URL.request_uri) }
    end
    return unless response.code == "200"

    new(now).parse(response.body)
  rescue Timeout::Error, SocketError, IOError, SystemCallError, OpenSSL::SSL::SSLError, Net::ProtocolError, Net::HTTPBadResponse, Net::HTTPHeaderSyntaxError, Zlib::Error, ArgumentError
    nil
  end

  def initialize(now)
    @now = now
  end

  def parse(body)
    return unless body && body.bytesize <= 100_000

    tables = JSON.parse(body, decimal_class: BigDecimal)
    return unless tables.is_a?(Array) && tables.size == 1 && valid_table?(tables.first)

    rows(tables.first["rates"])
  rescue JSON::ParserError, Date::Error
    nil
  end

  private
    def valid_table?(table)
      return false unless table.is_a?(Hash) && table["table"] == "A" && table["rates"].is_a?(Array)
      return false unless /\A\d{4}-\d{2}-\d{2}\z/ === table["effectiveDate"]

      @date = Date.iso8601(table["effectiveDate"])
      @date.year.positive? && @date <= @now.in_time_zone("Europe/Warsaw").to_date
    end

    def rows(rates)
      found = {}
      rates.each do |rate|
        return unless rate.is_a?(Hash) && /\A[A-Z]{3}\z/ === rate["code"] && valid_rate?(rate["mid"])

        code = rate["code"]
        return if found.key?(code)

        found[code] = { currency: code, pln_per_unit: rate["mid"], effective_on: @date, fetched_at: @now }
      end
      found.values_at(*CURRENCIES) if (CURRENCIES - found.keys).empty?
    end

    def valid_rate?(mid)
      mid.is_a?(Numeric) && mid.positive? && mid < 10**10 && mid == mid.round(8)
    end
end
