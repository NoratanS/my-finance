# The signed-in user's own ledger (GLOSSARY: Transaction).
class TransactionsController < ApplicationController
  FIELDS = { amount: :expect_integer, kind: :expect_string, date: :expect_date, description: :optional_text }.freeze

  def index
    filter = TransactionFilter.new(Current.user.transactions, filter_query)
    page = TransactionPage.new(filter.transactions, page: params[:page])
    render json: TransactionResource.new(page.transactions).serialize(root_key: :data, meta: page.meta.merge(filter.meta))
  end

  def create
    transaction = Current.user.transactions.new.save_with_tags!(money_fields(FIELDS), tag_ids:)
    render json: TransactionResource.new(transaction).serialize, status: :created
  end

  def update
    transaction = find_transaction.save_with_tags!(changes, tag_ids: (tag_ids if params.key?(:tag_ids)))
    render json: TransactionResource.new(transaction).serialize
  end

  def destroy
    find_transaction.destroy!
    head :no_content
  end

  private
    # Each filter as sent, or nil; TransactionFilter refuses a value it doesn't offer.
    def filter_query
      TransactionFilter::Query.new(**TransactionFilter::Query.members.index_with { params[it] })
    end

    # Another user's transaction is a 404, before the body is even read.
    def find_transaction
      Current.user.transactions.find(params.expect(:id))
    end

    def changes
      money_changes(FIELDS, :amount).tap do |attrs|
        raise ActionController::ParameterMissing, :transaction if attrs.empty? && !params.key?(:tag_ids)
      end
    end

    # Absent or null is no tags; anything else is a list of ids.
    def tag_ids
      sent(:tag_ids).nil? ? [] : expect_ids(:tag_ids)
    end
end
