require "rails_helper"

RSpec.describe "Invite and tag group races", type: :request do
  # Two connections only see each other's committed rows.
  self.use_transactional_tests = false

  after { [ Tag, TagGroup, Invite, Session, User ].each(&:delete_all) }

  it "doesn't report an invite as revoked when its signup won" do
    admin = create(:user, :admin, password: "correct horse battery")
    invite = create(:invite, created_by: admin)
    sign_in_as admin, password: "correct horse battery"

    _, revoked = while_app_write(holds: -> { Invite.find(invite.id).accept!(password: "tea before the long walk", currency: "PLN") }) do
      delete "/api/invites/#{invite.id}"
      response.status
    end

    expect([ revoked, Invite.find_by(id: invite.id)&.status, User.exists?(email: invite.email) ]).to eq([ 404, "accepted", true ])
  end

  it "answers a tag saved into a group deleted meanwhile as not found" do
    marta = create(:user, password: "correct horse battery")
    group = create(:tag_group, user: marta)
    sign_in_as marta, password: "correct horse battery"

    _, saved = while_app_write(holds: -> { TagGroup.find(group.id).destroy! }) do
      post "/api/tags", params: { name: "Lidl", group_id: group.id }, as: :json
      response.status
    end

    expect([ saved, Tag.count ]).to eq([ 404, 0 ])
  end
end
