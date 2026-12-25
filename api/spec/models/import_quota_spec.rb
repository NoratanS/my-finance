require "rails_helper"

RSpec.describe ImportQuota do
  before { travel_to Time.utc(2026, 6, 1, 23, 59, 59) }

  it "counts failed attempts, releases the slot, and resets at midnight UTC", :aggregate_failures do
    user = create(:user)
    19.times { described_class.during(user) { nil } }
    expect { described_class.during(user) { raise Timeout::Error } }.to raise_error(Timeout::Error)
    expect { described_class.during(user) { nil } }.to raise_error(ImportQuota::Limited)
    travel 1.second
    expect(described_class.during(user) { :ok }).to eq(:ok)
  end

  it "blocks a second import across midnight, while allowing another user", :aggregate_failures do
    user = create(:user)
    other = create(:user)
    described_class.during(user) do
      travel 1.second
      expect { described_class.during(user) { nil } }.to raise_error(ImportQuota::Limited)
      expect(described_class.during(other) { :ok }).to eq(:ok)
    end
  end

  it "keeps counting when the user moves to a time zone with another date" do
    user = create(:user)
    described_class.create!(user:, day: described_class.today, attempts: 20)
    %w[Pacific/Kiritimati Pacific/Pago_Pago].each do |zone|
      Time.use_zone(zone) { expect { described_class.during(user) { nil } }.to raise_error(ImportQuota::Limited) }
    end
  end

  it "recovers after a dead process" do
    user = create(:user)
    described_class.create!(user:, day: described_class.today, attempts: 1, busy_until: 1.second.ago)
    described_class.during(user) { nil }
    expect(described_class.find_by!(user:).attempts).to eq(2)
  end

  context "with separate connections", type: :model do
    self.use_transactional_tests = false

    def competing_claim(user)
      described_class.during(User.find(user.id)) { :started }
    rescue ImportQuota::Limited
      :busy
    end

    it "refuses a second connection during a committed claim" do
      user = create(:user)
      result = described_class.during(user) do
        write_in_thread { competing_claim(user) }.value
      end
      expect([ result, described_class.find_by!(user:).attempts ]).to eq([ :busy, 1 ])
    ensure
      user&.destroy!
    end
  end
end
