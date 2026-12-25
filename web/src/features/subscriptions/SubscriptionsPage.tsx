import {
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import type { components } from '@/api/schema'
import {
  primaryButtonClass,
  segmentButtonClass,
} from '@/components/ui/buttonStyles'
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
import {
  changedCurrency,
  useUpdateCurrency,
} from '@/features/auth/useLedgerCurrency'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { AddSubscriptionCard } from '@/features/subscriptions/AddSubscriptionCard'
import { DeleteSubscriptionDialog } from '@/features/subscriptions/DeleteSubscriptionDialog'
import { PaymentToast } from '@/features/subscriptions/PaymentToast'
import { SubscriptionDialog } from '@/features/subscriptions/SubscriptionDialog'
import { overduePauseHint } from '@/features/subscriptions/SubscriptionActions'
import { SubscriptionList } from '@/features/subscriptions/SubscriptionList'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import {
  readShownList,
  type ShownList,
  shownListSearch,
} from '@/features/subscriptions/subscriptionsAddress'
import { SubscriptionSummary } from '@/features/subscriptions/SubscriptionSummary'
import { UpcomingRenewals } from '@/features/subscriptions/UpcomingRenewals'
import {
  useChangeStatus,
  useChangingIds,
} from '@/features/subscriptions/useChangeStatus'
import {
  isAlreadyPaid,
  useMarkPaid,
  usePayingIds,
} from '@/features/subscriptions/useMarkPaid'
import { isSubscriptionChanged } from '@/features/subscriptions/useSaveSubscription'
import { formatCalendarDate, formatCalendarDay } from '@/lib/dates'
import { formatAmount } from '@/lib/money'
import { aToZ } from '@/lib/tagOrder'

type Subscription = components['schemas']['Subscription']
type Status = components['schemas']['SubscriptionStatus']
type Notice = {
  key: number
  title: string
  detail?: string
  failed?: boolean
  // A payment's toast: Undo deletes the charge it recorded.
  undo?: { transactionId: number; title: string }
}

export function SubscriptionsPage() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const queryClient = useQueryClient()
  const list = useQuery(subscriptionQueries.list())
  const [searchParams, setSearchParams] = useSearchParams()
  const shownList = readShownList(searchParams)
  // Active and paused, as the API orders them; the summary and right column always describe these.
  const current = list.data?.data.filter(({ status }) => status !== 'cancelled')
  // No live date to order by, so A–Z (grilling 26).
  const cancelled =
    list.data &&
    aToZ(list.data.data.filter(({ status }) => status === 'cancelled'))
  const shown = shownList === 'cancelled' ? cancelled : current
  // Overdue is the API's call against its today, so a new day re-reads the list.
  const today = useOutletContext<string>()

  const titleRef = useRef<HTMLHeadingElement>(null)
  const pay = useMarkPaid(session.currency)
  const updateCurrency = useUpdateCurrency()
  const payingIds = usePayingIds()
  const [notice, setNotice] = useState<Notice>()
  // Said when a row leaves the list and focus moves to the title.
  const [announcement, setAnnouncement] = useState('')
  const notify = (message: Omit<Notice, 'key'>) => {
    setNotice((shown) => ({ ...message, key: (shown?.key ?? 0) + 1 }))
  }
  // Here, not in the row: the toast outlives the menu. Settles once the list is fresh, so the menu closes onto ⋯.
  const markPaid = async (subscription: Subscription) => {
    try {
      const paid = await pay.mutateAsync(subscription)
      const price = formatAmount(paid.subscription.price, session.currency)
      notify({
        title: `Recorded ${price} for ${paid.subscription.name} on ${bookedOn(subscription.next_charge_on, today)}.`,
        detail: `Next charge ${formatCalendarDate(paid.subscription.next_charge_on)}.`,
        undo: {
          transactionId: paid.transaction_id,
          title: `Undone: deleted the ${price} charge for ${paid.subscription.name}.`,
        },
      })
    } catch (error) {
      const currency = changedCurrency(error)
      if (currency) {
        updateCurrency(currency)
        notify({
          title: `Your currency changed to ${currency}.`,
          detail:
            'Nothing recorded. Check the price before marking it paid again.',
          failed: true,
        })
        return
      }
      if (isSubscriptionChanged(error)) {
        const latest = queryClient
          .getQueryData(subscriptionQueries.list().queryKey)
          ?.data.find(({ id }) => id === subscription.id)
        notify({
          title:
            latest && latest.price !== subscription.price
              ? `${latest.name} now costs ${formatAmount(latest.price, session.currency)}.`
              : 'This subscription changed.',
          detail:
            'Nothing recorded. Check the details before marking it paid again.',
          failed: true,
        })
        return
      }
      notify({
        title: isAlreadyPaid(error)
          ? 'Already marked paid.'
          : `Couldn’t mark ${subscription.name} paid.`,
        failed: true,
      })
    }
  }

  const statusChange = useChangeStatus()
  const changingIds = useChangingIds()
  const changeStatus = async (subscription: Subscription, status: Status) => {
    if (status === 'paused' && subscription.overdue) {
      notify({ title: overduePauseHint, failed: true })
      return
    }
    const change = changeNames(subscription.status, status)
    // Pause or Resume, or ⋯ once its menu closed: the row moves when the list reorders, which drops focus.
    const control = document.activeElement
    const refocus = () => {
      if (control instanceof HTMLElement && control.isConnected) control.focus()
    }
    setAnnouncement('')
    try {
      const saved = await statusChange.mutateAsync({ subscription, status })
      notify({
        title: `${change.done} ${subscription.name}.`,
        detail:
          status === 'active'
            ? `Next charge ${formatCalendarDate(saved.next_charge_on)}.`
            : undefined,
      })
      // Cancel and Restore take the row out of the list shown, and its controls with it.
      if (status === 'cancelled' || subscription.status === 'cancelled') {
        titleRef.current?.focus()
        setAnnouncement(`${subscription.name} ${change.done.toLowerCase()}.`)
      } else refocus()
    } catch {
      refocus()
      notify({
        title: `Couldn’t ${change.verb} ${subscription.name}.`,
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
  const openDelete = (subscription: Subscription) => {
    // Cleared, so a second delete is announced too.
    setAnnouncement('')
    deleteDialog.open(() => {
      setDeleting(subscription)
    })
  }
  // The row and its ⋯ are gone, so focus would fall to the body.
  const finishDelete = () => {
    titleRef.current?.focus()
    setAnnouncement('Subscription deleted.')
  }
  const finishAdd = (saved: Subscription) => {
    if (shownList === 'cancelled') setSearchParams(shownListSearch('current'))
    notify({ title: `Added ${saved.name}.` })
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
        className="flex flex-col gap-3 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:gap-x-4 md:gap-y-1"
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
        controls={
          <ListSwitch
            value={shownList}
            onChange={(next) => {
              setSearchParams(shownListSearch(next))
            }}
          />
        }
      >
        <div className={`${pageHeaderLineClass} max-md:px-1`}>
          {shown ? `${String(shown.length)} ${shownList}` : ' '}
        </div>
      </PageHeader>
      {/* The board's two columns. The left one starts at the table card's own minimum (its 680px table and padding, 712),
          not the board's 600, so below 712 + 24 + 340 the right one wraps under it before the table can overflow. */}
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 shrink grow-999 basis-178 flex-col gap-6">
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
              {shown?.length ? (
                <SubscriptionList
                  subscriptions={shown}
                  currency={session.currency}
                  today={today}
                  payingIds={payingIds}
                  changingIds={changingIds}
                  onMarkPaid={markPaid}
                  onEdit={openSheet}
                  onChangeStatus={(subscription, status) =>
                    void changeStatus(subscription, status)
                  }
                  onDelete={openDelete}
                />
              ) : shownList === 'cancelled' ? (
                <p className="m-0 rounded-3xl bg-surface p-6 text-text-muted">
                  Nothing cancelled.
                </p>
              ) : (
                <NoSubscriptions
                  onAdd={startAdding}
                  someCancelled={Boolean(cancelled?.length)}
                />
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
            onSaved={finishAdd}
          />
        </div>
      </div>
      {/* Bottom centre; on a phone above the tab bar (52px and its padding, plus a gap) and the home indicator. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4 max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))]">
        {notice?.undo ? (
          <PaymentToast
            key={notice.key}
            title={notice.title}
            detail={notice.detail ?? ''}
            transactionId={notice.undo.transactionId}
            undoneTitle={notice.undo.title}
            onUndoneFromToast={() => titleRef.current?.focus()}
            onDismiss={() => {
              setNotice(undefined)
            }}
          />
        ) : (
          notice && (
            <Toast
              key={notice.key}
              title={notice.title}
              detail={notice.detail}
              failed={notice.failed}
              onDismiss={() => {
                setNotice(undefined)
              }}
            />
          )
        )}
      </div>
      <SubscriptionDialog
        key={sheet.key}
        ref={sheetRef}
        subscription={editing}
        currency={session.currency}
        timeZone={session.time_zone}
        onSaved={(saved) => {
          if (editing) notify({ title: `Saved ${saved.name}.` })
          else finishAdd(saved)
        }}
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
        {announcement}
      </p>
    </>
  )
}

const listSwitchButtonClass = `${segmentButtonClass} px-4 max-md:min-h-10`

// The board's Current / Cancelled switch; on a phone full width under the title, as Tags' period switch.
function ListSwitch({
  value,
  onChange,
}: {
  value: ShownList
  onChange: (list: ShownList) => void
}) {
  const lists = [
    { list: 'current', label: 'Current' },
    { list: 'cancelled', label: 'Cancelled' },
  ] as const
  return (
    <div
      role="group"
      aria-label="List"
      className="inline-flex rounded-xl bg-surface p-0.75 max-md:grid max-md:w-full max-md:grid-cols-2 md:col-start-2 md:row-span-2 md:row-start-1 md:self-end"
    >
      {lists.map(({ list, label }) => (
        <button
          key={list}
          type="button"
          aria-pressed={value === list}
          onClick={() => {
            onChange(list)
          }}
          className={listSwitchButtonClass}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

// The date a payment was booked on: "28 Nov", with the year when it isn't this one.
const bookedOn = (date: string, today: string) =>
  date.slice(0, 4) === today.slice(0, 4)
    ? formatCalendarDay(date)
    : formatCalendarDate(date)

// What a status change is called: any move out of cancelled is Restore; back to active from paused is Resume.
const changeNames = (from: Status, to: Status) => {
  if (from === 'cancelled') return { verb: 'restore', done: 'Restored' }
  if (to === 'paused') return { verb: 'pause', done: 'Paused' }
  if (to === 'cancelled') return { verb: 'cancel', done: 'Cancelled' }
  return { verb: 'resume', done: 'Resumed' }
}

function NoSubscriptions({
  onAdd,
  someCancelled,
}: {
  onAdd: () => void
  // All of them cancelled: there are some, just none current.
  someCancelled: boolean
}) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col items-center gap-3 rounded-3xl bg-surface px-8 py-10 text-center"
    >
      <h2 id={titleId} className={sectionTitleClass}>
        {someCancelled ? 'No current subscriptions' : 'No subscriptions yet'}
      </h2>
      <p className="m-0 max-w-[360px] text-text-muted">
        {someCancelled
          ? 'Yours are all under Cancelled, where you can restore one, or add a new one here.'
          : 'Add one, then mark each charge paid when it lands. It records the transaction for you.'}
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
