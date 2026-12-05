# Sign-in users for the verify skill. Development only; idempotent, so `db:seed` can run any time.
return unless Rails.env.development?

PASSWORD = "verify password 42".freeze

verify_admin = User.find_or_create_by!(email: "verify-admin@example.com") { it.password = PASSWORD }
User.find_or_create_by!(email: "verify-member@example.com") { it.password = PASSWORD }

# Only one admin may exist; an existing dev admin keeps the role.
admin = User.find_by(admin: true) || verify_admin.tap { it.update!(admin: true) }
warn "Seeds: #{admin.email} is the admin, not #{verify_admin.email}." unless admin == verify_admin

# The Subscriptions board's five, dated from today so one is overdue and the order holds; re-seeding moves them back.
# No payments: a transaction would lock the member's currency and hide the first-run states.
member = User.find_by!(email: "verify-member@example.com")
bills, health = { "Bills" => "sky", "Health" => "rose" }.map { |name, colour| member.tags.find_or_create_by!(name:) { it.colour = colour } }
today = Date.current
[
  { name: "OVH domain", price: 5_988, cadence: "yearly", next_charge_on: today - 8, tags: [ bills ], notes: "renews automatically" },
  { name: "Netflix", price: 6_000, cadence: "monthly", next_charge_on: today + 4, tags: [ bills ], notes: "shared with roommates" },
  { name: "iCloud+", price: 1_299, cadence: "monthly", next_charge_on: today + 9, tags: [ bills ] },
  { name: "Spotify", price: 2_399, cadence: "monthly", next_charge_on: today + 29, tags: [ bills ] },
  { name: "Zdrofit gym", price: 12_900, cadence: "monthly", next_charge_on: today - 34, tags: [ health ], notes: "on hold until spring", status: "paused" }
].each do |row|
  member.subscriptions.find_or_initialize_by(name: row[:name])
    .update!(status: "active", notes: "", charge_day: row[:next_charge_on].day, **row)
end
