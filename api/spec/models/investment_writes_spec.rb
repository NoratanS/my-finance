require "rails_helper"

RSpec.describe "Concurrent investment writes", type: :model do
  self.use_transactional_tests = false

  after { User.delete_all }

  def refused_fields(holds:)
    _, fields = while_app_write(holds:) do
      yield
    rescue ActiveRecord::RecordInvalid => error
      error.record.errors.attribute_names
    end
    fields
  end

  it "compares the reviewed version after a concurrent holding edit commits" do
    holding = create(:holding)
    edit = -> { Holding.find(holding.id).update!(value: 150) }
    _, result = while_app_write(holds: edit) do
      HoldingChanges.new(holding.investment_account).apply!([ { id: holding.id, seen_version: holding.version, value: 200 } ], seen_currency: "PLN")
    rescue HoldingChanges::Stale
      :stale
    end
    expect([ result, holding.reload.value ]).to eq([ :stale, 150 ])
  end

  it "allows only one writer to open the 50th account" do
    user = create(:user)
    create_list(:investment_account, 49, user:)
    open_account = -> { create(:investment_account, user: User.find(user.id)) }
    result = refused_fields(holds: open_account, &open_account)
    expect([ result, user.investment_accounts.count ]).to eq([ [ :base ], 50 ])
  end

  it "allows only one writer to add the tenth plan" do
    account = create(:investment_account)
    9.times { account.investment_plans.create!(name: "Savings") }
    add = -> { InvestmentAccount.find(account.id).investment_plans.create!(name: "Fund") }
    result = refused_fields(holds: add, &add)
    expect([ result, account.investment_plans.count ]).to eq([ [ :base ], 10 ])
  end

  it "allows only one writer to add the 200th holding" do
    account = create(:investment_account)
    create_list(:holding, 199, investment_account: account)
    add = -> { create(:holding, investment_account: InvestmentAccount.find(account.id)) }
    result = refused_fields(holds: add, &add)
    expect([ result, account.holdings.count ]).to eq([ [ :base ], 200 ])
  end

  it "sees a concurrent first holding before changing currency" do
    account = create(:investment_account)
    add = -> { create(:holding, investment_account: InvestmentAccount.find(account.id)) }
    result = refused_fields(holds: add) { account.edit!(currency: "EUR") }
    expect([ result, account.reload.currency ]).to eq([ [ :currency ], "PLN" ])
  end

  it "uses the new currency when the edit locks the empty account first" do
    account = create(:investment_account)
    edit = -> { InvestmentAccount.find(account.id).edit!(currency: "EUR") }
    _, holding = while_app_write(holds: edit) { create(:holding, investment_account: account) }
    expect(holding.investment_account.currency).to eq("EUR")
  end

  it "refuses a first holding entered before the concurrent currency change" do
    account = create(:investment_account)
    edit = -> { InvestmentAccount.find(account.id).edit!(currency: "EUR") }
    _, result = while_app_write(holds: edit) do
      create(:holding, investment_account: account, seen_currency: "PLN")
    rescue InvestmentAccount::CurrencyChanged => error
      error.members
    end
    expect([ result, account.holdings.count ]).to eq([ { currency: "EUR" }, 0 ])
  end
end
