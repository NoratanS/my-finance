class HoldingExtraction
  class Answer
    def parse(body)
      raise Failed unless body.is_a?(String) && body.bytesize <= 1.megabyte

      document = JSON.parse(text(JSON.parse(body)))
      raise Failed unless valid?(document)

      document
    rescue JSON::ParserError
      raise Failed, cause: nil
    end

    private
      def text(response)
        raise Failed unless response.is_a?(Hash)
        raise Unreadable if response["status"] == "incomplete"
        output = response["output"]
        raise Failed unless response["status"] == "completed" && output.is_a?(Array)

        message = only_item(output.reject { it.is_a?(Hash) && it["type"] == "reasoning" })
        message_text(message)
      end

      def only_item(items)
        raise Failed unless items.is_a?(Array) && items.size == 1 && items.first.is_a?(Hash)

        items.first
      end

      def message_text(message)
        raise Failed unless message["type"] == "message"

        part = only_item(message["content"])
        raise Unreadable if part["type"] == "refusal"
        raise Failed unless message["status"] == "completed" && part["type"] == "output_text"

        part["text"].tap { raise Failed unless it.is_a?(String) }
      end

      def valid?(document)
        return false unless document.is_a?(Hash) && document.keys.sort == %w[rows warnings]

        warnings = document["warnings"]
        rows = document["rows"]
        warnings.is_a?(Array) && warnings.all?(String) && rows.is_a?(Array) && rows.size <= 50 && rows.all? { valid_row?(it) }
      end

      def valid_row?(row)
        row.is_a?(Hash) && row.keys.sort == FIELDS.sort &&
          row.values.all? { it.nil? || (it.is_a?(String) && it.size <= 256 && it.exclude?("\0")) }
      end
  end
end
