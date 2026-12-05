import type { components } from '@/api/schema'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import {
  insightCaption,
  insightSubline,
  insightTitle,
} from '@/features/insights/insightWords'
import { formatAmount, formatNet } from '@/lib/money'

type Insight = components['schemas']['Insight']
type Currency = components['schemas']['Currency']
type NamedTag = { id: number; name: string }

// The boards' Insights card: 24 px corners, padded 24/32 from a tablet up and 20 on a phone.
export const insightCardClass =
  'flex flex-col rounded-3xl bg-surface p-[20px] md:px-8 md:py-6'

// The answer to the last run plan, worded from the answer's own plan, so a result kept while the next one runs keeps its words.
export function ResultCard({
  insight,
  stale,
  failed,
  onRetry,
  tags,
  currency,
}: {
  insight: Insight | undefined
  // The previous answer, shown while the next run loads.
  stale: boolean
  failed: boolean
  onRetry: () => void
  tags: readonly NamedTag[]
  currency: Currency
}) {
  // One region throughout, so its name and place hold while it loads, fails or answers.
  return (
    <section
      aria-label="Result"
      aria-busy={!failed && (insight === undefined || stale)}
      className={`${insightCardClass} gap-5 transition-opacity ${stale ? 'opacity-60' : ''}`}
    >
      {failed ? (
        <RetryAlert onRetry={onRetry}>Couldn’t run this insight.</RetryAlert>
      ) : insight === undefined ? (
        <ResultLoading />
      ) : (
        <Answer insight={insight} tags={tags} currency={currency} />
      )}
    </section>
  )
}

function Answer({
  insight,
  tags,
  currency,
}: {
  insight: Insight
  tags: readonly NamedTag[]
  currency: Currency
}) {
  const { plan, total } = insight
  const figure =
    plan.metric === 'net'
      ? formatNet(total, currency)
      : formatAmount(total, currency)
  // The number never breaks inside; on a narrow card the code moves to the next line.
  const codeAt = figure.lastIndexOf(' ')
  return (
    <>
      <div className="flex flex-col gap-0.5">
        <h2 className={sectionTitleClass}>{insightTitle(plan, tags)}</h2>
        <span className="text-[13px] text-text-muted">
          {insightCaption(insight.from, insight.to, insight.transaction_count)}
        </span>
      </div>
      <div className="flex flex-col gap-0.5">
        <div className="text-[40px] leading-[1.08] font-bold tracking-[-0.024em] tabular-nums">
          <span className="whitespace-nowrap">{figure.slice(0, codeAt)}</span>{' '}
          {figure.slice(codeAt + 1)}
        </div>
        <div className="text-[13px] text-text-muted">
          {insightSubline(plan, tags)}
        </div>
      </div>
      {insight.transaction_count === 0 && (
        <p className="m-0 text-text-muted">No transactions match this plan.</p>
      )}
    </>
  )
}

// The card's shape without figures: a title, a caption and the figure; no spinner.
function ResultLoading() {
  return (
    <>
      <span className="sr-only">Running this insight</span>
      <div aria-hidden="true" className="flex flex-col gap-2">
        <span className="block h-5 w-[30%] rounded-[7px] bg-white/7" />
        <span className="block h-3.5 w-[45%] rounded-[7px] bg-white/7" />
      </div>
      <span
        aria-hidden="true"
        className="block h-10 w-[40%] rounded-[7px] bg-white/7"
      />
    </>
  )
}
