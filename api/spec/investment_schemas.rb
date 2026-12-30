# Inputs and outputs share the same fields, including the first holding nested on account creation.
module InvestmentSchemas
  def self.object(properties, required = properties.keys)
    { type: :object, properties:, required: required.map(&:to_s), additionalProperties: false }
  end

  def self.ref(name) = { "$ref" => "#/components/schemas/#{name}" }

  INTEGER = { type: :integer }.freeze
  NULL_INTEGER = INTEGER.merge(nullable: true).freeze
  DATE = { type: :string, format: :date }.freeze
  BOOLEAN = { type: :boolean }.freeze
  KIND = { type: :string, enum: InvestmentAccount::KINDS }.freeze
  ASSET = { type: :string, enum: Holding::ASSET_CLASSES }.freeze
  RETURN = {
    rate: { type: :number, nullable: true, description: "Annual fraction, e.g. 0.1 for 10%." },
    reason: { type: :string, nullable: true, description: "Why the rate is unavailable, or null when known." }
  }.freeze

  HOLDING = {
    name: { type: :string, minLength: 1, maxLength: 120 }, asset_class: ASSET,
    value: INTEGER.merge(minimum: 0, maximum: Transaction::MAX_AMOUNT), valued_on: DATE,
    symbol: { type: :string, nullable: true, maxLength: 32 }, isin: { type: :string, nullable: true },
    paid_in: NULL_INTEGER.merge(minimum: 1, maximum: Transaction::MAX_AMOUNT), paid_in_since: DATE.merge(nullable: true),
    paid_in_regularly: BOOLEAN, annual_rate_bps: NULL_INTEGER.merge(minimum: 0, maximum: 10_000)
  }.freeze
  PERCENT = INTEGER.merge(minimum: 0, maximum: 100).freeze
  STORED_HOLDING = HOLDING.merge(id: INTEGER, investment_account_id: INTEGER, investment_plan_id: NULL_INTEGER, share: PERCENT.merge(nullable: true)).freeze
  CONTRIBUTIONS = INTEGER.merge(minimum: 0, maximum: Transaction::MAX_AMOUNT,
    description: "PLN minor units paid into IKE or IKZE for the current year. Send contributions_year to reject stale forms.").freeze
  ACCOUNT = {
    name: { type: :string, minLength: 1, maxLength: 60 }, kind: KIND, currency: ref("Currency"),
    contributions: CONTRIBUTIONS, contributions_year: INTEGER.merge(minimum: 1, maximum: 9999),
    self_employed: BOOLEAN.merge(description: "IKZE only.")
  }.freeze
  READ_ACCOUNT = ACCOUNT.merge(
    id: INTEGER, contributions: CONTRIBUTIONS.merge(nullable: true), contributions_year: NULL_INTEGER, self_employed: BOOLEAN.merge(nullable: true),
    shared_contributions: NULL_INTEGER.merge(description: "This year's PLN minor units across all accounts of this kind when more than one."),
    limit: NULL_INTEGER.merge(description: "Annual limit in PLN minor units, when published."), remaining: NULL_INTEGER
  ).freeze

  SHARE = { type: :number, minimum: 0, maximum: 1 }.freeze
  SUMMARY = object(RETURN.merge(coverage: SHARE.merge(description: "Fraction of known value with a return."))).freeze
  ALLOCATION = { value: INTEGER, share: SHARE }.freeze

  VERSION = { type: :string, description: "Opaque version of the entire holding at review." }.freeze

  PLAN = { id: INTEGER, name: ACCOUNT[:name] }.freeze
  PLAN_ROW = {
    oneOf: [ object(id: INTEGER, share: PERCENT),
      object(HOLDING.slice(:name, :asset_class, :value, :paid_in).merge(share: PERCENT), %i[name asset_class share]) ]
  }.freeze

  SCHEMAS = {
    Investments: object(
      total: INTEGER.merge(description: "Sum of converted holdings in display currency minor units."),
      currency: ref("Currency"), incomplete: BOOLEAN.merge(description: "A missing exchange rate excludes at least one account."),
      yearly_return: SUMMARY,
      accounts: { type: :array, items: ref("InvestmentAccountSummary") },
      rates: { type: :array, items: ref("ExchangeRate") },
      by_kind: { type: :array, items: object(ALLOCATION.merge(kind: KIND)) },
      by_asset_class: { type: :array, items: object(ALLOCATION.merge(asset_class: ASSET)) }
    ),
    ExchangeRate: object(currency: ref("Currency"), pln_per_unit: { type: :number }, effective_on: DATE, stale: BOOLEAN),
    InvestmentAccountSummary: object(READ_ACCOUNT.merge(
      native_value: INTEGER, converted_value: NULL_INTEGER, holding_count: INTEGER,
      oldest_valued_on: DATE.merge(nullable: true), yearly_return: SUMMARY
    )),
    BackupInvestmentAccount: object(READ_ACCOUNT.except(:limit, :remaining, :shared_contributions)),
    BackupHolding: object(STORED_HOLDING),
    BackupInvestmentPlan: object(PLAN.merge(investment_account_id: INTEGER)),
    InvestmentPlan: object(PLAN),
    InvestmentPlanInput: object(name: ACCOUNT[:name], seen_currency: ref("Currency"),
      holdings: { type: :array, minItems: 1, maxItems: Holding::MAX_PER_ACCOUNT, items: PLAN_ROW }),
    NestedHoldingInput: object(HOLDING, %i[name asset_class value valued_on]),
    HoldingInput: object(HOLDING.merge(seen_currency: ref("Currency")), %i[name asset_class value valued_on seen_currency]),
    Deposit: object(seen_currency: ref("Currency"), parts: {
      type: :array, minItems: 1, maxItems: Holding::MAX_PER_ACCOUNT,
      items: object(id: INTEGER, seen_version: VERSION, amount: INTEGER.merge(minimum: 1, maximum: Transaction::MAX_AMOUNT))
    }),
    HoldingChanges: object(seen_currency: ref("Currency"), changes: {
      type: :array, minItems: 1, maxItems: Holding::MAX_PER_ACCOUNT,
      items: object(HOLDING.merge(id: INTEGER, seen_version: VERSION), %i[id seen_version]).merge(minProperties: 3)
    }),
    HoldingUpdate: object(HOLDING.merge(seen_currency: ref("Currency"))).except(:required).merge(
      minProperties: 1, description: "Only supplied fields change. Include seen_currency with value or paid_in."),
    Holding: object(STORED_HOLDING.merge(version: VERSION, yearly_return: object(RETURN))),
    InvestmentAccountInput: object(ACCOUNT.merge(holding: ref("NestedHoldingInput")), %i[name kind currency]),
    InvestmentAccountUpdate: object(ACCOUNT).except(:required).merge(minProperties: 1),
    InvestmentAccountDetail: object(READ_ACCOUNT.merge(plans: { type: :array, items: ref("InvestmentPlan") },
      holdings: { type: :array, items: ref("Holding") }))
  }.freeze
end
