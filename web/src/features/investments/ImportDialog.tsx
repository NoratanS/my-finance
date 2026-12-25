import { useEffect, useRef, useState } from 'react'
import { ApiError } from '@/api/client'
import { Alert } from '@/components/ui/Alert'
import { dialogActionClass } from '@/components/ui/dialogStyles'
import { hintClass } from '@/components/ui/fieldStyles'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { FileProblem, readStatement } from '@/features/investments/importFile'
import { ImportReview } from '@/features/investments/ImportReview'
import {
  InvestmentSheet,
  type DialogRef,
} from '@/features/investments/InvestmentDialog'
import type { Account, Draft } from '@/features/investments/investments'
import { useHoldingChanges } from '@/features/investments/useHoldingChanges'
import { countOf } from '@/lib/countOf'

const unavailable =
  'Import isn’t set up yet. You can still add a holding by hand.'
const messages: Record<string, string> = {
  'invalid-import-file':
    'Check the file type and contents. Use PNG, JPEG, WebP, PDF (up to 10 unlocked pages), XLSX or CSV.',
  'import-unreadable':
    'Couldn’t read this statement. Try a clearer image or a smaller file.',
  'import-failed': 'The file reader is unavailable. Try again later.',
  'import-timeout': 'Reading timed out. Try a smaller file.',
  'import-limit':
    'Only one import can run at a time, with up to 20 attempts per day. Wait for any current import to finish or try again tomorrow.',
  'import-unavailable': unavailable,
}

function Reading() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = Date.now()
    const timer = setInterval(() => {
      setSeconds(Math.floor((Date.now() - start) / 1000))
    }, 1000)
    return () => {
      clearInterval(timer)
    }
  }, [])
  return (
    <div className="grid gap-3">
      <p role="status">
        {seconds < 45
          ? 'Reading your file… This can take up to 45 seconds.'
          : 'Still waiting for the server…'}
      </p>
      <progress className="w-full accent-accent" aria-label="Reading file" />
      <p className={hintClass + ' tabular-nums'}>
        {countOf(seconds, 'second')} elapsed
      </p>
    </div>
  )
}

export function ImportDialog({
  ref,
  account,
  available,
  onClose,
  onAdd,
}: {
  ref: DialogRef
  account: Account
  available: boolean
  onClose: () => void
  onAdd: () => void
}) {
  const [draft, setDraft] = useState<Draft>()
  const [error, setError] = useState<string>()
  const [reading, setReading] = useState(false)
  const changesMutation = useHoldingChanges(account.id)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const read = useOneAtATime(async (files: FileList) => {
    const file = files[0]
    if (!file || files.length !== 1) {
      setError('Choose one file or paste a screenshot.')
      return
    }
    controller.current = new AbortController()
    const signal = controller.current.signal
    setReading(true)
    setError(undefined)
    try {
      const answer = await readStatement(account.id, file, signal)
      if (answer.rows.length) setDraft(answer)
      else
        setError(
          'No holdings found. Try a different file or add a holding by hand.',
        )
    } catch (e) {
      if (!signal.aborted)
        setError(
          e instanceof FileProblem
            ? e.message
            : (e instanceof ApiError && messages[e.problem?.type ?? '']) ||
                'Couldn’t read the file. Check your connection or try a different file.',
        )
    } finally {
      setReading(false)
    }
  })
  const canPick = available && error !== unavailable && !reading && !draft
  useEffect(() => {
    if (!canPick) return
    const paste = (event: ClipboardEvent) => {
      if (!ref.current?.open || !event.clipboardData?.files.length) return
      event.preventDefault()
      read(event.clipboardData.files)
    }
    document.addEventListener('paste', paste)
    return () => {
      document.removeEventListener('paste', paste)
    }
  }, [canPick, read, ref])
  return (
    <InvestmentSheet
      ref={ref}
      title={draft ? 'Review holdings' : 'Import from a file'}
      dirty={Boolean(draft)}
      saving={changesMutation.save.isPending}
      closeLabel={reading ? 'Cancel' : 'Close'}
      onClose={onClose}
    >
      {draft ? (
        <ImportReview
          account={account}
          draft={draft}
          changesMutation={changesMutation}
          onSaved={() => ref.current?.close()}
        />
      ) : (
        <div className="grid gap-4 overflow-y-auto px-5 pt-4 pb-7 md:px-7">
          {reading ? (
            <Reading />
          ) : (
            <>
              {error && <Alert>{error}</Alert>}
              {canPick ? (
                <FilePicker read={read} />
              ) : (
                <>
                  {!error && <p>{unavailable}</p>}
                  <button
                    type="button"
                    className={dialogActionClass}
                    onClick={() => {
                      ref.current?.close()
                      onAdd()
                    }}
                  >
                    Add holding
                  </button>
                </>
              )}
            </>
          )}
        </div>
      )}
    </InvestmentSheet>
  )
}

function FilePicker({ read }: { read: (files: FileList) => void }) {
  const picker = useRef<HTMLInputElement>(null)
  return (
    <>
      <p className="text-sm">
        This app sends your file to OpenAI to read it and doesn’t keep a copy —
        crop out your name and account numbers first if you can.
      </p>
      <button
        type="button"
        onClick={() => picker.current?.click()}
        className="grid cursor-pointer justify-items-center gap-3 rounded-2xl border border-dashed border-accent/60 bg-accent-tint px-3 py-6 text-center focus-within:outline-2 focus-within:outline-accent"
        onDragOver={(event) => {
          event.preventDefault()
        }}
        onDrop={(event) => {
          event.preventDefault()
          read(event.dataTransfer.files)
        }}
      >
        <span>Drop a file or paste a screenshot</span>
        <span className={dialogActionClass + ' inline-flex items-center'}>
          Choose file
        </span>
      </button>
      <input
        ref={picker}
        type="file"
        hidden
        aria-label="Choose file"
        accept=".png,.jpeg,.jpg,.webp,.pdf,.xlsx,.csv"
        onChange={(event) => {
          if (event.target.files?.length) read(event.target.files)
        }}
      />

      <p className={hintClass}>
        PNG, JPEG, WebP, PDF, XLSX or CSV · 3 MB max. Larger images are resized
        here before sending.
      </p>
    </>
  )
}
