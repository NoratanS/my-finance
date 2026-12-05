import { Link } from 'react-router'
import type { components } from '@/api/schema'
import { segmentButtonClass } from '@/components/ui/buttonStyles'
import type { InsightPlan } from '@/features/insights/insightAddress'
import { aToZ } from '@/lib/tagOrder'

type Tag = components['schemas']['Tag']
type Group = { id: number; name: string }
type Split = Pick<InsightPlan, 'split' | 'group_id'>

// The Plan's Split by controls: Nothing or Tag group, and with a group its select, its tags as chips and a way to
// edit it. Untagged transactions carry no tag to split by, so Untagged only holds it at Nothing (grilling 18);
// with no group there is nothing to pick (grilling 73).
export function PlanSplitRow({
  value,
  untagged,
  tags,
  groups,
  onChange,
}: {
  value: Split
  untagged: boolean
  tags: readonly Tag[]
  groups: readonly Group[]
  onChange: (split: Split) => void
}) {
  const group = groups.find((each) => each.id === value.group_id)
  // An empty group shows no chips: its split has only the rest row.
  const members = aToZ(tags.filter((tag) => tag.group_id === group?.id))
  const options = [
    {
      label: 'Nothing',
      split: { split: 'none', group_id: null },
      off: untagged,
    },
    {
      label: 'Tag group',
      split: {
        split: 'group',
        group_id: value.group_id ?? groups[0]?.id ?? null,
      },
      off: untagged || groups.length === 0,
    },
  ] as const
  return (
    <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-2.5">
      <div
        role="group"
        aria-label="Split by"
        className="inline-flex flex-wrap self-start rounded-xl bg-surface-2 p-[3px]"
      >
        {options.map(({ label, split, off }) => (
          <button
            key={label}
            type="button"
            aria-pressed={value.split === split.split}
            disabled={off}
            onClick={() => {
              onChange(split)
            }}
            className={`${segmentButtonClass} px-3.5 disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {label}
          </button>
        ))}
      </div>
      {groups.length === 0 && (
        <span className="text-[13px] text-text-muted">
          No groups yet.{' '}
          <Link to="/tags" className="text-accent no-underline">
            Create one on the Tags page.
          </Link>
        </span>
      )}
      {value.split === 'group' && group && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Tag group"
            value={group.id}
            onChange={(event) => {
              onChange({ split: 'group', group_id: Number(event.target.value) })
            }}
            className="min-h-11 cursor-pointer rounded-xl border border-transparent bg-surface-2 px-3 font-semibold text-text field max-md:text-base"
          >
            {groups.map((each) => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
          </select>
          {members.length > 0 && (
            <ul
              aria-label={`Tags in ${group.name}`}
              className="m-0 flex list-none flex-wrap gap-2 p-0"
            >
              {members.map((tag) => (
                <li
                  key={tag.id}
                  className="inline-flex min-h-7 items-center rounded-full bg-surface-2 px-2.5 text-[13px]"
                >
                  {tag.name}
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/tags"
            className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-accent no-underline"
          >
            Edit group
          </Link>
        </div>
      )}
    </div>
  )
}
