import {
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { components } from '@/api/schema'
import { primaryButtonClass } from '@/components/ui/buttonStyles'
import { PageHeader } from '@/components/ui/PageHeader'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { pageHeaderLineClass } from '@/components/ui/textStyles'
import { PlusIcon } from '@/components/ui/PlusIcon'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { tagQueries } from '@/features/tags/tagQueries'
import { BulkTagging } from '@/features/transactions/BulkTagging'
import { DeleteTransactionDialog } from '@/features/transactions/DeleteTransactionDialog'
import { NoResultsCard } from '@/features/transactions/NoResultsCard'
import { TotalsCard } from '@/features/transactions/TotalsCard'
import { TransactionDialog } from '@/features/transactions/TransactionDialog'
import { TransactionFilterBar } from '@/features/transactions/TransactionFilterBar'
import {
  type RowControl,
  TransactionList,
} from '@/features/transactions/TransactionList'
import {
  hasFilters,
  filtersCaption,
  formatPeriod,
  unnamedTag,
  type TransactionFilters,
} from '@/features/transactions/transactionFilters'
import { transactionQueries } from '@/features/transactions/transactionQueries'
import {
  type FiltersChange,
  useFilterAddress,
} from '@/features/transactions/useFilterAddress'
import { useFocusAfterDelete } from '@/features/transactions/useFocusAfterDelete'
import { useRowSelection } from '@/features/transactions/useRowSelection'
import {
  keepSearchBox,
  useSearchBoxKey,
} from '@/features/transactions/useSearchBoxKey'
import { useSearchWrite } from '@/features/transactions/useSearchWrite'
import { aToZ } from '@/lib/tagOrder'

type Transaction = components['schemas']['Transaction']

export function TransactionsPage() {
  const {
    data: session,
    isRefetchError,
    refetch,
  } = useSuspenseQuery(sessionQueries.current())
  const { filters, showFilters } = useFilterAddress()
  const tags = useQuery(tagQueries.list())
  const list = useQuery(transactionQueries.list(filters))
  const months = useQuery(transactionQueries.months())
  // No period in the address is this month, which only the API knows (its timezone, not the browser's):
  // the list names it, or before that the months, which always start with it.
  const period =
    filters.period ??
    (list.data && !list.data.filters.period
      ? list.data.meta.period
      : months.data?.[0])
  const queryClient = useQueryClient()
  const selection = useRowSelection(list.data?.data.map(({ id }) => id) ?? [])
  const { titleRef, deleteAnnouncement, startDelete, finishDelete } =
    useFocusAfterDelete(list)
  const emptyTitleId = useId()
  const searchKey = useSearchBoxKey()
  // Once the tags load, a tag gone (deleted, or never this user's) drops from the address, which it only empties.
  const tagList = tags.data?.data
  useEffect(() => {
    if (!tagList || !Array.isArray(filters.tags)) return
    const known = (id: number) => tagList.some((tag) => tag.id === id)
    if (filters.tags.every(known)) return
    // Pruned from the latest tags, so a pick not yet in the address stays.
    showFilters(
      (latest) => {
        if (!Array.isArray(latest.tags)) return latest
        const kept = latest.tags.filter(known)
        return { ...latest, tags: kept.length > 0 ? kept : undefined }
      },
      { replace: true, ...keepSearchBox },
    )
  }, [tagList, filters, showFilters])
  const dialogRef = useRef<HTMLDialogElement>(null)
  // A new key per opening: a fresh form, dated today even if the page stayed open past midnight.
  const [dialogKey, setDialogKey] = useState(0)
  const [editing, setEditing] = useState<Transaction>()
  // What the dialog was last opened on, for a delete that lands after another was opened.
  const openedOn = useRef<number>(undefined)
  const tagsRef = useRef<HTMLInputElement>(null)
  // The row control that opened the edit dialog, where focus goes if it deletes the transaction.
  const editOrigin = useRef<RowControl>('edit')
  // The empty state leaves with the first save, taking its Add with it, so focus goes to the header's Add instead.
  const addRef = useRef<HTMLButtonElement>(null)
  const openedOnEmpty = useRef(false)
  const openDialog = (
    transaction?: Transaction,
    control: RowControl = 'edit',
  ) => {
    editOrigin.current = control
    openedOn.current = transaction?.id
    openedOnEmpty.current = !session.currency_locked
    flushSync(() => {
      setDialogKey((count) => count + 1)
      setEditing(transaction)
    })
    dialogRef.current?.showModal()
  }
  // After showModal, which focuses the dialog's first field itself.
  const openOnTags = (transaction: Transaction) => {
    openDialog(transaction)
    tagsRef.current?.focus()
  }
  const deleteRef = useRef<HTMLDialogElement>(null)
  // A new key per opening too, so a failed delete doesn't greet the next one.
  const [deleteKey, setDeleteKey] = useState(0)
  const [pendingDelete, setPendingDelete] = useState<Transaction>()
  const openDelete = (transaction: Transaction, control: RowControl) => {
    startDelete(transaction, control)
    flushSync(() => {
      setDeleteKey((count) => count + 1)
      setPendingDelete(transaction)
    })
    deleteRef.current?.showModal()
  }

  // Any filter change starts again from page 1.
  const changeFilters = (change: FiltersChange) => {
    showFilters(
      (latest) => ({ ...latest, ...change(latest), page: 1 }),
      keepSearchBox,
    )
  }
  // A search replaces the address entry, so Back skips half-typed words.
  const search = useSearchWrite((q) => {
    showFilters((latest) => ({ ...latest, q, page: 1 }), {
      replace: true,
      ...keepSearchBox,
    })
  })
  const showPage = (page: number) => {
    showFilters((latest) => ({ ...latest, page }), keepSearchBox)
  }
  // Unmarked, so the search box empties with the address.
  const clearFilters = () => {
    showFilters(() => ({ q: '', page: 1 }))
  }
  // The caption names the tags the shown results were filtered by, including ids while their names are unavailable.
  const tagNames = ({ tags: chosen }: TransactionFilters) =>
    Array.isArray(chosen)
      ? aToZ(
          chosen.map(
            (id) =>
              tagList?.find((tag) => tag.id === id) ?? { name: unnamedTag(id) },
          ),
        ).map((tag) => tag.name)
      : []
  // After a save or delete has refetched the list: the API shows the nearest page when this one emptied.
  const keepPageValid = () => {
    const shown = queryClient.getQueryData(
      transactionQueries.list(filters).queryKey,
    )
    if (shown && shown.meta.page !== filters.page) showPage(shown.meta.page)
  }

  return (
    <>
      {/* On a phone the period filter shows the month, so the header is only the bar. */}
      <PageHeader
        title="Transactions"
        titleRef={titleRef}
        titleTabIndex={-1}
        className="max-md:contents md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:justify-items-start md:gap-x-4 md:gap-y-1"
        actions={
          <button
            ref={addRef}
            type="button"
            onClick={() => {
              openDialog()
            }}
            className={`${addButtonClass} flex-none max-md:size-11 max-md:p-0 md:col-start-2 md:row-span-2 md:row-start-1`}
          >
            <PlusIcon size={18} className="md:hidden" />
            <span className="max-md:sr-only">Add transaction</span>
          </button>
        }
      >
        <div className={`${pageHeaderLineClass} max-md:hidden md:row-start-1`}>
          {period && formatPeriod(period)}
        </div>
      </PageHeader>
      {isRefetchError && (
        <RetryAlert onRetry={() => void refetch()}>
          Couldn’t refresh your session.
        </RetryAlert>
      )}
      {!session.currency_locked ? (
        <section
          aria-labelledby={emptyTitleId}
          className="flex flex-col items-center gap-3 rounded-3xl bg-surface px-8 py-12 text-center"
        >
          <h2
            id={emptyTitleId}
            className="m-0 text-[22px] leading-[1.2] font-bold tracking-[-0.016em]"
          >
            Record your first transaction
          </h2>
          <p className="m-0 max-w-[420px] text-text-muted">
            Add what you spent or earned, and it shows up here.
          </p>
          <AddButton
            onClick={() => {
              openDialog()
            }}
          />
        </section>
      ) : (
        <>
          <TransactionFilterBar
            filters={filters}
            period={period}
            months={months.data ?? []}
            tags={tags.isLoadingError ? undefined : (tagList ?? [])}
            untaggedCount={list.data?.meta.untagged_count}
            searchKey={searchKey}
            search={search}
            onChange={changeFilters}
          />
          {tags.isLoadingError && (
            <RetryAlert onRetry={() => void tags.refetch()}>
              Couldn’t load your tags.
            </RetryAlert>
          )}
          {months.isLoadingError && (
            <RetryAlert onRetry={() => void months.refetch()}>
              Couldn’t load transaction months.
            </RetryAlert>
          )}
          {list.isPending ? (
            <ListLoading />
          ) : list.isLoadingError ? (
            <div className="flex flex-col gap-2.5 rounded-3xl bg-surface p-6">
              <RetryAlert onRetry={() => void list.refetch()}>
                Couldn’t load transactions.
              </RetryAlert>
              <p className="m-0 text-[13px] text-text-muted">
                Totals are hidden until the list loads, so they never disagree
                with it.
              </p>
            </div>
          ) : (
            // The last results stay up while the next load, marked busy so they don't pass for the new filters.
            <div
              aria-busy={list.isPlaceholderData}
              className="flex flex-col gap-6 transition-opacity aria-busy:opacity-60"
            >
              <TotalsCard
                totals={list.data.meta.totals}
                currency={session.currency}
                caption={filtersCaption(
                  list.data.meta.period,
                  list.data.filters,
                  tagNames(list.data.filters),
                )}
              />
              {list.data.data.length > 0 ? (
                <TransactionList
                  page={list.data}
                  currency={session.currency}
                  onPage={showPage}
                  onEdit={openDialog}
                  onAddTags={openOnTags}
                  onDelete={openDelete}
                  selected={selection.selected}
                  onSelect={selection.select}
                />
              ) : (
                <NoResultsCard
                  allTime={list.data.meta.period === 'all'}
                  byTags={Array.isArray(list.data.filters.tags)}
                  onClear={
                    hasFilters(list.data.filters, months.data?.[0])
                      ? clearFilters
                      : undefined
                  }
                  onShowAllTime={() => {
                    changeFilters(() => ({ period: 'all' }))
                  }}
                />
              )}
            </div>
          )}
        </>
      )}
      <TransactionDialog
        key={dialogKey}
        ref={dialogRef}
        currency={session.currency}
        timeZone={session.time_zone}
        transaction={editing}
        tagsRef={tagsRef}
        onSaved={() => {
          keepPageValid()
          if (openedOnEmpty.current) addRef.current?.focus()
        }}
        onDelete={(transaction) => {
          openDelete(transaction, editOrigin.current)
        }}
      />
      <DeleteTransactionDialog
        key={`delete-${String(deleteKey)}`}
        ref={deleteRef}
        currency={session.currency}
        transaction={pendingDelete}
        onDeleted={({ id }) => {
          if (openedOn.current === id) dialogRef.current?.close()
          keepPageValid()
          finishDelete(id)
        }}
      />
      <p role="status" className="sr-only">
        {deleteAnnouncement}
      </p>
      <BulkTagging
        selected={(list.data?.data ?? []).filter(({ id }) =>
          selection.selected.includes(id),
        )}
        onSelect={selection.select}
        onMissingRow={() => titleRef.current?.focus()}
      />
    </>
  )
}

// The board's skeleton keeps the layout; no spinner.
function ListLoading() {
  return (
    <section
      aria-busy="true"
      className="flex flex-col gap-3 rounded-3xl bg-surface p-4"
    >
      <span className="sr-only">Loading transactions</span>
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} aria-hidden="true" className="flex items-center gap-4">
          <span className="h-4 w-14 rounded-[7px] bg-white/7" />
          <span className="h-4 flex-auto rounded-[7px] bg-white/7" />
          <span className="h-4 w-24 rounded-[7px] bg-white/7" />
        </div>
      ))}
    </section>
  )
}

const addButtonClass = `${primaryButtonClass} inline-flex min-h-11 items-center justify-center px-4.5 text-sm`

function AddButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={addButtonClass}>
      Add transaction
    </button>
  )
}
