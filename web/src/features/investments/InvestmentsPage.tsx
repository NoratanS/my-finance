import { useSuspenseQuery } from '@tanstack/react-query'
import { type RefObject, useRef, useState } from 'react'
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
import {
  kinds,
  type Overview,
  type Summary,
} from '@/features/investments/investments'
import { Portfolio, portfolioLayout } from '@/features/investments/Portfolio'
import { DepositDialog } from '@/features/investments/DepositDialog'
import { ValuesDialog } from '@/features/investments/ValuesDialog'
import { formatAmount } from '@/lib/money'

export function InvestmentsPage() {
  const overview = useInvestmentOverview()
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const navigate = useNavigate()
  const ref = useRef<HTMLDialogElement>(null)
  const modal = useModal(ref, 'investment')
  const heading = useRef<HTMLHeadingElement>(null)
  const [deposit, setDeposit] = useState<number>()
  const [updating, setUpdating] = useState<{
    accounts: Summary[]
    opener?: HTMLButtonElement
    at: number
  }>()
  const open = (accounts?: Summary[], opener?: HTMLButtonElement, at = 0) => {
    modal.open(() => {
      setDeposit(undefined)
      setUpdating(accounts && { accounts, opener, at })
    })
    if (opener) {
      ref.current?.addEventListener(
        'close',
        () => {
          if (!opener.isConnected && !ref.current?.open)
            heading.current?.focus()
        },
        { once: true },
      )
    }
  }
  const addMoney = (id: number) => {
    modal.open(() => {
      setDeposit(id)
    })
  }
  const current = updating?.accounts[updating.at]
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
            <Accounts
              data={overview.data}
              onAdd={addMoney}
              onUpdate={open}
              heading={heading}
            />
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
          <Accounts
            data={overview.data}
            onAdd={addMoney}
            onUpdate={open}
            heading={heading}
          />
        </>
      )}
      {deposit !== undefined ? (
        <DepositDialog key={modal.key} ref={ref} id={deposit} />
      ) : !updating || !current ? (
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
          id={current.id}
          run={
            updating.accounts.length > 1
              ? {
                  name: current.name,
                  position: updating.at + 1,
                  count: updating.accounts.length,
                  onNext:
                    updating.at + 1 < updating.accounts.length
                      ? () => {
                          open(
                            updating.accounts,
                            updating.opener,
                            updating.at + 1,
                          )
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
  onAdd,
  onUpdate,
  heading,
}: {
  data: Overview
  onAdd: (id: number) => void
  onUpdate: (accounts: Summary[], opener: HTMLButtonElement) => void
  heading: RefObject<HTMLHeadingElement | null>
}) {
  const returningTo: unknown = useLocation().state
  const held = data.accounts.filter((account) => account.holding_count > 0)
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 ref={heading} tabIndex={-1} className={sectionTitleClass}>
          Accounts
        </h2>
        {held.length > 1 && (
          <button
            type="button"
            className={tintedButtonClass}
            onClick={(event) => {
              onUpdate(held, event.currentTarget)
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
              <div className="grid gap-2 max-md:col-span-2 max-md:grid-cols-2">
                <button
                  type="button"
                  className={tintedButtonClass}
                  onClick={() => {
                    onAdd(account.id)
                  }}
                >
                  Add money
                </button>
                <button
                  type="button"
                  className={tintedButtonClass}
                  onClick={(event) => {
                    onUpdate([account], event.currentTarget)
                  }}
                >
                  Update values
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
