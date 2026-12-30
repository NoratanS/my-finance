import { useId } from 'react'
import { Alert } from '@/components/ui/Alert'
import { tintedButtonClass } from '@/components/ui/buttonStyles'
import { hintClass, labelClass } from '@/components/ui/fieldStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { RestoreButton } from '@/features/settings/RestoreDialog'
import { transactionsCsv } from '@/features/settings/transactionsCsv'
import { useDownload } from '@/features/settings/useDownload'

export function DataSection({ locked }: { locked: boolean }) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-3xl bg-surface p-5 md:px-8 md:py-6"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id={titleId} className={sectionTitleClass}>
          Your data
        </h2>
        <p className="m-0 text-[13px] text-text-muted">
          Download a copy of your ledger or restore a backup into an empty
          account.
        </p>
      </div>
      <DownloadRow
        label="Transactions (CSV)"
        hint="Every transaction with its tags, for a spreadsheet."
        action="Download CSV"
        toFile={(backup, today) => ({
          name: `my-finance-transactions-${today}.csv`,
          type: 'text/csv;charset=utf-8',
          content: transactionsCsv(backup),
        })}
      />
      <DownloadRow
        label="Full backup (JSON)"
        hint="Includes transactions, tags and groups, budgets, subscriptions, saved insights, investment accounts, plans and holdings."
        action="Download backup"
        toFile={(backup, today) => ({
          name: `my-finance-backup-${today}.json`,
          type: 'application/json',
          content: JSON.stringify(backup),
        })}
      />
      <div className="flex border-t border-divider pt-4 max-md:flex-col">
        <RestoreButton locked={locked} />
      </div>
    </section>
  )
}

// Each row has its own download, so pressing one doesn't busy the other.
function DownloadRow({
  label,
  hint,
  action,
  toFile,
}: {
  label: string
  hint: string
  action: string
  toFile: Parameters<typeof useDownload>[0]
}) {
  const download = useDownload(toFile)
  const labelId = useId()
  const hintId = useId()

  const preparing = download.isPending
  const start = () => {
    if (!preparing) download.mutate()
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div id={labelId} className={labelClass}>
        {label}
      </div>
      <div id={hintId} className={hintClass}>
        {hint}
      </div>
      <button
        type="button"
        onClick={start}
        aria-busy={preparing}
        aria-disabled={preparing}
        aria-describedby={`${labelId} ${hintId}`}
        className={`${tintedButtonClass} mt-1.5 self-start aria-disabled:cursor-progress max-md:self-stretch`}
      >
        {preparing ? 'Preparing…' : action}
      </button>
      {download.isError && (
        <RetryAlert onRetry={start}>Couldn’t prepare your download.</RetryAlert>
      )}
      {download.data?.warning && <Alert>{download.data.warning}</Alert>}
      {download.isSuccess && (
        <div role="status" className="text-[13px] font-medium text-income">
          Download started: {download.data.name}
        </div>
      )}
    </div>
  )
}
