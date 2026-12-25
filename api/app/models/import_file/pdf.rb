# Count pages from their markers, including those in the compressed object streams of PDF 1.5 and later.
class ImportFile::Pdf
  MAX_PAGES = 10
  MAX_EXPANDED = 20.megabytes
  PAGE = %r{/Type\s*/Page\b}n

  def initialize(data)
    @data = data
  end

  def valid?
    @data.start_with?("%PDF-") && @data.exclude?("/Encrypt") && pages <= MAX_PAGES
  end

  private
    def pages = @data.scan(PAGE).size + object_streams.scan(PAGE).size

    # One pass over the file, with one limit for everything it expands to.
    def object_streams
      @data.split("endstream").each_with_object(+"".b) do |part, expanded|
        header = part.index("/ObjStm") or next
        body = part.index("stream", header) or next
        inflate(part.byteslice(body + "stream".size..).sub(/\A\r?\n/n, ""), expanded)
      end
    end

    def inflate(body, expanded)
      Zlib::Inflate.new.inflate(body) do |chunk|
        expanded << chunk
        raise ImportFile::Invalid if expanded.bytesize > MAX_EXPANDED
      end
    rescue Zlib::Error
      raise ImportFile::Invalid, cause: nil
    end
end
