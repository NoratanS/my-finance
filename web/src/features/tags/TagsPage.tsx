import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import type { components } from '@/api/schema'
import {
  ghostButtonClass,
  primaryButtonClass,
  segmentButtonClass,
  tintedButtonClass,
} from '@/components/ui/buttonStyles'
import { PageHeader } from '@/components/ui/PageHeader'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { useModal } from '@/components/ui/useModal'
import {
  pageHeaderLineClass,
  sectionTitleClass,
} from '@/components/ui/textStyles'
import { PlusIcon } from '@/components/ui/PlusIcon'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { NewTagDialog } from '@/features/tags/NewTagDialog'
import { DeleteGroupDialog } from '@/features/tags/DeleteGroupDialog'
import { GroupDialog } from '@/features/tags/GroupDialog'
import { TagDetailPanel } from '@/features/tags/TagDetailPanel'
import { TagSections } from '@/features/tags/TagSections'
import { readSelectedTag, tagsPageSearch } from '@/features/tags/tagsAddress'
import {
  readTagPeriod,
  type TagPeriod,
  tagPeriods,
} from '@/features/tags/tagPeriods'
import { tagQueries } from '@/features/tags/tagQueries'
import { filterSearch } from '@/features/transactions/transactionFilters'
import { countOf } from '@/lib/countOf'

type TagGroupSummary = components['schemas']['TagGroupSummary']

export function TagsPage() {
  const { data: session } = useSuspenseQuery(sessionQueries.current())
  const [searchParams, setSearchParams] = useSearchParams()
  const period = readTagPeriod(searchParams)
  const list = useQuery(tagQueries.list(period))
  const tags = list.data?.data
  const groups = list.data?.groups
  const selectedId = readSelectedTag(searchParams)
  const selected = tags?.find((tag) => tag.id === selectedId)
  // Once the list is in, a tag it doesn't hold (deleted elsewhere, or a hand-edited link) drops from the address.
  const dropTag =
    tags !== undefined && searchParams.has('tag') && selected === undefined
  // Nothing made yet: the page invites a first tag instead.
  const empty = tags?.length === 0 && groups?.length === 0
  // Typed into the box only, not the address: the whole list is loaded, so it filters as you type.
  const [search, setSearch] = useState('')
  const newTagRef = useRef<HTMLDialogElement>(null)
  const newTag = useModal(newTagRef, 'new-tag')
  const groupDialogRef = useRef<HTMLDialogElement>(null)
  const groupDialog = useModal(groupDialogRef, 'group')
  // The group Rename group is for; none is New group.
  const [renaming, setRenaming] = useState<TagGroupSummary>()
  const deleteDialogRef = useRef<HTMLDialogElement>(null)
  const deleteDialog = useModal(deleteDialogRef, 'delete-group')
  const [deleting, setDeleting] = useState<TagGroupSummary>()
  const headingRef = useRef<HTMLHeadingElement>(null)
  // What a delete or merge did, said politely; focus moves where the page can still be read from.
  const [removal, setRemoval] = useState('')
  const afterRemoval = (says: string, focus?: HTMLElement) => {
    setRemoval(says)
    ;(focus?.isConnected ? focus : headingRef.current)?.focus()
  }
  // Where the list was scrolled before a tag opened, for a phone's Back to return to.
  // A layout effect, so it stops listening before the hidden list's clamped scroll can land.
  const listScrollY = useRef(0)
  const open = selected !== undefined
  useLayoutEffect(() => {
    if (open) return
    const remember = () => {
      listScrollY.current = window.scrollY
    }
    window.addEventListener('scroll', remember, { passive: true })
    return () => {
      window.removeEventListener('scroll', remember)
    }
  }, [open])

  return (
    <>
      {/* One of each control, placed per width: a desktop keeps one row; a tablet puts the period and search
          on a second; a phone has title and + in the bar, then counts and New group, period, then search.
          On a phone a selected tag's details take the page, list and all. */}
      <PageHeader
        title="Tags"
        titleRef={headingRef}
        titleTabIndex={-1}
        className={`grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-3 md:grid-cols-[minmax(0,1fr)_auto_auto] lg:grid-cols-[minmax(0,1fr)_auto_auto_auto] ${selected ? 'max-md:hidden' : ''}`}
        actions={
          // The empty state offers New tag itself; loading or failed, it stays up here.
          !empty && (
            <button
              type="button"
              onClick={() => {
                newTag.open()
              }}
              className={`${tintedButtonClass} inline-flex flex-none items-center justify-center gap-2 max-md:size-11 max-md:p-0 md:col-start-3 md:row-span-2 md:row-start-1 lg:col-start-4`}
            >
              <PlusIcon />
              <span className="max-md:sr-only">New tag</span>
            </button>
          )
        }
        controls={
          !empty && (
            <>
              <div className="col-span-full row-start-2 mt-3.5 flex flex-col gap-3.5 md:row-start-3 md:mt-4 md:flex-row md:flex-wrap md:items-center md:gap-3 lg:col-span-1 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
                <PeriodSwitch
                  value={period}
                  onChange={(next) => {
                    setSearchParams(tagsPageSearch(next, selectedId))
                  }}
                />
                {tags && <SearchBox value={search} onChange={setSearch} />}
              </div>
              <button
                type="button"
                onClick={() => {
                  groupDialog.open(() => {
                    setRenaming(undefined)
                  })
                }}
                className={`${ghostButtonClass} col-start-2 row-start-1 self-center max-md:justify-self-end max-md:border-0 max-md:bg-transparent max-md:px-1 max-md:text-[15px] max-md:text-accent md:row-span-2 md:self-end lg:col-start-3`}
              >
                New group
              </button>
            </>
          )
        }
      >
        <div
          className={`${pageHeaderLineClass} col-start-1 row-start-1 self-center px-1 md:mb-1 md:self-end md:px-0`}
        >
          {tags && groups
            ? empty
              ? 'No tags yet'
              : [
                  countOf(tags.length, 'tag'),
                  groups.length > 0 && countOf(groups.length, 'group'),
                ]
                  .filter(Boolean)
                  .join(' · ')
            : '\u00a0'}
        </div>
      </PageHeader>
      {list.isPending ? (
        <TagsLoading />
      ) : list.isLoadingError ? (
        <div className="flex flex-col gap-2.5 rounded-3xl bg-surface p-6">
          <RetryAlert onRetry={() => void list.refetch()}>
            Couldn’t load your tags.
          </RetryAlert>
          <p className="m-0 text-[13px] text-text-muted">
            New tag stays available; the list fills in once it loads.
          </p>
        </div>
      ) : empty ? (
        <NoTags
          onNewTag={() => {
            newTag.open()
          }}
          untaggedCount={list.data.meta.untagged_count}
        />
      ) : (
        <div className="flex flex-wrap items-start gap-6">
          <div
            className={`flex min-w-0 flex-[999_1_560px] flex-col gap-6 ${selected ? 'max-md:hidden' : ''}`}
          >
            <TagSections
              list={list.data}
              search={search}
              currency={session.currency}
              period={period}
              selectedId={selectedId}
              stale={list.isPlaceholderData}
              onRename={(group) => {
                groupDialog.open(() => {
                  setRenaming(group)
                })
              }}
              onDelete={(group) => {
                deleteDialog.open(() => {
                  setDeleting(group)
                })
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-2 text-[13px] text-text-muted">
              <span>
                {list.data.groups.length > 0
                  ? 'A tag belongs to one group at most. Amounts overlap between tags; a group’s total counts each transaction once.'
                  : 'Amounts overlap between tags.'}
              </span>
              {list.data.meta.untagged_count > 0 && (
                <UntaggedLink>
                  Review{' '}
                  {countOf(
                    list.data.meta.untagged_count,
                    'transaction',
                    'untagged',
                  )}
                </UntaggedLink>
              )}
            </div>
          </div>
          {selected && (
            <TagDetailPanel
              key={selected.id}
              tag={selected}
              tags={list.data.data}
              groups={list.data.groups}
              period={period}
              currency={session.currency}
              listScrollY={listScrollY}
              onRemoved={afterRemoval}
            />
          )}
        </div>
      )}
      <p role="status" className="sr-only">
        {removal}
      </p>
      {dropTag && <Navigate replace to={{ search: tagsPageSearch(period) }} />}
      <NewTagDialog key={newTag.key} ref={newTagRef} groups={groups ?? []} />
      <GroupDialog
        key={groupDialog.key}
        ref={groupDialogRef}
        group={renaming}
      />
      <DeleteGroupDialog
        key={deleteDialog.key}
        ref={deleteDialogRef}
        group={deleting}
        tags={tags?.filter((tag) => tag.group_id === deleting?.id) ?? []}
        // Its tags remount under No group, so no card keeps its place: the heading takes focus.
        onDeleted={(group) => {
          afterRemoval(
            `Deleted the group “${group.name}”. Its tags are in No group.`,
          )
        }}
      />
    </>
  )
}

const periodButtonClass = `${segmentButtonClass} px-3.5 max-md:min-h-10`

function PeriodSwitch({
  value,
  onChange,
}: {
  value: TagPeriod
  onChange: (period: TagPeriod) => void
}) {
  return (
    <div
      role="group"
      aria-label="Period for amounts"
      className="inline-flex rounded-xl bg-surface p-[3px] max-md:grid max-md:w-full max-md:grid-cols-3"
    >
      {tagPeriods.map(({ period, label }) => (
        <button
          key={period}
          type="button"
          aria-pressed={value === period}
          onClick={() => {
            onChange(period)
          }}
          className={periodButtonClass}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function SearchBox({
  value,
  onChange,
}: {
  value: string
  onChange: (search: string) => void
}) {
  return (
    <div className="relative w-full min-w-0 md:flex-[1_1_200px] lg:w-[200px] lg:flex-none">
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        className="pointer-events-none absolute top-3.5 left-3.5 text-text-muted"
      >
        <circle cx="7" cy="7" r="4.5" />
        <path d="m10.5 10.5 3 3" />
      </svg>
      <input
        type="search"
        aria-label="Search tags"
        placeholder="Search tags"
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
        }}
        className="box-border min-h-11 w-full rounded-xl border border-transparent bg-surface pr-3.5 pl-10 text-text field max-md:text-base"
      />
    </div>
  )
}

// Every untagged transaction, all time, whatever span the cards total.
const untaggedSearch = filterSearch({
  period: 'all',
  tags: 'untagged',
  q: '',
  page: 1,
}).toString()

function UntaggedLink({ children }: { children: ReactNode }) {
  return (
    <Link
      to={{ pathname: '/transactions', search: untaggedSearch }}
      className="inline-flex min-h-11 items-center text-sm font-semibold text-accent no-underline"
    >
      {children}
    </Link>
  )
}

function NoTags({
  onNewTag,
  untaggedCount,
}: {
  onNewTag: () => void
  untaggedCount: number
}) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col items-center gap-3 rounded-3xl bg-surface p-8 text-center"
    >
      <h2 id={titleId} className={sectionTitleClass}>
        Build your own set of tags
      </h2>
      <p className="m-0 max-w-[340px] text-text-muted">
        A tag is any label you want to total up later: a topic, a shop, an
        occasion. Transactions can wait untagged until you’ve decided.
      </p>
      <button
        type="button"
        onClick={onNewTag}
        className={`${primaryButtonClass} mt-1 inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm`}
      >
        <PlusIcon />
        New tag
      </button>
      {untaggedCount > 0 && (
        <UntaggedLink>
          Look through {countOf(untaggedCount, 'transaction', 'untagged')} first
        </UntaggedLink>
      )}
    </section>
  )
}

// The board's skeleton keeps the layout; no spinner.
function TagsLoading() {
  return (
    <section aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only">Loading tags</span>
      <span
        aria-hidden="true"
        className="h-4 w-[30%] rounded-[7px] bg-white/7"
      />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,168px),1fr))] gap-3">
        {[0, 1, 2, 3].map((card) => (
          <div
            key={card}
            aria-hidden="true"
            className="rounded-[20px] bg-surface px-5 py-4"
          >
            <span className="block h-4.5 w-[70%] rounded-[7px] bg-white/7" />
          </div>
        ))}
      </div>
    </section>
  )
}
