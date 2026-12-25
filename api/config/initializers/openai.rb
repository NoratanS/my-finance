if ENV["OPENAI_FAKE"] == "1" && !Rails.env.local?
  raise "OPENAI_FAKE is only available in development and test"
end
