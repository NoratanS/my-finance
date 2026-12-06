import type { components } from '@/api/schema'

type Currency = components['schemas']['Currency']

// From "+1 000 000,00" on, a figure is too wide for a card's usual layout beside the others.
const longFigure = 12

// Whether any formatted amount here is that long, not counting its currency code.
export const anyLongFigure = (figures: string[], currency: Currency) =>
  figures.some((figure) => figure.length - ` ${currency}`.length > longFigure)

// A formatted amount that wraps only before its currency code, never between digit groups.
export function AmountFigure({
  children,
  className = '',
}: {
  children: string
  className?: string
}) {
  const codeAt = children.lastIndexOf(' ')
  return (
    <span className={`tabular-nums ${className}`}>
      <span className="whitespace-nowrap">{children.slice(0, codeAt)}</span>{' '}
      <span className="whitespace-nowrap">{children.slice(codeAt + 1)}</span>
    </span>
  )
}
