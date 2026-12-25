# Bound big-integer conversion and container allocation before handing the text to JSON.parse.
class Backup::JsonLimits
  MAX_CONTAINERS = 1_000_000

  def initialize
    @containers = @digits = 0
    @quoted = @escaped = false
  end

  def check!(json)
    # Only a possible violation needs a second pass to discount quoted text.
    return unless json.count("[{") > MAX_CONTAINERS || json.match?(/(?<!\d)\d{300}/)

    json.each_byte do |byte|
      if @quoted
        @quoted = false if !@escaped && byte == '"'.ord
        @escaped = !@escaped && byte == "\\".ord
      else
        count(byte)
      end
    end
  end

  private
    def count(byte)
      @quoted = byte == '"'.ord
      @containers += 1 if byte == "[".ord || byte == "{".ord
      @digits = byte.between?(48, 57) ? @digits + 1 : 0
      return if @containers <= MAX_CONTAINERS && @digits < 300

      raise Backup::Reader::Malformed.new("file", "Too many arrays or objects, or a number is too long")
    end
end
