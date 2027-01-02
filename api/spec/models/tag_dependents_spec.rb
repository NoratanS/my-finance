require "rails_helper"

# What the schema says about tags, read afresh so a new table can't be forgotten.
module TagHoldingTables
  def self.names
    tables = connection.tables - %w[ schema_migrations ar_internal_metadata tags ]
    (tables.select { holds_tag_id?(it) } + tables.select { holds_unlisted_jsonb?(it) }).uniq.sort
  end

  # What Tag::DEPENDENTS misses for the table: none when a merge moves it, a delete lets go of it, and TagDetail and
  # TagMergePreview count it.
  def self.gaps(table)
    dependent = Tag::DEPENDENTS.find { it.table == table }
    return [ "#{table} holds tags but isn’t in Tag::DEPENDENTS" ] unless dependent

    [
      ("#{table}: Tag has no #{dependent.merge_step}" unless Tag.private_method_defined?(dependent.merge_step)),
      delete_gap(table, dependent.on_delete),
      ("#{table}: TagDetail has no #{dependent.detail}" unless TagDetail.method_defined?(dependent.detail)),
      ("#{table}: TagMergePreview has no #{dependent.detail}" unless TagMergePreview.method_defined?(dependent.detail))
    ].compact
  end

  # With an FK, a delete is what the FK does; without one, a Tag step must let go of the rows.
  def self.delete_gap(table, on_delete)
    foreign_key = tag_foreign_key(table)
    if foreign_key
      "#{table}: a delete does #{foreign_key.on_delete.inspect}, not #{on_delete.inspect}" unless foreign_key.on_delete == on_delete
    else
      "#{table}: Tag has no #{on_delete}" unless Tag.private_method_defined?(on_delete)
    end
  end

  def self.holds_tag_id?(table)
    connection.columns(table).any? { it.name == "tag_id" } || tag_foreign_key(table).present?
  end

  def self.tag_foreign_key(table)
    connection.foreign_keys(table).find { it.to_table == "tags" }
  end

  # A jsonb column may hold tag ids where no FK can point: it counts unless Tag lists it as tag-free.
  def self.holds_unlisted_jsonb?(table)
    connection.columns(table).any? { it.type == :jsonb && Tag::TAG_FREE_JSONB.exclude?("#{table}.#{it.name}") }
  end

  def self.connection
    ActiveRecord::Base.connection
  end
end

RSpec.describe Tag do
  describe "::DEPENDENTS" do
    TagHoldingTables.names.each do |table|
      it "covers #{table} in a merge, its preview, a delete and the details panel" do
        slice = Tag::PENDING_DEPENDENTS[table]
        pending "#{table} is covered by #{slice}" if slice
        expect(TagHoldingTables.gaps(table)).to eq([])
      end
    end

    it "has a delete run the step of a dependent no FK cascades to" do
      plans = Tag::Dependent.new(table: "plans", merge_step: :move_plans_to, on_delete: :forget_in_plans, detail: :plan_count)
      stub_const("Tag::DEPENDENTS", [ *Tag::DEPENDENTS, plans ])
      tag = create(:tag)
      forgotten = []
      tag.define_singleton_method(:forget_in_plans) { forgotten << id }

      tag.destroy!

      expect(forgotten).to eq([ tag.id ])
    end

    it "lists no table the schema doesn’t have" do
      expect(Tag::DEPENDENTS.map(&:table) - TagHoldingTables.names).to be_empty
    end
  end
end
