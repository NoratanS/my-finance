import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { pageHeaderLineClass } from '@/components/ui/textStyles'
import { sessionQueries } from '@/features/auth/sessionQueries'
import {
  defaultPlan,
  planSearch,
  readPlan,
} from '@/features/insights/insightAddress'
import { insightQueries } from '@/features/insights/insightQueries'
import { PlanCard } from '@/features/insights/PlanCard'
import { insightCardClass, ResultCard } from '@/features/insights/ResultCard'
import { tagQueries } from '@/features/tags/tagQueries'

export function InsightsPage() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const [searchParams, setSearchParams] = useSearchParams()
  const tagList = useQuery(tagQueries.list())
  const tags = tagList.data?.data
  const groups = tagList.data?.groups
  // Only a first load that failed: a background refresh that fails keeps the cached tags, and the page with them.
  const tagsFailed = tags === undefined && tagList.isError
  // Read once the tags are in, so a tag the address names that no longer exists drops instead of failing the run.
  const plan =
    tags &&
    groups &&
    readPlan(
      searchParams,
      tags.map((tag) => tag.id),
      groups.map((group) => group.id),
    )
  const result = useQuery({
    ...insightQueries.result(plan ?? defaultPlan),
    enabled: plan !== undefined,
  })

  return (
    <>
      <PageHeader title="Insights" className="flex flex-col gap-1">
        <div className={`${pageHeaderLineClass} max-md:px-1`}>
          One question at a time
        </div>
      </PageHeader>
      {/* The board's left column; Save, Saved and Starters will take the right. */}
      <div className="flex min-w-0 flex-col gap-6 lg:max-w-[772px]">
        {tags && groups && plan ? (
          <PlanCard
            key={searchParams.toString()}
            tags={tags}
            groups={groups}
            plan={plan}
            onRun={(next) => {
              setSearchParams(planSearch(next))
            }}
          />
        ) : tagsFailed ? (
          <section aria-label="Plan" className={insightCardClass}>
            <RetryAlert onRetry={() => void tagList.refetch()}>
              Couldn’t load your tags.
            </RetryAlert>
          </section>
        ) : (
          <section
            aria-label="Plan"
            aria-busy="true"
            className={`${insightCardClass} min-h-[300px]`}
          />
        )}
        {!tagsFailed && (
          <ResultCard
            insight={result.data}
            stale={result.isPlaceholderData}
            failed={result.isError}
            onRetry={() => void result.refetch()}
            tags={tags ?? []}
            groups={groups ?? []}
            currency={session.currency}
          />
        )}
      </div>
    </>
  )
}
