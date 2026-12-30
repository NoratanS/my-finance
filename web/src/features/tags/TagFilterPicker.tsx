import { type FocusEvent, useId, useRef, useState } from 'react'
import { CloseIcon } from '@/components/ui/CloseIcon'
import {
  activeOptionClass,
  floatingClass,
  tagOptionClass,
} from '@/components/ui/floatingStyles'
import { PlusIcon } from '@/components/ui/PlusIcon'
import { useActiveOption } from '@/components/ui/useActiveOption'
import type { components } from '@/api/schema'
import { TagDot } from '@/features/tags/TagDot'
import { limitReached, tagLimit } from '@/features/tags/tagLimit'
import { matchesSearch } from '@/lib/search'
import { aToZ } from '@/lib/tagOrder'

type Tag = components['schemas']['Tag']

const triggerClass =
  'press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-dashed border-white/22 bg-transparent text-sm text-text-muted disabled:cursor-not-allowed disabled:opacity-50'

// The board's "Filter by tag": the chosen tags as removable chips, and a popover to pick more; all must match.
export function TagFilterPicker({
  tags,
  value,
  onChange,
  disabled,
  describedBy,
  removeLabel = (name) => `Remove filter ${name}`,
  addLabel,
  limit = tagLimit,
  label = 'Filter by tag',
  hint = 'Shows transactions that carry all chosen tags.',
  startOpen = false,
  pickedOrder = false,
}: {
  tags: Tag[]
  value: number[]
  // Given the latest chosen ids, which a quick second pick may not have rendered yet.
  onChange: (update: (tagIds: number[]) => number[]) => void
  disabled: boolean
  describedBy?: string
  // The chip's button name; Insights' board says "Remove tag Food".
  removeLabel?: (name: string) => string
  // Given, the trigger is a bare "+" with this name, chips or not (Insights' board).
  addLabel?: string
  // How many may be chosen; past it the other options are off and the foot says why (Insights' split takes 8).
  limit?: number
  // The popover's name, and the line at its foot below the limit.
  label?: string
  hint?: string
  // Shown at once, its search focused: the picker is what the button that revealed it asked for.
  startOpen?: boolean
  // Chips in the order picked rather than A–Z, where the order means something (Insights' "Tags I pick", whose title
  // and table follow it).
  pickedOrder?: boolean
}) {
  const [open, setOpen] = useState(startOpen)
  const [query, setQuery] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const pickerId = useId()

  const picked = value.flatMap((id) => tags.filter((tag) => tag.id === id))
  const chosen = pickedOrder ? picked : aToZ(picked)
  const options = aToZ(tags.filter((tag) => matchesSearch(tag.name, query)))
  const full = value.length >= limit
  const listbox = useActiveOption(options.length)

  const toggle = (tagId: number) => {
    onChange((tagIds) =>
      tagIds.includes(tagId)
        ? tagIds.filter((kept) => kept !== tagId)
        : [...tagIds, tagId],
    )
  }
  // Picked from the list: the query has done its job, so the next tag is found from the whole list, as TagField does.
  const pick = (tagId: number) => {
    toggle(tagId)
    setQuery('')
    listbox.reset()
  }
  const close = () => {
    setOpen(false)
    setQuery('')
    listbox.reset()
  }
  // Focus leaving the trigger and the popover closes it, as a click elsewhere does.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) close()
  }

  return (
    <div className="contents">
      {chosen.map((tag) => (
        <button
          key={tag.id}
          type="button"
          aria-label={removeLabel(tag.name)}
          onClick={() => {
            toggle(tag.id)
          }}
          className="inline-flex min-h-11 press cursor-pointer items-center gap-2 rounded-full border-0 bg-accent-tint pr-2 pl-3.5 text-sm font-semibold text-text"
        >
          <TagDot colour={tag.colour} />
          {tag.name}
          <CloseIcon className="text-text-muted" />
        </button>
      ))}
      {/* Only listens for blur from trigger and popover; unpositioned, so the popover hangs from the tag row, on screen. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div className="inline-flex" onBlur={onBlur}>
        <button
          ref={trigger}
          type="button"
          aria-label={
            addLabel ??
            (value.length > 0 ? 'Add another tag filter' : undefined)
          }
          aria-expanded={open}
          aria-controls={open ? pickerId : undefined}
          aria-describedby={describedBy}
          disabled={disabled}
          onClick={() => {
            if (open) close()
            else setOpen(true)
          }}
          className={`${triggerClass} ${addLabel === undefined ? 'px-3.5' : 'size-11 justify-center'}`}
        >
          <PlusIcon size={12} />
          {value.length === 0 && addLabel === undefined && 'Filter by tag'}
        </button>
        {open && (
          // Escape and presses inside are handled for the whole popover; the keys themselves go to its controls.
          // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
          <div
            id={pickerId}
            role="dialog"
            aria-label={label}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return
              event.stopPropagation()
              close()
              trigger.current?.focus()
            }}
            // A press on anything but the search box keeps focus where it is, so no blur closes the popover first.
            onMouseDown={(event) => {
              if (!(event.target instanceof HTMLInputElement))
                event.preventDefault()
            }}
            className={`absolute top-full left-0 z-20 mt-2 flex w-72 max-w-full flex-col rounded-[20px] p-2 ${floatingClass}`}
          >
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
                // The popover opens to find a tag, so typing starts at once.
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
                aria-label="Find a tag"
                autoComplete="off"
                aria-controls={listbox.listId}
                aria-activedescendant={
                  options.length > 0
                    ? listbox.optionId(listbox.activeIndex)
                    : undefined
                }
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  listbox.reset()
                }}
                onKeyDown={(event) => {
                  listbox.onKeyDown(event, (index) => {
                    const tag = options[index]
                    if (tag && (value.includes(tag.id) || !full)) pick(tag.id)
                  })
                }}
                className="box-border min-h-11 w-full rounded-[10px] border-0 bg-white/6 pr-3 pl-[38px] text-text field max-md:text-base"
              />
            </div>
            <div
              id={listbox.listId}
              role="listbox"
              aria-multiselectable="true"
              aria-label="Tags"
              className="flex max-h-72 flex-col overflow-y-auto"
            >
              {options.map((tag, index) => {
                const selected = value.includes(tag.id)
                return (
                  <button
                    key={tag.id}
                    id={listbox.optionId(index)}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    // aria-disabled, not disabled: a disabled button gets no mousedown, so a press on it would blur and close the popover.
                    aria-disabled={full && !selected}
                    onClick={() => {
                      if (selected || !full) pick(tag.id)
                    }}
                    className={`${tagOptionClass} ${index === listbox.activeIndex ? activeOptionClass : ''}`}
                  >
                    <TagDot colour={tag.colour} />
                    <span className="flex-auto wrap-anywhere">{tag.name}</span>
                    {selected && (
                      <svg
                        aria-hidden="true"
                        width="14"
                        height="14"
                        viewBox="0 0 14 14"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="text-accent"
                      >
                        <path d="M2.5 7.5 5.5 10.5 11.5 3.5" />
                      </svg>
                    )}
                  </button>
                )
              })}
            </div>
            <div
              role="status"
              className="mt-1 border-t border-divider px-3 pt-2.5 pb-1 text-[13px] text-text-muted"
            >
              {query !== '' && options.length === 0
                ? `No tag matches “${query}”.`
                : full
                  ? limitReached(limit)
                  : hint}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
