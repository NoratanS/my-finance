import type { components } from '@/api/schema'
import { floatingClass } from '@/components/ui/floatingStyles'
import { Menu, menuItemClass, menuItemProps } from '@/components/ui/Menu'

type Subscription = components['schemas']['Subscription']
type Status = components['schemas']['SubscriptionStatus']

// A resume rolls past missed charges, so one already owed is settled before pausing; the API refuses it too.
export const overduePauseHint =
  'Mark the overdue charge paid, or change its next charge, before pausing.'

// An overdue active row can't pause; its reason shows as text, which the Pause control points to.
export const pauseBlocked = (subscription: Subscription) =>
  subscription.status === 'active' && subscription.overdue
export const pauseHintId = (subscription: Subscription, place: Place) =>
  `subscription-${place}-${String(subscription.id)}-pause-hint`

type Place = 'table' | 'list'

// Active and dated today or earlier: the only charge Mark as paid takes (grilling 14).
export const isDue = (subscription: Subscription, today: string) =>
  subscription.status === 'active' && subscription.next_charge_on <= today

// The row's ⋯. A current row: Pause or Resume on a phone (the table has its own button), Mark as paid while due, Edit,
// Cancel subscription and Delete; a cancelled one: Restore and Delete. Mark as paid stays open and disabled while it runs,
// so a double click sends one request; settled, it closes back to ⋯, which every row keeps.
export function SubscriptionActions({
  subscription,
  place,
  today,
  paying,
  onMarkPaid,
  onEdit,
  onChangeStatus,
  onDelete,
}: {
  subscription: Subscription
  // The table and the phone list each have a ⋯; ids stay unique.
  place: Place
  today: string
  paying: boolean
  onMarkPaid: (subscription: Subscription) => Promise<void>
  onEdit: (subscription: Subscription) => void
  onChangeStatus: (subscription: Subscription, status: Status) => void
  onDelete: (subscription: Subscription) => void
}) {
  const label = `More actions for ${subscription.name}`
  const cancelled = subscription.status === 'cancelled'
  return (
    <Menu
      label={label}
      triggerId={`subscription-${place}-${String(subscription.id)}-actions`}
      triggerLabel={label}
      triggerClassName={roundButtonClass}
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
      panelClassName={`absolute top-[calc(100%+4px)] right-0 z-20 box-border w-56 rounded-2xl p-1.5 ${floatingClass}`}
    >
      {(close) => {
        const item = (
          text: string,
          path: string,
          act: () => void,
          danger = false,
          hintId?: string,
        ) => (
          <button
            {...menuItemProps}
            type="button"
            aria-disabled={hintId !== undefined}
            aria-describedby={hintId}
            onClick={() => {
              close()
              act()
            }}
            className={`${menuItemClass} text-base aria-disabled:opacity-60 ${danger ? 'text-danger' : 'text-text'}`}
          >
            {danger ? icon(path) : icon(path, 'text-text-muted')}
            {text}
          </button>
        )
        const changeTo = (status: Status) => () => {
          onChangeStatus(subscription, status)
        }
        return (
          <>
            {/* Back to the status Cancel left: a paused one stays paused. */}
            {cancelled &&
              item(
                'Restore',
                restorePath,
                changeTo(subscription.restores_to ?? 'active'),
              )}
            {place === 'list' &&
              !cancelled &&
              (subscription.status === 'paused'
                ? item('Resume', resumePath, changeTo('active'))
                : item(
                    'Pause',
                    pausePath,
                    changeTo('paused'),
                    false,
                    pauseBlocked(subscription)
                      ? pauseHintId(subscription, place)
                      : undefined,
                  ))}
            {place === 'list' && pauseBlocked(subscription) && (
              <p
                id={pauseHintId(subscription, place)}
                className="m-0 px-3 pb-2 text-[13px] text-text-muted"
              >
                {overduePauseHint}
              </p>
            )}
            {isDue(subscription, today) && (
              <button
                {...menuItemProps}
                type="button"
                disabled={paying}
                onClick={() => {
                  void onMarkPaid(subscription).then(close)
                }}
                className={`${menuItemClass} text-base text-text disabled:cursor-default disabled:opacity-60`}
              >
                {icon(paidPath, 'text-text-muted')}
                Mark as paid
              </button>
            )}
            {!cancelled &&
              item('Edit', editPath, () => {
                onEdit(subscription)
              })}
            {!cancelled &&
              item('Cancel subscription', cancelPath, changeTo('cancelled'))}
            {item(
              'Delete',
              deletePath,
              () => {
                onDelete(subscription)
              },
              true,
            )}
          </>
        )
      }}
    </Menu>
  )
}

// The table row's first button, as on the board: "Pause Netflix" or "Resume Zdrofit gym". While its change runs it
// ignores presses, so a double click sends one request, but stays focusable: disabling it would drop focus to the body.
export function StatusButton({
  subscription,
  changing,
  onChangeStatus,
}: {
  subscription: Subscription
  changing: boolean
  onChangeStatus: (subscription: Subscription, status: Status) => void
}) {
  const paused = subscription.status === 'paused'
  // Pressing it still answers, with the hint the row shows, which the button also carries as its description.
  const blocked = pauseBlocked(subscription)
  return (
    <button
      type="button"
      aria-label={`${paused ? 'Resume' : 'Pause'} ${subscription.name}`}
      aria-disabled={changing || blocked}
      aria-describedby={
        blocked ? pauseHintId(subscription, 'table') : undefined
      }
      onClick={() => {
        if (!changing)
          onChangeStatus(subscription, paused ? 'active' : 'paused')
      }}
      className={`${roundButtonClass} aria-disabled:cursor-default aria-disabled:opacity-60`}
    >
      {paused ? (
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="currentColor"
        >
          <path d={resumePath} />
        </svg>
      ) : (
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d={pausePath} />
        </svg>
      )}
    </button>
  )
}

// The board's 44px round row buttons.
const roundButtonClass =
  'inline-flex size-11 flex-none press cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-text-muted aria-expanded:bg-white/10'

const paidPath = 'M3 8.5 6.5 12 13 4.5'
const editPath = 'M10.5 2.5l3 3L6 13H3v-3z'
// The board's Pause bars and Resume triangle; Cancel a struck circle; Restore an arrow turning back.
const pausePath = 'M5.5 3.5v9M10.5 3.5v9'
const resumePath =
  'M5 3.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5Z'
const cancelPath =
  'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM4.1 4.1l7.8 7.8'
const restorePath = 'M3 8a5 5 0 1 0 1.5-3.6M3 2.5v2.5h2.5'
const deletePath = 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.75 8.5h5.5l.75-8.5'

const icon = (path: string, className = '') => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`flex-none ${className}`}
  >
    <path d={path} />
  </svg>
)
