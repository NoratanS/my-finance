Rails.application.routes.draw do
  # Rails owns /api so dev (Vite proxy) and prod (Vercel rewrite) share one path.
  # A record's id is digits only: Rails would read 42old as 42.
  scope path: "/api", constraints: { id: /\d+/ } do
    resource :health, only: :show, controller: "health"
    resource :session, only: %i[ show create destroy ]
    resources :invites, only: %i[ index create destroy ]
    resource :signup, only: %i[ show create ]
    resource :password_reset, only: %i[ show update ]
    resource :password, only: :update
    resource :account, only: %i[ update destroy ]
    resource :backup, only: :show
    resources :investments, only: :index
    resources :investment_accounts, only: %i[ create show update destroy ], shallow: true do
      resources :holdings, only: %i[ create update destroy ]
      resources :holding_changes, only: :create
      resources :deposits, only: :create
      resources :investment_plans, only: %i[ create update destroy ]
    end
    resource :restore, only: :create
    resources :transactions, only: %i[ index create update destroy ]
    resources :transaction_months, only: :index
    resource :dashboard, only: :show
    resources :transaction_tag_additions, only: :create
    resources :transaction_tag_removals, only: :create
    resources :tags, only: %i[ index show create update destroy ] do
      resources :merges, only: :create, controller: "tag_merges"
      resource :merge_preview, only: :show, controller: "tag_merge_previews"
    end
    resources :tag_groups, only: %i[ create update destroy ]
    resources :budgets, only: %i[ index create update destroy ]
    resource :insight, only: :show
    resources :saved_insights, only: %i[ index create update destroy ]
    resources :subscriptions, only: %i[ index create update destroy ]
    resources :users, only: :index, shallow: true do
      resources :reset_links, only: :create
    end
  end
end
