# Be sure to restart your server when you modify this file.

# Configure parameters to be partially matched (e.g. passw matches password) and filtered from the log file.
# Use this to limit dissemination of sensitive information.
# See the ActiveSupport::ParameterFilter documentation for supported notations and behaviors.
Rails.application.config.filter_parameters += [
  :passw, :email, :secret, :token, :_key, :crypt, :salt, :certificate, :otp, :ssn, :cvv, :cvc,
  :description, :amount, :price, :notes, :name, :query, :tag_id, :group_id, :transaction_id,
  :file, :value, :paid_in, :symbol, :isin, :contributions, :annual_rate,
  :kind, :date, :starts_on, :ends_on, :cadence, :next_charge_on, /\Aq\z/i,
  # Rails filters the request path before decoding query keys, so %71 would bypass q.
  /%[0-9a-f]{2}/i,
  # Transaction searches also reach the SQL debug log as unnamed binds (nil key).
  /\A\z/
]
