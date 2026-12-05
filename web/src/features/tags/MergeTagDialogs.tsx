import { useQuery } from '@tanstack/react-query'
import { useId, useState, type RefObject } from 'react'
import { isNotFound } from '@/api/client'
import type { components } from '@/api/schema'
import { Alert } from '@/components/ui/Alert'
import { autofocus } from '@/components/ui/autofocus'
import { ghostButtonClass } from '@/components/ui/buttonStyles'
import {
  dialogActionClass,
  dialogClass,
  dialogTitleClass,
  dialogWidthClass,
} from '@/components/ui/dialogStyles'
import { fieldClass, labelClass } from '@/components/ui/fieldStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { CountRows } from '@/features/tags/CountRows'
import { type BudgetClash, mergeOutcome } from '@/features/tags/tagDependents'
import { tagQueries } from '@/features/tags/tagQueries'
import type { TagPeriod } from '@/features/tags/tagPeriods'
import { useMergeTag } from '@/features/tags/useMergeTag'
import { formatDateRange } from '@/lib/dates'
import { formatAmount } from '@/lib/money'
import { aToZ } from '@/lib/tagOrder'

type Tag = components['schemas']['Tag']
type TagDetail = components['schemas']['TagDetail']
type Currency = components['schemas']['Currency']

// Merge into…: picks the tag to keep among my other tags, A–Z; Continue opens the confirmation.
export function MergePickerDialog({
  ref,
  tag,
  tags,
  gone,
  onPicked,
}: {
  ref: RefObject<HTMLDialogElement | null>
  tag: Tag
  tags: Tag[]
  // Picked before but deleted elsewhere, so left out even before the list reloads.
  gone: Tag | undefined
  onPicked: (target: Tag) => void
}) {
  const others = aToZ(
    tags.filter((other) => other.id !== tag.id && other.id !== gone?.id),
  )
  const [targetId, setTargetId] = useState(others[0]?.id)
  const titleId = useId()
  const selectId = useId()

  const close = () => {
    ref.current?.close()
  }
  const target = others.find((other) => other.id === targetId)

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`${dialogClass} ${dialogWidthClass} p-0`}
    >
      <form
        aria-labelledby={titleId}
        onSubmit={(event) => {
          event.preventDefault()
          if (target) onPicked(target)
        }}
        className="flex flex-col gap-4 p-7"
      >
        <h2 id={titleId} className={`${dialogTitleClass} mb-1`}>
          Merge “{tag.name}” into…
        </h2>
        {gone && (
          <Alert>“{gone.name}” was deleted elsewhere. Pick another tag.</Alert>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={selectId} className={labelClass}>
            Tag to keep
          </label>
          <select
            id={selectId}
            value={targetId === undefined ? '' : String(targetId)}
            onChange={(event) => {
              setTargetId(Number(event.target.value))
            }}
            className={fieldClass}
          >
            {others.map((other) => (
              <option key={other.id} value={String(other.id)}>
                {other.name}
              </option>
            ))}
          </select>
        </div>
        <p className="m-0 text-sm text-text-muted">
          {tag.name}’s transactions get the tag you keep. {tag.name} is then
          removed.
        </p>
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button type="button" onClick={close} className={ghostButtonClass}>
            Cancel
          </button>
          <button type="submit" className={dialogActionClass}>
            Continue
          </button>
        </div>
      </form>
    </dialog>
  )
}

// Shows what moves before anything changes, and which budgets clash; merging forgets the tag, so the details close with it.
export function MergeConfirmDialog({
  ref,
  tag,
  detail,
  target,
  currency,
  period,
  onTargetGone,
}: {
  ref: RefObject<HTMLDialogElement | null>
  tag: Tag
  detail: TagDetail
  target: Tag | undefined
  currency: Currency
  period: TagPeriod
  onTargetGone: () => void
}) {
  const mergeTag = useMergeTag(tag.id, period)
  // The target's budgets, only when there are budgets to compare them with.
  const hasBudgets = detail.budgets.length > 0
  // No target yet (the dialog is closed): -1 names no tag, and the query stays off.
  const targetDetail = useQuery({
    ...tagQueries.detail(target?.id ?? -1),
    enabled: target !== undefined && hasBudgets,
  })
  // Deleted elsewhere: TagActions sends the merge back to the picker, so no retry is offered.
  const targetGone = isNotFound(targetDetail.error)
  const targetBudgets = hasBudgets ? targetDetail.data?.budgets : []
  const { lines, clashes } = mergeOutcome(
    detail,
    target?.name ?? '',
    targetBudgets,
  )
  const titleId = useId()
  const descriptionId = useId()

  const close = () => {
    ref.current?.close()
  }
  const merging = mergeTag.isPending
  const confirm = () => {
    if (!target || merging) return
    // A 404 means a tag is gone: retrying can't help, so the picker opens again.
    mergeTag.mutate(target.id, {
      onError: (error) => {
        if (isNotFound(error)) onTargetGone()
      },
    })
  }

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className={`${dialogClass} ${dialogWidthClass} p-7`}
    >
      <div className="flex flex-col gap-4" aria-busy={merging}>
        <h2 id={titleId} className={`${dialogTitleClass} mb-1`}>
          Merge “{tag.name}” into “{target?.name}”?
        </h2>
        <p id={descriptionId} className="m-0 text-text-muted">
          Everything tagged {tag.name} becomes {target?.name}, and the tag{' '}
          {tag.name} is removed. This can’t be undone.
        </p>
        <CountRows lines={lines} />
        {targetBudgets === undefined &&
          (targetDetail.isLoadingError ? (
            !targetGone && (
              <RetryAlert onRetry={() => void targetDetail.refetch()}>
                Couldn’t check {target?.name}’s budgets.
              </RetryAlert>
            )
          ) : (
            <p className="m-0 text-sm text-text-muted">Checking budgets…</p>
          ))}
        {clashes.map((clash) => (
          <BudgetClashNotice
            key={clash.removed.id}
            clash={clash}
            tagName={tag.name}
            targetName={target?.name ?? ''}
            currency={currency}
          />
        ))}
        {mergeTag.isError && !isNotFound(mergeTag.error) && (
          <RetryAlert onRetry={confirm}>Couldn’t merge the tags.</RetryAlert>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            ref={autofocus}
            type="button"
            onClick={close}
            className={ghostButtonClass}
          >
            Cancel
          </button>
          <button
            type="button"
            aria-disabled={merging}
            onClick={confirm}
            className={`${dialogActionClass} aria-disabled:cursor-progress`}
          >
            {merging ? 'Merging…' : 'Merge tags'}
          </button>
        </div>
      </div>
    </dialog>
  )
}

// The StatesMerge board's notice: a budget both tags have for the same dates, and which one stays.
function BudgetClashNotice({
  clash: { kept, removed },
  tagName,
  targetName,
  currency,
}: {
  clash: BudgetClash
  tagName: string
  targetName: string
  currency: Currency
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl border border-over/35 bg-over/8 px-4 py-3.5">
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 14 14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="mt-[3px] flex-none text-over"
      >
        <path d="M7 1.75 13 12.25H1L7 1.75Z" />
        <path d="M7 5.75v3M7 10.4v.1" />
      </svg>
      <p className="m-0 flex min-w-0 flex-col gap-0.5">
        <span className="font-semibold">
          Both tags have a budget for{' '}
          {formatDateRange(kept.starts_on, kept.ends_on)}
        </span>
        <span className="text-[13px] text-text-muted">
          {targetName} keeps its {formatAmount(kept.amount, currency)} budget.{' '}
          {tagName}’s {formatAmount(removed.amount, currency)} budget is
          removed.
        </span>
      </p>
    </div>
  )
}
