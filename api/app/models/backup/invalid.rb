class Backup::Invalid < ApplicationError
  problem :unprocessable_content, "Check the backup file", type: "invalid-backup"

  def initialize(field, reason)
    @field = field
    super(reason)
  end

  def members = { errors: { @field => [ message ] } }
end
