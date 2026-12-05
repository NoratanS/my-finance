import type { components } from '@/api/schema'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import {
  defaultPlan,
  type InsightPlan,
} from '@/features/insights/insightAddress'

type Tag = components['schemas']['Tag']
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

// Grilling 92's five, in the board's order; "What goes with a tag?" and "Top tags this month" are cut with "Every other
// tag" (grilling 2). `tags` carry their spend over the last 3 months; only a tag with some is a top tag.
function starters(tags: readonly Tag[], groups: readonly Group[]): Starter[] {
  const [first, second] = tags
    .filter((tag) => tag.expense > 0)
    .toSorted((a, b) => b.expense - a.expense)
  const elsewhere = groups.find((group) => group.id !== first?.group_id)
  const two = first && second ? [first.id, second.id] : undefined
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
      plan: first &&
        elsewhere && {
          ...defaultPlan,
          tag_ids: [first.id],
          split: 'group',
          group_id: elsewhere.id,
        },
      needs: first
        ? 'Needs a tag group that doesn’t hold your top tag.'
        : needsOne,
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
      plan: two && { ...defaultPlan, tag_ids: two, interval: 'month' },
      needs: needsTwo,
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
  onRetry,
  onPick,
}: {
  tags: readonly Tag[] | undefined
  groups: readonly Group[]
  failed: boolean
  onRetry: () => void
  onPick: (plan: InsightPlan) => void
}) {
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
          {starters(tags ?? [], groups).map(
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
