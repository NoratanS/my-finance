require "action_controller/log_subscriber"

# Rails 8.1 includes exception.message here, which can contain ledger names and email addresses.
module HandledErrorLogging
  def rescue_from_callback(event)
    info { "rescue_from handled #{event.payload[:exception].class}" }
  end
end

ActionController::LogSubscriber.prepend(HandledErrorLogging)
