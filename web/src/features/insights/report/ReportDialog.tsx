import {
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { type RefObject, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Alert } from '@/components/ui/Alert'
import {
  ghostButtonClass,
  tintedButtonClass,
} from '@/components/ui/buttonStyles'
import {
  dialogClass,
  dialogTitleClass,
  dialogActionClass,
} from '@/components/ui/dialogStyles'
import { fieldClass, labelClass } from '@/components/ui/fieldStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { useModal } from '@/components/ui/useModal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { useSheetDrag } from '@/components/ui/useSheetDrag'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { deletedWords } from '@/features/insights/BrokenPlanAlert'
import type { InsightPlan } from '@/features/insights/insightAddress'
import { insightQueries } from '@/features/insights/insightQueries'
import { fitInterval, insightRanges } from '@/features/insights/insightWords'
import {
  reportPlans,
  reportResults,
  stillCurrent,
  type Results,
  type Saved,
} from '@/features/insights/report/reportResults'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'
import { todayIn } from '@/lib/dates'
import { saveFile } from '@/lib/saveFile'

export function ReportButton() {
  const ref = useRef<HTMLDialogElement>(null)
  const modal = useModal(ref, 'report')
  const [opened, setOpened] = useState(false)
  return (
    <>
      <button
        type="button"
        className={`${tintedButtonClass} md:col-start-2 md:row-span-2 md:row-start-1`}
        onClick={() => {
          modal.open(() => {
            setOpened(true)
          })
        }}
      >
        Download report
      </button>
      {opened && (
        <ReportDialog
          key={modal.key}
          ref={ref}
          onClose={() => {
            setOpened(false)
          }}
        />
      )}
    </>
  )
}

const shortInterval = ({ query }: Saved) =>
  fitInterval('all_time', query.interval) !== query.interval
const choiceClass =
  'size-4 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

function ReportDialog({
  ref,
  onClose,
}: {
  ref: RefObject<HTMLDialogElement | null>
  onClose: () => void
}) {
  const client = useQueryClient()
  const { data: session } = useSuspenseQuery({
    ...sessionQueries.current(),
    refetchOnMount: false,
  })
  const saved = useQuery({
    ...savedInsightQueries.list(),
    refetchOnMount: false,
  })
  const tags = useQuery({ ...insightQueries.tags(), refetchOnMount: false })
  const close = () => ref.current?.close()
  const { grabberRef, dragHandleProps, backdropProps } = useSheetDrag(
    ref,
    close,
  )
  const [ids, setIds] = useState<number[]>([])
  const [range, setRange] = useState<InsightPlan['range']>()
  const [light, setLight] = useState(false)
  const [progress, setProgress] = useState<string>()
  const [failure, setFailure] = useState<{
    today: string
    names: string[]
    results: Results
  }>()
  const [pdfFailed, setPdfFailed] = useState(false)
  const rows = saved.data?.data ?? []
  const available = rows.filter(
    (row) => !row.broken && !(range === 'all_time' && shortInterval(row)),
  )
  const selected = available.filter((row) => ids.includes(row.id))
  const all = selected.length > 0 && selected.length === available.length
  const busy = progress !== undefined
  const problem = saved.isLoadingError
    ? saved
    : tags.isLoadingError
      ? tags
      : undefined
  const download = useOneAtATime(async (leaveOut = false) => {
    const dialog = ref.current
    if (!dialog?.open || !tags.data || !selected.length) return
    const active = () => dialog.open && dialog.isConnected
    setPdfFailed(false)
    setFailure(undefined)
    try {
      const today = todayIn(session.time_zone)
      const plans = reportPlans(selected, range).filter(
        ({ key }) => !leaveOut || failure?.results.has(key),
      )
      if (!plans.length) return
      const previous =
        failure?.today === today && stillCurrent(client, failure.results)
          ? failure.results
          : undefined
      const results = await reportResults(
        client,
        plans,
        previous,
        active,
        (done) => {
          setProgress(
            `Loading insights · ${String(done)} of ${String(plans.length)}`,
          )
        },
      )
      if (!active()) return
      const missing = plans.filter(({ key }) => !results.has(key))
      if (missing.length) {
        setFailure({ today, names: missing.map((row) => row.name), results })
        return
      }
      setProgress('Preparing PDF…')
      const { renderReport } =
        await import('@/features/insights/report/renderReport')
      if (!active()) return
      if (
        today !== todayIn(session.time_zone) ||
        !stillCurrent(client, results)
      ) {
        setPdfFailed(true)
        return
      }
      const entries = plans.flatMap(({ key, name }) => {
        const insight = results.get(key)?.data
        return insight ? [{ name, insight }] : []
      })
      const pdf = renderReport({
        entries,
        today,
        timeZone: session.time_zone,
        currency: session.currency,
        accent: session.accent,
        light,
        tags: tags.data.data,
        groups: tags.data.groups,
      })
      saveFile(
        `my-finance-report-${today}.pdf`,
        new Blob([pdf], { type: 'application/pdf' }),
      )
      dialog.close()
    } catch {
      setPdfFailed(true)
    } finally {
      setProgress(undefined)
    }
  })
  return (
    <dialog
      ref={ref}
      aria-labelledby="report-title"
      onClose={onClose}
      {...backdropProps}
      className={`${dialogClass} w-[min(520px,calc(100%-2rem))] overflow-hidden p-0 max-md:fixed max-md:inset-x-0 max-md:top-auto max-md:bottom-0 max-md:m-0 max-md:w-full max-md:rounded-b-none max-md:border-x-0 max-md:border-b-0`}
    >
      <div className="flex max-h-[85dvh] flex-col gap-4 px-5 pt-2 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:p-7">
        <div
          {...dragHandleProps}
          className="flex flex-col gap-4 max-md:touch-none max-md:items-center"
        >
          <span
            ref={grabberRef}
            aria-hidden="true"
            className="h-[5px] w-9 rounded-full bg-text-muted/50 md:hidden"
          />
          <h2 className={dialogTitleClass} id="report-title">
            Download report
          </h2>
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto overscroll-contain px-1">
          {problem ? (
            <RetryAlert onRetry={() => void problem.refetch()}>
              Couldn’t load the report options.
            </RetryAlert>
          ) : !saved.data || !tags.data ? (
            <span role="status">Loading…</span>
          ) : !rows.length ? (
            <span className="text-text-muted">
              Save an insight first, then come back to download a PDF.
            </span>
          ) : (
            <fieldset
              disabled={busy}
              onChange={() => {
                setFailure(undefined)
                setPdfFailed(false)
              }}
              className="flex min-w-0 flex-col gap-4 border-0 p-0"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className={labelClass}>{selected.length} selected</span>
                  <button
                    type="button"
                    disabled={!available.length}
                    className="min-h-11 cursor-pointer rounded-lg px-2 text-sm font-semibold text-accent focus-visible:-outline-offset-2 disabled:opacity-50"
                    onClick={() => {
                      setFailure(undefined)
                      setIds(all ? [] : available.map((row) => row.id))
                    }}
                  >
                    {all ? 'Clear all' : 'Select all'}
                  </button>
                </div>
                <div className="max-h-[28dvh] overflow-y-auto rounded-2xl bg-surface-2 px-4">
                  {rows.map((row) => {
                    const reason = row.broken
                      ? `Needs fixing because ${deletedWords(row.broken)}.`
                      : range === 'all_time' && shortInterval(row)
                        ? 'All time isn’t available per day or week.'
                        : undefined
                    const description = `reason-${String(row.id)}`
                    return (
                      <div
                        key={row.id}
                        className="flex items-center gap-3 border-divider not-first:border-t"
                      >
                        <div className="flex-1 py-1 wrap-anywhere">
                          <label className="flex min-h-10 cursor-pointer items-center gap-3">
                            <input
                              type="checkbox"
                              className={choiceClass}
                              disabled={!!reason}
                              aria-describedby={
                                reason ? description : undefined
                              }
                              checked={!reason && ids.includes(row.id)}
                              onChange={(event) => {
                                setIds(
                                  event.target.checked
                                    ? [...ids, row.id]
                                    : ids.filter((id) => id !== row.id),
                                )
                              }}
                            />
                            {row.name}
                          </label>
                          {reason && (
                            <div
                              id={description}
                              className="pb-2 pl-7 text-[13px] text-over"
                            >
                              {reason}
                            </div>
                          )}
                        </div>
                        {row.broken ? (
                          <Link
                            className="py-3 text-sm text-accent"
                            aria-label={`Fix ${row.name}`}
                            to={`/insights?saved=${String(row.id)}`}
                            onClick={close}
                          >
                            Fix
                          </Link>
                        ) : (
                          row.pinned && (
                            <span className="text-xs font-semibold text-accent">
                              Pinned
                            </span>
                          )
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
              <label className="flex flex-col gap-1">
                <span className={labelClass}>Range</span>
                <select
                  className={`${fieldClass} text-base`}
                  value={range ?? ''}
                  onChange={(event) => {
                    setRange(
                      insightRanges.find(
                        (item) => item.range === event.target.value,
                      )?.range,
                    )
                  }}
                >
                  <option value="">Each saved range</option>
                  {insightRanges.map((item) => (
                    <option
                      key={item.range}
                      value={item.range}
                      disabled={
                        item.range === 'all_time' &&
                        selected.some(shortInterval)
                      }
                    >
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset className="flex flex-wrap gap-x-6">
                <legend className={labelClass}>Look</legend>
                {['As in the app', 'Light, for printing'].map((label, i) => (
                  <label
                    key={label}
                    className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="radio"
                      name="look"
                      className={choiceClass}
                      checked={light === Boolean(i)}
                      onChange={() => {
                        setLight(Boolean(i))
                      }}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
            </fieldset>
          )}
        </div>
        {busy && (
          <div role="status" className="text-sm text-text-muted">
            {progress}
          </div>
        )}
        {failure && (
          <div className="overflow-auto wrap-anywhere">
            <Alert>Couldn’t load {failure.names.join(', ')}.</Alert>
          </div>
        )}
        {pdfFailed && <Alert>Couldn’t prepare your PDF. Try again.</Alert>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-divider pt-4">
          <button type="button" className={ghostButtonClass} onClick={close}>
            Cancel
          </button>
          {failure && failure.results.size > 0 && (
            <button
              type="button"
              className={ghostButtonClass}
              onClick={() => {
                download(true)
              }}
            >
              Leave out
            </button>
          )}
          {rows.length > 0 && (
            <button
              type="button"
              className={`${dialogActionClass} disabled:cursor-not-allowed disabled:opacity-50`}
              disabled={!selected.length || !tags.data}
              aria-disabled={busy}
              onClick={() => {
                download()
              }}
            >
              {failure ? 'Retry' : 'Download PDF'}
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}
