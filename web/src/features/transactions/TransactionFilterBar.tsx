import { useId } from 'react'
import { CloseIcon } from '@/components/ui/CloseIcon'
import { segmentButtonClass } from '@/components/ui/buttonStyles'
import type { components } from '@/api/schema'
import { TagFilterPicker } from '@/features/tags/TagFilterPicker'
import {
  formatPeriod,
  kindFilters,
  unnamedTag,
  type Period,
  type TransactionFilters,
} from '@/features/transactions/transactionFilters'
import type { FiltersChange } from '@/features/transactions/useFilterAddress'

type Kind = components['schemas']['Kind']
type Tag = components['schemas']['Tag']

const types: { label: string; kind?: Kind }[] = [
  { label: 'All' },
  ...Object.entries(kindFilters).map(([kind, { label }]) => ({
    label,
    kind: kind as Kind,
  })),
]

const typeButtonClass = `${segmentButtonClass} px-3.5 max-md:min-h-10 lg:px-4`

// The board's search, type, period and tag controls; the search box keeps what is typed, the address what is applied.
export function TransactionFilterBar({
  filters,
  period,
  months,
  tags,
  untaggedCount,
  searchKey,
  search,
  onChange,
}: {
  filters: TransactionFilters
  period: Period | undefined
  months: string[]
  tags: Tag[] | undefined
  // Over the whole ledger; unknown until the list answers.
  untaggedCount: number | undefined
  searchKey: string
  // Typed letters wait a moment before they reach the address; Enter and leaving the box send them at once.
  search: { type: (q: string) => void; flush: () => void }
  onChange: (change: FiltersChange) => void
}) {
  const untaggedHintId = useId()
  const untagged = filters.tags === 'untagged'
  const chosen = Array.isArray(filters.tags) ? filters.tags : []
  const changeTags = (update: (ids: number[]) => number[]) => {
    onChange((latest) => {
      const tagIds = update(Array.isArray(latest.tags) ? latest.tags : [])
      return { tags: tagIds.length > 0 ? tagIds : undefined }
    })
  }
  // The chosen month stays offered even if the list of months hasn't loaded or lacks it.
  const periods = [
    ...new Set([...months, ...(period && period !== 'all' ? [period] : [])]),
  ]
    .sort()
    .reverse()

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative w-full min-w-0 lg:w-auto lg:flex-[1_1_260px]">
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          className="pointer-events-none absolute top-3.5 left-3.5 text-text-muted"
        >
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3 3" />
        </svg>
        <input
          key={searchKey}
          type="search"
          aria-label="Search descriptions"
          placeholder="Search descriptions"
          defaultValue={filters.q}
          onChange={(event) => {
            search.type(event.target.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') search.flush()
          }}
          onBlur={search.flush}
          className="box-border min-h-11 w-full rounded-xl border border-transparent bg-surface pr-3.5 pl-10 text-text field max-md:text-base"
        />
      </div>
      <div
        role="group"
        aria-label="Type"
        className="inline-flex rounded-xl bg-surface p-0.75 max-md:grid max-md:w-full max-md:grid-cols-3"
      >
        {types.map(({ label, kind }) => (
          <button
            key={label}
            type="button"
            aria-pressed={filters.kind === kind}
            onClick={() => {
              onChange(() => ({ kind }))
            }}
            className={typeButtonClass}
          >
            {label}
          </button>
        ))}
      </div>
      <span className="relative inline-flex">
        <select
          aria-label="Time period"
          value={period ?? ''}
          disabled={period === undefined}
          onChange={(event) => {
            const chosen = event.target.value
            onChange(() => ({ period: chosen || undefined }))
          }}
          className="min-h-11 cursor-pointer rounded-xl border border-transparent bg-surface px-3 text-text field disabled:cursor-wait max-md:appearance-none max-md:rounded-full max-md:pr-8 max-md:pl-3.5 max-md:text-[15px]"
        >
          {months.length === 0 && (filters.period || !period) && (
            <option value="">This month</option>
          )}
          {periods.map((month) => (
            <option key={month} value={month}>
              {formatPeriod(month)}
            </option>
          ))}
          <option value="all">All time</option>
        </select>
        <svg
          aria-hidden="true"
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none absolute top-4 right-3.5 md:hidden"
        >
          <path d="M3 4.5 6 7.5l3-3" />
        </svg>
      </span>
      {/* Tags and Untagged exclude each other: each is off while the other is on. */}
      <div
        role="group"
        aria-label="Tag filter"
        className="relative flex w-full flex-wrap items-center gap-2"
      >
        <span className="mr-1 text-[13px] font-semibold text-text-muted max-md:hidden">
          Tags
        </span>
        {chosen
          .filter((id) => !tags?.some((tag) => tag.id === id))
          .map((id) => (
            <button
              key={id}
              type="button"
              aria-label={`Remove filter ${unnamedTag(id)}`}
              onClick={() => {
                changeTags((ids) => ids.filter((kept) => kept !== id))
              }}
              className="inline-flex min-h-11 press cursor-pointer items-center gap-2 rounded-full border-0 bg-accent-tint pr-2 pl-3.5 text-sm font-semibold text-text"
            >
              {unnamedTag(id)}
              <CloseIcon className="text-text-muted" />
            </button>
          ))}
        <TagFilterPicker
          tags={tags ?? []}
          value={chosen}
          onChange={changeTags}
          disabled={untagged || !tags}
          describedBy={untagged ? untaggedHintId : undefined}
        />
        <button
          type="button"
          aria-pressed={untagged}
          disabled={Array.isArray(filters.tags)}
          onClick={() => {
            onChange((latest) => ({
              tags: latest.tags === 'untagged' ? undefined : 'untagged',
            }))
          }}
          className="inline-flex min-h-11 press cursor-pointer items-center rounded-full border-0 bg-surface px-3.5 text-sm text-text-muted disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:bg-accent-tint aria-pressed:font-semibold aria-pressed:text-text"
        >
          Untagged
          {/* The count is the whole ledger's, so a month's list says so (DECISIONS X-28). */}
          {untaggedCount !== undefined &&
            ` · ${String(untaggedCount)}${period === 'all' ? '' : ' all time'}`}
        </button>
        {untagged && (
          <span
            id={untaggedHintId}
            className="basis-full text-[13px] text-text-muted"
          >
            Turn off Untagged to filter by tag.
          </span>
        )}
      </div>
    </div>
  )
}
