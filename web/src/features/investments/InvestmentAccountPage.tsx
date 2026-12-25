import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { dialogActionClass } from '@/components/ui/dialogStyles'
import {
  ghostButtonClass,
  tintedButtonClass,
} from '@/components/ui/buttonStyles'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { phoneHeaderBarClass } from '@/components/ui/PageHeader'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { useModal } from '@/components/ui/useModal'
import { AccountDialog } from '@/features/investments/AccountDialog'
import {
  AccountReturn,
  Contributions,
  Converted,
  RateDates,
  Updated,
} from '@/features/investments/AccountFigures'
import { ImportDialog } from '@/features/investments/ImportDialog'
import { HoldingDialog } from '@/features/investments/HoldingDialog'
import {
  investmentQueries,
  useInvestmentOverview,
} from '@/features/investments/investmentQueries'
import {
  classes,
  kinds,
  returnLabel,
  percent,
  type Holding,
  type Account,
  type Overview,
} from '@/features/investments/investments'
import { ValuesDialog } from '@/features/investments/ValuesDialog'
import { formatAmount, formatNet } from '@/lib/money'

export function InvestmentAccountPage() {
  const id = Number(useParams().id)
  const detail = useQuery(investmentQueries.account(id))
  const overview = useInvestmentOverview()
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [id])
  const title = useRef<HTMLHeadingElement>(null)
  const created = useLocation().state === 'created'
  useLayoutEffect(() => {
    if (created) title.current?.focus({ preventScroll: true })
  }, [created])
  return (
    <>
      <header>
        <div
          className={
            phoneHeaderBarClass +
            ' max-md:pl-[max(16px,env(safe-area-inset-left))]'
          }
        >
          <Link
            className="inline-flex min-h-11 items-center gap-1 pr-2 text-sm text-accent"
            to="/investments"
            state={id}
          >
            <span aria-hidden="true" className="text-xl">
              ‹
            </span>{' '}
            Investments
          </Link>
        </div>
        <h1
          ref={title}
          tabIndex={-1}
          className="text-[32px] leading-[1.1] font-bold tracking-tight wrap-anywhere outline-none md:text-[40px]"
        >
          {detail.data?.name ?? 'Investment account'}
        </h1>
      </header>
      {detail.isRefetchError && (
        <RetryAlert onRetry={() => void detail.refetch()}>
          Couldn’t refresh this account. Its figures may be out of date.
        </RetryAlert>
      )}
      {detail.isPending || overview.isPending ? (
        <div aria-busy="true" className="h-64 rounded-3xl bg-surface">
          <span className="sr-only">Loading account</span>
        </div>
      ) : detail.isLoadingError ? (
        <RetryAlert onRetry={() => void detail.refetch()}>
          Couldn’t load account.
        </RetryAlert>
      ) : (
        <AccountDetail
          key={id}
          account={detail.data}
          overview={overview.isError ? undefined : overview.data}
          retry={() => void overview.refetch()}
          failed={overview.isError}
        />
      )}
    </>
  )
}

type Action = 'account' | 'holding' | 'values' | 'import'
function AccountDetail({
  account,
  overview,
  retry,
  failed,
}: {
  account: Account
  overview?: Overview
  retry: () => void
  failed: boolean
}) {
  const { id, holdings, currency } = account
  const summary = overview?.accounts.find((row) => row.id === id)
  const ref = useRef<HTMLDialogElement>(null)
  const confirmRef = useRef<HTMLDialogElement>(null)
  const confirm = useModal(confirmRef, 'delete')
  const titleRef = useRef<HTMLHeadingElement>(null)
  const modal = useModal(ref, 'account')
  const [action, setAction] = useState<Action>()
  const [holding, setHolding] = useState<Holding>()
  const open = (action: Action, holding?: Holding) => {
    modal.open(() => {
      setAction(action)
      setHolding(holding)
    })
  }
  const navigate = useNavigate()
  const client = useQueryClient()
  const leaveDeletedAccount = async () => {
    // Unmount the detail first so removing its cached data cannot trigger another GET.
    await navigate('/investments', { replace: true, flushSync: true })
    client.removeQueries({ queryKey: investmentQueries.account(id).queryKey })
  }
  const refresh = useRefresh(holding ? 'holding' : 'deletedInvestmentAccount')
  const remove = useMutation({
    mutationFn: async () => {
      try {
        await call(
          holding
            ? api.DELETE('/api/holdings/{id}', {
                params: { path: { id: holding.id } },
              })
            : api.DELETE('/api/investment_accounts/{id}', {
                params: { path: { id } },
              }),
        )
      } catch (error) {
        if (!isNotFound(error)) throw error
      }
    },
    onSuccess: () => refresh.without(holding?.id ?? id),
  })
  return (
    <>
      <div className="grid items-start gap-5 wide:grid-cols-[340px_minmax(0,1fr)]">
        <section className="grid gap-4 rounded-3xl bg-surface p-5 wrap-anywhere md:p-6">
          <h2 className={sectionTitleClass}>{kinds[account.kind]}</h2>
          <div>
            <p className="text-3xl font-bold tracking-tight tabular-nums">
              {formatAmount(
                holdings.reduce((sum, h) => sum + h.value, 0),
                currency,
              )}
            </p>
            {summary && overview && (
              <>
                <Converted account={summary} currency={overview.currency} />
                {currency !== overview.currency && (
                  <div className="text-sm">
                    <RateDates
                      rates={overview.rates.filter(
                        (rate) =>
                          rate.currency === currency ||
                          rate.currency === overview.currency,
                      )}
                    />
                  </div>
                )}
                <div className="mt-2 text-sm tabular-nums">
                  <AccountReturn figure={summary.yearly_return} />
                </div>
              </>
            )}
            {failed && (
              <RetryAlert onRetry={retry}>
                Couldn’t load the summary.
              </RetryAlert>
            )}
          </div>
          <Contributions account={account} />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={ghostButtonClass}
              onClick={() => {
                open('account')
              }}
            >
              Edit account
            </button>
            <button
              type="button"
              className="min-h-11 cursor-pointer px-1 text-sm font-semibold text-danger"
              onClick={() => {
                confirm.open(() => {
                  setAction(undefined)
                  setHolding(undefined)
                })
              }}
            >
              Delete account
            </button>
          </div>
        </section>
        <section className="rounded-3xl bg-surface p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 ref={titleRef} tabIndex={-1} className={sectionTitleClass}>
              Holdings
            </h2>
            <div className="flex flex-wrap gap-2">
              {holdings.length > 0 && (
                <button
                  type="button"
                  className={tintedButtonClass}
                  onClick={() => {
                    open('values')
                  }}
                >
                  Update values
                </button>
              )}
              <button
                type="button"
                className={ghostButtonClass}
                disabled={failed}
                onClick={() => {
                  open('import')
                }}
              >
                Import from a file
              </button>
              <button
                type="button"
                className={dialogActionClass}
                onClick={() => {
                  open('holding')
                }}
              >
                Add holding
              </button>
            </div>
          </div>
          {!holdings.length ? (
            <p className="mt-6 text-text-muted">
              No holdings yet. Add a holding with its value in {currency}.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-divider">
              {holdings.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 gap-y-1 py-3 text-left text-sm wrap-anywhere tabular-nums md:grid-cols-[1fr_auto_12rem] md:gap-x-6"
                    onClick={() => {
                      open('holding', h)
                    }}
                  >
                    <span
                      title={h.name}
                      className="text-base font-semibold text-accent max-md:truncate"
                    >
                      <span className="sr-only">Edit</span> {h.name}
                    </span>
                    <span className="col-start-1 row-start-2 text-text-muted max-md:text-[13px]">
                      {classes[h.asset_class]}
                      {h.symbol && ' · ' + h.symbol}
                    </span>
                    <span className="col-start-2 row-start-1 text-right text-base font-semibold">
                      {formatAmount(h.value, currency)}
                    </span>
                    {h.paid_in !== null && (
                      <Gain
                        amount={h.value - h.paid_in}
                        paidIn={h.paid_in}
                        currency={currency}
                      />
                    )}
                    <span className="col-span-full flex flex-wrap justify-between gap-x-1 max-md:text-[13px] md:col-span-1 md:col-start-3 md:row-span-2 md:row-start-1 md:flex-col md:gap-y-1 md:text-right">
                      <span>
                        Yearly return · {returnLabel(h.yearly_return)}
                      </span>
                      <Updated date={h.valued_on} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {action === 'account' && (
        <AccountDialog
          key={modal.key}
          ref={ref}
          account={account}
          currency={currency}
        />
      )}
      {action === 'holding' && (
        <HoldingDialog
          key={modal.key}
          ref={ref}
          account={account}
          holding={holding}
          onDelete={
            holding
              ? () => {
                  confirm.open()
                }
              : undefined
          }
        />
      )}
      {action === 'import' && (
        <ImportDialog
          key={modal.key}
          ref={ref}
          account={account}
          available={Boolean(overview?.import_available)}
          onClose={() => {
            setAction((current) => (current === 'import' ? undefined : current))
          }}
          onAdd={() => {
            open('holding')
          }}
        />
      )}
      {action === 'values' && (
        <ValuesDialog key={modal.key} ref={ref} id={id} />
      )}
      <ConfirmDialog
        key={confirm.key}
        ref={confirmRef}
        layout="sheet"
        title={'Delete ' + (holding ?? account).name + '?'}
        description={
          holding
            ? 'This removes the holding from this account.'
            : 'This also deletes every holding in this account.'
        }
        confirmLabel="Delete"
        failure="Couldn’t delete. Try again."
        onConfirm={() => remove.mutateAsync()}
        onDone={() => {
          if (holding) {
            ref.current?.close()
            titleRef.current?.focus()
          } else void leaveDeletedAccount()
        }}
      />
    </>
  )
}

function Gain({
  amount,
  paidIn,
  currency,
}: {
  amount: number
  paidIn: number
  currency: Account['currency']
}) {
  const colour =
    amount > 0 ? 'text-income' : amount < 0 ? 'text-over' : 'text-text-muted'
  return (
    <span
      className={
        'col-start-2 row-start-2 text-right max-md:text-[13px] ' + colour
      }
    >
      {formatNet(amount, currency)} ({amount > 0 ? '+' : ''}
      {percent(amount / paidIn)})
    </span>
  )
}
