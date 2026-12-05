import type { components } from '@/api/schema'
import { floatingClass } from '@/components/ui/floatingStyles'
import { Menu, menuItemClass, menuItemProps } from '@/components/ui/Menu'

type Subscription = components['schemas']['Subscription']

// Active and dated today or earlier: the only charge Mark as paid takes (grilling 14).
export const isDue = (subscription: Subscription, today: string) =>
  subscription.status === 'active' && subscription.next_charge_on <= today

// The row's ⋯. Mark as paid stays open and disabled while it runs, so a double click sends one request;
// settled, it closes to ⋯, or leaves focus where the page put it when the row is no longer due.
export function SubscriptionActions({
  subscription,
  place,
  paying,
  onMarkPaid,
}: {
  subscription: Subscription
  // The table and the phone list each have a ⋯; ids stay unique.
  place: 'table' | 'list'
  paying: boolean
  onMarkPaid: (subscription: Subscription) => Promise<boolean>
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
      panelClassName={`absolute top-[calc(100%+4px)] right-0 z-20 box-border w-[200px] rounded-2xl p-1.5 ${floatingClass}`}
    >
      {(close) => (
        <button
          {...menuItemProps}
          type="button"
          disabled={paying}
          onClick={() => {
            void onMarkPaid(subscription).then((staysDue) => {
              if (staysDue) close()
            })
          }}
          className={`${menuItemClass} text-[16px] text-text disabled:cursor-default disabled:opacity-60`}
        >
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
            className="flex-none text-text-muted"
          >
            <path d="M3 8.5 6.5 12 13 4.5" />
          </svg>
          Mark as paid
        </button>
      )}
    </Menu>
  )
}
