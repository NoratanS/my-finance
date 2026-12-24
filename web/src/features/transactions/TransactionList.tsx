import type { components } from '@/api/schema'
import { Menu, menuItemClass, menuItemProps } from '@/components/ui/Menu'
import { floatingClass } from '@/components/ui/floatingStyles'
import { TagChips, TagChipsPreview } from '@/features/tags/TagChips'
import { Amount } from '@/features/transactions/Amount'
import { formatCalendarDate, formatCalendarDay } from '@/lib/dates'
import { formatAmount } from '@/lib/money'
import { countOf } from '@/lib/countOf'

type Currency = components['schemas']['Currency']
type Transaction = components['schemas']['Transaction']
type TransactionPage = components['schemas']['TransactionPage']

const headClass =
  'border-b border-divider px-4 py-3 text-left text-[13px] font-semibold text-text-muted'
const cellClass = 'border-b border-divider px-4 py-3'
const pageButtonClass =
  'inline-flex size-11 flex-none press cursor-pointer items-center justify-center rounded-full border border-divider bg-white/6 text-text disabled:cursor-not-allowed disabled:text-text-muted/50 max-md:disabled:bg-transparent lg:border-0'
const checkboxClass = 'size-4.5 cursor-pointer accent-accent'
// Muted 13px, as the Subscriptions board's subtitle; plain text, so it reads as part of the row.
const fromSubscriptionClass = 'text-[13px] text-text-muted'
const rowButtonClass =
  'inline-flex size-11 press cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-text-muted hover:text-text'

// A row's checkbox, so Show them can move focus to a skipped row.
export const selectBoxId = (transactionId: number) =>
  `select-transaction-${String(transactionId)}`

// A row's controls: Edit and Delete on desktop and tablet, the row button and its ⋯ menu on a phone.
export type RowControl = 'edit' | 'delete' | 'row' | 'menu'

// A row's control, so focus can move to it after a delete.
export const rowControlId = (control: RowControl, transactionId: number) =>
  `${control}-transaction-${String(transactionId)}`

export function TransactionList({
  page: { data, meta },
  currency,
  onPage,
  onEdit,
  onAddTags,
  onDelete,
  selected,
  onSelect,
}: {
  page: TransactionPage
  currency: Currency
  onPage: (page: number) => void
  onEdit: (transaction: Transaction, control: 'edit' | 'row') => void
  onAddTags: (transaction: Transaction) => void
  onDelete: (transaction: Transaction, control: 'delete' | 'menu') => void
  // Ids picked for bulk tagging, desktop only.
  selected: number[]
  onSelect: (ids: number[]) => void
}) {
  const date = meta.period === 'all' ? formatCalendarDate : formatCalendarDay
  const rowLabel = (transaction: Transaction) => {
    const { description, amount, kind } = transaction
    if (!description)
      return `${date(transaction.date)} ${formatAmount(amount, currency, kind)}`
    return meta.period === 'all' ||
      data.some(
        (other) =>
          other.id !== transaction.id && other.description === description,
      )
      ? `${description} · ${date(transaction.date)}`
      : description
  }
  const tags = (transaction: Transaction) =>
    transaction.tags.length > 0 ? (
      <TagChips tags={transaction.tags} />
    ) : (
      <button
        type="button"
        aria-label={`Add tags to ${rowLabel(transaction)}`}
        onClick={() => {
          onAddTags(transaction)
        }}
        className="-ml-3 inline-flex min-h-11 press cursor-pointer items-center gap-1.5 rounded-full border-0 bg-transparent px-3 text-sm font-semibold text-accent md:max-lg:min-h-9"
      >
        <svg
          aria-hidden="true"
          width="12"
          height="12"
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M7 2v10M2 7h10" />
        </svg>
        Add tags
      </button>
    )
  const count = countOf(meta.total_count, 'transaction')
  const allSelected = selected.length === data.length
  const toggle = (id: number) => {
    onSelect(
      selected.includes(id)
        ? selected.filter((kept) => kept !== id)
        : [...selected, id],
    )
  }

  return (
    <div className="flex flex-col gap-3 md:gap-0 md:overflow-hidden md:rounded-3xl md:bg-surface">
      <table className="w-full border-collapse max-md:hidden">
        <thead>
          <tr>
            <th scope="col" className={`${headClass} w-12 pr-0 max-lg:hidden`}>
              <input
                type="checkbox"
                aria-label="Select all on this page"
                checked={allSelected}
                // Mixed has no attribute; it is the element's own state.
                ref={(box) => {
                  if (box)
                    box.indeterminate = selected.length > 0 && !allSelected
                }}
                onChange={() => {
                  onSelect(allSelected ? [] : data.map(({ id }) => id))
                }}
                className={checkboxClass}
              />
            </th>
            <th scope="col" className={`${headClass} w-28 md:max-lg:w-16`}>
              Date
            </th>
            <th scope="col" className={headClass}>
              <span className="lg:hidden">Description and tags</span>
              <span className="max-lg:hidden">Description</span>
            </th>
            <th scope="col" className={`${headClass} max-lg:hidden`}>
              Tags
            </th>
            <th scope="col" className={`${headClass} text-right`}>
              Amount
            </th>
            <th scope="col" className={`${headClass} w-28 md:max-lg:w-24`}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {data.map((transaction) => (
            <tr
              key={transaction.id}
              className={
                selected.includes(transaction.id)
                  ? 'bg-accent-tint/60'
                  : 'hover:bg-white/4'
              }
            >
              <td className={`${cellClass} pr-0 max-lg:hidden`}>
                <input
                  id={selectBoxId(transaction.id)}
                  type="checkbox"
                  aria-label={`Select ${rowLabel(transaction)}`}
                  checked={selected.includes(transaction.id)}
                  onChange={() => {
                    toggle(transaction.id)
                  }}
                  className={checkboxClass}
                />
              </td>
              <td className={`${cellClass} whitespace-nowrap text-text-muted`}>
                {date(transaction.date)}
              </td>
              <td className={`${cellClass} wrap-anywhere`}>
                {/* Tablet stacks the tags under the description; desktop gives them a column. */}
                <div className="flex flex-col gap-1.5">
                  <div>
                    {transaction.description || (
                      <span className="text-text-muted">No description</span>
                    )}
                    {transaction.subscription && (
                      <div className={fromSubscriptionClass}>
                        From a subscription
                      </div>
                    )}
                  </div>
                  <div className="lg:hidden">{tags(transaction)}</div>
                </div>
              </td>
              <td className={`${cellClass} py-2.5 max-lg:hidden`}>
                {tags(transaction)}
              </td>
              <td className={`${cellClass} text-right`}>
                <Amount transaction={transaction} currency={currency} />
              </td>
              <td className={`${cellClass} py-0 text-right whitespace-nowrap`}>
                <button
                  id={rowControlId('edit', transaction.id)}
                  type="button"
                  aria-label={`Edit transaction ${rowLabel(transaction)}`}
                  onClick={() => {
                    onEdit(transaction, 'edit')
                  }}
                  className={rowButtonClass}
                >
                  {icon(editPath)}
                </button>
                <button
                  id={rowControlId('delete', transaction.id)}
                  type="button"
                  aria-label={`Delete transaction ${rowLabel(transaction)}`}
                  onClick={() => {
                    onDelete(transaction, 'delete')
                  }}
                  className={rowButtonClass}
                >
                  {icon(deletePath)}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* A table row has no room on a phone, so the row itself opens the edit sheet. */}
      <div className="rounded-[20px] bg-surface pr-1 pl-3 md:hidden">
        <ul aria-label="Transactions" className="m-0 list-none p-0">
          {data.map((transaction) => (
            <li
              key={transaction.id}
              className="relative flex min-h-18 items-center gap-1 border-t border-divider first:border-t-0"
            >
              <button
                id={rowControlId('row', transaction.id)}
                type="button"
                onClick={() => {
                  onEdit(transaction, 'row')
                }}
                className="flex min-w-0 flex-1 cursor-pointer flex-col justify-center self-stretch rounded-xl border-0 bg-transparent py-2.5 pl-1 text-left text-[15px] text-text hover:bg-white/4"
              >
                {/* Wraps, so an amount too wide to sit beside the description drops under it, inside the card. */}
                <span className="flex flex-wrap items-baseline gap-x-3">
                  {/* The date tells rows apart, so only the description gives way. */}
                  <span className="flex min-w-0 flex-[1_1_7rem] items-baseline gap-1 font-medium">
                    <span className="min-w-0 truncate">
                      {transaction.description || (
                        <span className="font-normal text-text-muted">
                          No description
                        </span>
                      )}
                    </span>{' '}
                    <span className="flex-none font-normal whitespace-nowrap text-text-muted">
                      · {date(transaction.date)}
                    </span>
                  </span>
                  <span className="ml-auto">
                    <Amount transaction={transaction} currency={currency} />
                  </span>
                </span>
                <span className="mt-1.5 flex min-w-0 items-center gap-2">
                  {transaction.subscription && (
                    <span className={`flex-none ${fromSubscriptionClass}`}>
                      From a subscription
                    </span>
                  )}
                  <TagChipsPreview tags={transaction.tags} />
                </span>
              </button>
              <Menu
                label={`Actions for ${rowLabel(transaction)}`}
                triggerId={rowControlId('menu', transaction.id)}
                triggerLabel={`Actions for ${rowLabel(transaction)}`}
                triggerClassName="inline-flex size-11 flex-none press cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-text-muted aria-expanded:bg-white/10"
                trigger={
                  <svg
                    aria-hidden="true"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="currentColor"
                  >
                    <circle cx="3" cy="8" r="1.4" />
                    <circle cx="8" cy="8" r="1.4" />
                    <circle cx="13" cy="8" r="1.4" />
                  </svg>
                }
                panelClassName={`absolute top-[calc(100%+4px)] right-0 z-20 box-border w-[200px] rounded-2xl p-1.5 ${floatingClass}`}
              >
                {(close) => (
                  <>
                    <button
                      {...menuItemProps}
                      type="button"
                      onClick={() => {
                        close()
                        onEdit(transaction, 'row')
                      }}
                      className={`${menuItemClass} text-[16px] text-text`}
                    >
                      {icon(editPath)}
                      Edit
                    </button>
                    <button
                      {...menuItemProps}
                      type="button"
                      onClick={() => {
                        close()
                        onDelete(transaction, 'menu')
                      }}
                      className={`${menuItemClass} text-[16px] text-danger`}
                    >
                      {icon(deletePath)}
                      Delete
                    </button>
                  </>
                )}
              </Menu>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-text-muted md:px-4 md:py-3">
        <span className="max-md:hidden">{count} · newest first</span>
        <span className="flex flex-auto items-center justify-between gap-2 md:flex-none">
          <span className="text-center">
            <span>
              Page {meta.page} of {meta.total_pages}
            </span>
            <span className="md:hidden"> · {count}</span>
          </span>
          <button
            type="button"
            aria-label="Previous page"
            disabled={meta.page <= 1}
            onClick={() => {
              onPage(meta.page - 1)
            }}
            className={`${pageButtonClass} max-md:order-first`}
          >
            {chevron('M7.5 2.5 4 6l3.5 3.5')}
          </button>
          <button
            type="button"
            aria-label="Next page"
            disabled={meta.page >= meta.total_pages}
            onClick={() => {
              onPage(meta.page + 1)
            }}
            className={pageButtonClass}
          >
            {chevron('M4.5 2.5 8 6l-3.5 3.5')}
          </button>
        </span>
      </div>
    </div>
  )
}

const editPath = 'M10.5 2.5l3 3L6 13H3v-3z'
const deletePath = 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.75 8.5h5.5l.75-8.5'

const chevron = (path: string) => (
  <svg
    aria-hidden="true"
    width="12"
    height="12"
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={path} />
  </svg>
)

const icon = (path: string) => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={path} />
  </svg>
)
