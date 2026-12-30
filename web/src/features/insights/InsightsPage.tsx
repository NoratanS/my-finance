import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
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
import { ReportButton } from '@/features/insights/report/ReportDialog'
import { metricFormat } from '@/features/insights/resultShape'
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
  // A starter's plan for the address it was picked on; once the address moves on (Run, Back) it has none, so coming back
  // doesn't bring it back. The count stays, as the Plan is keyed on it.
  const [starter, setStarter] = useState<{
    plan: InsightPlan
    search: string | undefined
    count: number
  }>()
  const planArea = useRef<HTMLDivElement>(null)
  // Why the last save was refused for a tag or group deleted elsewhere; the form remounts with the plan without it.
  const [goneNotice, setGoneNotice] = useState<string>()
  // The saved insight whose plan was just fixed: its result takes focus as it shows.
  const [fixedId, setFixedId] = useState<number>()
  const search = searchParams.toString()
  // The Plan is keyed on the address's generation: Back, a saved insight, or a saved plan that changed since it was cached
  // (a merge) starts it afresh, but the address its own Run wrote doesn't, so Run keeps its node and focus.
  const [ranSearch, setRanSearch] = useState<string>()
  const [address, setAddress] = useState<{
    search: string
    savedPlan: string | undefined
    generation: number
  }>({ search, savedPlan: undefined, generation: 0 })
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
  const savedPlan = opened && planSearch(opened.query)
  // A link naming a tag deleted since: the plan already runs without it; the address drops it too, and a line says so
  // while that address stays.
  const [droppedFor, setDroppedFor] = useState<string>()
  if (address.search !== search) {
    setAddress({
      search,
      savedPlan,
      generation: address.generation + (search === ranSearch ? 0 : 1),
    })
    setRanSearch(undefined)
    if (starter && starter.search !== search)
      setStarter({ ...starter, search: undefined })
    if (droppedFor !== search) setDroppedFor(undefined)
  } else if (address.savedPlan !== savedPlan) {
    const changed = address.savedPlan !== undefined && savedPlan !== undefined
    setAddress({
      search,
      savedPlan,
      generation: address.generation + (changed ? 1 : 0),
    })
  }
  const waitingForSaved = savedId !== null && savedList.isPending
  // A tag or group it named was deleted: it isn't run until its plan is fixed (grilling 64).
  const broken = opened?.broken != null
  // Only address links drop unknown ids. The cached tag list can be older than a saved plan.
  const plan =
    opened?.query ??
    (tags && groups && !waitingForSaved
      ? readPlan(
          searchParams,
          tags.map((tag) => tag.id),
          groups.map((group) => group.id),
        )
      : undefined)
  // An incomplete editor would silently remove the missing filters on Run.
  const missingNames =
    opened &&
    tags &&
    groups &&
    ([...opened.query.tag_ids, ...opened.query.split_tag_ids].some(
      (id) => !tags.some((tag) => tag.id === id),
    ) ||
      (opened.query.group_id !== null &&
        !groups.some((group) => group.id === opened.query.group_id)))
  const unknownTag =
    tags !== undefined &&
    savedId === null &&
    [
      ...searchParams.getAll('tag_ids'),
      ...searchParams.getAll('split_tag_ids'),
    ].some((id) => !tags.some((tag) => String(tag.id) === id))
  const knownSearch = plan && planSearch(plan)
  if (unknownTag && knownSearch !== undefined && droppedFor !== knownSearch)
    setDroppedFor(knownSearch)
  useEffect(() => {
    if (unknownTag && knownSearch !== undefined)
      setSearchParams(knownSearch, { replace: true })
  }, [unknownTag, knownSearch, setSearchParams])
  const result = useQuery({
    ...insightQueries.result(plan ?? defaultPlan),
    enabled: plan !== undefined && !broken,
  })
  const answered =
    plan !== undefined && result.data !== undefined && !result.isPlaceholderData
  // After a Run, a polite line names the new answer; focus stays on Run.
  const [ran, setRan] = useState(false)
  const [said, setSaid] = useState<string>()
  // Just saved: its row in Saved takes focus once listed.
  const [savedFocus, setSavedFocus] = useState<number>()
  const ranAnswer =
    ran && answered
      ? `${insightTitle(result.data.plan, tags ?? [], groups ?? [])}: ${metricFormat(result.data.plan.metric, session.currency)(result.data.total)}`
      : ''

  return (
    <>
      <PageHeader
        title="Insights"
        className="grid grid-cols-[1fr_auto] items-center gap-1"
        actions={<ReportButton />}
      >
        <div className={`${pageHeaderLineClass} max-md:px-1`}>
          One question at a time
        </div>
      </PageHeader>
      <p role="status" className="sr-only">
        {said ? '' : ranAnswer}
      </p>
      {/* The board's two columns, wrapping to one (Plan, Result, then the right column) below 964 px of page. */}
      <div className="flex flex-wrap items-start gap-6">
        {/* Starters fill the Plan; it is brought into view, as on a phone it sits far above them. */}
        <div
          ref={planArea}
          className="flex min-w-0 flex-[999_1_600px] flex-col gap-6"
        >
          {droppedFor !== undefined && (
            <p role="status" className="m-0 text-sm text-text-muted">
              A tag in this link no longer exists, so it was left out.
            </p>
          )}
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
          ) : tags && groups && plan && (started || !missingNames) ? (
            <PlanCard
              key={`${String(address.generation)}#${String(starter?.count ?? 0)}`}
              tags={tags}
              groups={groups}
              plan={started?.plan ?? plan}
              focusFirst={started !== undefined}
              onRun={(next) => {
                setGoneNotice(undefined)
                setDroppedFor(undefined)
                setSaid(undefined)
                setRan(true)
                const nextSearch = planSearch(next)
                if (nextSearch !== search) setRanSearch(nextSearch)
                setSearchParams(nextSearch)
              }}
            />
          ) : tagsFailed || missingNames ? (
            <section aria-label="Plan" className={insightCardClass}>
              <RetryAlert onRetry={() => void tagList.refetch()}>
                {missingNames
                  ? 'Reload your tags to edit this saved plan.'
                  : 'Couldn’t load your tags.'}
              </RetryAlert>
            </section>
          ) : (
            <section
              aria-label="Plan"
              aria-busy="true"
              className={`${insightCardClass} min-h-[300px]`}
            />
          )}
          {!broken && (!tagsFailed || opened) && (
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
          {plan && result.data && !broken && tags && !missingNames && (
            <SaveInsightForm
              key={planSearch(result.data.plan)}
              loading={result.isPlaceholderData}
              plan={result.data.plan}
              title={insightTitle(result.data.plan, tags, groups)}
              notice={goneNotice}
              onGone={setGoneNotice}
              // With no list in hand (it failed to load) the address keeps the plan: it can't open what it can't list.
              onSaved={({ id, name }) => {
                setGoneNotice(undefined)
                setSaid(`Saved “${name}”.`)
                setSavedFocus(id)
                if (savedList.data) setSearchParams({ saved: String(id) })
              }}
            />
          )}
          <SavedInsights
            openId={opened?.id}
            focusId={savedFocus}
            confirmation={said}
            onSaid={setSaid}
            // The result stays on screen; only the address stops naming what no longer exists.
            onDeleted={(gone) => {
              setSaid(`Deleted “${gone.name}”.`)
              if (gone.id === opened?.id && plan)
                setSearchParams(planSearch(plan), { replace: true })
            }}
          />
          <StarterQuestions
            tags={tags}
            groups={groups ?? []}
            failed={tagsFailed}
            answer={
              broken || result.isLoadingError
                ? 'unavailable'
                : answered
                  ? 'ready'
                  : 'waiting'
            }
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
