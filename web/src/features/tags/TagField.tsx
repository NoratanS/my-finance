import { useQuery } from '@tanstack/react-query'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { CloseIcon } from '@/components/ui/CloseIcon'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { useActiveOption } from '@/components/ui/useActiveOption'
import type { components } from '@/api/schema'
import { labelClass } from '@/components/ui/fieldStyles'
import { floatingClass } from '@/components/ui/floatingStyles'
import { NewTagLabel } from '@/features/tags/NewTagLabel'
import { TagDot } from '@/features/tags/TagDot'
import { tagLimit, tagLimitReached } from '@/features/tags/tagLimit'
import { tagGroupNames } from '@/features/tags/tagGroupNames'
import { nameLimit, newTagName } from '@/features/tags/tagName'
import { tagQueries } from '@/features/tags/tagQueries'
import { useCreateNamedTag } from '@/features/tags/useCreateNamedTag'
import { matchesSearch } from '@/lib/search'
import { aToZ, byRecentUse, recentHeading } from '@/lib/tagOrder'

type TagChip = components['schemas']['TagChip']

const recentCount = 5
const matchCount = 6

const optionHoverClass = 'press hover:bg-white/6'

// Picks tags, and creates one from a name none has; the existing matches come first, so Enter prefers them.
export function TagField({
  id,
  value,
  onChange,
  known,
  inputRef,
  readOnly: saving,
  invalid,
  describedBy,
  className = '',
  labelClassName = '',
  phoneRow = false,
}: {
  id: string
  value: number[]
  onChange: (tagIds: number[]) => void
  // The transaction's own chips, so they show before the tag list loads.
  known: TagChip[]
  // The form's ref for focusing a refused field, and the page's for opening on tags.
  inputRef: (element: HTMLInputElement | null) => void
  readOnly: boolean
  invalid: boolean
  describedBy?: string
  className?: string
  labelClassName?: string
  // A row of a phone sheet's grouped card, as the transaction sheet draws it: no fill of its own, a 44px input.
  // Otherwise a phone keeps the filled box at its fields' 44px, the input inside it.
  phoneRow?: boolean
}) {
  const tags = useQuery(tagQueries.list())
  const tagList = tags.data?.data
  const create = useCreateNamedTag()
  // While a tag is on its way the chosen ones hold still, so it joins the ones shown.
  const readOnly = saving || create.isPending
  const groupNames = tagGroupNames(tags.data)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const hintId = `${id}-hint`
  const messageId = `${id}-message`

  // Once loaded, the list is the truth: a tag deleted elsewhere drops its chip.
  const byId = new Map<number, TagChip>(
    (tagList ?? known).map((tag) => [tag.id, tag]),
  )
  const chips = value.flatMap((tagId) => byId.get(tagId) ?? [])
  const full = value.length >= tagLimit
  const search = query.trim()
  const free = (tagList ?? []).filter((tag) => !value.includes(tag.id))
  const heading = recentHeading(tagList ?? [])
  const anyUsed = heading === 'Recently used'
  const options = full
    ? []
    : search
      ? aToZ(free.filter((tag) => matchesSearch(tag.name, search))).slice(
          0,
          matchCount,
        )
      : // With nothing used yet the list is "All tags", so it holds them all.
        byRecentUse(free).slice(0, anyUsed ? recentCount : undefined)
  // The last option, after the tags that match.
  const newName =
    full || tagList === undefined ? undefined : newTagName(query, tagList)
  const optionCount = options.length + (newName === undefined ? 0 : 1)
  const { listId, activeIndex, optionId, move, reset } =
    useActiveOption(optionCount)
  const listLabelId = `${listId}-label`
  const expanded = open && optionCount > 0
  // A Try again sets the list back to pending; it stays failed until a load succeeds.
  const failed = !tags.data && tags.errorUpdateCount > 0
  // isPending also covers the automatic retries before a load counts as failed.
  const loading = open && tags.isPending && !failed
  // Only a name no tag has, chosen ones included: typing a chosen tag is no news.
  const unknown =
    !full &&
    search !== '' &&
    tags.isSuccess &&
    !tags.data.data.some((tag) => matchesSearch(tag.name, search))

  const add = (tagId: number) => {
    onChange([...value, tagId])
    setQuery('')
    reset()
  }
  // A Save pressed while the tag is on its way would go without it: held, then sent once the tag is on.
  const saveHeld = useRef(false)
  const creating = create.isPending
  useEffect(() => {
    const form = field.current?.form
    if (!creating || !form) return
    const hold = (event: SubmitEvent) => {
      event.preventDefault()
      event.stopPropagation()
      saveHeld.current = true
    }
    form.addEventListener('submit', hold)
    return () => {
      form.removeEventListener('submit', hold)
    }
  }, [creating])
  // Sent after the render that lets go of the form, or it would be held again.
  useEffect(() => {
    if (creating || !saveHeld.current) return
    saveHeld.current = false
    // Cancelled meanwhile, or asking whether to discard: the form is no longer the front dialog, so nothing is sent.
    const front = [...document.querySelectorAll('dialog[open]')].at(-1) ?? null
    const form = field.current?.form
    if (create.isSuccess && form && form.closest('dialog') === front)
      form.requestSubmit()
  }, [creating, create.isSuccess])
  const createTag = (name: string) => {
    if (!readOnly && !full) create.mutate(name, { onSuccess: add })
  }
  const remove = (tagId: number) => {
    onChange(value.filter((kept) => kept !== tagId))
    reset()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      // A closed list only reopens: the highlight stays on the tag Enter would add.
      if (expanded) move(event.key)
    } else if (event.key === 'Enter') {
      // With the list closed and nothing typed, Enter saves, as in any other field; otherwise it only picks.
      if (!expanded && query === '') return
      event.preventDefault()
      const picked = expanded ? options[activeIndex] : undefined
      if (picked && !readOnly) add(picked.id)
      else if (expanded && !picked && newName !== undefined) createTag(newName)
    } else if (
      event.key === 'Escape' &&
      (expanded || loading) &&
      !event.nativeEvent.isComposing
    ) {
      // Closes only the list: a prevented Escape doesn't cancel the dialog.
      event.preventDefault()
      setOpen(false)
    } else if (event.key === 'Backspace' && query === '' && !readOnly) {
      const last = value.at(-1)
      if (last !== undefined) remove(last)
    }
  }

  const setRefs = (element: HTMLInputElement | null) => {
    field.current = element
    inputRef(element)
  }

  return (
    <div className={`relative flex flex-col gap-1.5 ${className}`}>
      <div className="flex items-baseline justify-between gap-2 max-md:flex-none">
        <label htmlFor={id} className={`${labelClass} ${labelClassName}`}>
          Tags
        </label>
        <span
          aria-live="polite"
          className="text-[13px] text-text-muted max-md:hidden"
        >
          {value.length} of {tagLimit}
        </span>
      </div>
      {/* Anchors the list to the box; on a phone it drops out so the list spans the whole row. */}
      <div className="relative max-md:contents">
        <div
          className={`flex min-h-13 flex-wrap items-center gap-1.5 rounded-xl border border-transparent bg-surface-2 px-2 py-1.5 focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-accent has-aria-invalid:border-danger ${phoneRow ? 'max-md:min-h-11 max-md:flex-1 max-md:border-0 max-md:bg-transparent max-md:px-0 max-md:focus-within:outline-none' : 'max-md:min-h-11 max-md:py-0.5'}`}
        >
          {chips.map((chip) => (
            <span
              key={chip.id}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/10 pr-1 pl-3 text-sm font-semibold max-md:min-h-8"
            >
              <TagDot colour={chip.colour} />
              {chip.name}
              <button
                type="button"
                aria-label={`Remove tag ${chip.name}`}
                disabled={readOnly}
                onClick={() => {
                  remove(chip.id)
                  field.current?.focus()
                }}
                className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-text-muted hover:bg-white/12"
              >
                <CloseIcon />
              </button>
            </span>
          ))}
          <input
            ref={setRefs}
            id={id}
            role="combobox"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={expanded ? optionId(activeIndex) : undefined}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={
              [describedBy, (unknown || full) && messageId, !failed && hintId]
                .filter(Boolean)
                .join(' ') || undefined
            }
            autoComplete="off"
            placeholder={
              full
                ? undefined
                : value.length > 0
                  ? 'Add a tag'
                  : 'Type to find a tag'
            }
            readOnly={readOnly}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              if (create.isError) create.reset()
              reset()
              setOpen(true)
            }}
            onFocus={() => {
              setOpen(true)
            }}
            // A click on the field that kept focus after Escape fires no focus event.
            onClick={() => {
              setOpen(true)
            }}
            onBlur={() => {
              setOpen(false)
            }}
            onKeyDown={onKeyDown}
            className={`min-h-9 min-w-0 flex-[1_1_80px] border-0 bg-transparent text-text outline-none max-md:text-[16px] ${phoneRow ? 'max-md:min-h-11' : ''}`}
          />
        </div>

        {/* Floats, so opening or closing it moves nothing under the pointer. Upward on desktop to keep Save clear; capped to stay inside the dialog. */}
        <div
          hidden={!expanded && !loading}
          className={`absolute inset-x-0 top-full z-10 mt-2 flex flex-col rounded-2xl p-2 md:top-auto md:bottom-full md:mt-0 md:mb-2 md:max-h-68 md:overflow-y-auto ${floatingClass}`}
        >
          {loading ? (
            <div role="status" className="px-3 py-2 text-sm text-text-muted">
              Loading your tags…
            </div>
          ) : (
            <div
              id={listLabelId}
              className="px-3 pt-1 pb-1.5 text-xs font-semibold text-text-muted"
            >
              {!search
                ? heading
                : options.length > 0
                  ? 'Matching tags'
                  : 'New tag'}
            </div>
          )}
          <div
            id={listId}
            role="listbox"
            hidden={loading}
            aria-labelledby={listLabelId}
            className="flex flex-col"
          >
            {expanded &&
              options.map((tag, index) => (
                // Keys are handled on the input (aria-activedescendant), so an option needs only the pointer.
                // eslint-disable-next-line jsx-a11y/click-events-have-key-events
                <div
                  key={tag.id}
                  id={optionId(index)}
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === activeIndex}
                  // Keeps focus in the input, so the list stays open for the click.
                  onMouseDown={(event) => {
                    event.preventDefault()
                  }}
                  onClick={() => {
                    if (!readOnly) add(tag.id)
                  }}
                  className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] px-3 ${index === activeIndex ? 'bg-accent-tint font-semibold' : optionHoverClass}`}
                >
                  <TagDot colour={tag.colour} />
                  <span className="flex-auto wrap-anywhere">
                    {tag.name}
                    {groupNames.has(tag.id) && (
                      <span className="ml-1.5 text-[13px] font-normal text-text-muted">
                        {groupNames.get(tag.id)}
                      </span>
                    )}
                  </span>
                  {index === activeIndex && (
                    <span className="text-xs font-normal text-text-muted">
                      Enter
                    </span>
                  )}
                </div>
              ))}
            {expanded && newName !== undefined && (
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events
              <div
                id={optionId(options.length)}
                role="option"
                tabIndex={-1}
                aria-selected={activeIndex === options.length}
                onMouseDown={(event) => {
                  event.preventDefault()
                }}
                onClick={() => {
                  createTag(newName)
                }}
                className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] px-3 ${activeIndex === options.length ? 'bg-accent-tint font-semibold' : optionHoverClass}`}
              >
                <NewTagLabel name={newName} creating={create.isPending} />
                {activeIndex === options.length && !create.isPending && (
                  <span className="text-xs font-normal text-text-muted">
                    Enter
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {unknown && (
        <div
          id={messageId}
          role="status"
          className="mt-0.5 flex flex-col gap-0.5 rounded-2xl border border-white/14 bg-popover px-4 py-3.5 max-md:basis-full"
        >
          <span className="font-semibold wrap-anywhere">
            No tag named “{search}”
          </span>
          <span className="text-[13px] text-text-muted">
            {newName === undefined
              ? `A tag’s name can have up to ${String(nameLimit)} characters.`
              : 'Create it from the list, or save without it.'}
          </span>
        </div>
      )}
      {create.isError && !full && (
        <div className="max-md:basis-full max-md:pb-2">
          <RetryAlert
            onRetry={() => {
              createTag(create.variables)
              field.current?.focus()
            }}
          >
            Couldn’t create “{create.variables}”.
          </RetryAlert>
        </div>
      )}
      {full && (
        <div
          id={messageId}
          role="status"
          className="text-[13px] text-text-muted max-md:basis-full max-md:pb-2"
        >
          {tagLimitReached}
        </div>
      )}
      {failed ? (
        // Unlike the hint, shown at every width: on a phone it is the only sign the list failed.
        <div className="max-md:basis-full max-md:pb-2">
          <RetryAlert
            onRetry={() => {
              // The field opens on focus, showing the options that just loaded.
              void tags.refetch().then((result) => {
                if (result.isSuccess) field.current?.focus()
              })
            }}
          >
            Couldn’t load your tags.
          </RetryAlert>
        </div>
      ) : (
        <span id={hintId} className="text-[13px] text-text-muted max-md:hidden">
          Arrow keys move, Enter adds, Backspace removes the last tag.
        </span>
      )}
    </div>
  )
}
