import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import type { components } from '@/api/schema'
import { type RefObject, useId, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  primaryButtonClass,
  segmentButtonClass,
  tintedButtonClass,
} from '@/components/ui/buttonStyles'
import { PageHeader } from '@/components/ui/PageHeader'
import { PlusIcon } from '@/components/ui/PlusIcon'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { useModal } from '@/components/ui/useModal'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { BudgetCard, budgetCardClass } from '@/features/budgets/BudgetCard'
import { BudgetDialog } from '@/features/budgets/BudgetDialog'
import { DeleteBudgetDialog } from '@/features/budgets/DeleteBudgetDialog'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import { useBudgetFocus } from '@/features/budgets/useBudgetFocus'
import {
  type BudgetTiming,
  budgetTimingQuery,
  budgetTimings,
  readBudgetTiming,
  timingOf,
  timingOn,
} from '@/features/budgets/budgetTimings'
import { todayIn } from '@/lib/dates'

type Budget = components['schemas']['Budget']

// Two columns from 2×420 + 24 up, one below; the board's grid. auto-fill keeps the empty column, so a lone card keeps half the row.
const gridClass =
  'grid grid-cols-[repeat(auto-fill,minmax(min(100%,26.25rem),1fr))] gap-6'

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
  const budgetDialogRef = useRef<HTMLDialogElement>(null)
  const newBudgetButton = useRef<HTMLButtonElement>(null)
  // A save from the empty state unmounts the button that opened the dialog; the header's takes focus once it mounts.
  const focusNewBudgetOnMount = useRef(false)
  const newBudgetButtonRef = (button: HTMLButtonElement | null) => {
    newBudgetButton.current = button
    if (button && focusNewBudgetOnMount.current) {
      focusNewBudgetOnMount.current = false
      button.focus()
    }
  }
  // The empty state's own New budget, for when a delete leaves no budget at all.
  const firstBudgetButton = useRef<HTMLButtonElement>(null)
  const { focusSaved, startDelete, finishDelete, focusAfterGone } =
    useBudgetFocus(list, () => {
      ;(newBudgetButton.current ?? firstBudgetButton.current)?.focus()
    })
  const budgetDialog = useModal(budgetDialogRef, 'budget')
  // Mounted on first open, so only someone making or editing a budget loads the tags.
  const [dialogMounted, setDialogMounted] = useState(false)
  // The budget the dialog edits; none while it makes one.
  const [editing, setEditing] = useState<Budget>()
  const [goneAnnouncement, setGoneAnnouncement] = useState('')
  const openBudgetDialog = (budget?: Budget) => {
    budgetDialog.open(() => {
      setDialogMounted(true)
      setEditing(budget)
    })
  }
  const openNewBudget = () => {
    openBudgetDialog()
  }
  const deleteRef = useRef<HTMLDialogElement>(null)
  const deleteDialog = useModal(deleteRef, 'delete-budget')
  const [deleting, setDeleting] = useState<Budget>()
  const openDelete = (budget: Budget) => {
    startDelete(budget)
    deleteDialog.open(() => {
      setDeleting(budget)
    })
  }

  return (
    <>
      {/* A desktop keeps the segments and New budget on the title's row; a tablet puts the segments on a second
          row; a phone has the title and + in the bar, then the eyebrow and full-width segments. The segments wait
          for the counts, so a user with no budgets never sees them flash. */}
      <PageHeader
        title="Budgets"
        className="grid grid-cols-1 items-end gap-x-3 md:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_auto_auto]"
        actions={
          // The empty state offers New budget itself; loading or failed, it stays up here.
          !none && (
            <button
              ref={newBudgetButtonRef}
              type="button"
              onClick={openNewBudget}
              className={`${tintedButtonClass} inline-flex flex-none items-center justify-center gap-2 max-md:size-11 max-md:p-0 md:col-start-2 md:row-span-2 md:row-start-1 lg:col-start-3`}
            >
              <PlusIcon />
              <span className="max-md:sr-only">New budget</span>
            </button>
          )
        }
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
      ) : list.isLoadingError ? (
        <div className="flex flex-col gap-2.5 rounded-3xl bg-surface p-6">
          <RetryAlert onRetry={() => void list.refetch()}>
            Couldn’t load your budgets.
          </RetryAlert>
          <p className="m-0 text-[13px] text-text-muted">
            New budget stays available; the list fills in once it loads.
          </p>
        </div>
      ) : none ? (
        <NoBudgets buttonRef={firstBudgetButton} onNewBudget={openNewBudget} />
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
                  onEdit={() => {
                    openBudgetDialog(budget)
                  }}
                  onDelete={() => {
                    openDelete(budget)
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}
      {dialogMounted && (
        <BudgetDialog
          key={budgetDialog.key}
          ref={budgetDialogRef}
          budget={editing}
          currency={session.currency}
          timeZone={session.time_zone}
          onSaved={(saved) => {
            // To the segment it landed in, so a saved budget never seems to vanish.
            const landed = timingOn(saved, todayIn(session.time_zone))
            setSearchParams(budgetTimingQuery(landed))
            // An edit that moved segment takes its card along; focus follows it there.
            if (editing) {
              focusSaved(saved, landed)
              return
            }
            if (newBudgetButton.current) newBudgetButton.current.focus()
            else focusNewBudgetOnMount.current = true
          }}
          onGone={() => {
            if (editing) focusAfterGone(editing)
            setGoneAnnouncement('This budget was deleted elsewhere.')
          }}
        />
      )}
      <p role="status" className="sr-only">
        {goneAnnouncement}
      </p>
      {deleting && (
        <DeleteBudgetDialog
          key={deleteDialog.key}
          ref={deleteRef}
          budget={deleting}
          currency={session.currency}
          onDeleted={finishDelete}
        />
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

function NoBudgets({
  buttonRef,
  onNewBudget,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>
  onNewBudget: () => void
}) {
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
      <button
        ref={buttonRef}
        type="button"
        onClick={onNewBudget}
        className={`${primaryButtonClass} mt-1 inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm`}
      >
        <PlusIcon />
        New budget
      </button>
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
