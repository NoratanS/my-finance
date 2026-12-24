import { type DragEvent, type ReactNode, useId, useState } from 'react'
import type { components } from '@/api/schema'
import { anyLongFigure } from '@/components/ui/AmountFigure'
import { Menu, menuItemClass, menuItemProps } from '@/components/ui/Menu'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { floatingClass } from '@/components/ui/floatingStyles'
import { TagCard } from '@/features/tags/TagCard'
import { periodPhrase, type TagPeriod } from '@/features/tags/tagPeriods'
import { useMoveTag } from '@/features/tags/useMoveTag'
import { countOf } from '@/lib/countOf'
import { formatAmount } from '@/lib/money'
import { matchesSearch } from '@/lib/search'

type Currency = components['schemas']['Currency']
type Tag = components['schemas']['Tag']
type TagList = components['schemas']['TagList']
type TagGroupSummary = components['schemas']['TagGroupSummary']

// No group first, then the groups A–Z as the API sends them; a tag whose group is gone counts as No group.
// Dragging a tag's card onto another section moves the tag there.
export function TagSections({
  list: { data: tags, groups, meta },
  search,
  currency,
  period,
  selectedId,
  stale,
  onRename,
  onDelete,
}: {
  list: TagList
  search: string
  currency: Currency
  // The page's period and selected tag, which each card's link keeps or changes.
  period: TagPeriod
  selectedId: number | undefined
  stale: boolean
  onRename: (group: TagGroupSummary) => void
  onDelete: (group: TagGroupSummary) => void
}) {
  const searching = search.trim() !== ''
  const known = new Set(groups.map((group) => group.id))
  const { move, moving, failed } = useMoveTag()
  const [dragged, setDragged] = useState<Tag>()
  // A tag dropped on a section shows there while the move saves.
  const groupOf = (tag: Tag) => {
    const groupId = moving.has(tag.id) ? moving.get(tag.id) : tag.group_id
    return groupId != null && known.has(groupId) ? groupId : null
  }
  // In the API's order: most spent first, income-only tags last.
  const tagsIn = (groupId: number | null) =>
    tags.filter((tag) => groupOf(tag) === groupId)
  const phrase = periodPhrase(meta.period)
  const noGroup = {
    key: 'none',
    title: 'No group',
    all: tagsIn(null),
    group: undefined,
  }
  const everySection = [
    noGroup,
    ...groups.map((group) => ({
      key: String(group.id),
      title: group.name,
      all: tagsIn(group.id),
      group,
    })),
  ].map((section) => ({
    ...section,
    shown: section.all.filter((tag) => matchesSearch(tag.name, search)),
  }))
  const sections = everySection
    // Searching, a section shows only for a match; otherwise every group shows, empty ones too.
    .filter(({ all, shown, group }) =>
      searching ? shown.length > 0 : group !== undefined || all.length > 0,
    )

  if (sections.length === 0)
    return (
      <p className="m-0 px-2 text-text-muted">
        No tags match “{search.trim()}”.
      </p>
    )
  // A drag brings the sections a search, or an empty No group, leaves out, to drop on; last, so nothing moves under it.
  const shownSections = dragged
    ? [
        ...sections,
        ...everySection.filter((section) => !sections.includes(section)),
      ]
    : sections
  const cards = shownSections.map(({ key, title, all, shown, group }) => (
    <TagSection
      key={key}
      onDrop={
        dragged && groupOf(dragged) !== (group?.id ?? null)
          ? () => {
              move({ tag: dragged, group })
              setDragged(undefined)
            }
          : undefined
      }
      onDrag={setDragged}
      boxed={group !== undefined}
      title={title}
      summary={
        group
          ? groupSummary(group, all.length, currency, phrase)
          : countOf(all.length, 'tag')
      }
      actions={
        group && (
          <GroupMenu
            group={group}
            onRename={() => {
              onRename(group)
            }}
            onDelete={() => {
              onDelete(group)
            }}
          />
        )
      }
      tags={shown}
      currency={currency}
      period={period}
      selectedId={selectedId}
      stale={stale}
    />
  ))
  return (
    <>
      {failed.map((each) => (
        <RetryAlert
          key={each.tag.id}
          onRetry={() => {
            move(each)
          }}
        >
          Couldn’t move {each.tag.name} to {each.group?.name ?? 'No group'}.
        </RetryAlert>
      ))}
      {cards}
    </>
  )
}

// What the header says: its tags and what they cost over the period, each transaction once.
function groupSummary(
  group: TagGroupSummary,
  count: number,
  currency: Currency,
  phrase: string,
) {
  if (count === 0) return 'No tags'
  const amount =
    group.expense === 0 && group.income > 0
      ? formatAmount(group.income, currency, 'income')
      : formatAmount(group.expense, currency)
  return `${countOf(count, 'tag')} · ${amount} ${phrase}`
}

function GroupMenu({
  group,
  onRename,
  onDelete,
}: {
  group: TagGroupSummary
  onRename: () => void
  onDelete: () => void
}) {
  return (
    <Menu
      label={`Group ${group.name}`}
      triggerLabel={`More actions for group ${group.name}: rename, delete group`}
      triggerClassName="inline-flex size-11 flex-none press cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-text-muted aria-expanded:bg-white/10"
      trigger={
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="currentColor"
        >
          <circle cx="3" cy="8" r="1.4" />
          <circle cx="8" cy="8" r="1.4" />
          <circle cx="13" cy="8" r="1.4" />
        </svg>
      }
      panelClassName={`absolute top-[calc(100%+4px)] right-0 z-20 box-border w-[200px] rounded-2xl p-1.5 ${floatingClass}`}
    >
      {(close) => (
        <>
          <button
            {...menuItemProps}
            type="button"
            onClick={() => {
              close()
              onRename()
            }}
            className={`${menuItemClass} text-text`}
          >
            Rename group
          </button>
          <button
            {...menuItemProps}
            type="button"
            onClick={() => {
              close()
              onDelete()
            }}
            className={`${menuItemClass} text-danger`}
          >
            Delete group
          </button>
        </>
      )}
    </Menu>
  )
}

// One section of the Tags page: No group or a tag group, its header, and its cards or what fills it.
function TagSection({
  boxed,
  title,
  summary,
  actions,
  tags,
  currency,
  period,
  selectedId,
  stale,
  onDrag,
  onDrop,
}: {
  // A tag group sits on the boards' group panel; No group stays on the page.
  boxed: boolean
  title: string
  summary: string
  actions?: ReactNode
  // The cards shown, in the API's order; none is an empty group.
  tags: Tag[]
  currency: Currency
  period: TagPeriod
  selectedId: number | undefined
  // The last period's totals, kept up while the next one loads.
  stale: boolean
  // The tag whose card is being dragged; none once it ends.
  onDrag: (tag: Tag | undefined) => void
  // Takes the dragged tag; none while nothing is dragged, or for a tag that is here already.
  onDrop: (() => void) | undefined
}) {
  const titleId = useId()
  const [over, setOver] = useState(false)
  const drop = onDrop && {
    // Prevented, a drag over it may drop here.
    onDragOver: (event: DragEvent<HTMLElement>) => {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
      setOver(true)
    },
    // Not for a step onto something inside it.
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      const to = event.relatedTarget
      if (!(to instanceof Node && event.currentTarget.contains(to)))
        setOver(false)
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      event.preventDefault()
      setOver(false)
      onDrop()
    },
  }
  return (
    <section
      aria-labelledby={titleId}
      aria-busy={stale || undefined}
      {...drop}
      className={`flex flex-col gap-3 ${drop ? `outline-2 outline-offset-2 ${over ? 'outline-accent' : 'outline-white/22 outline-dashed'} ${boxed ? '' : 'rounded-3xl'}` : ''} ${boxed ? 'rounded-[1.75rem] border border-divider bg-white/3 p-4 max-md:gap-2.5 max-md:rounded-3xl max-md:p-3' : ''}`}
    >
      <div
        className={`flex min-h-11 items-center gap-2.5 ${boxed ? 'pl-2 max-md:pl-1' : 'px-2'}`}
      >
        <h2 id={titleId} className={`${sectionTitleClass} wrap-anywhere`}>
          {title}
        </h2>
        <span className="flex-1 text-[13px] text-text-muted">{summary}</span>
        {actions}
      </div>
      {tags.length > 0 ? (
        <ul
          className={`m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,168px),1fr))] gap-3 p-0 transition-opacity motion-reduce:transition-none ${holdsLongFigure(tags, currency) ? 'md:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]' : ''} ${stale ? 'opacity-60' : ''}`}
        >
          {tags.map((tag) => (
            <TagCard
              key={tag.id}
              tag={tag}
              currency={currency}
              period={period}
              selected={tag.id === selectedId}
              onDrag={(dragging) => {
                onDrag(dragging ? tag : undefined)
              }}
            />
          ))}
        </ul>
      ) : (
        <p className="m-0 flex min-h-19 items-center justify-center rounded-[20px] border border-dashed border-white/22 px-4 py-3 text-center text-[13px] text-text-muted">
          {!drop
            ? 'No tags yet. Drag a tag here, or set its group in its details.'
            : boxed
              ? 'Drop here to move the tag to this group.'
              : 'Drop here to take the tag out of its group.'}
        </p>
      )}
    </section>
  )
}

// A total past "+1 000 000,00" needs a wider card from a tablet up to keep the body size (TagCard's Total).
const holdsLongFigure = (tags: Tag[], currency: Currency) =>
  anyLongFigure(
    tags.flatMap((tag) => [
      formatAmount(tag.expense, currency),
      formatAmount(tag.income, currency, 'income'),
    ]),
    currency,
  )
