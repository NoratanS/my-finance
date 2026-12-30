# A domain error that carries its own RFC 9457 problem (ADR 0011), so ApplicationController answers every one with one rescue.
# No defaults: an error that names no type or title answers without it, and the controller spec's walk fails on it.
class ApplicationError < StandardError
  class_attribute :status, :type, :title, instance_writer: false

  # The status (a Rack symbol), the title the user reads, and the type: "about:blank" where the title says it all.
  # An error whose title or type depends on the instance leaves it out here and defines it.
  def self.problem(status, title = nil, type: nil)
    self.status = status
    self.title = title
    self.type = type
  end

  # Members beside type, title and status: errors, the field messages, or a named type's own.
  def members = {}
end
