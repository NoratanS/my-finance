# frozen_string_literal: true

require "rails_helper"
require_relative "investment_schemas"

RSpec.configure do |config|
  config.openapi_root = Rails.root.join("swagger").to_s

  # Every operation except the public links, health probe and session lookup/sign-in verifies the tab.
  config.define_derived_metadata(:operation) do |metadata|
    operation = metadata[:operation]
    next if operation.key?(:parameters)

    path = metadata.dig(:path_item, :template)
    next if %w[ /api/health /api/signup /api/password_reset ].include?(path)
    next if path == "/api/session" && operation[:verb] != :delete

    operation[:parameters] = [ { "$ref" => "#/components/parameters/AccountId" } ]
  end

  seen_currency = { "$ref" => "#/components/schemas/Currency" }
  transaction_input = {
    amount: { type: :integer, description: "Minor units (grosze, cents), always positive" },
    seen_currency:,
    kind: { "$ref" => "#/components/schemas/Kind" },
    date: { type: :string, format: :date },
    description: { type: :string },
    tag_ids: { type: :array, items: { type: :integer }, nullable: true }
  }
  subscription_input = {
    seen_currency:,
    name: { type: :string },
    price: { type: :integer, description: "Minor units (grosze, cents), above 0" },
    cadence: { "$ref" => "#/components/schemas/Cadence" },
    next_charge_on: { type: :string, format: :date },
    notes: { type: :string },
    # At most 5 of the user's tags. Absent or null on creation means none.
    tag_ids: { type: :array, items: { type: :integer }, nullable: true }
  }
  subscription_edits = subscription_input.merge(seen_status: { "$ref" => "#/components/schemas/SubscriptionStatus" })

  # Paths carry the /api prefix, so the server is the app's own origin.
  config.openapi_specs = {
    "v1/openapi.yaml" => {
      openapi: "3.0.3",
      info: { title: "my-finance API", version: "v1" },
      paths: {},
      servers: [ { url: "/" } ],
      components: {
        parameters: {
          AccountId: {
            in: :header, name: "X-Account-Id", required: true, schema: { type: :integer },
            description: "User ID from the session shown in the tab. Missing or different from the cookie owner returns 409 account-changed."
          }
        },
        schemas: {
          **InvestmentSchemas::SCHEMAS,
          Session: {
            type: :object,
            properties: {
              id: { type: :integer },
              email: { type: :string },
              admin: { type: :boolean },
              currency: { "$ref" => "#/components/schemas/Currency" },
              # True once the ledger has a transaction; the currency can't change then.
              currency_locked: { type: :boolean },
              time_zone: { "$ref" => "#/components/schemas/TimeZone" }
            },
            required: %w[ id email admin currency currency_locked time_zone ],
            additionalProperties: false
          },
          # The signed-in user's whole ledger in one read; the web builds the downloads from it (GLOSSARY: Backup).
          Backup: {
            type: :object,
            properties: {
              format: { type: :string, enum: [ "my-finance-backup" ] },
              version: { type: :integer, enum: [ 2 ] },
              # UTC, microsecond precision.
              exported_at: { type: :string, format: "date-time" },
              # A note for a human reading the file.
              amounts: { type: :string },
              account: { "$ref" => "#/components/schemas/BackupAccount" },
              tag_groups: { type: :array, items: { "$ref" => "#/components/schemas/BackupTagGroup" } },
              tags: { type: :array, items: { "$ref" => "#/components/schemas/BackupTag" } },
              # Oldest first, by date then entry.
              transactions: { type: :array, items: { "$ref" => "#/components/schemas/BackupTransaction" } },
              # Oldest first, by entry.
              budgets: { type: :array, items: { "$ref" => "#/components/schemas/BackupBudget" } },
              subscriptions: { type: :array, items: { "$ref" => "#/components/schemas/BackupSubscription" } },
              saved_insights: { type: :array, items: { "$ref" => "#/components/schemas/BackupSavedInsight" } },
              investment_accounts: { type: :array, items: { "$ref" => "#/components/schemas/BackupInvestmentAccount" } },
              holdings: { type: :array, items: { "$ref" => "#/components/schemas/BackupHolding" } }
            },
            required: %w[ format version exported_at amounts account ] + Backup::COLLECTIONS,
            additionalProperties: false
          },
          Restore: {
            type: :object,
            properties: {
              counts: {
                type: :object,
                properties: Backup::COLLECTIONS.index_with { { type: :integer } },
                required: Backup::COLLECTIONS, additionalProperties: false
              },
              warnings: { type: :array, items: { type: :string } }
            },
            required: %w[ counts warnings ], additionalProperties: false
          },
          BackupAccount: {
            type: :object,
            properties: { email: { type: :string }, currency: { "$ref" => "#/components/schemas/Currency" }, time_zone: { "$ref" => "#/components/schemas/TimeZone" } },
            required: %w[ email currency time_zone ],
            additionalProperties: false
          },
          BackupTagGroup: {
            type: :object,
            properties: { id: { type: :integer }, name: { type: :string } },
            required: %w[ id name ],
            additionalProperties: false
          },
          BackupTag: {
            type: :object,
            properties: {
              id: { type: :integer },
              name: { type: :string },
              colour: { allOf: [ { "$ref" => "#/components/schemas/TagColour" } ], nullable: true },
              tag_group_id: { type: :integer, nullable: true }
            },
            required: %w[ id name colour tag_group_id ],
            additionalProperties: false
          },
          # Amount in minor units, always positive; kind carries the sign.
          BackupTransaction: {
            type: :object,
            properties: {
              id: { type: :integer },
              date: { type: :string, format: :date },
              kind: { "$ref" => "#/components/schemas/Kind" },
              amount: { type: :integer },
              description: { type: :string },
              tag_links: { type: :array, items: { "$ref" => "#/components/schemas/BackupTagLink" } },
              # The subscription a Mark as paid recorded it from; null when entered by hand.
              charge_due_on: { type: :string, format: :date, nullable: true },
              advanced_next_charge_to: { type: :string, format: :date, nullable: true },
              subscription_id: { type: :integer, nullable: true }
            },
            required: %w[ id date kind amount description tag_links subscription_id charge_due_on advanced_next_charge_to ],
            additionalProperties: false
          },
          # The limit (amount) in minor units; what was spent isn't kept, the transactions give it.
          BackupBudget: {
            type: :object,
            properties: {
              id: { type: :integer },
              tag_id: { type: :integer },
              starts_on: { type: :string, format: :date },
              ends_on: { type: :string, format: :date },
              amount: { type: :integer }
            },
            required: %w[ id tag_id starts_on ends_on amount ],
            additionalProperties: false
          },
          # Price in minor units; monthly_equivalent and overdue aren't kept, they follow from the rest.
          BackupSubscription: {
            type: :object,
            properties: {
              id: { type: :integer },
              name: { type: :string },
              price: { type: :integer },
              cadence: { "$ref" => "#/components/schemas/Cadence" },
              charge_day: { type: :integer, minimum: 1, maximum: 31 },
              next_charge_on: { type: :string, format: :date },
              status: { "$ref" => "#/components/schemas/SubscriptionStatus" },
              # The status a cancelled one was cancelled from, for Restore; null otherwise, or when cancelled before it was kept.
              cancelled_from: { type: :string, enum: [ "active", "paused", nil ], nullable: true },
              notes: { type: :string },
              tag_links: { type: :array, items: { "$ref" => "#/components/schemas/BackupTagLink" } }
            },
            required: %w[ id name price cadence next_charge_on status cancelled_from notes tag_links charge_day ],
            additionalProperties: false
          },
          # The plan, not its results; broken is null unless a tag or group the plan named was deleted.
          BackupSavedInsight: {
            type: :object,
            properties: {
              id: { type: :integer },
              name: { type: :string },
              query: { "$ref" => "#/components/schemas/BackupPlan" },
              broken: { allOf: [ { "$ref" => "#/components/schemas/BrokenPlan" } ], nullable: true },
              pinned_at: { type: :string, format: "date-time", nullable: true },
              created_at: { type: :string, format: "date-time" }
            },
            required: %w[ id name query broken pinned_at created_at ],
            additionalProperties: false
          },
          BackupTagLink: {
            type: :object,
            properties: { tag_id: { type: :integer }, created_at: { type: :string, format: "date-time" } },
            required: %w[ tag_id created_at ],
            additionalProperties: false
          },
          BackupPlan: {
            type: :object,
            properties: {
              v: { type: :integer, enum: [ Insight::Stored::VERSION ] },
              metric: { "$ref" => "#/components/schemas/InsightMetric" },
              tag_ids: { type: :array, items: { type: :integer } },
              untagged: { type: :boolean },
              split: { "$ref" => "#/components/schemas/InsightSplit" },
              # The group split by; null unless split is group.
              group_id: { type: :integer, nullable: true },
              # The tags split by, in the order picked; empty unless split is tags.
              split_tag_ids: { type: :array, items: { type: :integer } },
              range: { "$ref" => "#/components/schemas/InsightRange" },
              interval: { "$ref" => "#/components/schemas/InsightInterval" },
              # GLOSSARY: Forecast. Only with interval month.
              forecast: { type: :boolean }
            },
            required: %w[ v metric tag_ids untagged split group_id split_tag_ids range interval forecast ],
            additionalProperties: false
          },
          Currency: { type: :string, enum: User::CURRENCIES },
          # An IANA zone name, e.g. Europe/Warsaw; it decides the user's today and this month.
          TimeZone: { type: :string },
          Kind: { type: :string, enum: Transaction.kinds.keys },
          # A list's period: one month as YYYY-MM, or all.
          Period: { type: :string, pattern: "^(\\d{4}-(0[1-9]|1[0-2])|all)$" },
          # Amount in minor units, always positive; kind carries the sign (ADR 0006).
          Transaction: {
            type: :object,
            properties: {
              id: { type: :integer },
              amount: { type: :integer },
              kind: { "$ref" => "#/components/schemas/Kind" },
              date: { type: :string, format: :date },
              description: { type: :string },
              # Unordered; the web shows them A–Z in Polish order.
              tags: { type: :array, items: { "$ref" => "#/components/schemas/TagChip" } },
              # The subscription Mark as paid recorded it from; null otherwise, and once that subscription is deleted.
              subscription: {
                type: :object, nullable: true,
                properties: {
                  id: { type: :integer }, name: { type: :string },
                  # Where deleting it moves the next charge, taking the payment back; null when it stays. The delete decides again.
                  next_charge_goes_back_to: { type: :string, format: :date, nullable: true }
                },
                required: %w[ id name next_charge_goes_back_to ], additionalProperties: false
              }
            },
            required: %w[ id amount kind date description tags subscription ],
            additionalProperties: false
          },
          TransactionInput: {
            type: :object,
            properties: transaction_input,
            required: %w[ amount kind date seen_currency ]
          },
          TransactionUpdate: {
            type: :object,
            description: "Only supplied fields change. Include seen_currency with amount. Null tag_ids clears all tags.",
            properties: transaction_input,
            minProperties: 1,
            additionalProperties: false
          },
          # Minor units, net (income minus expenses) signed.
          Totals: {
            type: :object,
            properties: { expense: { type: :integer }, income: { type: :integer }, net: { type: :integer } },
            required: %w[ expense income net ],
            additionalProperties: false
          },
          TransactionPage: {
            type: :object,
            properties: {
              data: { type: :array, items: { "$ref" => "#/components/schemas/Transaction" } },
              meta: {
                type: :object,
                properties: {
                  page: { type: :integer },
                  total_pages: { type: :integer },
                  total_count: { type: :integer },
                  # The period listed, so a default request learns which month "this month" is.
                  period: { "$ref" => "#/components/schemas/Period" },
                  # Over every filtered row, not just this page.
                  totals: { "$ref" => "#/components/schemas/Totals" },
                  # Every untagged transaction in the ledger, whatever the filters.
                  untagged_count: { type: :integer }
                },
                required: %w[ page total_pages total_count period totals untagged_count ],
                additionalProperties: false
              }
            },
            required: %w[ data meta ],
            additionalProperties: false
          },
          # The landing page for one month.
          Dashboard: {
            type: :object,
            properties: {
              # Every transaction dated in the month.
              totals: { "$ref" => "#/components/schemas/Totals" },
              transaction_count: { type: :integer },
              # Over all time, as the Untagged list it links to: count is either kind, amount the expenses only, in minor units.
              untagged: {
                type: :object,
                properties: { count: { type: :integer }, amount: { type: :integer } },
                required: %w[ count amount ],
                additionalProperties: false
              },
              # The 8 newest of any month, newest first, as the list orders them.
              recent: { type: :array, items: { "$ref" => "#/components/schemas/Transaction" } }
            },
            required: %w[ totals transaction_count untagged recent ],
            additionalProperties: false
          },
          TagColour: { type: :string, enum: Tag::COLOURS },
          # Shown as first typed; unique per user ignoring case and surrounding spaces.
          Tag: {
            type: :object,
            properties: {
              id: { type: :integer },
              name: { type: :string },
              colour: { allOf: [ { "$ref" => "#/components/schemas/TagColour" } ], nullable: true },
              # Its tag group; null is No group.
              group_id: { type: :integer, nullable: true },
              # When it was last put on a transaction; null if never.
              last_used_at: { type: :string, format: "date-time", nullable: true },
              # Over the asked tag period, in minor units; a transaction carrying several tags counts in each.
              expense: { type: :integer },
              income: { type: :integer },
              transaction_count: { type: :integer }
            },
            required: %w[ id name colour group_id last_used_at expense income transaction_count ],
            additionalProperties: false
          },
          # Only what a chip draws, so a transaction list doesn't load each tag's usage.
          TagChip: {
            type: :object,
            properties: {
              id: { type: :integer },
              name: { type: :string },
              colour: { allOf: [ { "$ref" => "#/components/schemas/TagColour" } ], nullable: true }
            },
            required: %w[ id name colour ],
            additionalProperties: false
          },
          TagInput: {
            type: :object,
            properties: {
              name: { type: :string },
              colour: { allOf: [ { "$ref" => "#/components/schemas/TagColour" } ], nullable: true },
              # One of the user's tag groups; absent or null is No group.
              group_id: { type: :integer, nullable: true }
            },
            required: %w[ name ],
            additionalProperties: false
          },
          # Only the fields sent change, at least one: null colour is No colour, null group_id is No group.
          TagUpdate: {
            type: :object,
            properties: {
              name: { type: :string },
              colour: { allOf: [ { "$ref" => "#/components/schemas/TagColour" } ], nullable: true },
              group_id: { type: :integer, nullable: true }
            },
            minProperties: 1,
            additionalProperties: false
          },
          # The tag to keep: one of the user's other tags.
          TagMergeInput: {
            type: :object,
            properties: { target_id: { type: :integer } },
            required: %w[ target_id ],
            additionalProperties: false
          },
          # Rows from one page and tags for one transaction; ids gone meanwhile are ignored, so Undo is the opposite call.
          BulkTaggingInput: {
            type: :object,
            properties: {
              transaction_ids: { type: :array, items: { type: :integer }, minItems: 1, maxItems: TransactionPage::PER_PAGE },
              tag_ids: { type: :array, items: { type: :integer }, minItems: 1, maxItems: Transaction::MAX_TAGS }
            },
            required: %w[ transaction_ids tag_ids ],
            additionalProperties: false
          },
          # GLOSSARY: Bulk tagging. Rows in id order; a row with nothing to change is in neither list.
          BulkTagging: {
            type: :object,
            properties: {
              # Each changed row with exactly the tags added to it, or removed from it.
              changed: {
                type: :array,
                items: {
                  type: :object,
                  properties: { id: { type: :integer }, tag_ids: { type: :array, items: { type: :integer } } },
                  required: %w[ id tag_ids ],
                  additionalProperties: false
                }
              },
              # Rows left as they were because the tags would take them past 5.
              skipped_ids: { type: :array, items: { type: :integer } }
            },
            required: %w[ changed skipped_ids ],
            additionalProperties: false
          },
          # Shown as first typed; unique per user ignoring case and surrounding spaces, like a tag's.
          TagGroup: {
            type: :object,
            properties: { id: { type: :integer }, name: { type: :string } },
            required: %w[ id name ],
            additionalProperties: false
          },
          # A group as the Tags page heads it: over the asked tag period, in minor units, each transaction once
          # however many of the group's tags it carries.
          TagGroupSummary: {
            type: :object,
            properties: {
              id: { type: :integer },
              name: { type: :string },
              expense: { type: :integer },
              income: { type: :integer },
              transaction_count: { type: :integer },
              # Saved insights splitting by it, which deleting it breaks.
              saved_insight_count: { type: :integer }
            },
            required: %w[ id name expense income transaction_count saved_insight_count ],
            additionalProperties: false
          },
          TagGroupInput: {
            type: :object,
            properties: { name: { type: :string } },
            required: %w[ name ],
            additionalProperties: false
          },
          # The Tags page's span: this month, or the last 3 or 12 calendar months, this one included.
          TagPeriod: { type: :string, enum: TagTotals::PERIODS },
          TagList: {
            type: :object,
            properties: {
              data: { type: :array, items: { "$ref" => "#/components/schemas/Tag" } },
              # Every group, empty ones too, A–Z.
              groups: { type: :array, items: { "$ref" => "#/components/schemas/TagGroupSummary" } },
              meta: {
                type: :object,
                # The period totalled, so a default request learns it too.
                properties: {
                  period: { "$ref" => "#/components/schemas/TagPeriod" },
                  # Every untagged transaction in the ledger, over all time.
                  untagged_count: { type: :integer }
                },
                required: %w[ period untagged_count ],
                additionalProperties: false
              }
            },
            required: %w[ data groups meta ],
            additionalProperties: false
          },
          # One tag's details panel. The months ignore the tag period; Often with follows it; the count is all time.
          TagDetail: {
            type: :object,
            properties: {
              # The last 6 calendar months in the user's time zone, this one last, each in minor units.
              months: { type: :array, items: { "$ref" => "#/components/schemas/TagMonth" } },
              # Every tag sharing a transaction with this one over the tag period, most shared first, then A–Z.
              often_with: { type: :array, items: { "$ref" => "#/components/schemas/TagCompanion" } },
              # Its 3 newest transactions, newest first.
              recent: { type: :array, items: { "$ref" => "#/components/schemas/Transaction" } },
              # Every transaction carrying it, over all time.
              transaction_count: { type: :integer },
              # Its budgets over every timing, oldest start first.
              budgets: { type: :array, items: { "$ref" => "#/components/schemas/TagBudget" } },
              # Every subscription carrying it, whatever its status.
              subscription_count: { type: :integer },
              # Saved insights filtering or splitting by it: a delete breaks them, a merge moves them.
              saved_insight_count: { type: :integer }
            },
            required: %w[ months often_with recent transaction_count budgets subscription_count saved_insight_count ],
            additionalProperties: false
          },
          TagMonth: {
            type: :object,
            properties: {
              # YYYY-MM.
              month: { type: :string, pattern: "^\\d{4}-(0[1-9]|1[0-2])$" },
              expense: { type: :integer },
              income: { type: :integer }
            },
            required: %w[ month expense income ],
            additionalProperties: false
          },
          # What merging a tag would do: each of Tag::DEPENDENTS named as TagDetail counts it, but only the rows that move
          # (one already carrying the kept tag gains nothing), and each source budget the kept tag's own replaces.
          TagMergePreview: {
            type: :object,
            properties: {
              transaction_count: { type: :integer },
              subscription_count: { type: :integer },
              budgets: { type: :array, items: { "$ref" => "#/components/schemas/TagBudget" } },
              saved_insight_count: { type: :integer },
              budget_clashes: { type: :array, items: { "$ref" => "#/components/schemas/TagBudgetClash" } }
            },
            required: %w[ transaction_count subscription_count budgets saved_insight_count budget_clashes ],
            additionalProperties: false
          },
          # Both tags have a budget for exactly these dates: the kept tag's stays, the merged tag's is removed.
          TagBudgetClash: {
            type: :object,
            properties: {
              kept: { "$ref" => "#/components/schemas/TagBudget" },
              removed: { "$ref" => "#/components/schemas/TagBudget" }
            },
            required: %w[ kept removed ],
            additionalProperties: false
          },
          # A budget as a tag's details list it: its dates (YYYY-MM-DD) and limit in minor units, without what it spent.
          TagBudget: {
            type: :object,
            properties: {
              id: { type: :integer },
              starts_on: { type: :string, format: :date },
              ends_on: { type: :string, format: :date },
              amount: { type: :integer }
            },
            required: %w[ id starts_on ends_on amount ],
            additionalProperties: false
          },
          # A tag as Often with lists it: a chip and how many transactions it shares over the tag period.
          TagCompanion: {
            type: :object,
            properties: {
              id: { type: :integer },
              name: { type: :string },
              colour: { allOf: [ { "$ref" => "#/components/schemas/TagColour" } ], nullable: true },
              transaction_count: { type: :integer }
            },
            required: %w[ id name colour transaction_count ],
            additionalProperties: false
          },
          # GLOSSARY: Budget. When it runs against today in the user's time zone.
          BudgetTiming: { type: :string, enum: BudgetList::TIMINGS },
          # Limit (amount) and spent in minor units; spent counts the expenses carrying the tag within the dates, both included.
          Budget: {
            type: :object,
            properties: {
              id: { type: :integer },
              tag: { "$ref" => "#/components/schemas/TagChip" },
              starts_on: { type: :string, format: :date },
              ends_on: { type: :string, format: :date },
              amount: { type: :integer },
              spent: { type: :integer }
            },
            required: %w[ id tag starts_on ends_on amount spent ],
            additionalProperties: false
          },
          # The limit (amount) in minor units, above 0; the dates both included, the start in 2000 or later.
          BudgetInput: {
            type: :object,
            properties: {
              seen_currency:,
              tag_id: { type: :integer },
              starts_on: { type: :string, format: :date },
              ends_on: { type: :string, format: :date },
              amount: { type: :integer }
            },
            required: %w[ tag_id starts_on ends_on amount seen_currency ]
          },
          # Any of a budget's fields; only those sent change.
          BudgetUpdate: {
            description: "Include seen_currency with amount.",
            type: :object,
            properties: {
              seen_currency:,
              tag_id: { type: :integer },
              starts_on: { type: :string, format: :date },
              ends_on: { type: :string, format: :date },
              amount: { type: :integer }
            },
            minProperties: 1,
            additionalProperties: false
          },
          BudgetList: {
            type: :object,
            properties: {
              data: { type: :array, items: { "$ref" => "#/components/schemas/Budget" } },
              meta: {
                type: :object,
                properties: {
                  # The timing listed, so a default request learns it too.
                  timing: { "$ref" => "#/components/schemas/BudgetTiming" },
                  # How many budgets each timing holds, so an empty one can tell "none yet" from "none here".
                  counts: {
                    type: :object,
                    properties: BudgetList::TIMINGS.index_with { { type: :integer } },
                    required: BudgetList::TIMINGS,
                    additionalProperties: false
                  }
                },
                required: %w[ timing counts ],
                additionalProperties: false
              }
            },
            required: %w[ data meta ],
            additionalProperties: false
          },
          # GLOSSARY: Insight. Spend sums expenses, income sums income, net is income minus expenses.
          InsightMetric: { type: :string, enum: Insight::METRICS },
          # Whole calendar months ending with this one in the user's time zone; all_time starts at the first transaction's month.
          InsightRange: { type: :string, enum: Insight::RANGES },
          InsightInterval: { type: :string, enum: Insight::INTERVALS },
          # Nothing, a row per tag of one tag group, a row per tag picked, or a row per tag the user has; each plus the rest.
          InsightSplit: { type: :string, enum: Insight::SPLITS },
          # The plan answered, every key filled in, defaults included.
          InsightPlan: {
            type: :object,
            properties: {
              metric: { "$ref" => "#/components/schemas/InsightMetric" },
              tag_ids: { type: :array, items: { type: :integer } },
              untagged: { type: :boolean },
              split: { "$ref" => "#/components/schemas/InsightSplit" },
              # The group split by; null unless split is group.
              group_id: { type: :integer, nullable: true },
              # The tags split by, in the order picked; empty unless split is tags.
              split_tag_ids: { type: :array, items: { type: :integer } },
              range: { "$ref" => "#/components/schemas/InsightRange" },
              interval: { "$ref" => "#/components/schemas/InsightInterval" },
              # GLOSSARY: Forecast. Only with interval month.
              forecast: { type: :boolean }
            },
            required: %w[ metric tag_ids untagged split group_id split_tag_ids range interval forecast ],
            additionalProperties: false
          },
          InsightPeriod: {
            type: :object,
            properties: {
              key: { type: :string },
              from: { type: :string, format: :date },
              to: { type: :string, format: :date },
              forecast: { type: :boolean }
            },
            required: %w[ key from to forecast ],
            additionalProperties: false
          },
          # One amount per period, in minor units; net signed. all: everything that matched (no split); tag: what carries
          # the split tag, so a transaction carrying two of them counts in both; rest: what carries none of them.
          InsightSeries: {
            type: :object,
            properties: {
              kind: { type: :string, enum: %w[ all tag rest ] },
              tag: { allOf: [ { "$ref" => "#/components/schemas/TagChip" } ], nullable: true },
              total: { type: :integer },
              amounts: { type: :array, items: { type: :integer } }
            },
            required: %w[ kind tag total amounts ],
            additionalProperties: false
          },
          # Total and amounts in minor units; the count and total take each matching transaction once.
          # overlap_count: the matching transactions carrying two or more of the split's tags.
          Insight: {
            type: :object,
            properties: {
              plan: { "$ref" => "#/components/schemas/InsightPlan" },
              from: { type: :string, format: :date },
              to: { type: :string, format: :date },
              transaction_count: { type: :integer },
              total: { type: :integer },
              overlap_count: { type: :integer },
              periods: { type: :array, items: { "$ref" => "#/components/schemas/InsightPeriod" } },
              series: { type: :array, items: { "$ref" => "#/components/schemas/InsightSeries" } },
              # Null without a forecast; otherwise the full months averaged, 0 to 3; at 0 no forecast periods are added.
              forecast_months: { type: :integer, nullable: true }
            },
            required: %w[ plan from to transaction_count total overlap_count periods series forecast_months ],
            additionalProperties: false
          },
          # GLOSSARY: Saved insight. Pinned ones first in pin order, then the rest newest first. broken is null unless a tag or
          # group the plan named was deleted; such a plan may not run as it stands.
          SavedInsight: {
            type: :object,
            properties: {
              id: { type: :integer },
              name: { type: :string },
              query: { "$ref" => "#/components/schemas/InsightPlan" },
              broken: { allOf: [ { "$ref" => "#/components/schemas/BrokenPlan" } ], nullable: true },
              pinned: { type: :boolean }
            },
            required: %w[ id name query broken pinned ],
            additionalProperties: false
          },
          # What a delete took from a saved plan (grilling 62, 63): the deleted tags' last names, by the list that held them,
          # and a deleted group's name with its former tags that still exist (A–Z when it went).
          BrokenPlan: {
            type: :object,
            properties: {
              tags: { type: :array, items: { type: :string } },
              split_tags: { type: :array, items: { type: :string } },
              group: {
                type: :object,
                properties: {
                  name: { type: :string },
                  tag_ids: { type: :array, items: { type: :integer } }
                },
                required: %w[ name tag_ids ],
                additionalProperties: false
              }
            },
            additionalProperties: false
          },
          # A name of 1–60 characters once trimmed, unique ignoring letter case; the plan as GET /api/insight answers it,
          # a missing key taking its default.
          SavedInsightInput: {
            type: :object,
            properties: {
              name: { type: :string },
              query: { "$ref" => "#/components/schemas/InsightPlan" }
            },
            required: %w[ name query ]
          },
          SavedInsightUpdate: {
            description: "Send pinned alone, name alone to rename, or query to fix a plan. A suggested name must be valid and free, and expected_name must still match the saved name.",
            oneOf: [
              { type: :object, properties: { pinned: { type: :boolean } }, required: %w[ pinned ], additionalProperties: false },
              { type: :object, properties: { name: { type: :string } }, required: %w[ name ], additionalProperties: false },
              { type: :object, properties: { query: { "$ref" => "#/components/schemas/InsightPlan" } }, required: %w[ query ], additionalProperties: false },
              {
                type: :object,
                properties: { query: { "$ref" => "#/components/schemas/InsightPlan" }, name: { type: :string }, expected_name: { type: :string } },
                required: %w[ query name expected_name ],
                additionalProperties: false
              }
            ]
          },
          SavedInsightList: {
            type: :object,
            properties: {
              data: { type: :array, items: { "$ref" => "#/components/schemas/SavedInsight" } }
            },
            required: %w[ data ],
            additionalProperties: false
          },
          Cadence: { type: :string, enum: Subscription.cadences.keys },
          SubscriptionStatus: { type: :string, enum: Subscription.statuses.keys },
          # GLOSSARY: Subscription. Price and monthly_equivalent in minor units; tags A–Z; overdue against today in the user's time zone.
          Subscription: {
            type: :object,
            properties: {
              id: { type: :integer },
              name: { type: :string },
              price: { type: :integer },
              cadence: { "$ref" => "#/components/schemas/Cadence" },
              next_charge_on: { type: :string, format: :date },
              status: { "$ref" => "#/components/schemas/SubscriptionStatus" },
              notes: { type: :string },
              tags: { type: :array, items: { "$ref" => "#/components/schemas/TagChip" } },
              # This row's cost per month, rounded half-up: weekly ×52⁄12, quarterly ÷3, yearly ÷12.
              monthly_equivalent: { type: :integer },
              overdue: { type: :boolean },
              # Where Restore takes a cancelled one, the status Cancel left (active for one cancelled before that was kept);
              # null unless cancelled.
              restores_to: { type: :string, enum: [ "active", "paused", nil ], nullable: true }
            },
            required: %w[ id name price cadence next_charge_on status notes tags monthly_equivalent overdue restores_to ],
            additionalProperties: false
          },
          # What create takes; status starts active.
          SubscriptionInput: {
            type: :object,
            properties: subscription_input,
            required: %w[ name price cadence next_charge_on seen_currency ]
          },
          # Only the fields sent change, at least one. A next charge sent as a different date re-anchors the charge day; tag_ids null is none.
          # seen_next_charge_on, the next charge the form was opened with, refuses a stale edit (subscription-changed); it is not a field.
          SubscriptionUpdate: {
            description: "Include seen_currency with price.",
            oneOf: [
              {
                type: :object,
                properties: subscription_edits.merge(
                  seen_next_charge_on: { type: :string, format: :date, description: "Required when sending next_charge_on or setting status to active" },
                  status: { "$ref" => "#/components/schemas/SubscriptionStatus" }
                ),
                required: %w[ seen_next_charge_on ],
                minProperties: 2,
                additionalProperties: false
              },
              {
                type: :object,
                properties: subscription_edits.except(:next_charge_on).merge(status: { type: :string, enum: %w[ paused cancelled ] }),
                minProperties: 1,
                additionalProperties: false
              }
            ]
          },
          # The charge the page showed; any other date is already paid (charge-already-paid), so a double press pays once.
          SubscriptionPaymentInput: {
            type: :object,
            properties: { seen_currency:, charge_on: { type: :string, format: :date }, seen_price: subscription_input.fetch(:price) },
            required: %w[ charge_on seen_price seen_currency ]
          },
          # Mark as paid's answer: the recorded charge, which Undo deletes, and the subscription stepped on.
          SubscriptionPayment: {
            type: :object,
            properties: {
              transaction_id: { type: :integer },
              subscription: { "$ref" => "#/components/schemas/Subscription" }
            },
            required: %w[ transaction_id subscription ],
            additionalProperties: false
          },
          # Undo's answer: false when the subscription was edited, paid again, paused or cancelled since, so the next charge stayed.
          SubscriptionPaymentUndo: {
            type: :object,
            properties: { next_charge_moved_back: { type: :boolean } },
            required: %w[ next_charge_moved_back ],
            additionalProperties: false
          },
          SubscriptionList: {
            type: :object,
            properties: {
              # Active by next charge, then paused, then cancelled.
              data: { type: :array, items: { "$ref" => "#/components/schemas/Subscription" } },
              meta: {
                type: :object,
                properties: {
                  # The active rows' monthly equivalents, summed.
                  monthly_equivalent: { type: :integer },
                  # Expenses recorded from subscriptions this month, in the user's time zone.
                  charged_this_month: { type: :integer }
                },
                required: %w[ monthly_equivalent charged_this_month ],
                additionalProperties: false
              }
            },
            required: %w[ data meta ],
            additionalProperties: false
          },
          Invite: {
            type: :object,
            properties: {
              id: { type: :integer },
              email: { type: :string },
              expires_at: { type: :string, format: "date-time" }
            },
            required: %w[ id email expires_at ],
            additionalProperties: false
          },
          # Only the create response carries the token; the API never shows it again.
          CreatedInvite: {
            type: :object,
            properties: {
              id: { type: :integer },
              email: { type: :string },
              expires_at: { type: :string, format: "date-time" },
              token: { type: :string }
            },
            required: %w[ id email expires_at token ],
            additionalProperties: false
          },
          Signup: {
            type: :object,
            properties: {
              email: { type: :string },
              status: { type: :string, enum: %w[ pending expired accepted ] },
              expires_at: { type: :string, format: "date-time" }
            },
            required: %w[ email status expires_at ],
            additionalProperties: false
          },
          User: {
            type: :object,
            properties: {
              id: { type: :integer },
              email: { type: :string },
              joined_at: { type: :string, format: "date-time" }
            },
            required: %w[ id email joined_at ],
            additionalProperties: false
          },
          # Only the create response carries the token; the API never shows it again.
          ResetLink: {
            type: :object,
            properties: {
              email: { type: :string },
              token: { type: :string },
              expires_at: { type: :string, format: "date-time" }
            },
            required: %w[ email token expires_at ],
            additionalProperties: false
          },
          PasswordReset: {
            type: :object,
            properties: { email: { type: :string } },
            required: %w[ email ],
            additionalProperties: false
          },
          # RFC 9457 problem details (ADR 0011).
          Problem: {
            type: :object,
            properties: {
              type: { type: :string },
              title: { type: :string },
              status: { type: :integer },
              errors: { type: :object, additionalProperties: { type: :array, items: { type: :string } } },
              # type currency-changed: the currency under the ledger lock.
              currency: seen_currency,
              # type tag-name-taken or tag-group-name-taken: the tag or group that already has the name.
              existing_id: { type: :integer }
            },
            required: %w[ type title status ]
          }
        }
      }
    }
  }

  config.openapi_format = :yaml
end
