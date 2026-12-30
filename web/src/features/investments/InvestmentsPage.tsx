import { useSuspenseQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  primaryButtonClass,
  tintedButtonClass,
} from '@/components/ui/buttonStyles'
import { PageHeader } from '@/components/ui/PageHeader'
import { PlusIcon } from '@/components/ui/PlusIcon'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { useModal } from '@/components/ui/useModal'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { AccountDialog } from '@/features/investments/AccountDialog'
import {
  AccountReturn,
  Contributions,
  Converted,
  Updated,
} from '@/features/investments/AccountFigures'
import { useInvestmentOverview } from '@/features/investments/investmentQueries'
import { kinds, type Overview } from '@/features/investments/investments'
import { Portfolio, portfolioLayout } from '@/features/investments/Portfolio'
import { ValuesDialog } from '@/features/investments/ValuesDialog'
import { formatAmount } from '@/lib/money'

export function InvestmentsPage() {
  const overview = useInvestmentOverview()
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const navigate = useNavigate()
  const ref = useRef<HTMLDialogElement>(null)
  const modal = useModal(ref, 'investment')
  const [updating, setUpdating] = useState<{ ids: number[]; at: number }>()
  const open = (ids?: number[], at = 0) => {
    modal.open(() => {
      setUpdating(ids && { ids, at })
    })
  }
  const updatingId = updating?.ids[updating.at]
  return (
    <>
      <PageHeader
        title="Investments & savings"
        className="flex items-center justify-between max-md:contents"
        actions={
          <button
            type="button"
            aria-label="Add account"
            onClick={() => {
              open()
            }}
            className={
              primaryButtonClass +
              ' flex min-h-11 items-center justify-center gap-2 px-5 text-sm max-md:size-11 max-md:shrink-0 max-md:px-0'
            }
          >
            <PlusIcon size={18} />
            <span className="max-md:hidden">Add account</span>
          </button>
        }
      />
      {overview.isPending ? (
        <div aria-busy="true" className={portfolioLayout}>
          <span className="sr-only">Loading investments</span>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="min-h-44 rounded-3xl bg-surface p-6 last:md:col-span-2 last:wide:col-span-1"
            >
              <div className="mb-4 h-4 w-2/5 rounded-lg bg-white/7" />
              <div className="h-9 w-3/4 rounded-lg bg-white/7" />
            </div>
          ))}
        </div>
      ) : overview.isLoadingError ? (
        <RetryAlert onRetry={() => void overview.refetch()}>
          Couldn’t load investments.
        </RetryAlert>
      ) : overview.isRefetchError ? (
        <>
          <RetryAlert onRetry={() => void overview.refetch()}>
            Couldn’t refresh investments. Account figures may be out of date.
          </RetryAlert>
          {overview.data.accounts.length > 0 && (
            <Accounts data={overview.data} onUpdate={open} />
          )}
        </>
      ) : !overview.data.accounts.length ? (
        <section className="rounded-3xl bg-surface px-6 py-10 text-center">
          <h2 className={sectionTitleClass}>No accounts yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-text-muted">
            Add a savings or investment account to see what you own and how it’s
            growing.
          </p>
          <button
            type="button"
            className={tintedButtonClass + ' mt-5'}
            onClick={() => {
              open()
            }}
          >
            Add your first account
          </button>
        </section>
      ) : (
        <>
          <Portfolio data={overview.data} />
          <Accounts data={overview.data} onUpdate={open} />
        </>
      )}
      {!updating || updatingId === undefined ? (
        <AccountDialog
          key={modal.key}
          ref={ref}
          currency={session.currency}
          onSaved={(account) => {
            // Either way the new account takes the focus, as the button that opened the form can be gone.
            if (account.kind === 'savings')
              void navigate('/investments', {
                state: account.id,
                replace: true,
              })
            else
              void navigate('/investments/' + String(account.id), {
                state: 'created',
              })
          }}
        />
      ) : (
        <ValuesDialog
          key={modal.key}
          ref={ref}
          id={updatingId}
          run={
            updating.ids.length > 1
              ? {
                  position: updating.at + 1,
                  count: updating.ids.length,
                  onNext:
                    updating.at + 1 < updating.ids.length
                      ? () => {
                          open(updating.ids, updating.at + 1)
                        }
                      : undefined,
                }
              : undefined
          }
        />
      )}
    </>
  )
}

function focusAccount(link: HTMLAnchorElement | null) {
  link?.focus({ preventScroll: true })
  link?.scrollIntoView({ block: 'center' })
}

function Accounts({
  data,
  onUpdate,
}: {
  data: Overview
  onUpdate: (ids: number[]) => void
}) {
  const returningTo: unknown = useLocation().state
  const held = data.accounts.filter((account) => account.holding_count > 0)
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={sectionTitleClass}>Accounts</h2>
        {held.length > 1 && (
          <button
            type="button"
            className={tintedButtonClass}
            onClick={() => {
              onUpdate(held.map((account) => account.id))
            }}
          >
            Update all values
          </button>
        )}
      </div>
      <ul className="grid gap-3 md:gap-0 md:divide-y md:divide-divider md:rounded-3xl md:bg-surface">
        {data.accounts.map((account) => (
          <li
            key={account.id}
            className="grid grid-cols-2 items-center gap-4 p-5 text-sm wrap-anywhere max-md:rounded-3xl max-md:bg-surface md:grid-cols-[1fr_1fr_1fr_auto] md:px-6 wide:grid-cols-[1.2fr_1fr_1fr_1.2fr_auto]"
          >
            <div>
              <Link
                ref={returningTo === account.id ? focusAccount : undefined}
                className="text-base font-semibold text-accent"
                to={'/investments/' + String(account.id)}
              >
                {account.name}
              </Link>
              <div className="text-text-muted">{kinds[account.kind]}</div>
            </div>
            <div className="text-right md:text-left">
              <div className="text-base font-semibold tabular-nums">
                {formatAmount(account.native_value, account.currency)}
              </div>
              <Converted account={account} currency={data.currency} />
            </div>
            <div className="tabular-nums max-md:col-span-2">
              <AccountReturn figure={account.yearly_return} />
              <Updated date={account.oldest_valued_on} />
            </div>
            <div className="max-wide:empty:hidden max-md:col-span-2 md:max-wide:col-span-3 md:max-wide:row-start-2">
              <Contributions account={account} />
            </div>
            {account.holding_count > 0 && (
              <button
                type="button"
                className={tintedButtonClass + ' max-md:col-span-2'}
                onClick={() => {
                  onUpdate([account.id])
                }}
              >
                Update values
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
