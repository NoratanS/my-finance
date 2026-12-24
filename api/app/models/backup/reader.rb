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

      check_collections(file)
    end

    def check_collections(file)
      Backup::COLLECTIONS.each do |name|
        raise Backup::Invalid.new(name, "Expected a list") unless file[name].is_a?(Array)
      end
      raise TooLarge.new("transactions", "Maximum 50,000 transactions") if file["transactions"].size > MAX_TRANSACTIONS
    end
end
