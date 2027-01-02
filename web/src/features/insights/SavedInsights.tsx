import { useQuery } from '@tanstack/react-query'
import { useRef, useState, useEffect } from 'react'
import { Link } from 'react-router'
import { ApiError } from '@/api/client'
import type { components } from '@/api/schema'
import { Alert } from '@/components/ui/Alert'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { useModal } from '@/components/ui/useModal'
import { DeleteSavedInsightDialog } from '@/features/insights/DeleteSavedInsightDialog'
import { RenameInsightForm } from '@/features/insights/RenameInsightForm'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'
import { usePinSavedInsight } from '@/features/insights/usePinSavedInsight'

type SavedInsight = components['schemas']['SavedInsight']

// Grilling 51: the dashboard holds four.
const pinLimit = 4

const linkId = (id: number) => `saved-insight-${String(id)}`

const rowButtonClass =
  'press min-h-11 cursor-pointer rounded-full border-0 bg-transparent text-[13px] font-semibold'

// The board's "Saved" card: each row opens its insight, pins it to the dashboard, or deletes it after asking.
export function SavedInsights({
  openId,
  focusId,
  onDeleted,
  confirmation,
  onSaid,
}: {
  // The saved insight the address opened, if any.
  openId: number | undefined
  // Just saved: its row's link takes focus once it is listed.
  focusId?: number
  onDeleted: (saved: SavedInsight) => void
  confirmation: string | undefined
  onSaid: (words: string) => void
}) {
  const list = useQuery(savedInsightQueries.list())
  const pin = usePinSavedInsight()
  const heading = useRef<HTMLHeadingElement>(null)
  const deleteRef = useRef<HTMLDialogElement>(null)
  const deleteDialog = useModal(deleteRef, 'delete-saved-insight')
  const [renaming, setRenaming] = useState<number>()
  const [deleting, setDeleting] = useState<SavedInsight>()
  const rows = list.data?.data
  const pinnedCount = rows?.filter((row) => row.pinned).length ?? 0
  const full = pinnedCount >= pinLimit
  const focused = useRef<number>(undefined)
  useEffect(() => {
    if (focusId === undefined || focused.current === focusId) return
    const link = document.getElementById(linkId(focusId))
    if (!link) return
    focused.current = focusId
    link.focus()
  }, [focusId, rows])

  // The row after the deleted one takes focus, else the heading: the deleted row's buttons are gone.
  const afterDelete = (gone: SavedInsight) => {
    const at = rows?.findIndex((row) => row.id === gone.id) ?? -1
    const next = rows?.[at + 1]
    if (next) document.getElementById(linkId(next.id))?.focus()
    else heading.current?.focus()
    onDeleted(gone)
  }

  return (
    <section
      aria-labelledby="saved-insights-heading"
      // The board pads this card 24/20/12/32, so the row buttons' own inset lines up with the other cards' edge.
      className="flex flex-col gap-1 rounded-3xl bg-surface pt-5 pr-3 pb-2 pl-5 md:pt-6 md:pr-5 md:pb-3 md:pl-8"
    >
      <h2
        id="saved-insights-heading"
        ref={heading}
        tabIndex={-1}
        className={`${sectionTitleClass} mb-1`}
      >
        Saved
      </h2>
      <p
        role="status"
        className="m-0 text-sm wrap-anywhere text-income empty:sr-only"
      >
        {confirmation}
      </p>
      {full && (
        <p className="m-0 text-[13px] text-text-muted">
          Four are pinned. Unpin one to pin another.
        </p>
      )}
      {pin.isError && <Alert>{pinRefusal(pin.error)}</Alert>}
      {list.isLoadingError ? (
        <div className="pt-2 pb-3">
          <RetryAlert onRetry={() => void list.refetch()}>
            Couldn’t load your saved insights.
          </RetryAlert>
        </div>
      ) : rows?.length === 0 ? (
        <p className="m-0 pb-3 text-[13px] text-text-muted">
          Nothing saved yet. Run a question, then save it.
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0" aria-busy={!rows}>
          {rows?.map((row) => {
            const off = full && !row.pinned
            return (
              <li
                key={row.id}
                className="@container border-divider not-first:border-t"
              >
                <div className="flex min-h-[52px] flex-wrap items-center justify-end gap-x-1 @max-md:pt-2">
                  {/* A broken plan says so under its name, outside the link, so the link and buttons stay named by it. */}
                  <div className="flex min-w-0 flex-1 flex-col @max-md:basis-full">
                    <Link
                      id={linkId(row.id)}
                      to={`/insights?saved=${String(row.id)}`}
                      aria-current={row.id === openId ? 'page' : undefined}
                      className={`inline-flex min-w-0 items-center font-medium wrap-anywhere text-text no-underline aria-[current=page]:text-accent ${row.broken ? 'min-h-8 pt-2' : 'min-h-11'}`}
                    >
                      {row.name}
                    </Link>
                    {row.broken && (
                      <span className="pb-2 text-[13px] font-semibold text-over">
                        Needs fixing
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Rename ${row.name}`}
                    aria-expanded={renaming === row.id}
                    onClick={() => {
                      setRenaming(renaming === row.id ? undefined : row.id)
                    }}
                    className={`${rowButtonClass} flex-none px-2 text-text-muted`}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    aria-pressed={row.pinned}
                    aria-disabled={off || undefined}
                    // Its visible text, then the name: a voice user says what they see (aria-pressed says pinned or not).
                    aria-label={`${row.pinned ? 'Pinned' : 'Pin'} ${row.name}`}
                    onClick={() => {
                      if (off) return
                      const pinned = !row.pinned
                      pin.mutate(
                        { id: row.id, pinned },
                        {
                          onSuccess: () => {
                            onSaid(
                              pinned
                                ? `Pinned “${row.name}” to the dashboard.`
                                : `Unpinned “${row.name}”.`,
                            )
                          },
                        },
                      )
                    }}
                    className={`${rowButtonClass} inline-flex flex-none items-center gap-1.5 px-3 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 ${row.pinned ? 'text-accent' : 'text-text-muted'}`}
                  >
                    {row.pinned && <PinIcon />}
                    {row.pinned ? 'Pinned' : 'Pin'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${row.name}`}
                    onClick={() => {
                      deleteDialog.open(() => {
                        setDeleting(row)
                      })
                    }}
                    className={`${rowButtonClass} inline-flex size-11 flex-none items-center justify-center text-text-muted`}
                  >
                    <BinIcon />
                  </button>
                </div>
                {renaming === row.id && (
                  <RenameInsightForm
                    saved={row}
                    onClose={(name) => {
                      setRenaming(undefined)
                      document.getElementById(linkId(row.id))?.focus()
                      if (name) onSaid(`Renamed to “${name}”.`)
                    }}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
      {deleting && (
        <DeleteSavedInsightDialog
          key={deleteDialog.key}
          ref={deleteRef}
          saved={deleting}
          onDeleted={() => {
            afterDelete(deleting)
          }}
        />
      )}
    </section>
  )
}

// The API's 422 says why a pin was refused (a fifth); anything else is a plain failure.
function pinRefusal(error: Error) {
  const said =
    error instanceof ApiError ? error.problem?.errors?.pinned?.[0] : undefined
  return said ?? 'Couldn’t change the pin. Try again.'
}

function PinIcon() {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="currentColor"
    >
      <path d="M10 1.5 14.5 6l-2 .6-2.3 2.3.3 3.4-1.2 1.2-2.9-2.9L3 14l-1-1 3.4-3.4-2.9-2.9 1.2-1.2 3.4.3 2.3-2.3.6-2Z" />
    </svg>
  )
}

function BinIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.6 8.5h6.8l.6-8.5" />
    </svg>
  )
}
