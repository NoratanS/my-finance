# JSON values are checked before ActiveRecord can coerce them. Fail at the first indexed field.
module Backup::Fields
  def invalid(field, reason = "Invalid value")
    raise Backup::Invalid.new([ @path, field ].compact_blank.join(".").presence || "file", reason)
  end

  def keys!(object, required, optional = [])
    invalid(nil, "Expected an object") unless object.is_a?(Hash)
    invalid(nil, "Unexpected field") unless (object.keys - required - optional).empty?
    missing = required - object.keys
    invalid(missing.first, "Missing field") if missing.any?
  end

  def choice(row, field, choices)
    invalid(field, "Unknown value") unless choices.include?(row[field])
  end

  def text(value, field, limit = nil)
    invalid(field, "Expected text") unless value.is_a?(String) && value.valid_encoding? && value.exclude?("\0")
    invalid(field, "Maximum #{limit} characters") if limit && value.size > limit
    value
  end

  def name(value, limit = 60)
    value = text(value, "name", limit).strip
    invalid("name", "Name required") if value.blank?
    value
  end

  def date(row, field, latest = nil, earliest: Transaction::FIRST_DATE)
    value = row[field]
    invalid(field, "Expected YYYY-MM-DD") unless value.is_a?(String) && value.match?(/\A\d{4}-\d{2}-\d{2}\z/)
    day = Date.iso8601(value)
    invalid(field, "Cannot be before #{earliest.year}") if day < earliest
    invalid(field, "Cannot be after #{latest}") if latest && day > latest
    day
  rescue Date::Error
    invalid(field, "Expected a calendar date")
  end

  def timestamp(value, field)
    pattern = /\A[1-9]\d{3}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)\z/
    invalid(field, "Expected an ISO timestamp") unless value.is_a?(String) && value.match?(pattern)
    DateTime.iso8601(value).to_time.utc
  rescue ArgumentError
    invalid(field, "Expected a valid timestamp")
  end

  def money(row, field)
    value = row[field]
    invalid(field, "Expected positive integer minor units") unless value.is_a?(Integer) && value.between?(1, Transaction::MAX_AMOUNT)
  end

  def register_id(row, ids)
    invalid("id", "Expected a positive integer") unless row.is_a?(Hash) && row["id"].is_a?(Integer) && row["id"].positive?
    invalid("id", "Duplicate ID") unless ids.add?(row["id"])
  end

  def reference(table, id, field)
    invalid(field, "Missing reference in #{table}") unless @ids.fetch(table).include?(id)
  end
end
