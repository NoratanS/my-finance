import { useId } from 'react'
import { tintedButtonClass } from '@/components/ui/buttonStyles'
import { hintClass, labelClass } from '@/components/ui/fieldStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { transactionsCsv } from '@/features/settings/transactionsCsv'
import { useDownload } from '@/features/settings/useDownload'

// Copies of the ledger to keep; there is no import (ADR 0003).
export function DataSection() {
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
          Download a copy of your ledger. The app can’t import these files back.
        </p>
      </div>
      <TransactionsCsvDownload />
    </section>
  )
}

function TransactionsCsvDownload() {
  const download = useDownload((backup, today) => ({
    name: `my-finance-transactions-${today}.csv`,
    type: 'text/csv;charset=utf-8',
    content: transactionsCsv(backup),
  }))
  const labelId = useId()
  const hintId = useId()

  const preparing = download.isPending
  const start = () => {
    if (!preparing) download.mutate()
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div id={labelId} className={labelClass}>
        Transactions (CSV)
      </div>
      <div id={hintId} className={hintClass}>
        Every transaction with its tags, for a spreadsheet.
      </div>
      <button
        type="button"
        onClick={start}
        aria-busy={preparing}
        aria-disabled={preparing}
        aria-describedby={`${labelId} ${hintId}`}
        className={`${tintedButtonClass} mt-1.5 self-start aria-disabled:cursor-progress max-md:self-stretch`}
      >
        {preparing ? 'Preparing…' : 'Download CSV'}
      </button>
      {download.isError && (
        <RetryAlert onRetry={start}>Couldn’t prepare your download.</RetryAlert>
      )}
      {download.isSuccess && (
        <div role="status" className="text-[13px] font-medium text-income">
          Download started: {download.data}
        </div>
      )}
    </div>
  )
}
