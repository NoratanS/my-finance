# The web compresses the JSON file for transport. Accept one complete member, including its CRC.
class Backup::Reader
  MAX_BODY = 4_000_000
  MAX_INFLATED = 32.megabytes
  CHUNK = 64.kilobytes
  MAX_TRANSACTIONS = 50_000

  class Malformed < Backup::Invalid
    problem :bad_request, "Send a gzip-compressed JSON backup", type: "malformed-backup"
  end

  class TooLarge < Backup::Invalid
    problem :content_too_large, "The backup is too large", type: "backup-too-large"
  end

  attr_reader :warnings

  def initialize(body)
    @body = body
    @warnings = []
  end

  def read
    file = parse
    check_header(file)
    @warnings = Backup::Legacy.new(file).upgrade! if file["version"] == 1
    Backup::Validator.new(file).validate!
    file
  end

  private
    def parse
      json = inflate.force_encoding(Encoding::UTF_8)
      raise Malformed.new("file", "Expected UTF-8") unless json.valid_encoding?
      Backup::JsonLimits.new.check!(json)

      # The parser does not count an innermost empty array or object. Bound those to 16 too.
      JSON.parse(json, max_nesting: 15, allow_duplicate_key: false, allow_comments: false, allow_invalid_escape: false)
    rescue JSON::ParserError
      raise Malformed.new("file", "Expected valid JSON without duplicate keys")
    end

    def inflate
      bytes = @body.read(MAX_BODY + 1).to_s
      raise TooLarge.new("file", "Maximum 4 MB compressed") if bytes.bytesize > MAX_BODY

      stream = StringIO.new(bytes)
      Zlib::GzipReader.wrap(stream) { |gzip| read_member(gzip, stream) }
    rescue Zlib::Error, EOFError
      raise Malformed.new("file", "Invalid or incomplete gzip stream")
    end

    def read_member(gzip, stream)
      json = String.new(encoding: Encoding::BINARY)
      until gzip.eof?
        raise TooLarge.new("file", "Maximum 32 MiB after decompression") if json.bytesize >= MAX_INFLATED

        json << gzip.read([ CHUNK, MAX_INFLATED - json.bytesize ].min)
      end
      raise Malformed.new("file", "Unexpected data after gzip stream") if gzip.unused || !stream.eof?

      json
    end

    def check_header(file)
      raise Backup::Invalid.new("format", "Expected a my-finance backup") unless file.is_a?(Hash) && file["format"] == Backup::FORMAT
      raise Backup::Invalid.new("version", "Expected version 1 or 2") unless [ 1, 2 ].any? { it.eql?(file["version"]) }

      add_empty_investments(file) if file["version"] == 1
      check_collections(file)
      drop_payment_history(file)
      upgrade_holdings(file)
    end

    # The first version 2 files carried what Undo on Mark as paid read; nothing reads it now (ADR 0024).
    def drop_payment_history(file)
      return unless file["version"] == 2

      file["transactions"].grep(Hash).each { it.except!("charge_due_on", "advanced_next_charge_to") }
    end

    # The first version 2 files had a funds class. As in the migration, a fund that says no more is a mixed one.
    def upgrade_holdings(file)
      file["holdings"].grep(Hash).each do |row|
        row["asset_class"] = "mixed" if row["asset_class"] == "funds"
        row["investment_plan_id"] = row["share"] = nil unless row.key?("investment_plan_id") || row.key?("share")
      end
    end

    def add_empty_investments(file)
      %w[ investment_accounts investment_plans holdings ].each do |name|
        raise Backup::Invalid.new(name, "Unexpected field in version 1") if file.key?(name)

        file[name] = []
      end
    end

    def check_collections(file)
      file["investment_plans"] = [] unless file.key?("investment_plans")
      Backup::COLLECTIONS.each do |name|
        raise Backup::Invalid.new(name, "Expected a list") unless file[name].is_a?(Array)
      end
      if file["investment_accounts"].size > InvestmentAccount::MAX_PER_USER
        raise Backup::Invalid.new("investment_accounts", "Too many investment accounts")
      end
      raise TooLarge.new("transactions", "Maximum 50,000 transactions") if file["transactions"].size > MAX_TRANSACTIONS
    end
end
