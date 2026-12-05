import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { isNotFound } from '@/api/client'
import type { components } from '@/api/schema'
import { Menu, menuItemClass, menuItemProps } from '@/components/ui/Menu'
import { useModal } from '@/components/ui/useModal'
import { floatingClass } from '@/components/ui/floatingStyles'
import { DeleteTagDialog } from '@/features/tags/DeleteTagDialog'
import {
  MergeConfirmDialog,
  MergePickerDialog,
} from '@/features/tags/MergeTagDialogs'
import { RenameTagDialog } from '@/features/tags/RenameTagDialog'
import { tagCard } from '@/features/tags/TagCard'
import { TagColourDialog } from '@/features/tags/TagColourDialog'
import type { TagPeriod } from '@/features/tags/tagPeriods'
import { tagQueries } from '@/features/tags/tagQueries'

type Tag = components['schemas']['Tag']
type TagDetail = components['schemas']['TagDetail']
type Currency = components['schemas']['Currency']

// The details' menu and the dialogs it opens. Merge into… needs another tag to keep.
export function TagActions({
  tag,
  tags,
  detail,
  currency,
  period,
  onRemoved,
}: {
  tag: Tag
  tags: Tag[]
  // What the tag holds, all time: what follows a rename, moves in a merge or goes in a delete.
  detail: TagDetail
  currency: Currency
  period: TagPeriod
  // The tag is gone, deleted or merged: what to say, and where focus goes (the page's heading when none).
  onRemoved: (says: string, focus: HTMLElement | undefined) => void
}) {
  const renameRef = useRef<HTMLDialogElement>(null)
  const rename = useModal(renameRef, 'rename-tag')
  const colourRef = useRef<HTMLDialogElement>(null)
  const colour = useModal(colourRef, 'tag-colour')
  const pickerRef = useRef<HTMLDialogElement>(null)
  const picker = useModal(pickerRef, 'merge-picker')
  const mergeConfirmRef = useRef<HTMLDialogElement>(null)
  const mergeConfirm = useModal(mergeConfirmRef, 'merge-confirm')
  const deleteRef = useRef<HTMLDialogElement>(null)
  const deleteDialog = useModal(deleteRef, 'delete-tag')
  // The tag to keep the confirmation is for.
  const [target, setTarget] = useState<Tag>()
  // A tag to keep that was deleted elsewhere: the picker says so and leaves it out.
  const [goneTarget, setGoneTarget] = useState<Tag>()
  const canMerge = tags.some((other) => other.id !== tag.id)

  const queryClient = useQueryClient()
  const openPicker = (gone?: Tag) => {
    picker.open(() => {
      setGoneTarget(gone)
    })
  }
  // A tag to keep that was deleted elsewhere: back to the picker, which says so.
  const sendBackToPicker = (gone: Tag | undefined) => {
    mergeConfirmRef.current?.close()
    openPicker(gone)
  }
  // From one dialog to the next: the first closes, so only one is open. With budgets to compare, the target's are
  // fetched here, in the event, so a target found gone sends the merge back as Merge does (the confirmation shows the same query).
  const confirmMergeInto = (from: HTMLDialogElement | null, picked: Tag) => {
    from?.close()
    mergeConfirm.open(() => {
      setTarget(picked)
    })
    if (detail.budgets.length === 0) return
    queryClient.query(tagQueries.detail(picked.id)).catch((error: unknown) => {
      if (isNotFound(error) && mergeConfirmRef.current?.open)
        sendBackToPicker(picked)
    })
  }
  const items = [
    { label: 'Rename', open: rename.open },
    { label: 'Change colour', open: colour.open },
    {
      label: 'Merge into…',
      open: () => {
        openPicker()
      },
      disabled: !canMerge,
    },
  ]

  return (
    <>
      <Menu
        label={`Actions for ${tag.name}`}
        triggerLabel={`More actions for ${tag.name}: rename, change colour, merge, delete`}
        triggerClassName="inline-flex size-11 flex-none press cursor-pointer items-center justify-center rounded-full border-0 bg-white/6 text-text-muted aria-expanded:bg-white/12 aria-expanded:text-text"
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
        panelClassName={`absolute top-[calc(100%+4px)] right-0 z-20 box-border w-[220px] rounded-2xl p-1.5 ${floatingClass}`}
      >
        {(close) => (
          <>
            {items.map((item) => (
              <button
                key={item.label}
                {...menuItemProps}
                type="button"
                disabled={item.disabled}
                onClick={() => {
                  close()
                  item.open()
                }}
                className={`${menuItemClass} text-text disabled:cursor-not-allowed disabled:text-text-muted`}
              >
                {item.label}
              </button>
            ))}
            <div aria-hidden="true" className="mx-2 my-1 h-px bg-divider" />
            <button
              {...menuItemProps}
              type="button"
              onClick={() => {
                close()
                deleteDialog.open()
              }}
              className={`${menuItemClass} text-danger`}
            >
              Delete tag
            </button>
          </>
        )}
      </Menu>
      <RenameTagDialog
        key={rename.key}
        ref={renameRef}
        tag={tag}
        tags={tags}
        transactionCount={detail.transaction_count}
        onMergeInto={(existing) => {
          confirmMergeInto(renameRef.current, existing)
        }}
      />
      <TagColourDialog key={colour.key} ref={colourRef} tag={tag} />
      <MergePickerDialog
        key={picker.key}
        ref={pickerRef}
        tag={tag}
        tags={tags}
        gone={goneTarget}
        onPicked={(picked) => {
          confirmMergeInto(pickerRef.current, picked)
        }}
      />
      <MergeConfirmDialog
        key={mergeConfirm.key}
        ref={mergeConfirmRef}
        tag={tag}
        detail={detail}
        target={target}
        currency={currency}
        period={period}
        onTargetGone={() => {
          sendBackToPicker(target)
        }}
        onMerged={(kept) => {
          onRemoved(
            `Merged “${tag.name}” into “${kept.name}”.`,
            tagCard(kept.id),
          )
        }}
      />
      <DeleteTagDialog
        key={deleteDialog.key}
        ref={deleteRef}
        tag={tag}
        detail={detail}
        period={period}
        onMerge={
          canMerge
            ? () => {
                deleteRef.current?.close()
                openPicker()
              }
            : undefined
        }
        onDeleted={(nextCard) => {
          onRemoved(`Deleted the tag “${tag.name}”.`, nextCard)
        }}
      />
    </>
  )
}
