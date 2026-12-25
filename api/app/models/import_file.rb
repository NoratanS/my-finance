require "csv"
require "marcel"

class ImportFile
  MAX_BYTES = 3.megabytes
  XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  TYPES = { "png" => "image/png", "jpg" => "image/jpeg", "jpeg" => "image/jpeg", "webp" => "image/webp",
            "pdf" => "application/pdf", "csv" => "text/csv", "xlsx" => XLSX }.freeze

  class Invalid < ApplicationError
    problem :unprocessable_content, "Send a PNG, JPEG, WebP, PDF, XLSX or CSV up to 3 MB.", type: "invalid-import-file"

    def members = { errors: { file: [ title ] } }
  end

  def initialize(filename, encoded)
    @extension = File.extname(filename).delete_prefix(".").downcase
    @type = TYPES.fetch(@extension) { raise Invalid }
    raise Invalid if encoded.bytesize > MAX_BYTES * 4 / 3
    raise Invalid unless matches?(Base64.strict_decode64(encoded))

    @url = "data:#{@type};base64,#{encoded}"
  rescue ArgumentError
    raise Invalid, cause: nil
  end

  def input
    return { type: "input_image", image_url: @url, detail: "high" } if @type.start_with?("image/")

    { type: "input_file", filename: "statement.#{@extension}", file_data: @url }
  end

  private
    def matches?(data)
      case @extension
      when "csv" then csv?(data.force_encoding("UTF-8"))
      when "xlsx" then Workbook.new(data).valid?
      when "pdf" then data.start_with?("%PDF-") && data.exclude?("/Encrypt") && data.scan(%r{/Type\s*/Page\b}).size <= 10
      else Marcel::MimeType.for(StringIO.new(data)) == @type
      end
    end

    # CSV has no magic number. Require text with a header and a matching data row.
    def csv?(text)
      return false unless text.valid_encoding? && !text.match?(/[\x00-\x08\x0b-\x0c\x0e-\x1f]/)

      [ ",", ";", "\t" ].any? { tabular?(text, it) }
    end

    def tabular?(text, separator)
      first, second = CSV.new(text, col_sep: separator, skip_blanks: true).take(2)
      first && second && first.size > 1 && second.size == first.size
    rescue CSV::MalformedCSVError
      false
    end
end
