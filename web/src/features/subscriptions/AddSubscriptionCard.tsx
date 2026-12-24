import { type RefObject, useId } from 'react'
import type { components } from '@/api/schema'
import { SubscriptionForm } from '@/features/subscriptions/SubscriptionForm'

type Currency = components['schemas']['Currency']

// The board's inline Add subscription card, from a tablet up; a phone opens the sheet instead.
export function AddSubscriptionCard({
  ref,
  currency,
  timeZone,
  serviceRef,
  onSaved,
}: {
  // The card itself, so the page can tell whether it shows.
  ref: RefObject<HTMLDivElement | null>
  currency: Currency
  timeZone: string
  serviceRef: RefObject<HTMLInputElement | null>
  onSaved: (saved: components['schemas']['Subscription']) => void
}) {
  const titleId = useId()
  return (
    <div ref={ref} className="max-md:hidden">
      <SubscriptionForm
        currency={currency}
        timeZone={timeZone}
        titleId={titleId}
        serviceRef={serviceRef}
        onSaved={onSaved}
        header={
          <h2
            id={titleId}
            className="m-0 text-[20px] leading-[1.2] font-[650] tracking-[-0.012em]"
          >
            Add subscription
          </h2>
        }
        className="rounded-3xl bg-surface px-8 py-6"
      />
    </div>
  )
}
