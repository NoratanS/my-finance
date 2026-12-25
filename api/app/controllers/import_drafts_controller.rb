class ImportDraftsController < ApplicationController
  wrap_parameters false

  def create
    account = Current.user.investment_accounts.find(params.expect(:investment_account_id))
    draft = ImportDraft.read(account, filename: expect_string(:filename), file: expect_string(:file))
    render json: ImportDraftResource.new(draft).serialize, status: :created
  end
end
