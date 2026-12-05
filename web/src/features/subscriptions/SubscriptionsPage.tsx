import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { primaryButtonClass } from '@/components/ui/buttonStyles'
import { PageHeader } from '@/components/ui/PageHeader'
import { PlusIcon } from '@/components/ui/PlusIcon'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { isShown } from '@/components/ui/useSheetDrag'
import {
  pageHeaderLineClass,
  sectionTitleClass,
} from '@/components/ui/textStyles'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { AddSubscriptionCard } from '@/features/subscriptions/AddSubscriptionCard'
import { SubscriptionDialog } from '@/features/subscriptions/SubscriptionDialog'
import { SubscriptionList } from '@/features/subscriptions/SubscriptionList'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { SubscriptionSummary } from '@/features/subscriptions/SubscriptionSummary'
import { todayIn } from '@/lib/dates'

export function SubscriptionsPage() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const list = useQuery(subscriptionQueries.list())
  // Active and paused; cancelled ones wait for M5-05's Cancelled switch.
  const current = list.data?.data.filter(({ status }) => status !== 'cancelled')

  const cardRef = useRef<HTMLDivElement>(null)
  const serviceRef = useRef<HTMLInputElement>(null)
  const sheetRef = useRef<HTMLDialogElement>(null)
  // A new key per opening: a fresh form, dated today even if the page stayed open past midnight.
  const [sheetKey, setSheetKey] = useState(0)
  const openSheet = () => {
    flushSync(() => {
      setSheetKey((count) => count + 1)
    })
    sheetRef.current?.showModal()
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
        className="flex flex-col gap-1"
        actions={
          <button
            type="button"
            aria-label="Add subscription"
            onClick={openSheet}
            className={`${primaryButtonClass} inline-flex size-[44px] flex-none items-center justify-center p-0 md:hidden`}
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
          ) : list.isError ? (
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
                  today={todayIn(session.time_zone)}
                />
              ) : (
                <NoSubscriptions onAdd={startAdding} />
              )}
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-6 max-md:contents">
          <AddSubscriptionCard
            ref={cardRef}
            currency={session.currency}
            timeZone={session.time_zone}
            serviceRef={serviceRef}
          />
        </div>
      </div>
      <SubscriptionDialog
        key={sheetKey}
        ref={sheetRef}
        currency={session.currency}
        timeZone={session.time_zone}
      />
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
        className={`${primaryButtonClass} min-h-[44px] px-[18px] text-sm`}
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
