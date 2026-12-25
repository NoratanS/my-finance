require "rails_helper"
require "net/http"

RSpec.describe "bin/try-import", type: :task do
  it "prints the fake draft without leaving a trial account", :aggregate_failures do
    allow(ENV).to receive(:[]).and_call_original
    allow(ENV).to receive(:[]).with("OPENAI_FAKE").and_return("1")
    allow(Net::HTTP).to receive(:start).and_raise("unexpected network request")
    allow(File).to receive(:binread).and_call_original
    allow(File).to receive(:binread).with("demo.csv", 3.megabytes + 1).and_return("Name,Value\nABC,10")
    stub_const("ARGV", [ "demo.csv" ])
    expect { load Rails.root.join("../bin/try-import") }.to output(/IWDA/).to_stdout
    expect([ User.count, InvestmentAccount.count, ImportQuota.count ]).to eq([ 0, 0, 0 ])
  end
end
