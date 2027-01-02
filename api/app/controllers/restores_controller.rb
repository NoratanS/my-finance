class RestoresController < ApplicationController
  limit_attempts only: :create

  def create
    render json: Restore.new(Current.user).call(request.body), status: :created
  end

  private
    # Like JSON, gzip cannot be posted cross-origin without a preflight.
    def require_json_body
      return if request.media_type == "application/gzip"

      render_problem :unsupported_media_type, "Send the request body as application/gzip"
    end
end
