import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useOutletContext } from 'react-router'
import { ApiError, isNotFound } from '@/api/client'
import { Alert } from '@/components/ui/Alert'
import { tintedButtonClass } from '@/components/ui/buttonStyles'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { ImportRow } from '@/features/investments/ImportRow'
import {
  editable,
  holdingDetails,
  previousTotal,
  refreshedDraft,
  reviewSchema,
} from '@/features/investments/importRows'
import { balanceField } from '@/features/investments/investmentFields'
import { investmentQueries } from '@/features/investments/investmentQueries'
import type { Account, Draft } from '@/features/investments/investments'
import type { useHoldingChanges } from '@/features/investments/useHoldingChanges'
import { countOf } from '@/lib/countOf'
import { formatAmount } from '@/lib/money'

export function ImportReview({
  account,
  draft,
  changesMutation,
  onSaved,
}: {
  account: Account
  draft: Draft
  changesMutation: ReturnType<typeof useHoldingChanges>
  onSaved: () => void
}) {
  const today = useOutletContext<string>()
  const { id } = account
  const { currency } = draft
  const [seen, setSeen] = useState(draft)
  const form = useForm({
    resolver: zodResolver(reviewSchema(currency, today)),
    defaultValues: {
      changes: draft.rows.map((row) => editable(row, currency)),
    },
  })
  const edits = useWatch({ control: form.control, name: 'changes' })
  const balance = balanceField(currency)
  const values = edits.map((edit) => balance.safeParse(edit.value).data)
  const selected = edits.flatMap((edit, i) => (edit.selected ? [i] : []))
  const targets = selected.flatMap((i) => seen.rows[i]?.id ?? [])
  const duplicate = new Set(targets).size < targets.length
  const canSave = Boolean(selected.length) && !duplicate
  const before = previousTotal(seen)
  const after = selected.reduce(
    (sum, i) => sum + (values[i] ?? NaN) - (seen.rows[i]?.previous_value ?? 0),
    before,
  )
  const { save, stale, newCurrency } = changesMutation
  const query = useQuery({ ...investmentQueries.account(id), enabled: false })
  const reload = async () => {
    const latest = await query.refetch()
    if (latest.isSuccess) {
      const next = refreshedDraft(seen, latest.data)
      next.rows.forEach((row, i) => {
        const edit = edits[i]
        if (row === seen.rows[i] || !edit) return
        form.setValue(`changes.${String(i)}` as `changes.${number}`, {
          ...edit,
          ...holdingDetails(row),
        })
      })
      setSeen(next)
      save.reset()
    }
  }
  const review = useRef<HTMLFormElement>(null)
  const { submitCount } = form.formState
  // Invalid fields can be in collapsed rows. Focus after their editors mount.
  useEffect(() => {
    review.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [submitCount])
  // The server numbers only the submitted rows, while the form includes unchecked rows too.
  const onError = (error: Error) => {
    if (
      !(error instanceof ApiError) ||
      error.problem?.type === 'holding-changed'
    )
      return
    for (const [key, messages] of Object.entries(error.problem?.errors ?? {})) {
      const [, position, field] = key.split('.')
      const index = selected[Number(position)]
      if (
        index === undefined ||
        !field ||
        !Object.hasOwn(edits[index] ?? {}, field)
      )
        continue
      const path =
        `changes.${String(index)}.${field}` as `changes.${number}.${keyof (typeof edits)[number]}`
      form.setError(path, { message: messages[0] })
    }
  }
  const submit = useOneAtATime(() =>
    form.handleSubmit(({ changes }) =>
      save.mutateAsync(
        {
          seen_currency: currency,
          changes: changes.flatMap((fields, i) => {
            if (!fields) return []
            const row = seen.rows[i]
            return [{ ...fields, id: row?.id, seen_version: row?.seen_version }]
          }),
        },
        { onSuccess: onSaved, onError },
      ),
    )(),
  )
  return (
    <FormProvider {...form}>
      <form
        ref={review}
        onKeyDownCapture={(event) => {
          if (event.key === 'Enter' && event.target instanceof HTMLInputElement)
            event.preventDefault()
        }}
        className="flex min-h-0 flex-col"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!stale && canSave) submit()
        }}
      >
        <div className="overflow-y-auto overscroll-contain px-5 pt-2 pb-4 md:px-7">
          <p className="text-sm wrap-anywhere text-text-muted">
            {account.name} · Only checked holdings will be saved.
          </p>
          {seen.warnings.map((warning, i) => (
            <p key={i} className="mt-2 text-sm wrap-anywhere text-over">
              {warning}
            </p>
          ))}
          <fieldset disabled={save.isPending} className="min-w-0">
            <ul className="mt-2 divide-y divide-divider">
              {seen.rows.map((row, i) => {
                const edit = edits[i]
                return (
                  edit && (
                    <ImportRow
                      key={i}
                      row={row}
                      edit={edit}
                      index={i}
                      currency={currency}
                      today={today}
                      value={values[i]}
                    />
                  )
                )
              })}
            </ul>
          </fieldset>
          {seen.untouched.length > 0 && (
            <div className="mt-4 grid gap-2 text-sm">
              <h3 className="font-semibold">Staying as they are</h3>
              {seen.untouched.map((holding) => (
                <p
                  key={holding.id}
                  className="flex justify-between gap-2 wrap-anywhere text-text-muted tabular-nums"
                >
                  {holding.name}
                  <span>{formatAmount(holding.value, currency)}</span>
                </p>
              ))}
            </div>
          )}
        </div>
        <div className="grid gap-3 border-t border-divider px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] md:px-7 md:pb-6">
          <div className="grid grid-cols-2 gap-2 text-sm wrap-anywhere tabular-nums">
            <p className="grid">
              <span className="text-text-muted">Before</span>
              <strong>{formatAmount(before, currency)}</strong>
            </p>
            <p className="grid text-right">
              <span className="text-text-muted">After</span>
              <strong>
                {duplicate || Number.isNaN(after)
                  ? 'Check values'
                  : formatAmount(after, currency)}
              </strong>
            </p>
          </div>
          {newCurrency ? (
            <Alert>
              The account currency changed to {newCurrency}. Nothing was saved.
              Close and import again to review amounts in {newCurrency}.
            </Alert>
          ) : stale ? (
            <div role="alert" className="grid gap-2 text-sm text-over">
              {query.isRefetchError
                ? 'Couldn’t reload. Try again.'
                : 'A holding changed elsewhere. Reload to keep your proposed values and use the latest details for changed holdings.'}
              <button
                type="button"
                className={tintedButtonClass}
                disabled={query.isFetching}
                onClick={() => {
                  void reload()
                }}
              >
                Reload values
              </button>
            </div>
          ) : (
            <>
              {duplicate && (
                <Alert>Choose only one row for each existing holding.</Alert>
              )}
              {save.error && <Alert>{saveError(save.error)}</Alert>}
              <SubmitButton
                pending={save.isPending}
                pendingLabel="Saving…"
                disabled={!canSave}
              >
                Save {countOf(selected.length, 'holding')}
              </SubmitButton>
            </>
          )}
        </div>
      </form>
    </FormProvider>
  )
}

function saveError(error: Error) {
  if (isNotFound(error))
    return 'A holding or account was removed. Close and start again.'
  const errors = error instanceof ApiError ? error.problem?.errors : undefined
  if (!errors) return 'Couldn’t save. Check your connection and try again.'
  if (Object.keys(errors).some((key) => key.endsWith('.base')))
    return 'You can have up to 200 holdings in an account.'
  return 'Check the selected holdings and try again.'
}
