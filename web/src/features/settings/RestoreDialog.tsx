import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type RefObject, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { api, ApiError, call, gzipBody, status } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { Alert } from '@/components/ui/Alert'
import {
  ghostButtonClass,
  tintedButtonClass,
} from '@/components/ui/buttonStyles'
import {
  dialogActionClass,
  dialogClass,
  dialogTitleClass,
  dialogWidthClass,
} from '@/components/ui/dialogStyles'
import { labelClass } from '@/components/ui/fieldStyles'
import { RateLimitNotice } from '@/components/ui/RateLimitNotice'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { useModal } from '@/components/ui/useModal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import {
  collectionKeys,
  collections,
  type Preview,
  readBackup,
  tooLarge,
  unreadable,
} from '@/features/settings/readBackup'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { useSameAccount } from '@/features/auth/useSameAccount'
import { countOf } from '@/lib/countOf'
import { formatDayMonthYear, formatTime } from '@/lib/dates'

const title = 'Restore from a backup'
const notEmpty =
  'This account already has data. Restore only works in an empty account so nothing is overwritten. Even tags and groups count.'
export const backupRestoredState = { backupRestored: true }

// A locked currency proves there are transactions. First run can still have other ledger rows.
async function emptyLedger() {
  const backup = await call(api.GET('/api/backup'))
  return collectionKeys.every((key) => backup[key].length === 0)
}

export function RestoreButton({ locked }: { locked: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const modal = useModal(ref, 'restore')
  const [opened, setOpened] = useState(false)
  const check = useMutation({ mutationFn: emptyLedger })
  return (
    <>
      <button
        type="button"
        className={tintedButtonClass}
        aria-haspopup="dialog"
        onClick={() => {
          if (!locked) check.mutate()
          modal.open(() => {
            setOpened(true)
          })
        }}
      >
        {title}
      </button>
      {opened && (
        <RestoreDialog
          key={modal.key}
          ref={ref}
          onClose={() => {
            setOpened(false)
            check.reset()
          }}
          empty={locked ? false : check.data}
          retry={
            check.isError
              ? () => {
                  check.mutate()
                }
              : undefined
          }
        />
      )}
    </>
  )
}

function RestoreDialog({
  ref,
  onClose,
  empty,
  retry,
}: {
  ref: RefObject<HTMLDialogElement | null>
  onClose: () => void
  empty: boolean | undefined
  retry?: () => void
}) {
  const titleId = useId()
  const fileId = useId()
  const navigate = useNavigate()
  const refresh = useRefresh('restore')
  const client = useQueryClient()
  const startedBy = useSameAccount()
  const restore = useMutation({
    gcTime: 0,
    onMutate: () => ({ sameAccount: startedBy() }),
    mutationFn: ({ gzip }: Preview) =>
      call(api.POST('/api/restore', gzipBody(gzip))),
    onSuccess: async ({ counts }, { account }, { sameAccount }) => {
      if (!sameAccount()) return
      // The confirmed file supplies the settings even when reloading the session fails.
      client.setQueryData(
        sessionQueries.current().queryKey,
        (session) =>
          session && {
            ...session,
            currency: account.currency,
            time_zone: account.time_zone,
            accent: account.accent ?? session.accent,
            currency_locked: counts.transactions > 0,
          },
      )
      await refresh()
      // The reload may have found another account.
      if (!sameAccount()) return
      ref.current?.close()
      await navigate('/', { state: backupRestoredState })
    },
  })
  const send = useOneAtATime(restore.mutateAsync)
  const [{ preview, reading, failure }, setSelection] = useState<{
    preview?: Preview
    reading?: boolean
    failure?: string
  }>({})
  const choose = async (input: HTMLInputElement) => {
    restore.reset()
    const file = input.files?.[0]
    setSelection({ reading: !!file })
    if (!file) return
    const result = await readBackup(file)
    // A second selection may have finished first.
    if (input.files?.[0] === file) setSelection(result)
  }
  const busy = restore.isPending
  const blocked =
    empty === false ||
    (restore.error instanceof ApiError &&
      restore.error.problem?.type === 'ledger-not-empty')
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault()
      }}
      className={`${dialogClass} ${dialogWidthClass} p-0`}
    >
      <div className="flex flex-col gap-4 p-5 text-left text-sm md:p-7">
        <h2 className={dialogTitleClass} id={titleId}>
          {title}
        </h2>
        {blocked ? (
          <Alert>{notEmpty}</Alert>
        ) : retry ? (
          <RetryAlert onRetry={retry}>
            Couldn’t check whether this account is empty.
          </RetryAlert>
        ) : !empty ? (
          <span role="status">Checking your account…</span>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <label htmlFor={fileId} className={labelClass}>
                Backup file
              </label>
              <input
                id={fileId}
                type="file"
                accept=".json,.json.gz"
                aria-describedby={fileId + '-hint'}
                onChange={(event) => void choose(event.currentTarget)}
                disabled={busy}
                className="min-h-11 w-full min-w-0 cursor-pointer truncate rounded-xl bg-surface-2 pr-2 text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:border-0 file:bg-accent-tint file:px-4 file:font-semibold file:text-accent"
              />
              <span
                id={fileId + '-hint'}
                className="text-[13px] text-text-muted"
              >
                Choose a .json or .json.gz file. It stays on this device until
                you press Restore.
              </span>
            </div>
            {reading && <span role="status">Reading backup…</span>}
            {failure && <Alert>{failure}</Alert>}
            {preview && <BackupSummary preview={preview} />}
            {restore.error && <Refusal error={restore.error} />}
          </>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            className={ghostButtonClass}
            disabled={busy}
            onClick={() => ref.current?.close()}
          >
            {blocked ? 'Close' : 'Cancel'}
          </button>
          {preview && !blocked && (
            <button
              type="button"
              className={dialogActionClass}
              aria-busy={busy}
              aria-disabled={busy}
              onClick={() => {
                send(preview)
              }}
            >
              {busy ? 'Restoring…' : restore.isError ? 'Try again' : 'Restore'}
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}

function BackupSummary({ preview }: { preview: Preview }) {
  const { version, exported_at, account } = preview
  return (
    <div role="status" className="flex flex-col gap-3">
      <strong>
        Version {version} · {formatDayMonthYear(exported_at)},{' '}
        {formatTime(exported_at)} local
      </strong>
      <ul className="m-0 grid list-none grid-cols-2 gap-2 rounded-2xl bg-surface-2 p-4">
        {collectionKeys.map((key) => (
          <li key={key}>{countOf(preview[key], collections[key])}</li>
        ))}
      </ul>
      <p className="m-0 wrap-anywhere">
        Your currency and time zone will be {account.currency} and{' '}
        {account.time_zone}. Your sign-in stays the same.
      </p>
      {version === 1 && (
        <div className="rounded-xl bg-over/12 px-4 py-3 text-over">
          <strong>What this older backup can’t restore</strong>
          <ul className="mt-1 mb-0 flex flex-col gap-1 pl-4">
            <li>Billing days are estimated from the next charge dates.</li>
            <li>
              Original timestamps and the exact order of pins and recent tags
              are lost.
            </li>
          </ul>
        </div>
      )}
    </div>
  )
}

function Refusal({ error }: { error: Error }) {
  if (error instanceof ApiError) {
    switch (error.status) {
      case status.badRequest:
        return <Alert>{unreadable}</Alert>
      case status.tooLarge:
        return <Alert>{tooLarge}</Alert>
      case status.unsupportedMediaType:
        return <Alert>The server needs a gzip file. Try another browser.</Alert>
      case status.tooManyRequests:
        return <RateLimitNotice />
      case status.conflict:
        if (error.problem?.type === 'ledger-changed')
          return (
            <Alert>
              Your account changed. Reload the page before trying again.
            </Alert>
          )
        return (
          <Alert>
            Another change got in the way. Check your account and try again.
          </Alert>
        )
      case status.unprocessable: {
        const field = Object.keys(error.problem?.errors ?? {})[0] ?? ''
        const [, name, index] = /^(\w+)\[(\d+)\]/.exec(field) ?? []
        const key = collectionKeys.find((key) => key === name)
        const where = key
          ? ` in ${collections[key]} ${String(Number(index) + 1)}`
          : ''
        return (
          <Alert>There’s invalid data{where}. Choose a fresh backup.</Alert>
        )
      }
    }
  }
  return (
    <Alert>
      Couldn’t confirm the restore. Check your connection and try again.
    </Alert>
  )
}
