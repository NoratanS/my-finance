class User < ApplicationRecord
  class CurrencyChanged < ApplicationError
    problem :conflict, "The ledger currency changed", type: "currency-changed"

    def initialize(currency)
      @currency = currency
      super()
    end

    def members = { currency: @currency }
  end

  class LedgerChanged < ApplicationError
    problem :conflict, "The ledger changed. Reload before saving.", type: "ledger-changed"
  end

  CURRENCIES = %w[ PLN EUR USD GBP CHF ].freeze
  # tzinfo-data's names, a superset of what browsers offer, legacy ones (Europe/Kiev) included.
  TIME_ZONES = TZInfo::Timezone.all_identifiers.to_set.freeze
  DEFAULT_TIME_ZONE = "Europe/Warsaw"
  # GLOSSARY: Leading colour. As picked; the web finds the shades that read.
  ACCENT = /\A#[0-9a-f]{6}\z/

  has_secure_password reset_token: { expires_in: 24.hours }
  has_many :sessions, dependent: :destroy
  has_many :invites, foreign_key: :created_by_id, inverse_of: :created_by, dependent: :delete_all
  has_many :transactions, dependent: :delete_all
  has_many :subscriptions, dependent: :delete_all
  # Before tags: the budgets reference them.
  has_many :budgets, dependent: :delete_all
  has_many :tags, dependent: :delete_all
  has_many :tag_groups, dependent: :delete_all
  has_many :saved_insights, dependent: :delete_all
  has_many :investment_accounts, dependent: :delete_all
  has_many :investment_plans, through: :investment_accounts
  has_many :holdings, through: :investment_accounts

  normalizes :email, with: ->(email) { email.strip.downcase }
  normalizes :accent, with: ->(accent) { accent.downcase }

  validates :email, presence: true, uniqueness: true, format: { with: URI::MailTo::EMAIL_REGEXP }
  # Length only, no composition rules (ADR 0012, NIST SP 800-63B).
  validates :password, length: { minimum: 12 }, allow_nil: true
  validates :admin, uniqueness: true, if: :admin?
  validates :currency, inclusion: { in: CURRENCIES }
  # Signup sends the browser's zone silently, so an unknown one falls back instead of refusing the signup.
  before_validation(on: :create) { self.time_zone = DEFAULT_TIME_ZONE unless TIME_ZONES.include?(time_zone) }
  # No check constraint: the list changes between tzinfo-data versions, and a migration would pin one.
  validates :time_zone, inclusion: { in: TIME_ZONES }
  validate { errors.add(:accent, "must be a colour like #7fb0ff") unless ACCENT.match?(accent) }
  # Amounts carry no currency of their own, so a change would relabel them all.
  # The exclusive lock waits for in-flight first transactions before checking, and holds new ones until commit.
  validate(if: :will_save_change_to_currency?) do
    if persisted?
      # A restore that won the lock set its own currency (ADR 0021).
      raise LedgerChanged if self.class.where(id:).lock.pick(:updated_at) != updated_at_in_database

      errors.add(:currency, "can’t change after your first transaction") if currency_locked?
    end
  end
  validate { errors.add(:password, "can’t contain a NUL character") if @password_has_nul }
  # The admin is the only inviter (ADR 0012); without them nobody could invite or reset.
  validate(on: :account_deletion) { errors.add(:base, "The admin account can’t be deleted.") if admin? }
  # has_secure_password skips a blank password, which would keep the old one and leave a reset link alive.
  validates :password, presence: true, on: :password_change, unless: -> { @password_has_nul }

  # The API and the form call it current_password; Rails' check files it under password_challenge.
  after_validation do
    errors.where(:password_challenge).each { errors.import(it, attribute: :current_password) }
    errors.delete(:password_challenge)
  end

  # bcrypt raises on a NUL; refuse it as a field error instead of a 500.
  def password=(password)
    @password_has_nul = password.to_s.include?("\u0000")
    super unless @password_has_nul
  end

  # bcrypt raises on a NUL, and no password holds one (see password=), so such a challenge is simply wrong.
  def password_challenge=(challenge)
    super(challenge.to_s.include?("\u0000") ? "" : challenge)
  end

  # Expired, used (the password changed) and garbled tokens are all one dead link (#11).
  def self.from_reset_token!(token)
    find_by_token_for(:password_reset, token.to_s) or raise ActiveRecord::RecordNotFound
  end

  # Locked, then re-checked: a second use of the same link waits here and finds it dead (#11).
  # change_password! locks again; Postgres grants a lock this transaction already holds at once.
  def self.reset_password!(token:, password:)
    transaction { lock.from_reset_token!(token).change_password!(password) }
  end

  # A challenge must match the current password; every session but the kept one ends (ADR 0012).
  # Locked and reloaded first, so an overlapping change is checked against the password it replaced.
  def change_password!(password, challenge: nil, keeping: nil)
    with_lock do
      self.password, self.password_challenge = password, challenge
      save!(context: :password_change)
      sessions.excluding(keeping).delete_all
    end
    self
  end

  # Leaving for good (grilling 36–39): with the current password, every row of the user's goes in one transaction,
  # and the invites naming their email with it. Locked first, so no row of theirs can be added mid-delete.
  def delete_account!(current_password:)
    with_lock do
      # to_s: a nil challenge would skip the check entirely.
      self.password_challenge = current_password.to_s
      validate!(:account_deletion)
      Invite.where(email:).delete_all
      destroy!
    end
  end

  # A restore or currency change that won the lock invalidates a waiting create (ADR 0021).
  def hold_ledger!(lock = "FOR KEY SHARE", seen_currency: nil)
    seen = [ updated_at, currency ]
    current = self.class.where(id:).lock(lock).pick(:updated_at, :currency)
    return unless current # A deleted user still reaches the foreign key and the usual 401.

    raise CurrencyChanged, current.last if seen_currency && seen_currency != current.last
    raise LedgerChanged if current != seen
  end

  def currency_locked?
    transactions.exists?
  end

  def reset_link
    ResetLink.new(email:, token: password_reset_token, expires_at: password_reset_token_expires_in.from_now)
  end

  # The only way to become admin (GLOSSARY: Admin); no endpoint sets the flag.
  def self.create_admin!(email:, password:)
    create!(email:, password:, admin: true)
  end
end
