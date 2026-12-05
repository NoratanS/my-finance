import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import type { components } from '@/api/schema'
import { primaryButtonClass } from '@/components/ui/buttonStyles'
import { PageHeader } from '@/components/ui/PageHeader'
import { PlusIcon } from '@/components/ui/PlusIcon'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { Toast } from '@/components/ui/Toast'
import { useModal } from '@/components/ui/useModal'
import { isShown } from '@/components/ui/useSheetDrag'
import {
  pageHeaderLineClass,
  sectionTitleClass,
} from '@/components/ui/textStyles'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { AddSubscriptionCard } from '@/features/subscriptions/AddSubscriptionCard'
import { DeleteSubscriptionDialog } from '@/features/subscriptions/DeleteSubscriptionDialog'
import { SubscriptionDialog } from '@/features/subscriptions/SubscriptionDialog'
import { SubscriptionList } from '@/features/subscriptions/SubscriptionList'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { SubscriptionSummary } from '@/features/subscriptions/SubscriptionSummary'
import { UpcomingRenewals } from '@/features/subscriptions/UpcomingRenewals'
import {
  isAlreadyPaid,
  useMarkPaid,
  usePayingIds,
} from '@/features/subscriptions/useMarkPaid'
import { formatCalendarDate, todayIn } from '@/lib/dates'
import { formatAmount } from '@/lib/money'

type Subscription = components['schemas']['Subscription']
type Notice = { key: number; title: string; detail?: string; failed?: boolean }

export function SubscriptionsPage() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const list = useQuery(subscriptionQueries.list())
  // Active and paused; cancelled ones wait for M5-05's Cancelled switch.
  const current = list.data?.data.filter(({ status }) => status !== 'cancelled')
  const today = todayIn(session.time_zone)

  const titleRef = useRef<HTMLHeadingElement>(null)
  const pay = useMarkPaid()
  const payingIds = usePayingIds()
  const [notice, setNotice] = useState<Notice>()
  const notify = (message: Omit<Notice, 'key'>) => {
    setNotice((shown) => ({ ...message, key: (shown?.key ?? 0) + 1 }))
  }
  // Here, not in the row: the toast outlives the menu. Settles once the list is fresh, so the menu closes onto ⋯.
  const markPaid = async (subscription: Subscription) => {
    const price = formatAmount(subscription.price, session.currency)
    try {
      const shown = await pay.mutateAsync(subscription)
      notify({
        title: `Recorded ${price} for ${subscription.name}.`,
        detail: `Next charge ${formatCalendarDate(shown.next_charge_on)}.`,
      })
    } catch (error) {
      notify({
        title: isAlreadyPaid(error)
          ? 'Already marked paid.'
          : `Couldn’t mark ${subscription.name} paid.`,
        failed: true,
      })
    }
  }

  const cardRef = useRef<HTMLDivElement>(null)
  const serviceRef = useRef<HTMLInputElement>(null)
  const sheetRef = useRef<HTMLDialogElement>(null)
  // A new key per opening: a fresh form, dated today even if the page stayed open past midnight.
  const sheet = useModal(sheetRef, 'subscription')
  // The subscription the dialog edits; none while it adds one.
  const [editing, setEditing] = useState<Subscription>()
  const openSheet = (subscription?: Subscription) => {
    sheet.open(() => {
      setEditing(subscription)
    })
  }
  const deleteRef = useRef<HTMLDialogElement>(null)
  const deleteDialog = useModal(deleteRef, 'delete-subscription')
  const [deleting, setDeleting] = useState<Subscription>()
  const [deleteAnnouncement, setDeleteAnnouncement] = useState('')
  const openDelete = (subscription: Subscription) => {
    // Cleared, so a second delete is announced too.
    setDeleteAnnouncement('')
    deleteDialog.open(() => {
      setDeleting(subscription)
    })
  }
  // The row and its ⋯ are gone, so focus would fall to the body.
  const finishDelete = () => {
    titleRef.current?.focus()
    setDeleteAnnouncement('Subscription deleted.')
  }
  // The card shows from a tablet up; a phone has the sheet.
  const startAdding = () => {
    if (isShown(cardRef.current)) serviceRef.current?.focus()
    else openSheet()
  }

  return (
    <>
      <PageHeader
        title="Subscriptions"
        titleRef={titleRef}
        titleTabIndex={-1}
        className="flex flex-col gap-1"
        actions={
          <button
            type="button"
            aria-label="Add subscription"
            onClick={() => {
              openSheet()
            }}
            className={`${primaryButtonClass} inline-flex size-11 flex-none items-center justify-center p-0 md:hidden`}
          >
            <PlusIcon size={18} />
          </button>
        }
      >
        <div className={`${pageHeaderLineClass} max-md:px-1`}>
          {current ? `${String(current.length)} current` : ' '}
        </div>
      </PageHeader>
      {/* The board's two columns; below 600 + 24 + 340 the right one wraps under the left at full width. */}
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-6">
          {list.isPending ? (
            <SubscriptionsLoading />
          ) : list.isLoadingError ? (
            // No summary: its figures would disagree with a list that isn't there.
            <div className="rounded-3xl bg-surface p-6">
              <RetryAlert onRetry={() => void list.refetch()}>
                Couldn’t load subscriptions.
              </RetryAlert>
            </div>
          ) : (
            <>
              <SubscriptionSummary
                totals={list.data.meta}
                currency={session.currency}
              />
              {current?.length ? (
                <SubscriptionList
                  subscriptions={current}
                  currency={session.currency}
                  today={today}
                  payingIds={payingIds}
                  onMarkPaid={markPaid}
                  onEdit={openSheet}
                  onDelete={openDelete}
                />
              ) : (
                <NoSubscriptions onAdd={startAdding} />
              )}
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-6 max-md:contents">
          {current && (
            <UpcomingRenewals
              subscriptions={current}
              currency={session.currency}
              today={today}
            />
          )}
          <AddSubscriptionCard
            ref={cardRef}
            currency={session.currency}
            timeZone={session.time_zone}
            serviceRef={serviceRef}
          />
        </div>
      </div>
      {/* Bottom centre; on a phone above the tab bar (52px and its padding, plus a gap) and the home indicator. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4 max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))]">
        {notice && (
          <Toast
            key={notice.key}
            title={notice.title}
            detail={notice.detail}
            failed={notice.failed}
            onDismiss={() => {
              setNotice(undefined)
            }}
          />
        )}
      </div>
      <SubscriptionDialog
        key={sheet.key}
        ref={sheetRef}
        subscription={editing}
        currency={session.currency}
        timeZone={session.time_zone}
      />
      {deleting && (
        <DeleteSubscriptionDialog
          key={deleteDialog.key}
          ref={deleteRef}
          subscription={deleting}
          onDeleted={finishDelete}
        />
      )}
      {/* aria-live, not role="status": the toast holds that role. */}
      <p aria-live="polite" className="sr-only">
        {deleteAnnouncement}
      </p>
    </>
  )
}

function NoSubscriptions({ onAdd }: { onAdd: () => void }) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col items-center gap-3 rounded-3xl bg-surface px-8 py-10 text-center"
    >
      <h2 id={titleId} className={sectionTitleClass}>
        No subscriptions yet
      </h2>
      <p className="m-0 max-w-[360px] text-text-muted">
        Add one, then mark each charge paid when it lands. It records the
        transaction for you.
      </p>
      <button
        type="button"
        onClick={onAdd}
        className={`${primaryButtonClass} min-h-11 px-4.5 text-sm`}
      >
        Add subscription
      </button>
    </section>
  )
}

// The summary and table's shape without figures; no spinner.
function SubscriptionsLoading() {
  const bar = 'block rounded-[7px] bg-white/7'
  return (
    <section aria-busy="true" className="flex flex-col gap-6">
      <span className="sr-only">Loading subscriptions</span>
      <div
        aria-hidden="true"
        className="flex flex-col gap-3 rounded-3xl bg-surface px-5 py-4 md:px-8 md:py-7"
      >
        <span className={`${bar} h-4 w-[30%]`} />
        <span className={`${bar} h-10 w-[45%] md:h-14`} />
      </div>
      <div
        aria-hidden="true"
        className="flex flex-col gap-4 rounded-3xl bg-surface p-4 md:p-6"
      >
        {[0, 1, 2].map((row) => (
          <span key={row} className={`${bar} h-10`} />
        ))}
      </div>
    </section>
  )
}
