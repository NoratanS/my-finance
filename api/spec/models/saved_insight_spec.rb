require "rails_helper"

RSpec.describe SavedInsight, type: :model do
  describe "the database" do
    # Straight to the table, past the validations, so each check constraint answers for itself.
    def insert_row(user, **overrides)
      row = { user_id: user.id, name: "Food by Shops", query: Insight.new.to_h }.merge(overrides)
      described_class.insert_all!([ row ]) # rubocop:disable Rails/SkipsModelValidations -- testing the constraints, not the validations
    end

    it "refuses an empty name" do
      expect { insert_row(create(:user), name: "") }.to raise_error(ActiveRecord::StatementInvalid, /saved_insights_name_length/)
    end

    it "refuses a 61-character name" do
      expect { insert_row(create(:user), name: "a" * 61) }.to raise_error(ActiveRecord::StatementInvalid, /saved_insights_name_length/)
    end

    it "refuses a query that isn't an object" do
      expect { insert_row(create(:user), query: [ "spend" ]) }.to raise_error(ActiveRecord::StatementInvalid, /saved_insights_query_object/)
    end

    it "refuses broken that isn't an object" do
      expect { insert_row(create(:user), broken: "tags") }.to raise_error(ActiveRecord::StatementInvalid, /saved_insights_broken_object/)
    end

    it "refuses a second name for one user that differs only in letter case" do
      marta = create(:user)
      insert_row(marta, name: "Food by Shops")

      expect { insert_row(marta, name: "food by shops") }.to raise_error(ActiveRecord::RecordNotUnique)
    end

    it "lets two users each have the name" do
      insert_row(create(:user), name: "Food by Shops")

      expect { insert_row(create(:user), name: "Food by Shops") }.not_to raise_error
    end
  end
end
