module SignIn
  # The test browser keeps the account shown at sign-in even if the cookie changes later.
  module SignedInTab
    attr_accessor :account_id

    def process(method, path, headers: {}, **options)
      super(method, path, headers: { "X-Account-Id" => account_id }.merge(headers), **options)
    end
  end

  def sign_in_as(user, password:)
    post "/api/session", params: { email: user.email, password: }, as: :json
    integration_session.extend(SignedInTab).account_id = response.parsed_body["id"].to_s
  end

  # rswag reads a header parameter from the method of the same name.
  define_method(:"X-Account-Id") { integration_session.account_id if integration_session.is_a?(SignedInTab) }
end

RSpec.configure { |config| config.include SignIn, type: :request }
