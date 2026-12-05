import type { components } from '@/api/schema'
import { floatingClass } from '@/components/ui/floatingStyles'
import { Menu, menuItemClass, menuItemProps } from '@/components/ui/Menu'

type Subscription = components['schemas']['Subscription']

// Active and dated today or earlier: the only charge Mark as paid takes (grilling 14).
export const isDue = (subscription: Subscription, today: string) =>
  subscription.status === 'active' && subscription.next_charge_on <= today

// The row's ⋯: Mark as paid while due, then Edit and Delete. Mark as paid stays open and disabled while it runs, so a
// double click sends one request; settled, it closes back to ⋯, which every row keeps.
export function SubscriptionActions({
  subscription,
  place,
  today,
  paying,
  onMarkPaid,
  onEdit,
  onDelete,
}: {
  subscription: Subscription
  // The table and the phone list each have a ⋯; ids stay unique.
  place: 'table' | 'list'
  today: string
  paying: boolean
  onMarkPaid: (subscription: Subscription) => Promise<void>
  onEdit: (subscription: Subscription) => void
  onDelete: (subscription: Subscription) => void
}) {
  const label = `More actions for ${subscription.name}`
  return (
    <Menu
      label={label}
      triggerId={`subscription-${place}-${String(subscription.id)}-actions`}
      triggerLabel={label}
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
      panelClassName={`absolute top-[calc(100%+4px)] right-0 z-20 box-border w-50 rounded-2xl p-1.5 ${floatingClass}`}
    >
      {(close) => (
        <>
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
          <button
            {...menuItemProps}
            type="button"
            onClick={() => {
              close()
              onEdit(subscription)
            }}
            className={`${menuItemClass} text-base text-text`}
          >
            {icon(editPath, 'text-text-muted')}
            Edit
          </button>
          <button
            {...menuItemProps}
            type="button"
            onClick={() => {
              close()
              onDelete(subscription)
            }}
            className={`${menuItemClass} text-base text-danger`}
          >
            {icon(deletePath)}
            Delete
          </button>
        </>
      )}
    </Menu>
  )
}

const paidPath = 'M3 8.5 6.5 12 13 4.5'
const editPath = 'M10.5 2.5l3 3L6 13H3v-3z'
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
