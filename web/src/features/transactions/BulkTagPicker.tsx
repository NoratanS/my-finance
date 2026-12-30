import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import {
  activeOptionClass,
  tagOptionClass,
} from '@/components/ui/floatingStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { useActiveOption } from '@/components/ui/useActiveOption'
import { NewTagLabel } from '@/features/tags/NewTagLabel'
import { newTagName } from '@/features/tags/tagName'
import { useCreateNamedTag } from '@/features/tags/useCreateNamedTag'
import { tagLimit, tagLimitReached } from '@/features/tags/tagLimit'
import { tagGroupNames } from '@/features/tags/tagGroupNames'
import { tagQueries } from '@/features/tags/tagQueries'
import {
  BulkPopover,
  BulkPopoverFooter,
  failedNote,
  TagOption,
} from '@/features/transactions/BulkPopover'
import { countOf } from '@/lib/countOf'
import { matchesSearch } from '@/lib/search'
import { aToZ, byRecentUse, recentHeading } from '@/lib/tagOrder'

// StatesBulk's Add tags popover: pick up to 5 tags, creating any that is missing, then add them all at once.
export function BulkTagPicker({
  rowCount,
  pending,
  error,
  onAdd,
  onClose,
}: {
  rowCount: number
  pending: boolean
  error: unknown
  onAdd: (tagIds: number[]) => void
  onClose: () => void
}) {
  const tags = useQuery(tagQueries.list())
  // A Try again sets the list back to pending; it stays failed until a load succeeds.
  const failed = !tags.data && tags.errorUpdateCount > 0
  const findField = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<number[]>([])
  const title = `Add tags to ${countOf(rowCount, 'transaction')}`
  const groupNames = tagGroupNames(tags.data)
  const tagList = tags.data?.data ?? []
  const search = query.trim()
  const options = search
    ? aToZ(tagList.filter((tag) => matchesSearch(tag.name, search)))
    : byRecentUse(tagList)
  const full = chosen.length >= tagLimit
  const create = useCreateNamedTag()
  // The last option, after the tags that match.
  const newName = full || !tags.data ? undefined : newTagName(query, tagList)
  const optionCount = options.length + (newName === undefined ? 0 : 1)
  const listbox = useActiveOption(optionCount)
  const toggle = (tagId: number) => {
    setChosen(
      chosen.includes(tagId)
        ? chosen.filter((kept) => kept !== tagId)
        : [...chosen, tagId],
    )
  }
  const createTag = (name: string) => {
    if (create.isPending) return
    create.mutate(name, {
      // Others may have been picked meanwhile, up to the limit or this very tag.
      onSuccess: (tagId) => {
        setChosen((latest) =>
          latest.includes(tagId) || latest.length >= tagLimit
            ? latest
            : [...latest, tagId],
        )
        setQuery('')
        listbox.reset()
      },
    })
  }

  return (
    <BulkPopover title={title} onClose={onClose}>
      <div className="relative py-1">
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          className="pointer-events-none absolute top-[18px] left-3 text-text-muted"
        >
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3 3" />
        </svg>
        <input
          ref={findField}
          // The popover opens to find a tag, so typing starts at once.
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          aria-label="Find a tag"
          placeholder="Find a tag"
          autoComplete="off"
          aria-controls={listbox.listId}
          aria-activedescendant={
            optionCount > 0 ? listbox.optionId(listbox.activeIndex) : undefined
          }
          value={query}
          readOnly={create.isPending}
          onChange={(event) => {
            if (create.isError) create.reset()
            setQuery(event.target.value)
            listbox.reset()
          }}
          onKeyDown={(event) => {
            listbox.onKeyDown(event, (index) => {
              const tag = options[index]
              if (tag && (chosen.includes(tag.id) || !full)) toggle(tag.id)
              else if (!tag && newName !== undefined) createTag(newName)
            })
          }}
          className="box-border min-h-11 w-full rounded-[10px] border-0 bg-white/6 pr-3 pl-[38px] text-text field"
        />
      </div>
      {failed ? (
        <div className="px-3 py-2">
          <RetryAlert
            onRetry={() => {
              // Try again leaves once the tags load, so focus goes back to the search.
              void tags.refetch().then((result) => {
                if (result.isSuccess) findField.current?.focus()
              })
            }}
          >
            Couldn’t load your tags.
          </RetryAlert>
        </div>
      ) : tags.isPending ? (
        // isPending also covers the automatic retries before a load counts as failed.
        <div role="status" className="px-3 py-2 text-sm text-text-muted">
          Loading your tags…
        </div>
      ) : (
        <>
          <div className="px-3 pt-2 pb-1 text-xs font-semibold text-text-muted">
            {!search
              ? recentHeading(tagList)
              : options.length > 0 || newName === undefined
                ? 'Matching tags'
                : 'New tag'}
          </div>
          <div
            id={listbox.listId}
            role="listbox"
            aria-multiselectable="true"
            aria-label="Tags"
            className="flex max-h-72 flex-col overflow-y-auto"
          >
            {options.map((tag, index) => {
              const selected = chosen.includes(tag.id)
              return (
                <TagOption
                  key={tag.id}
                  id={listbox.optionId(index)}
                  active={index === listbox.activeIndex}
                  tag={tag}
                  group={groupNames.get(tag.id)}
                  selected={selected}
                  disabled={full && !selected}
                  onToggle={() => {
                    toggle(tag.id)
                  }}
                />
              )
            })}
            {newName !== undefined && (
              <button
                id={listbox.optionId(options.length)}
                type="button"
                role="option"
                aria-selected={false}
                aria-disabled={create.isPending}
                onClick={() => {
                  createTag(newName)
                }}
                className={`${tagOptionClass} ${listbox.activeIndex === options.length ? activeOptionClass : ''}`}
              >
                <NewTagLabel name={newName} creating={create.isPending} />
              </button>
            )}
          </div>
        </>
      )}
      <BulkPopoverFooter
        note={
          error
            ? failedNote(error, 'add the tags')
            : create.isError
              ? failedNote(create.error, 'create the tag')
              : full
                ? tagLimitReached
                : 'Existing tags stay. Nothing is replaced.'
        }
        action={
          chosen.length > 0 ? `Add ${countOf(chosen.length, 'tag')}` : 'Add'
        }
        ready={chosen.length > 0 && !pending && !create.isPending}
        onAct={() => {
          onAdd(chosen)
        }}
      />
    </BulkPopover>
  )
}
