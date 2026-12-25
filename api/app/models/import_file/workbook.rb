# Check the ZIP central directory and declared expansion without ever extracting entries.
class ImportFile::Workbook
  def initialize(data)
    @data = data
    @expanded = 0
  end

  def valid?
    return false unless @data.start_with?("PK\3\4") && (finish = @data.rindex("PK\5\6"))

    count, size, @offset = @data.unpack("@#{finish + 10}vVV")
    return false unless @offset && count <= 1000 && @offset + size == finish

    names = Array.new(count) { entry }
    @offset == finish && workbook?(names)
  end

  private
    def workbook?(names)
      names.include?("[Content_Types].xml") && names.include?("xl/workbook.xml") &&
        names.any? { it.match?(%r{\Axl/worksheets/[^/]+\.xml\z}) }
    end

    def entry
      raise ImportFile::Invalid unless @data.byteslice(@offset, 4) == "PK\1\2"

      flags, size, length, extra, comment, local = @data.unpack("@#{@offset + 8}vx14Vv3x8V")
      check_size(flags, size, local)

      name = @data.byteslice(@offset + 46, length)
      check_local_header(local, name)

      @offset += 46 + length + extra + comment
      name
    end

    def check_size(flags, size, local)
      raise ImportFile::Invalid unless local && flags.even?

      @expanded += size
      raise ImportFile::Invalid if @expanded > 30.megabytes
    end

    def check_local_header(local, name)
      raise ImportFile::Invalid unless name && @data.byteslice(local, 4) == "PK\3\4"
      raise ImportFile::Invalid unless @data.byteslice(local + 30, name.size) == name
    end
end
