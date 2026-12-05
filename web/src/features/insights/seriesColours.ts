import type { components } from '@/api/schema'
import { type TagColour, tagColours } from '@/features/tags/tagColours'

type Series = components['schemas']['InsightSeries']

// The rest row's grey, from the Insights board: never a tag colour, so it can't pass for one.
export const restColour = '#6b6b75'

const palette = Object.keys(tagColours) as TagColour[]

// Each series' colour in a chart: the accent unsplit, grey for the rest, and a tag's own colour unless an earlier series
// already has it. A tag with no colour, or a clashing one, takes the first of the 8 that no series' tag has and none was
// given yet, cycling once all are taken, so series always differ while the palette lasts.
export function seriesColours(series: readonly Series[]) {
  const own = new Set(series.map((each) => each.tag?.colour))
  const given = new Set<TagColour>()
  let cycled = 0
  const nextFree = () => {
    const free = palette.find(
      (colour) => !own.has(colour) && !given.has(colour),
    )
    if (free) return free
    cycled += 1
    return palette[(cycled - 1) % palette.length] ?? 'lavender'
  }
  return series.map((each) => {
    if (each.kind === 'all') return 'var(--color-accent)'
    if (each.kind === 'rest' || !each.tag) return restColour
    const wanted = each.tag.colour
    const colour = wanted && !given.has(wanted) ? wanted : nextFree()
    given.add(colour)
    return tagColours[colour].hex
  })
}
