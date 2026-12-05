import { countOf } from '@/lib/countOf'
import type { CountLine } from '@/features/tags/tagDependents'

// The confirmations' tally, one panel as the boards draw it: how many of each, then what happens to them.
export function CountRows({ lines }: { lines: CountLine[] }) {
  if (lines.length === 0) return null
  return (
    <ul className="m-0 flex list-none flex-col rounded-2xl bg-surface-2 px-4 py-1">
      {lines.map((line) => (
        <li
          key={line.noun}
          className="flex justify-between gap-3 border-divider py-2.5 not-first:border-t"
        >
          <span>{countOf(line.count, line.noun)}</span>
          <span className="text-right text-text-muted">{line.says}</span>
        </li>
      ))}
    </ul>
  )
}
