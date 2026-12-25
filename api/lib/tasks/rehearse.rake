namespace :db do
  desc "Run the pending migrations on a local copy of real data, and fail if existing data would change (ADR 0025)"
  task rehearse: :environment do
    require "migration_rehearsal"

    count = MigrationRehearsal.new.run!
    puts "Rehearsed #{count} migrations on the copy: nothing changed that they don't say."
  rescue MigrationRehearsal::Refused => error
    abort error.message
  end
end
