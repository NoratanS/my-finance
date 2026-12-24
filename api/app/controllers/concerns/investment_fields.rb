# The first holding nested inside a new account uses the same fields as a separate holding.
module InvestmentFields
  REQUIRED = { name: String, asset_class: String, value: Integer, valued_on: Date }.freeze
  OPTIONAL = { symbol: String, isin: String, annual_rate_bps: Integer, paid_in: Integer, paid_in_since: Date,
               paid_in_regularly: [ true, false ] }.freeze

  private
    def holding_fields(source, partial: false)
      raise ActionController::ParameterMissing, :holding unless source.is_a?(ActionController::Parameters)

      required = required_fields(source, partial)
      optional = OPTIONAL.filter_map do |name, type|
        [ name, optional_field(source, name, type) ] if source.key?(name)
      end
      (required + optional).to_h.presence || raise(ActionController::ParameterMissing, :holding)
    end

    def required_fields(source, partial)
      required = partial ? REQUIRED.select { |name, _| source.key?(name) } : REQUIRED
      required.map { |name, type| [ name, typed_field(source, name, type) ] }
    end

    def optional_field(source, name, type)
      return if source[name].nil? && name != :paid_in_regularly

      typed_field(source, name, type)
    end

    def typed_field(source, name, type)
      value = source[name]
      return Date.iso8601(value) if type == Date && /\A\d{4}-\d{2}-\d{2}\z/ === value
      return value if Array(type).any? { it === value }

      raise ActionController::ParameterMissing, name
    rescue Date::Error
      raise ActionController::ParameterMissing, name
    end

    def expect_boolean(name)
      typed_field(params, name, [ true, false ])
    end
end
