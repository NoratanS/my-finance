require "rails_helper"

# Deleting an account leaves nothing of the user in any table that references them, read afresh from the schema, so a
# table added later without a `dependent:` fails here instead of in production (grilling 39).
RSpec.describe User do
  it "leaves no row of the user's in any table, and every other row as it was" do
    admin = create(:user, :admin)
    seed_everything("ola@example.com", admin:)
    before_seeding = snapshot
    marta = seed_everything("marta@example.com", admin:)
    seeded = snapshot

    marta.delete_account!(current_password: "correct horse battery")

    expect(unseeded: unseeded(before_seeding, seeded), referencing: referencing(marta.id),
           invites: Invite.where(email: "marta@example.com").count, rows: snapshot)
      .to eq(unseeded: [], referencing: {}, invites: 0, rows: before_seeding)
  end

  it "keeps everything after a wrong password" do
    marta = seed_everything("marta@example.com", admin: create(:user, :admin))
    seeded = snapshot

    refusal = refused { marta.delete_account!(current_password: "wrong horse battery") }

    expect([ refusal, snapshot ]).to eq([ { current_password: [ "That’s not your current password." ] }, seeded ])
  end

  it "treats a missing password as a wrong one, never as no check" do
    marta = create(:user, password: "correct horse battery")

    refusal = refused { marta.delete_account!(current_password: nil) }

    expect([ refusal, described_class.exists?(marta.id) ]).to eq([ { current_password: [ "That’s not your current password." ] }, true ])
  end

  it "refuses the admin, keeping the admin and their invites" do
    admin = create(:user, :admin, password: "correct horse battery")
    create(:invite, created_by: admin)
    seeded = snapshot

    refusal = refused { admin.delete_account!(current_password: "correct horse battery") }

    expect([ refusal, snapshot ]).to eq([ { base: [ "The admin account can’t be deleted." ] }, seeded ])
  end

  # A row in every table that references a user: a tagged transaction paying a tagged subscription, a tag in a group,
  # a budget, a saved insight, two sessions, and the accepted invite the account came from (made first, as signup does).
  def seed_everything(email, admin:)
    create(:invite, :accepted, email:, created_by: admin)
    user = create(:user, email:, password: "correct horse battery")
    tag = create(:tag, user:, tag_group: create(:tag_group, user:))
    subscription = create(:subscription, user:, tags: [ tag ])
    create(:transaction, user:, subscription:, tags: [ tag ])
    create(:budget, user:, tag:)
    create(:saved_insight, user:)
    seed_investments(user)
    2.times { user.sessions.create! }
    user
  end

  def seed_investments(user)
    account = create(:investment_account, user:)
    create(:holding, investment_account: account, investment_plan: account.investment_plans.create!(name: "Future"), share: 100)
  end

  # Every row of users and of every table hanging off them, in a stable order.
  def snapshot
    [ "users", *UserOwnedTables.names ].index_with do |table|
      connection.select_all(Arel::Table.new(table).project(Arel.star).to_sql).to_a.sort_by(&:to_s)
    end
  end

  # Tables the seeding put no row in, which would make the check prove nothing for them.
  def unseeded(before, after)
    after.keys.select { after[it].size <= before[it].size }
  end

  # Rows still pointing at the user id, counted by table.column.
  def referencing(user_id)
    user_keys.to_h { |table, column| [ "#{table}.#{column}", count_where(table, column, user_id) ] }.reject { |_, count| count.zero? }
  end

  def user_keys
    UserOwnedTables.names.flat_map { |table| connection.foreign_keys(table).select { it.to_table == "users" }.map { [ table, it.column ] } }
  end

  def count_where(table, column, value)
    Arel::Table.new(table).then { connection.select_value(it.project(Arel.star.count).where(it[column].eq(value))) }
  end

  # The errors a refused deletion carries, or nil when it went through.
  def refused
    yield
    nil
  rescue ActiveRecord::RecordInvalid => invalid
    invalid.record.errors.to_hash
  end

  delegate :connection, to: ActiveRecord::Base
end
