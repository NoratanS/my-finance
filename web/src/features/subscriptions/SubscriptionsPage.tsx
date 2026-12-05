import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'
import { RetryAlert } from '@/components/ui/RetryAlert'
import {
  pageHeaderLineClass,
  sectionTitleClass,
} from '@/components/ui/textStyles'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { SubscriptionList } from '@/features/subscriptions/SubscriptionList'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { SubscriptionSummary } from '@/features/subscriptions/SubscriptionSummary'
import { todayIn } from '@/lib/dates'

export function SubscriptionsPage() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const list = useQuery(subscriptionQueries.list())
  // Active and paused; cancelled ones wait for M5-05's Cancelled switch.
  const current = list.data?.data.filter(({ status }) => status !== 'cancelled')

  return (
    <>
      <PageHeader title="Subscriptions" className="flex flex-col gap-1">
        <div className={`${pageHeaderLineClass} max-md:px-1`}>
          {current ? `${String(current.length)} current` : ' '}
        </div>
      </PageHeader>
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
            <NoSubscriptions />
          )}
        </>
      )}
    </>
  )
}

function NoSubscriptions() {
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
