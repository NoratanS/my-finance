import { Link } from 'react-router'
import type { components } from '@/api/schema'
import { AmountFigure, anyLongFigure } from '@/components/ui/AmountFigure'
import { TagDot } from '@/features/tags/TagDot'
import { tagsPageSearch } from '@/features/tags/tagsAddress'
import type { TagPeriod } from '@/features/tags/tagPeriods'
import { formatAmount } from '@/lib/money'
import { countOf } from '@/lib/countOf'

type Currency = components['schemas']['Currency']
type Tag = components['schemas']['Tag']

// A tag's card on the page, found by the id it carries; focus goes here after a dialog acts on the tag.
export const tagCard = (id: number) =>
  document.querySelector<HTMLElement>(`[data-tag-id="${String(id)}"]`) ??
  undefined

// The card after this tag's in reading order, while the tag's own card is still there.
export function tagCardAfter(id: number) {
  const cards = [...document.querySelectorAll<HTMLElement>('[data-tag-id]')]
  const at = cards.findIndex((card) => card.dataset.tagId === String(id))
  return at < 0 ? undefined : cards[at + 1]
}

// One line, shrinking with a narrow card (two to a phone row) so 999 999,99 PLN still fits.
const totalClass =
  'text-[length:min(1.25rem,11cqi)] leading-[1.2] font-[650] tracking-[-0.012em] whitespace-nowrap tabular-nums'

// A longer figure takes a smaller step, so its digits fit the line and its code wraps under them; never
// below the body size from a tablet up, its section's cards being wider there (TagSections).
function Total({
  figure,
  currency,
  className = '',
}: {
  figure: string
  currency: Currency
  className?: string
}) {
  if (!anyLongFigure([figure], currency))
    return <span className={`${totalClass} ${className}`}>{figure}</span>
  return (
    <AmountFigure
      className={`text-[length:min(1.25rem,9cqi)] leading-[1.2] font-[650] tracking-[-0.012em] md:text-[length:max(0.9375rem,min(1.25rem,9cqi))] ${className}`}
    >
      {figure}
    </AmountFigure>
  )
}

// The board's tag card: what it cost, a green + for what it earned, and how many transactions over the period.
// A link that selects the tag, or closes its details when it is the selected one.
export function TagCard({
  tag,
  currency,
  period,
  selected,
  onDrag,
}: {
  tag: Tag
  currency: Currency
  period: TagPeriod
  selected: boolean
  // Told when a drag of the card starts, and when it ends wherever it was dropped.
  onDrag: (dragging: boolean) => void
}) {
  const incomeOnly = tag.expense === 0 && tag.income > 0
  const expense = formatAmount(tag.expense, currency)
  const income = formatAmount(tag.income, currency, 'income')
  return (
    <li className="flex">
      <Link
        to={{ search: tagsPageSearch(period, selected ? undefined : tag.id) }}
        aria-current={selected || undefined}
        // Where focus returns when the tablet's details sheet closes, or after a delete or merge (tagCard).
        data-tag-id={tag.id}
        // The pointer's way into a group; by keyboard it is the Group field in the details.
        draggable
        onDragStart={(event) => {
          // A link drags as a copy of its address unless told otherwise.
          event.dataTransfer.effectAllowed = 'move'
          onDrag(true)
        }}
        onDragEnd={() => {
          onDrag(false)
        }}
        className="@container flex flex-auto flex-col gap-0.5 rounded-[20px] bg-surface px-5 py-4 text-text no-underline hover:bg-surface-hover aria-[current=true]:shadow-[inset_0_0_0_2px_var(--color-accent)]"
      >
        <span className="inline-flex items-center gap-2.5 font-semibold wrap-anywhere">
          <TagDot colour={tag.colour} />
          {tag.name}
        </span>
        {incomeOnly ? (
          <Total figure={income} currency={currency} className="text-income" />
        ) : (
          <>
            <Total figure={expense} currency={currency} />
            {tag.income > 0 && (
              <span className="text-sm font-semibold whitespace-nowrap text-income tabular-nums">
                {income}
              </span>
            )}
          </>
        )}
        <span className="text-[13px] text-text-muted">
          {countOf(tag.transaction_count, 'transaction')}
        </span>
      </Link>
    </li>
  )
}
