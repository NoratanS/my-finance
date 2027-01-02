import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { isTagNotFound } from '@/api/client'
import type { components } from '@/api/schema'
import {
  ghostButtonClass,
  tintedButtonClass,
} from '@/components/ui/buttonStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { splitTagLimit } from '@/features/insights/insightAddress'
import { formerTitle, insightTitle } from '@/features/insights/insightWords'
import { insightCardClass } from '@/features/insights/ResultCard'
import { useEditSavedInsight } from '@/features/insights/useEditSavedInsight'
import { suggestedName } from '@/features/insights/useInsightName'
import { TagDot } from '@/features/tags/TagDot'
import { TagFilterPicker } from '@/features/tags/TagFilterPicker'

type Tag = components['schemas']['Tag']
type Group = { id: number; name: string }
type InsightPlan = components['schemas']['InsightPlan']
type SavedInsight = components['schemas']['SavedInsight']
type BrokenPlan = components['schemas']['BrokenPlan']

const and = new Intl.ListFormat('en', { type: 'conjunction' })
const quoted = (names: readonly string[]) =>
  and.format(names.map((name) => `“${name}”`))

// A split by tags with none left splits by nothing, as the Plan's Run would send it.
const settled = (plan: InsightPlan): InsightPlan =>
  plan.split === 'tags' && plan.split_tag_ids.length === 0
    ? { ...plan, split: 'none' }
    : plan

// "the tag Party", "the tags Party and Disco", "the group Shops", or both, as the card's subline names them.
export function deletedWords(broken: BrokenPlan) {
  const tags = [
    ...new Set([...(broken.tags ?? []), ...(broken.split_tags ?? [])]),
  ]
  const parts = [
    ...(tags.length > 0
      ? [`the ${tags.length === 1 ? 'tag' : 'tags'} ${and.format(tags)}`]
      : []),
    ...(broken.group ? [`the group ${broken.group.name}`] : []),
  ]
  const one = tags.length + (broken.group ? 1 : 0) === 1
  return `${parts.join(' and ')} ${one ? 'was' : 'were'} deleted`
}

// The board's "Saved insight with a deleted tag / group": the plan as chips with the dead ones dashed, an alert naming what
// went with its one-click fixes, and Run off until one is saved (grilling 62–64). A tag and a group both gone are fixed one
// after the other, tags first, and saved once whole: the API checks the whole plan and clears all of broken.
export function BrokenPlanAlert({
  saved,
  broken,
  tags,
  groups,
  onFixed,
}: {
  saved: SavedInsight
  broken: BrokenPlan
  tags: readonly Tag[]
  groups: readonly Group[]
  onFixed: () => void
}) {
  const fix = useEditSavedInsight(onFixed)
  const fixOnce = useOneAtATime(fix.mutateAsync)
  // The tags part, fixed and held while the group part is still to fix.
  const [held, setHeld] = useState<InsightPlan>()
  const [choosing, setChoosing] = useState<'tag' | 'group'>()
  const titleId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const plan = held ?? saved.query
  const deadTags = held
    ? []
    : [...new Set([...(broken.tags ?? []), ...(broken.split_tags ?? [])])]
  const part = deadTags.length > 0 ? 'tags' : 'group'
  // A pick takes the dead tag's place: in Tagged if Tagged lost one, else in Split by.
  const list = (broken.tags ?? []).length > 0 ? 'tag_ids' : 'split_tag_ids'
  const group = broken.group
  const former = (group?.tag_ids ?? []).flatMap((id) =>
    tags.filter((tag) => tag.id === id),
  )
  const splitByFormer =
    former.length >= 1 && former.length <= splitTagLimit
      ? former.length === 1
        ? 'Split by this tag'
        : `Split by these ${String(former.length)} tags`
      : undefined

  // Each part's heading takes focus as it shows, so a screen reader starts at what is wrong.
  useEffect(() => {
    heading.current?.focus()
  }, [part])

  const send = (next: InsightPlan) => {
    if (fix.isPending) return
    setChoosing(undefined)
    if (part === 'tags' && group) setHeld(next)
    // A name the page gave it follows the fixed plan; a name of the user's own stays.
    else
      fixOnce(
        {
          id: saved.id,
          query: next,
          ...(saved.name ===
            suggestedName(formerTitle(saved, broken, tags, groups)) && {
            expected_name: saved.name,
            name: suggestedName(insightTitle(next, tags, groups)),
          }),
        },
        {
          // A tag of the held part is gone too, and every fix would name it: start over from the tags.
          onError: (error) => {
            if (isTagNotFound(error)) setHeld(undefined)
          },
        },
      )
  }
  const named = (ids: readonly number[]) =>
    ids.flatMap((id) => tags.filter((tag) => tag.id === id))
  const tagged = [
    ...named(plan.tag_ids).map((tag) => (
      <LiveChip key={tag.id} name={tag.name} colour={tag.colour} />
    )),
    ...(held
      ? []
      : (broken.tags ?? []).map((name) => (
          <DeadChip key={`dead ${name}`}>{name} · deleted</DeadChip>
        ))),
  ]
  const liveGroup = groups.find((each) => each.id === plan.group_id)
  const splitBy =
    plan.split === 'tags'
      ? [
          ...named(plan.split_tag_ids).map((tag) => (
            <LiveChip key={tag.id} name={tag.name} colour={tag.colour} />
          )),
          ...(held
            ? []
            : (broken.split_tags ?? []).map((name) => (
                <DeadChip key={`dead ${name}`}>{name} · deleted</DeadChip>
              ))),
        ]
      : plan.split === 'group'
        ? liveGroup
          ? [<LiveChip key="group" name={`Group ${liveGroup.name}`} />]
          : group
            ? [<DeadChip key="group">Group {group.name} · deleted</DeadChip>]
            : []
        : plan.split === 'all_tags'
          ? [<LiveChip key="all" name="All tags" />]
          : []

  return (
    <section aria-labelledby={titleId} className={`${insightCardClass} gap-4`}>
      <div className="flex flex-col gap-0.5">
        <h2 id={titleId} className={`${sectionTitleClass} wrap-anywhere`}>
          {saved.name}
        </h2>
        <span className="text-[13px] text-text-muted">
          Saved insight · opened after {deletedWords(broken)}
        </span>
      </div>
      <ChipRow label="Tagged">{tagged}</ChipRow>
      <ChipRow label="Split by">{splitBy}</ChipRow>
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-2xl border border-over/35 bg-over/8 p-4"
      >
        <div className="flex flex-col gap-0.5">
          <h3
            ref={heading}
            tabIndex={-1}
            className="m-0 text-[15px] font-semibold wrap-anywhere"
          >
            {part === 'tags'
              ? deadTags.length === 1
                ? `The tag ${quoted(deadTags)} no longer exists`
                : `The tags ${quoted(deadTags)} no longer exist`
              : `The group ${quoted([group?.name ?? ''])} no longer exists`}
          </h3>
          <p className="m-0 text-[13px] text-text-muted">
            {part === 'tags'
              ? "This insight can't run until its plan is fixed. Nothing else about it has changed."
              : former.length > 0 &&
                `Its tags are still there, in No group: ${former.map((tag) => tag.name).join(', ')}.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 max-md:flex-col">
          {part === 'tags' ? (
            <>
              <FixButton
                primary
                onClick={() => {
                  setChoosing('tag')
                }}
              >
                Choose another tag
              </FixButton>
              <FixButton
                onClick={() => {
                  send(settled(plan))
                }}
              >
                Remove it from the plan
              </FixButton>
            </>
          ) : (
            <>
              {splitByFormer && (
                <FixButton
                  primary
                  onClick={() => {
                    send({
                      ...plan,
                      split: 'tags',
                      group_id: null,
                      split_tag_ids: former.map((tag) => tag.id),
                    })
                  }}
                >
                  {splitByFormer}
                </FixButton>
              )}
              {groups.length > 0 && (
                <FixButton
                  onClick={() => {
                    setChoosing('group')
                  }}
                >
                  Choose another group
                </FixButton>
              )}
              <FixButton
                onClick={() => {
                  send({
                    ...plan,
                    split: 'none',
                    group_id: null,
                    split_tag_ids: [],
                  })
                }}
              >
                Don't split
              </FixButton>
            </>
          )}
        </div>
        {choosing === 'tag' && part === 'tags' && (
          <div className="relative flex flex-wrap items-center gap-2">
            <TagFilterPicker
              tags={tags.filter((tag) => !plan[list].includes(tag.id))}
              value={[]}
              onChange={(update) => {
                const [picked] = update([])
                if (picked !== undefined)
                  send(settled({ ...plan, [list]: [...plan[list], picked] }))
              }}
              disabled={false}
              startOpen
              limit={1}
              addLabel={`Choose a tag in place of ${and.format(deadTags)}`}
              label="Choose another tag"
              hint="It takes the deleted tag's place in the plan."
            />
          </div>
        )}
        {choosing === 'group' && part === 'group' && (
          <select
            aria-label="Group to split by"
            defaultValue=""
            onChange={(event) => {
              const group_id = Number(event.target.value)
              if (group_id > 0) send({ ...plan, split: 'group', group_id })
            }}
            className="min-h-11 cursor-pointer self-start rounded-xl border border-transparent bg-surface-2 px-3 font-semibold text-text field max-md:self-stretch max-md:text-base"
          >
            <option value="" disabled>
              Choose a group
            </option>
            {groups.map((each) => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {fix.isError && (
        <RetryAlert
          onRetry={() => {
            fixOnce(fix.variables)
          }}
        >
          Couldn’t save the fix.
        </RetryAlert>
      )}
      <button
        type="button"
        disabled
        className={`${tintedButtonClass} self-start px-6 disabled:cursor-not-allowed disabled:bg-white/6 disabled:text-text-muted disabled:opacity-60`}
      >
        Run
      </button>
      {part === 'group' && splitByFormer && (
        <p className="m-0 border-t border-divider pt-3 text-[13px] text-text-muted">
          “{splitByFormer}” keeps the question the same by switching the plan to
          “Tags I pick” with the group's former tags.
        </p>
      )}
    </section>
  )
}

// One row of the plan's chips, with its label; a row with no chips isn't drawn.
function ChipRow({
  label,
  children,
}: {
  label: string
  children: ReactNode[]
}) {
  const labelId = useId()
  if (children.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        id={labelId}
        className="mr-1 text-[13px] font-semibold text-text-muted"
      >
        {label}
      </span>
      <ul
        aria-labelledby={labelId}
        className="m-0 flex list-none flex-wrap gap-2 p-0"
      >
        {children}
      </ul>
    </div>
  )
}

const chipClass =
  'inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-sm font-semibold wrap-anywhere'

// A tag's chip carries its dot; a group's has none.
function LiveChip({ name, colour }: { name: string; colour?: Tag['colour'] }) {
  return (
    <li className={`${chipClass} bg-surface-2`}>
      {colour !== undefined && <TagDot colour={colour} size="size-2" />}
      {name}
    </li>
  )
}

function DeadChip({ children }: { children: ReactNode }) {
  return (
    <li className={`${chipClass} border border-dashed border-over text-over`}>
      <svg
        aria-hidden="true"
        width="12"
        height="12"
        viewBox="0 0 14 14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="flex-none"
      >
        <path d="M7 1.75 13 12.25H1L7 1.75Z" />
        <path d="M7 5.75v3M7 10.4v.1" />
      </svg>
      {children}
    </li>
  )
}

// The board's alert buttons: the first fix tinted, the rest outlined; full width on a phone.
function FixButton({
  primary = false,
  onClick,
  children,
}: {
  primary?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={primary ? tintedButtonClass : ghostButtonClass}
    >
      {children}
    </button>
  )
}
