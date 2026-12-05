import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { pageHeaderLineClass } from '@/components/ui/textStyles'
import { sessionQueries } from '@/features/auth/sessionQueries'
import {
  defaultPlan,
  type InsightPlan,
  planSearch,
  readPlan,
} from '@/features/insights/insightAddress'
import { insightQueries } from '@/features/insights/insightQueries'
import { PlanCard } from '@/features/insights/PlanCard'
import { insightCardClass, ResultCard } from '@/features/insights/ResultCard'
import { StarterQuestions } from '@/features/insights/StarterQuestions'

export function InsightsPage() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const [searchParams, setSearchParams] = useSearchParams()
  const tagList = useQuery(insightQueries.tags())
  // A starter's plan for the address it was picked on: Run or Back moves the address on and leaves it behind.
  const [starter, setStarter] = useState<{
    plan: InsightPlan
    search: string
    count: number
  }>()
  const planArea = useRef<HTMLDivElement>(null)
  const search = searchParams.toString()
  const started = starter?.search === search ? starter : undefined
  const tags = tagList.data?.data
  const groups = tagList.data?.groups
  // Only a first load that failed: a background refresh that fails keeps the cached tags, and the page with them.
  const tagsFailed = tagList.isLoadingError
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
      {/* The board's two columns, wrapping to one (Plan, Result, then the right column) below 964 px of page. */}
      <div className="flex flex-wrap items-start gap-6">
        {/* Starters fill the Plan; it is brought into view, as on a phone it sits far above them. */}
        <div
          ref={planArea}
          className="flex min-w-0 flex-[999_1_600px] flex-col gap-6"
        >
          {tags && groups && plan ? (
            <PlanCard
              key={`${search}#${String(started?.count ?? 0)}`}
              tags={tags}
              groups={groups}
              plan={started?.plan ?? plan}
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
              failed={result.isLoadingError}
              onRetry={() => void result.refetch()}
              tags={tags ?? []}
              groups={groups ?? []}
              currency={session.currency}
            />
          )}
        </div>
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-6">
          <StarterQuestions
            tags={tags}
            groups={groups ?? []}
            failed={tagsFailed}
            onRetry={() => void tagList.refetch()}
            onPick={(picked) => {
              setStarter((last) => ({
                plan: picked,
                search,
                count: (last?.count ?? 0) + 1,
              }))
              if ((planArea.current?.getBoundingClientRect().top ?? 0) < 0)
                planArea.current?.scrollIntoView({ block: 'start' })
            }}
          />
        </div>
      </div>
    </>
  )
}
