require "rails_helper"

RSpec.describe ApplicationController, type: :controller do
  controller do
    allow_unauthenticated_access

    def index
      raise ActiveRecord::Deadlocked, "deadlock detected"
    end
  end

  it "answers a deadlock Postgres broke as a 409 try-again, so the client can send it again" do
    get :index

    expect([ response.status, response.media_type, response.parsed_body.slice("type", "status") ])
      .to eq([ 409, "application/problem+json", { "type" => "try-again", "status" => 409 } ])
  end
end
