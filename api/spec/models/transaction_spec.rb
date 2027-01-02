require "rails_helper"

RSpec.describe Transaction, type: :model do
  describe "#save_with_tags!" do
    # Two connections only see each other's committed rows, so this group writes for real and cleans up.
    self.use_transactional_tests = false

    after do
      [ TransactionTag, described_class, Tag, User ].each(&:delete_all)
    end

    it "takes its tags before its row on an edit, so a merge of its tag that then locks the row is waited for, not deadlocked" do
      marta = create(:user)
      bills, utilities = create_list(:tag, 2, user: marta)
      rent = create(:transaction, user: marta, amount: 1_000, tags: [ bills ])

      refused = while_another_write(holds: ->(holder) { lock_tags(holder, bills, utilities) }, then_holds: ->(holder) { carry(holder, rent, bills, utilities) }) do
        described_class.find(rent.id).save_with_tags!({ amount: 1_200 }, tag_ids: [ bills.id ])
      rescue Tag::NotFound, ActiveRecord::Deadlocked => refused
        refused.class
      end

      expect([ refused, rent.reload.amount, rent.tags ]).to eq([ Tag::NotFound, 1_000, [ utilities ] ])
    end
  end

  describe "#retag!" do
    # Two connections only see each other's committed rows, so this group writes for real and cleans up.
    self.use_transactional_tests = false

    after do
      [ TransactionTag, described_class, Tag, User ].each(&:delete_all)
    end

    it "waits while another write holds the row, then replaces the set, so two writes can't reach 6 tags" do
      marta = create(:user)
      tags = create_list(:tag, 6, user: marta)
      transaction = create(:transaction, user: marta, tags: tags.first(4))

      retagged = while_another_write_adds(tags[4], to: transaction) { described_class.find(transaction.id).retag!(tags.values_at(0, 1, 2, 3, 5).map(&:id)) }

      expect([ retagged.tags.count, transaction.tags.reload.sort_by(&:id) ]).to eq([ 5, tags.values_at(0, 1, 2, 3, 5) ])
    end

    it "says the tag is gone when it is deleted while the write waits for it, rather than failing on the foreign key" do
      marta = create(:user)
      party = create(:tag, user: marta)
      transaction = create(:transaction, user: marta)

      outcome = while_another_write(holds: ->(holder) { holder.exec_query("DELETE FROM tags WHERE id = $1", "Delete", [ party.id ]) }) do
        described_class.find(transaction.id).retag!([ party.id ])
      rescue Tag::NotFound, ActiveRecord::InvalidForeignKey => error
        error.class
      end

      expect([ outcome, transaction.tags.reload ]).to eq([ Tag::NotFound, [] ])
    end

    it "says the tag is gone when a merge folds it away while the write waits for it" do
      marta = create(:user)
      restaurant, eating_out = create_list(:tag, 2, user: marta)
      transaction = create(:transaction, user: marta)

      outcome = while_another_write(holds: ->(holder) { merge_away(holder, restaurant, into: eating_out) }) do
        described_class.find(transaction.id).retag!([ restaurant.id ])
      rescue Tag::NotFound, ActiveRecord::InvalidForeignKey => error
        error.class
      end

      expect([ outcome, transaction.tags.reload ]).to eq([ Tag::NotFound, [] ])
    end

    it "refuses a 6th tag once the other write has committed, and keeps that write's 5" do
      marta = create(:user)
      tags = create_list(:tag, 6, user: marta)
      transaction = create(:transaction, user: marta, tags: tags.first(4))

      refused = while_another_write_adds(tags[4], to: transaction) do
        described_class.find(transaction.id).retag!(tags.map(&:id))
      rescue ActiveRecord::RecordInvalid => invalid
        invalid.record.errors.to_hash
      end

      expect([ refused, transaction.tags.reload.sort_by(&:id) ]).to eq([ { tag_ids: [ "can’t be more than 5" ] }, tags.first(5) ])
    end

    def while_another_write_adds(tag, to:, &)
      while_another_write(holds: ->(holder) { lock_and_add(holder, tag, to) }, &)
    end
  end

  describe ".matching" do
    # With sequential scans off, only an index that matches the search's own expression keeps the plan off the table.
    it "can answer a search from the description index" do
      marta = create(:user)
      create(:transaction, user: marta, description: "Netflix")
      plan = described_class.transaction do
        described_class.connection.execute("SET LOCAL enable_seqscan = off")
        described_class.connection.select_values("EXPLAIN #{described_class.matching('netf').to_sql}").join("\n")
      end

      expect(plan).to include("index_transactions_on_folded_description")
    end

    # A trigram index can't serve fewer than three letters in a row, and translate costs more per row than unaccent.
    it "answers a search too short for trigrams without the index, still folding letters" do
      marta = create(:user)
      [ "ŁÓDŹ trip", "Rent" ].each { create(:transaction, user: marta, description: it) }

      found = [ "dz", "ł" ].map { marta.transactions.matching(it).pluck(:description) }
      plan = described_class.connection.select_values("EXPLAIN #{described_class.matching('dz').to_sql}").join("\n")

      expect([ found, plan.include?("unaccent") ]).to eq([ [ [ "ŁÓDŹ trip" ], [ "ŁÓDŹ trip" ] ], true ])
    end

    it "folds Western European letters too" do
      marta = create(:user)
      [ "Café Müller", "Ørsted", "Rent" ].each { create(:transaction, user: marta, description: it) }

      found = [ "cafe muller", "orsted", "CAFÉ" ].map { marta.transactions.matching(it).pluck(:description) }

      expect(found).to eq([ [ "Café Müller" ], [ "Ørsted" ], [ "Café Müller" ] ])
    end
  end
end
