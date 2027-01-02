import { type RefObject, useId, useRef } from 'react'
import type { components } from '@/api/schema'
import { dialogClass } from '@/components/ui/dialogStyles'
import { DiscardConfirm } from '@/components/ui/DiscardConfirm'
import { useSheetDrag } from '@/components/ui/useSheetDrag'
import {
  type OnSaved,
  SubscriptionForm,
} from '@/features/subscriptions/SubscriptionForm'

type Currency = components['schemas']['Currency']
type Subscription = components['schemas']['Subscription']

// TransactionDialog's sheet on a phone (native modal <dialog>: focus trap, Escape, focus return), a centred dialog above.
// With a subscription it edits that one, prefilled.
export function SubscriptionDialog({
  ref,
  subscription,
  currency,
  timeZone,
  onSaved,
}: {
  ref: RefObject<HTMLDialogElement | null>
  subscription?: Subscription
  currency: Currency
  timeZone: string
  onSaved: OnSaved
}) {
  // The form's, as it knows whether anything changed.
  const dismissRef = useRef<() => void>(null)
  const { grabberRef, dragHandleProps, backdropProps } = useSheetDrag(ref, () =>
    dismissRef.current?.(),
  )
  const titleId = useId()
  const close = () => {
    ref.current?.close()
  }
  const discardRef = useRef<HTMLDialogElement>(null)

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      {...backdropProps}
      className={`${dialogClass} w-[min(480px,calc(100%-2rem))] p-0 max-md:fixed max-md:inset-x-0 max-md:top-auto max-md:bottom-0 max-md:m-0 max-md:max-h-[calc(100dvh-env(safe-area-inset-top))] max-md:w-full max-md:overflow-y-auto max-md:overscroll-contain max-md:rounded-b-none max-md:border-x-0 max-md:border-b-0 max-md:shadow-[0_-12px_48px_rgba(0,0,0,0.5)] max-md:backdrop:bg-black/50`}
    >
      <SubscriptionForm
        subscription={subscription}
        currency={currency}
        timeZone={timeZone}
        titleId={titleId}
        onSaved={(saved, charged) => {
          close()
          onSaved(saved, charged)
        }}
        dismissRef={dismissRef}
        onDismiss={(changed) => {
          if (changed) discardRef.current?.showModal()
          else close()
        }}
        header={
          <div
            {...dragHandleProps}
            className="flex flex-col gap-0.5 max-md:-mx-4 max-md:-mt-2 max-md:cursor-grab max-md:touch-none max-md:items-center max-md:px-2 max-md:pt-2 max-md:select-none"
          >
            <span
              ref={grabberRef}
              aria-hidden="true"
              className="h-[5px] w-9 rounded-[3px] bg-text-muted/50 md:hidden"
            />
            <div className="flex w-full items-center justify-between gap-2">
              <h2
                id={titleId}
                className="m-0 text-[22px] leading-[1.2] font-bold tracking-[-0.016em] max-md:pl-2 max-md:text-[16px] max-md:font-[650] max-md:tracking-[-0.005em]"
              >
                {subscription ? 'Edit subscription' : 'Add subscription'}
              </h2>
              <button
                type="button"
                onClick={close}
                className="min-h-11 min-w-[76px] press cursor-pointer border-0 bg-transparent px-3 text-right text-[16px] text-accent"
              >
                Close
              </button>
            </div>
          </div>
        }
        className="p-7 max-md:px-4 max-md:pt-2 max-md:pb-[calc(1rem+env(safe-area-inset-bottom))]"
      />
      <DiscardConfirm
        ref={discardRef}
        noun="subscription"
        editing={subscription !== undefined}
        onDiscard={() => {
          discardRef.current?.close()
          close()
        }}
      />
    </dialog>
  )
}
