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
import { BrokenPlanAlert } from '@/features/insights/BrokenPlanAlert'
import { insightQueries } from '@/features/insights/insightQueries'
import { insightTitle } from '@/features/insights/insightWords'
import { PlanCard } from '@/features/insights/PlanCard'
import { insightCardClass, ResultCard } from '@/features/insights/ResultCard'
import { SaveInsightForm } from '@/features/insights/SaveInsightForm'
import { SavedInsights } from '@/features/insights/SavedInsights'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'
import { StarterQuestions } from '@/features/insights/StarterQuestions'

export function InsightsPage() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const [searchParams, setSearchParams] = useSearchParams()
  const tagList = useQuery(insightQueries.tags())
  const savedList = useQuery(savedInsightQueries.list())
  // A starter's plan for the address it was picked on: Run or Back moves the address on and leaves it behind.
  const [starter, setStarter] = useState<{
    plan: InsightPlan
    search: string
    count: number
  }>()
  const planArea = useRef<HTMLDivElement>(null)
  // Why the last save was refused for a tag or group deleted elsewhere; the form remounts with the plan without it.
  const [goneNotice, setGoneNotice] = useState<string>()
  // The saved insight whose plan was just fixed: its result takes focus as it shows.
  const [fixedId, setFixedId] = useState<number>()
  const search = searchParams.toString()
  const started = starter?.search === search ? starter : undefined
  const tags = tagList.data?.data
  const groups = tagList.data?.groups
  // Only a first load that failed: a background refresh that fails keeps the cached tags, and the page with them.
  const tagsFailed = tagList.isLoadingError
  // ?saved=<id> runs that saved insight's plan once the list is in; an id not in it, or a list that failed, runs the
  // default plan (grilling 54).
  const savedId = searchParams.get('saved')
  const found =
    savedId === null
      ? undefined
      : savedList.data?.data.find((saved) => String(saved.id) === savedId)
  // The row last opened stays open while the address still names it, so deleting it can't flash the default plan
  // before the address moves on.
  const [lastOpened, setLastOpened] = useState(found)
  if (found && found !== lastOpened) setLastOpened(found)
  const opened =
    found ??
    (lastOpened && String(lastOpened.id) === savedId ? lastOpened : undefined)
  const waitingForSaved = savedId !== null && savedList.isPending
  // A tag or group it named was deleted: it isn't run until its plan is fixed (grilling 64).
  const broken = opened?.broken != null
  // Read once the tags are in, so a tag the address names that no longer exists drops instead of failing the run.
  const plan =
    tags && groups && !waitingForSaved
      ? readPlan(
          opened ? new URLSearchParams(planSearch(opened.query)) : searchParams,
          tags.map((tag) => tag.id),
          groups.map((group) => group.id),
        )
      : undefined
  const result = useQuery({
    ...insightQueries.result(plan ?? defaultPlan),
    enabled: plan !== undefined && !broken,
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
          {opened?.broken && tags && groups ? (
            // The board's broken state stands in for Plan and Result: its own chips, and Run off.
            <BrokenPlanAlert
              key={opened.id}
              saved={opened}
              broken={opened.broken}
              tags={tags}
              groups={groups}
              onFixed={() => {
                setFixedId(opened.id)
              }}
            />
          ) : tags && groups && plan ? (
            <PlanCard
              key={`${search}#${String(started?.count ?? 0)}`}
              tags={tags}
              groups={groups}
              plan={started?.plan ?? plan}
              onRun={(next) => {
                setGoneNotice(undefined)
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
          {!(broken && tags && groups) && !tagsFailed && (
            <ResultCard
              insight={result.data}
              stale={result.isPlaceholderData}
              failed={result.isLoadingError}
              onRetry={() => void result.refetch()}
              tags={tags ?? []}
              groups={groups ?? []}
              currency={session.currency}
              focusTitle={fixedId !== undefined && fixedId === opened?.id}
            />
          )}
        </div>
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-6">
          {result.data && !broken && (
            <SaveInsightForm
              key={planSearch(result.data.plan)}
              plan={result.data.plan}
              title={insightTitle(result.data.plan, tags ?? [], groups ?? [])}
              notice={goneNotice}
              onGone={setGoneNotice}
              // With no list in hand (it failed to load) the address keeps the plan: it can't open what it can't list.
              onSaved={(id) => {
                setGoneNotice(undefined)
                if (savedList.data) setSearchParams({ saved: String(id) })
              }}
            />
          )}
          <SavedInsights
            openId={opened?.id}
            // The result stays on screen; only the address stops naming what no longer exists.
            onDeleted={(gone) => {
              if (gone.id === opened?.id && plan)
                setSearchParams(planSearch(plan), { replace: true })
            }}
          />
          <StarterQuestions
            tags={tags}
            groups={groups ?? []}
            failed={tagsFailed}
            onRetry={() => void tagList.refetch()}
            onPick={(picked) => {
              // A broken insight is left for a plain page, where the Plan takes the starter.
              if (broken) setSearchParams({})
              setStarter((last) => ({
                plan: picked,
                search: broken ? '' : search,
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
