import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { useRef } from 'react'
import { useLocation, useNavigate, useOutletContext } from 'react-router'
import { primaryButtonClass } from '@/components/ui/buttonStyles'
import { PageHeader } from '@/components/ui/PageHeader'
import { PlusIcon } from '@/components/ui/PlusIcon'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { Toast } from '@/components/ui/Toast'
import { isShown } from '@/components/ui/useSheetDrag'
import { useModal } from '@/components/ui/useModal'
import { pageHeaderLineClass } from '@/components/ui/textStyles'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { BudgetsCard } from '@/features/budgets/BudgetsCard'
import {
  MonthSummaryLoading,
  RecentLoading,
} from '@/features/dashboard/DashboardLoading'
import { dashboardQueries } from '@/features/dashboard/dashboardQueries'
import { FirstRun } from '@/features/dashboard/FirstRun'
import { MonthSummaryCard } from '@/features/dashboard/MonthSummaryCard'
import { RecentTransactions } from '@/features/dashboard/RecentTransactions'
import { UntaggedNudge } from '@/features/dashboard/UntaggedNudge'
import { PinnedInsights } from '@/features/insights/PinnedInsights'
import { backupRestoredState } from '@/features/settings/RestoreDialog'
import { TransactionDialog } from '@/features/transactions/TransactionDialog'
import { formatCalendarMonth } from '@/lib/dates'

export function DashboardPage() {
  const navigate = useNavigate()
  const restored =
    (useLocation().state as Partial<typeof backupRestoredState> | null)
      ?.backupRestored === true
  const {
    data: session,
    isRefetchError,
    refetch,
  } = useSuspenseQuery(sessionQueries.current())
  // The header's month is the one asked for, so the two always agree, in the user's zone rather than the device's,
  // and it turns with the month on a page left open.
  const month = useOutletContext<string>().slice(0, 7)
  // First run has nothing to show, so it asks for nothing.
  const dashboard = useQuery({
    ...dashboardQueries.show(month),
    enabled: session.currency_locked,
  })
  const dialogRef = useRef<HTMLDialogElement>(null)
  // A fresh form per opening, dated today even if the page stayed open past midnight.
  const addDialog = useModal(dialogRef, 'add')
  const tagsRef = useRef<HTMLInputElement>(null)
  // First run's button leaves with first run, so after the first save focus goes to the header's Add instead of the page.
  const openedInFirstRun = useRef(false)
  const focusAddOnMount = useRef(false)
  const phoneAddRef = useRef<HTMLButtonElement>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const openAdd = () => {
    openedInFirstRun.current = !session.currency_locked
    addDialog.open()
  }
  const focusShownAdd = () => {
    const shown = [phoneAddRef.current, addRef.current].find(isShown)
    shown?.focus()
    return shown !== undefined
  }
  const afterSave = () => {
    if (openedInFirstRun.current && !focusShownAdd())
      focusAddOnMount.current = true
  }
  // The header's Add may mount before or after the save settles.
  const focusIfAwaited = (button: HTMLButtonElement) => {
    if (focusAddOnMount.current && isShown(button)) {
      focusAddOnMount.current = false
      button.focus()
    }
  }
  const setPhoneAdd = (button: HTMLButtonElement | null) => {
    phoneAddRef.current = button
    if (button) focusIfAwaited(button)
  }
  const setAdd = (button: HTMLButtonElement | null) => {
    addRef.current = button
    if (button) focusIfAwaited(button)
  }
  return (
    <>
      {/* Main's header: month and title on the left, the nudge then Add on the right, bottom-aligned with the title; on a phone, the nudge has its own line and Add is the bar's "+". */}
      <PageHeader
        title="Dashboard"
        className="flex flex-col gap-1 md:grid md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-end md:justify-items-start md:gap-x-4"
        // First run's own button is the screen's one primary.
        // Add is two buttons, one per width, so each comes in the Tab order where it is drawn: the phone's in the bar, the wider screens' after the nudge.
        actions={
          session.currency_locked && (
            <button
              ref={setPhoneAdd}
              type="button"
              aria-label="Add transaction"
              onClick={openAdd}
              className={`${primaryButtonClass} inline-flex size-11 flex-none items-center justify-center p-0 md:hidden`}
            >
              <PlusIcon size={18} />
            </button>
          )
        }
        controls={
          <>
            {dashboard.data && dashboard.data.untagged.count > 0 && (
              <UntaggedNudge
                untagged={dashboard.data.untagged}
                currency={session.currency}
                className="max-md:mt-2 max-md:self-start md:col-start-2 md:row-span-2 md:row-start-1"
              />
            )}
            {session.currency_locked && (
              <button
                ref={setAdd}
                type="button"
                onClick={openAdd}
                className={`${primaryButtonClass} inline-flex min-h-11 flex-none items-center justify-center px-4.5 text-sm max-md:hidden md:col-start-3 md:row-span-2 md:row-start-1`}
              >
                Add transaction
              </button>
            )}
          </>
        }
      >
        <div className={`${pageHeaderLineClass} max-md:px-1 md:row-start-1`}>
          {formatCalendarMonth(month)}
        </div>
      </PageHeader>
      {restored && (
        <div className="pointer-events-none fixed inset-x-4 bottom-24 z-20 flex justify-center md:bottom-8">
          <Toast
            title="Backup restored."
            onDismiss={() => void navigate('/', { replace: true })}
          />
        </div>
      )}
      {isRefetchError && (
        <RetryAlert onRetry={() => void refetch()}>
          Couldn’t refresh your session.
        </RetryAlert>
      )}
      {!session.currency_locked ? (
        <FirstRun currency={session.currency} onAdd={openAdd} />
      ) : (
        // A stack of cards in Main's order; each branches on its own data, so Budgets neither waits for M3's request nor goes with it.
        <>
          {dashboard.data ? (
            <MonthSummaryCard
              dashboard={dashboard.data}
              currency={session.currency}
            />
          ) : dashboard.isLoadingError ? (
            // M3's cards share one request, so this one failure stands in for them all; a failed refresh keeps the figures.
            <div className="rounded-3xl bg-surface p-6">
              <RetryAlert onRetry={() => void dashboard.refetch()}>
                Couldn’t load your dashboard.
              </RetryAlert>
            </div>
          ) : (
            <MonthSummaryLoading />
          )}
          <PinnedInsights currency={session.currency} />
          {/* Main's wrapping row: Budgets, then Recent. */}
          <div className="flex flex-wrap items-start gap-6">
            <BudgetsCard currency={session.currency} />
            {dashboard.data
              ? // Empty only for the moment between deleting the last one and first run's refetch.
                dashboard.data.recent.length > 0 && (
                  <RecentTransactions
                    recent={dashboard.data.recent}
                    currency={session.currency}
                    year={month.slice(0, 4)}
                  />
                )
              : // A failure is This month's one retry, so Recent's place stays empty.
                !dashboard.isLoadingError && <RecentLoading />}
          </div>
        </>
      )}
      {/* Outside first run, so saving the first transaction keeps it mounted while the cards replace first run. */}
      <TransactionDialog
        key={addDialog.key}
        ref={dialogRef}
        currency={session.currency}
        timeZone={session.time_zone}
        tagsRef={tagsRef}
        // The cards refresh with the save's own invalidation.
        onSaved={afterSave}
      />
    </>
  )
}
