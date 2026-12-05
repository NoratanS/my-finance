import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { useSearchParams } from 'react-router'
import { segmentButtonClass } from '@/components/ui/buttonStyles'
import { PageHeader } from '@/components/ui/PageHeader'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { BudgetCard, budgetCardClass } from '@/features/budgets/BudgetCard'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import {
  type BudgetTiming,
  budgetTimingQuery,
  budgetTimings,
  readBudgetTiming,
  timingOf,
} from '@/features/budgets/budgetTimings'

// Two columns from 2×420 + 24 up, one below; the board's grid.
const gridClass =
  'grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))] gap-[24px]'

export function BudgetsPage() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const [searchParams, setSearchParams] = useSearchParams()
  const timing = readBudgetTiming(searchParams)
  const list = useQuery(budgetQueries.list(timing))
  // Another timing's cards would read wrong under this one's eyebrow, so they wait like a first load.
  const loading = list.isPending || list.isPlaceholderData
  // Counts hold for every timing, so the last answer's keep the segments up while the next loads.
  const counts = list.data?.meta.counts
  // Never made one: the page explains budgets instead of offering segments.
  const none =
    counts !== undefined && counts.active + counts.past + counts.upcoming === 0

  return (
    <>
      {/* A desktop keeps the segments on the title's row; a tablet puts them on a second row; a phone has the
          title in the bar, then the eyebrow and full-width segments. They wait for the counts, so a user with
          no budgets never sees them flash. */}
      <PageHeader
        title="Budgets"
        className="grid grid-cols-1 items-end gap-x-3 lg:grid-cols-[minmax(0,1fr)_auto]"
        controls={
          counts !== undefined &&
          !none && (
            <TimingSegments
              value={timing}
              onChange={(next) => {
                setSearchParams(budgetTimingQuery(next))
              }}
            />
          )
        }
      >
        <div className="col-start-1 row-start-1 px-1 text-[13px] font-semibold tracking-[0.01em] text-text-muted md:mb-1 md:px-0">
          {timingOf(timing).eyebrow}
        </div>
      </PageHeader>
      {loading ? (
        <BudgetsLoading />
      ) : list.isError ? (
        <div className="rounded-3xl bg-surface p-6">
          <RetryAlert onRetry={() => void list.refetch()}>
            Couldn’t load your budgets.
          </RetryAlert>
        </div>
      ) : none ? (
        <NoBudgets />
      ) : (
        <>
          <p className="-mt-3 mb-0 px-1 text-[13px] text-text-muted md:px-0">
            Each budget counts every expense that carries its tag. A transaction
            with two budgeted tags counts in both.
          </p>
          {list.data.data.length === 0 ? (
            <p className="m-0 rounded-3xl bg-surface p-6 text-text-muted">
              {timingOf(timing).none}
            </p>
          ) : (
            <div className={gridClass}>
              {list.data.data.map((budget) => (
                <BudgetCard
                  key={budget.id}
                  budget={budget}
                  timing={timing}
                  currency={session.currency}
                />
              ))}
            </div>
          )}
        </>
      )}
    </>
  )
}

function TimingSegments({
  value,
  onChange,
}: {
  value: BudgetTiming
  onChange: (timing: BudgetTiming) => void
}) {
  return (
    <div
      role="group"
      aria-label="Period"
      className="mt-3.5 inline-flex justify-self-start rounded-xl bg-surface p-[3px] max-md:grid max-md:w-full max-md:grid-cols-3 md:row-start-3 md:mt-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0"
    >
      {budgetTimings.map(({ timing, label }) => (
        <button
          key={timing}
          type="button"
          aria-pressed={value === timing}
          onClick={() => {
            onChange(timing)
          }}
          className={`${segmentButtonClass} px-4 max-md:min-h-10`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function NoBudgets() {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col items-center gap-3 rounded-3xl bg-surface px-8 py-10 text-center"
    >
      <h2 id={titleId} className={sectionTitleClass}>
        No budgets yet
      </h2>
      <p className="m-0 max-w-[360px] text-text-muted">
        Set a spending limit for a tag over any dates: a month, a trip, a
        quarter.
      </p>
    </section>
  )
}

// The cards' shape without figures; no spinner.
function BudgetsLoading() {
  return (
    <section aria-busy="true" className={gridClass}>
      <span className="sr-only">Loading budgets</span>
      {[0, 1].map((card) => (
        <div key={card} aria-hidden="true" className={budgetCardClass}>
          <span className="block h-5 w-[40%] rounded-[7px] bg-white/7" />
          <span className="block h-8 w-[55%] rounded-[7px] bg-white/7" />
          <span className="block h-2 rounded bg-white/7" />
        </div>
      ))}
    </section>
  )
}
