import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { PageHeader } from '@/components/ui/PageHeader'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { pageHeaderLineClass } from '@/components/ui/textStyles'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { DashboardLoading } from '@/features/dashboard/DashboardLoading'
import { dashboardQueries } from '@/features/dashboard/dashboardQueries'
import { FirstRun } from '@/features/dashboard/FirstRun'
import { MonthSummaryCard } from '@/features/dashboard/MonthSummaryCard'
import { RecentTransactions } from '@/features/dashboard/RecentTransactions'
import { UntaggedNudge } from '@/features/dashboard/UntaggedNudge'
import { formatCalendarMonth, todayIn } from '@/lib/dates'

export function DashboardPage() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  // The header's month is the one asked for, so the two always agree, in the user's zone rather than the device's.
  const month = todayIn(session.time_zone).slice(0, 7)
  // First run has nothing to show, so it asks for nothing.
  const dashboard = useQuery({
    ...dashboardQueries.show(month),
    enabled: session.currency_locked,
  })
  return (
    <>
      {/* Main's header: month and title on the left, the nudge on the right, bottom-aligned with the title; on a phone, its own line. */}
      <PageHeader
        title="Dashboard"
        className="flex flex-col gap-1 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:justify-items-start md:gap-x-4"
        controls={
          dashboard.data &&
          dashboard.data.untagged.count > 0 && (
            <UntaggedNudge
              untagged={dashboard.data.untagged}
              currency={session.currency}
              className="max-md:mt-2 max-md:self-start md:col-start-2 md:row-span-2 md:row-start-1"
            />
          )
        }
      >
        <div className={`${pageHeaderLineClass} max-md:px-1 md:row-start-1`}>
          {formatCalendarMonth(month)}
        </div>
      </PageHeader>
      {!session.currency_locked ? (
        <FirstRun currency={session.currency} />
      ) : (
        // A stack of cards in Main's order; each card branches on its own data, so later ones mount beside these.
        <>
          {dashboard.data ? (
            <>
              <MonthSummaryCard
                dashboard={dashboard.data}
                currency={session.currency}
              />
              {/* Empty only for the moment between deleting the last one and first run's refetch. */}
              {dashboard.data.recent.length > 0 && (
                // Main's wrapping row: Budgets (M4) joins Recent here.
                <div className="flex flex-wrap items-start gap-[24px]">
                  <RecentTransactions
                    recent={dashboard.data.recent}
                    currency={session.currency}
                    year={month.slice(0, 4)}
                  />
                </div>
              )}
            </>
          ) : dashboard.isError ? (
            // M3's cards share one request, so this one failure stands in for them all; a failed refresh keeps the figures.
            <div className="rounded-3xl bg-surface p-6">
              <RetryAlert onRetry={() => void dashboard.refetch()}>
                Couldn’t load your dashboard.
              </RetryAlert>
            </div>
          ) : (
            <DashboardLoading />
          )}
        </>
      )}
    </>
  )
}
