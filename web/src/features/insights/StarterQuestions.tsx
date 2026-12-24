import { useQueries } from '@tanstack/react-query'
import type { components } from '@/api/schema'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import {
  defaultPlan,
  type InsightPlan,
  splitTagLimit,
} from '@/features/insights/insightAddress'
import { insightQueries } from '@/features/insights/insightQueries'

type Tag = components['schemas']['Tag']
type Insight = components['schemas']['Insight']
type Group = { id: number; name: string }

type Starter = {
  question: string
  example: string
  // The plan it fills, or why not when the ledger lacks its tags or group.
  plan: InsightPlan | undefined
  needs: string
}

const needsOne = 'Needs a tag with spending in the last 3 months.'
const needsTwo = 'Needs two tags with spending in the last 3 months.'
const needsShared = 'Needs two tags on the same transactions.'
const needsOtherGroup =
  'Needs a tag whose transactions also carry another group’s tag.'

// The tags with spend over the last 3 months, most spent first.
const spending = (tags: readonly Tag[]) =>
  tags
    .filter((tag) => tag.expense > 0)
    .toSorted((a, b) => b.expense - a.expense)

// How many of the top spending tags are looked at: the top one is often one that stands alone, like Rent.
const probed = 3

// Each of the top spending tags' spend split by the other spending tags: which of them share its transactions, so the two
// starters about shared transactions fill plans with rows.
function sharedPlans(tags: readonly Tag[]): InsightPlan[] {
  const ranked = spending(tags)
  return ranked.slice(0, probed).flatMap((tag) => {
    const others = ranked.filter((other) => other.id !== tag.id)
    return others.length === 0
      ? []
      : [
          {
            ...defaultPlan,
            tag_ids: [tag.id],
            split: 'tags' as const,
            split_tag_ids: others
              .slice(0, splitTagLimit)
              .map((other) => other.id),
          },
        ]
  })
}

// A probed tag, and the tags sharing its transactions, most shared spend first.
function sharing(tags: readonly Tag[], shared: Insight) {
  const base = tags.find((tag) => tag.id === shared.plan.tag_ids[0])
  const partners = shared.series
    .filter((each) => each.kind === 'tag' && each.total > 0)
    .toSorted((a, b) => b.total - a.total)
    .flatMap((each) => tags.filter((tag) => tag.id === each.tag?.id))
  return base ? [{ base, partners }] : []
}

// Grilling 92's five, in the board's order; "What goes with a tag?" and "Top tags this month" are cut with "Every other
// tag" (grilling 2). `tags` carry their spend over the last 3 months; only a tag with some is a top tag. `shared` holds
// the top tags' splits by the others, in spend order; a starter about shared transactions takes the first with a row of
// spend that fits it.
function starters(
  tags: readonly Tag[],
  groups: readonly Group[],
  shared: readonly Insight[],
  checkNotice: string | undefined,
): Starter[] {
  const ranked = spending(tags)
  const [first, second] = ranked
  const notice =
    checkNotice ??
    (ranked.length > probed ? 'No match among the tags checked.' : undefined)
  const two = first && second ? [first.id, second.id] : undefined
  const found = shared.flatMap((each) => sharing(tags, each))
  const pair = found.find(({ partners }) => partners.length > 0)
  const split = found.flatMap(({ base, partners }) =>
    partners
      .flatMap((tag) =>
        groups.filter(
          (group) => group.id === tag.group_id && group.id !== base.group_id,
        ),
      )
      .slice(0, 1)
      .map((group) => ({ base, group })),
  )[0]
  return [
    {
      question: 'How much do I spend on one tag?',
      example: 'One tag, monthly, last 12 months.',
      plan: first && {
        ...defaultPlan,
        tag_ids: [first.id],
        interval: 'month',
        range: 'last_12_months',
      },
      needs: needsOne,
    },
    {
      question: "Where does a tag's money go?",
      example: 'One tag split by a group, like Food by Shops.',
      plan: split && {
        ...defaultPlan,
        tag_ids: [split.base.id],
        split: 'group',
        group_id: split.group.id,
      },
      needs: first ? (notice ?? needsOtherGroup) : needsOne,
    },
    {
      question: 'Which of two tags costs more?',
      example: 'Two tags I pick, monthly: Lidl vs Biedronka.',
      plan: two && {
        ...defaultPlan,
        split: 'tags',
        split_tag_ids: two,
        interval: 'month',
      },
      needs: needsTwo,
    },
    {
      question: 'What do two tags cost together?',
      example: 'Transactions carrying both, like Alcohol and Party.',
      plan: pair && {
        ...defaultPlan,
        tag_ids: [
          pair.base.id,
          ...pair.partners.slice(0, 1).map((tag) => tag.id),
        ],
        interval: 'month',
      },
      needs: two ? (notice ?? needsShared) : needsTwo,
    },
    {
      question: 'Income vs spending',
      example: 'No tags, monthly, last 12 months.',
      plan: {
        ...defaultPlan,
        metric: 'net',
        interval: 'month',
        range: 'last_12_months',
      },
      needs: '',
    },
  ]
}

// The board's "Start from a question": each row fills the Plan's draft and doesn't run (grilling 92). A starter whose
// tags or group the ledger lacks is disabled, its example kept so it still says what it would ask, and a line says what
// it needs. Until the tags load they are all off; if the load fails, the page's retry stands in for them.
export function StarterQuestions({
  tags,
  groups,
  failed,
  answer,
  onRetry,
  onPick,
}: {
  tags: readonly Tag[] | undefined
  groups: readonly Group[]
  failed: boolean
  answer: 'waiting' | 'ready' | 'unavailable'
  onRetry: () => void
  onPick: (plan: InsightPlan) => void
}) {
  const checks = useQueries({
    queries: sharedPlans(tags ?? []).map((plan) => ({
      ...insightQueries.result(plan),
      enabled: answer === 'ready',
      // Reuse checks across runs until a ledger change invalidates them.
      staleTime: Infinity,
      placeholderData: undefined,
    })),
  })
  const shared = checks.flatMap((query) => (query.data ? [query.data] : []))
  const checking =
    answer !== 'unavailable' && checks.some((query) => query.isPending)
  const checkNotice = checking
    ? 'Checking for shared transactions…'
    : shared.length < checks.length
      ? 'Couldn’t check for shared transactions.'
      : undefined
  return (
    <section
      aria-labelledby="starters-heading"
      // The board pads this card 24/20/12 so its rows' own 12 px inset lines the text up with the other cards' (32, 20 on a phone).
      className="flex flex-col gap-2 rounded-3xl bg-surface px-2 pt-5 pb-2 md:px-5 md:pt-6 md:pb-3"
    >
      <div className="flex flex-col gap-0.5 px-3">
        <h2 id="starters-heading" className={sectionTitleClass}>
          Start from a question
        </h2>
        <span className="text-[13px] text-text-muted">
          Each one fills the plan. Tweak, run, save.
        </span>
      </div>
      {failed ? (
        <div className="px-3 pb-3">
          <RetryAlert onRetry={onRetry}>Couldn’t load your tags.</RetryAlert>
        </div>
      ) : (
        <ul
          className="m-0 flex list-none flex-col p-0"
          aria-busy={tags === undefined}
        >
          {starters(tags ?? [], groups, shared, checkNotice).map(
            ({ question, example, plan, needs }) => (
              <li key={question}>
                <button
                  type="button"
                  disabled={plan === undefined}
                  onClick={() => {
                    if (plan) onPick(plan)
                  }}
                  className="flex min-h-11 w-full cursor-pointer flex-col gap-0.5 rounded-xl border-0 bg-transparent px-3 py-2.5 text-left text-text hover:bg-white/6 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                >
                  <span className="font-medium">{question}</span>
                  <span className="text-[13px] text-text-muted">{example}</span>
                  {tags && !plan && (
                    <span className="text-[13px] text-text-muted">{needs}</span>
                  )}
                </button>
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  )
}
