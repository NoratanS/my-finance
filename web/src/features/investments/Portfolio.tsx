import { useState } from 'react'
import { segmentButtonClass } from '@/components/ui/buttonStyles'
import { pageHeaderLineClass } from '@/components/ui/textStyles'
import {
  classes,
  kinds,
  percent,
  returnPercent,
  type Overview,
} from '@/features/investments/investments'
import { RateDates } from '@/features/investments/AccountFigures'
import { formatAmount } from '@/lib/money'

// One per asset class, the longer of the two splits. Blue whatever the leading colour, so none can match another.
const colours = [
  'bg-[#7fb0ff]',
  'bg-income',
  'bg-over',
  'bg-[#bd9aff]',
  'bg-danger',
  'bg-[#5bd4e6]',
  'bg-[#f7a8d8]',
  'bg-[#8b95a7]',
]
const card = 'rounded-3xl bg-surface p-5 md:p-6'
const figure =
  'my-2 text-[30px] leading-tight font-bold tracking-tight tabular-nums wrap-anywhere'
export const portfolioLayout =
  'grid gap-3 md:grid-cols-2 md:gap-5 wide:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.35fr)]'

export function Portfolio({ data }: { data: Overview }) {
  const { rate, coverage, reason } = data.yearly_return
  return (
    <div className={portfolioLayout}>
      <section className={card}>
        <h2 className={pageHeaderLineClass}>Total value</h2>
        <p className={figure}>{formatAmount(data.total, data.currency)}</p>
        <div className="text-sm">
          {data.incomplete && (
            <p className="mb-1 text-over">
              Incomplete total · Accounts with missing rates are excluded.
            </p>
          )}
          <RateDates rates={data.rates} />
        </div>
      </section>
      <section className={card}>
        <h2 className={pageHeaderLineClass}>Approximate yearly return</h2>
        <p className={figure}>
          {rate === null ? 'No return yet' : returnPercent(rate)}
        </p>
        <p className="text-sm text-text-muted">
          {rate !== null ? (
            <>
              Covers {percent(coverage)} of{' '}
              {data.incomplete
                ? 'the total shown. Accounts with missing rates are excluded.'
                : 'your assets'}
            </>
          ) : reason === 'too early' ? (
            'Too early to estimate a return.'
          ) : reason === 'needs what you paid in' ? (
            'Add what you paid in and since when.'
          ) : (
            'No invested capital with a known return.'
          )}
        </p>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-accent">
            How is this worked out?
          </summary>
          <p className="mt-2 text-text-muted">
            We use the stated rate or estimate growth from what you paid in. We
            give more weight to larger investments. This is before tax and
            excludes currency moves. Regular payments count for half the time.
            We need six months of history, or a year for regular payments.
          </p>
        </details>
      </section>
      <Allocation data={data} />
    </div>
  )
}

function Allocation({ data }: { data: Overview }) {
  const [byType, setByType] = useState(false)
  const rows = byType
    ? data.by_kind.map((row) => ({ ...row, label: kinds[row.kind] }))
    : data.by_asset_class.map((row) => ({
        ...row,
        label: classes[row.asset_class],
      }))
  return (
    <section
      aria-label="Allocation"
      className={card + ' md:col-span-2 wide:col-span-1'}
    >
      <h2 className={pageHeaderLineClass + ' mb-3'}>Allocation</h2>
      <div
        role="group"
        aria-label="Split by"
        className="grid grid-cols-2 rounded-xl bg-bg p-0.75"
      >
        <button
          type="button"
          className={segmentButtonClass}
          aria-pressed={!byType}
          onClick={() => {
            setByType(false)
          }}
        >
          Asset class
        </button>
        <button
          type="button"
          className={segmentButtonClass}
          aria-pressed={byType}
          onClick={() => {
            setByType(true)
          }}
        >
          Account type
        </button>
      </div>
      <div
        aria-hidden="true"
        className="my-4 flex h-3 overflow-hidden rounded-full bg-surface-2"
      >
        {rows.map(({ label, share }, i) => (
          <span
            key={label}
            className={colours[i]}
            style={{ width: String(100 * share) + '%' }}
          />
        ))}
      </div>
      <ul className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-2 text-sm tabular-nums">
        {rows.map(({ label, value, share }, i) => (
          <li
            key={label}
            className="col-span-full grid grid-cols-subgrid items-center"
          >
            <span
              aria-hidden="true"
              className={'size-2.5 rounded-full ' + String(colours[i])}
            />
            <span className="wrap-anywhere">{label}</span>
            <span className="text-right">
              {formatAmount(value, data.currency)}
            </span>
            <span className="text-right text-text-muted">{percent(share)}</span>
          </li>
        ))}
      </ul>
      {!rows.length && (
        <p className="text-sm text-text-muted">No values to split yet.</p>
      )}
    </section>
  )
}
