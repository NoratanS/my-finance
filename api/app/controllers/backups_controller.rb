# The signed-in user's whole ledger in one read (GLOSSARY: Backup); the web builds the downloads from it.
class BackupsController < ApplicationController
  def show
    render json: Backup.new(Current.user).to_h
  end
end
