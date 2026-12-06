import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import type { components } from '@/api/schema'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import {
  BrokenPinnedTile,
  PinnedInsightTile,
  pinnedTileClass,
} from '@/features/insights/PinnedInsightTile'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'
import { tagQueries } from '@/features/tags/tagQueries'

type Currency = components['schemas']['Currency']

// Main's "Pinned insights": each pinned insight as a tile in pin order (the API's), each running its own result.
// Names come from the tag list the add dialog already loads, so the section costs one list plus a result per tile.
export function PinnedInsights({ currency }: { currency: Currency }) {
  const list = useQuery(savedInsightQueries.list())
  const tagList = useQuery(tagQueries.list())
  const pins = list.data?.data.filter((saved) => saved.pinned)
  return (
    <section aria-labelledby="dashboard-pinned" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4 px-2">
        <h2 id="dashboard-pinned" className={sectionTitleClass}>
          Pinned insights
        </h2>
        <Link
          to="/insights"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-accent no-underline"
        >
          All insights
        </Link>
      </div>
      {pins?.length === 0 ? (
        <NothingPinned />
      ) : list.isLoadingError ? (
        <div className={pinnedTileClass}>
          <RetryAlert onRetry={() => void list.refetch()}>
            Couldn’t load your pinned insights.
          </RetryAlert>
        </div>
      ) : (
        <div
          aria-busy={!pins}
          className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] gap-6"
        >
          {pins
            ? pins.map((saved) =>
                saved.broken ? (
                  <BrokenPinnedTile
                    key={saved.id}
                    saved={saved}
                    broken={saved.broken}
                  />
                ) : (
                  <PinnedInsightTile
                    key={saved.id}
                    saved={saved}
                    tagList={tagList}
                    currency={currency}
                  />
                ),
              )
            : [0, 1].map((at) => <TileLoading key={at} />)}
          {!pins && <span className="sr-only">Loading pinned insights</span>}
        </div>
      )}
    </section>
  )
}

// StatesEmpty's "Dashboard · nothing pinned".
function NothingPinned() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-white/22 p-5 text-center md:p-8">
      <h3 className="m-0 text-[17px] leading-[1.25] font-[650] tracking-[-0.008em]">
        Pin an insight to see it here
      </h3>
      <p className="m-0 max-w-[340px] text-text-muted">
        Ask a question in Insights, save it, then pin it. Up to four show here
        with their full chart or table.
      </p>
      <Link
        to="/insights"
        className="mt-1 inline-flex min-h-11 items-center rounded-full bg-accent/16 px-5 text-sm font-[650] text-accent no-underline"
      >
        Open Insights
      </Link>
    </div>
  )
}

// A tile's shape before the list is in: a name, a summary and a figure.
function TileLoading() {
  return (
    <div aria-hidden="true" className={pinnedTileClass}>
      <span className="block h-4.5 w-[40%] rounded-[7px] bg-white/7" />
      <span className="block h-3.5 w-[65%] rounded-[7px] bg-white/7" />
      <span className="block h-8 w-[45%] rounded-[7px] bg-white/7" />
    </div>
  )
}
