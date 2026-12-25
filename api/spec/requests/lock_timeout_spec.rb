require "rails_helper"

# A write waiting on a lock another write holds gives up after the lock timeout, instead of holding a Puma thread.
RSpec.describe "A write blocked by a held lock", type: :request do
  # Two connections only see each other's committed rows.
  self.use_transactional_tests = false

  after do
    [ TransactionTag, Transaction, Tag, Session, User ].each(&:delete_all)
  end

  it "asks to try again within the lock timeout, and writes nothing" do
    marta = create(:user, password: "correct horse battery")
    sign_in_as marta, password: "correct horse battery"
    rent = create(:transaction, user: marta, amount: 1_000, date: Date.new(2026, 10, 1))
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)

    answer = while_held(holds: ->(holder) { holder.execute("SELECT 1 FROM transactions WHERE id = #{rent.id} FOR UPDATE") }) do
      patch "/api/transactions/#{rent.id}", params: { seen_currency: "PLN", amount: 1_200, kind: "expense", date: "2026-10-01", tag_ids: [] }, as: :json
      [ response.status, response.parsed_body["type"], (Process.clock_gettime(Process::CLOCK_MONOTONIC) - started).between?(4.5, 7) ]
    end

    expect([ answer, rent.reload.amount ]).to eq([ [ 409, "try-again", true ], 1_000 ])
  end

  it "sets both limits inside every transaction, and leaves a connection's own session alone" do
    limits = -> { ActiveRecord::Base.connection.select_rows("SELECT current_setting('lock_timeout'), current_setting('statement_timeout')").first }

    expect([ ActiveRecord::Base.transaction { limits.call }, limits.call ]).to eq([ %w[5s 15s], %w[0 0] ])
  end
end
