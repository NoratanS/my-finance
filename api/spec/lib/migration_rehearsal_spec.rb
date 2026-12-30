require "rails_helper"
require "migration_rehearsal"

RSpec.describe MigrationRehearsal do
  let(:pool) { ActiveRecord::Base.connection_pool }

  around { |example| ActiveRecord::Migration.suppress_messages { example.run } }

  before { create(:transaction, description: "Private rent", amount: 250_000) }

  # Versions no real migration has, a second apart, so one example can rehearse twice.
  def rehearse(body, note: nil)
    version = 20260101000000 + pool.migration_context.get_all_versions.count { it < 20260102000000 }
    Dir.mktmpdir do |dir|
      File.write("#{dir}/#{version}_try_it.rb", "#{note}\nclass TryIt < ActiveRecord::Migration[8.1]\n  def up = #{body}\nend\n")
      context = ActiveRecord::MigrationContext.new([ dir ], pool.schema_migration, pool.internal_metadata)
      described_class.new(pool, migrations: context).run!
    end
  end

  def refusal(...)
    rehearse(...)
    nil
  rescue described_class::Refused => error
    error.message
  end

  it "passes one that only adds" do
    expect(rehearse('add_column(:transactions, :place, :string, null: false, default: "")')).to eq(1)
  end

  {
    "changed values" => [ 'execute("UPDATE transactions SET amount = amount * 100")', "transactions.amount" ],
    "a dropped column" => [ "remove_column(:transactions, :description)", "transactions.description" ],
    "a renamed column" => [ "rename_column(:transactions, :description, :title)", "transactions.description" ],
    "deleted rows" => [ 'execute("DELETE FROM transactions")', "transactions" ],
    "a dropped table" => [ "drop_table(:exchange_rates)", "exchange_rates" ]
  }.each do |name, (body, reported)|
    it "refuses #{name}, naming no value" do
      expect(refusal(body)).to include("existing data: #{reported}.").and not_include("Private rent").and not_include("250000")
    end
  end

  it "notices two rows trading a value, though the totals agree" do
    create(:transaction, amount: 100)

    expect(refusal('execute("UPDATE transactions SET amount = 250100 - amount")')).to include("existing data: transactions.amount.")
  end

  it "allows a change the migration states, and nothing beside it" do
    note = "# Changes data: transactions.amount, tags"
    stated = refusal('execute("UPDATE transactions SET amount = 1")', note:)
    beside = refusal('execute("UPDATE transactions SET amount = 2, kind = \'income\'")', note:)

    expect([ stated, beside ]).to match([ nil, include("existing data: transactions.kind.") ])
  end

  it "says only the kind of error when a migration fails, as Postgres quotes the row" do
    create(:transaction, description: "Private rent")

    expect(refusal("add_index(:transactions, :description, unique: true)")).to include("RecordNotUnique").and not_include("Private rent")
  end

  it "runs only on this machine" do
    remote = instance_double(ActiveRecord::ConnectionAdapters::ConnectionPool, db_config: Struct.new(:host).new("ep-prod.neon.tech"), migration_context: nil)

    expect { described_class.new(remote).run! }.to raise_error(described_class::Refused, "Only on a copy on this machine, not ep-prod.neon.tech")
  end
end
