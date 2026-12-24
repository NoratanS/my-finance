import { Link } from 'react-router'
import type { components } from '@/api/schema'
import { segmentButtonClass } from '@/components/ui/buttonStyles'
import {
  type InsightPlan,
  splitTagLimit,
} from '@/features/insights/insightAddress'
import { TagFilterPicker } from '@/features/tags/TagFilterPicker'
import { aToZ } from '@/lib/tagOrder'

type Tag = components['schemas']['Tag']
type Group = { id: number; name: string }
type Split = Pick<InsightPlan, 'split' | 'group_id' | 'split_tag_ids'>

// The Plan's Split by controls: Nothing, Tag group (its select, its tags as chips and a way to edit it), Tags I pick
// (a picker of up to 8, counted) or All tags (however many, new ones included). Untagged transactions carry no tag to split by, so Untagged only holds it at Nothing
// (grilling 18); with no group or no tag there is nothing to pick (grilling 72, 73). Picks are kept while another
// split is tried, and sent only with Tags I pick.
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
  // Given the latest split, which a quick second pick may not have rendered yet.
  onChange: (update: (latest: Split) => Split) => void
}) {
  const group = groups.find((each) => each.id === value.group_id)
  // An empty group shows no chips: its split has only the rest row.
  const members = aToZ(tags.filter((tag) => tag.group_id === group?.id))
  const options = [
    { label: 'Nothing', split: 'none', off: untagged },
    {
      label: 'Tag group',
      split: 'group',
      off: untagged || groups.length === 0,
    },
    { label: 'Tags I pick', split: 'tags', off: untagged || tags.length === 0 },
    {
      label: 'All tags',
      split: 'all_tags',
      off: untagged || tags.length === 0,
    },
  ] as const
  return (
    <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-2.5">
      <div
        role="group"
        aria-label="Split by"
        className="inline-flex flex-wrap self-start rounded-xl bg-surface-2 p-[3px] max-md:grid max-md:w-full max-md:grid-cols-2"
      >
        {options.map(({ label, split, off }) => (
          <button
            key={label}
            type="button"
            aria-pressed={value.split === split}
            disabled={off}
            onClick={() => {
              onChange((latest) => ({
                ...latest,
                split,
                group_id:
                  split === 'group'
                    ? (latest.group_id ?? groups[0]?.id ?? null)
                    : null,
              }))
            }}
            className={`${segmentButtonClass} px-3.5 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 max-md:px-1`}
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
              const group_id = Number(event.target.value)
              onChange((latest) => ({ ...latest, split: 'group', group_id }))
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
      {value.split === 'all_tags' && (
        <span className="text-[13px] text-text-muted">
          Each tag used in this range gets its own row. Tags you add later join
          in.
        </span>
      )}
      {value.split === 'tags' && (
        <div className="relative flex flex-wrap items-center gap-2">
          <TagFilterPicker
            tags={[...tags]}
            value={value.split_tag_ids}
            onChange={(update) => {
              onChange((latest) => ({
                ...latest,
                split_tag_ids: update(latest.split_tag_ids),
              }))
            }}
            disabled={false}
            removeLabel={(name) => `Remove split tag ${name}`}
            pickedOrder
            addLabel="Add a tag to split by"
            limit={splitTagLimit}
            label="Split by tag"
            hint="Each picked tag gets its own row."
          />
          <span className="text-[13px] text-text-muted">
            {`${String(value.split_tag_ids.length)} of ${String(splitTagLimit)}`}
          </span>
        </div>
      )}
    </div>
  )
}
