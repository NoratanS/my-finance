import type { ComponentProps } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import type { components } from '@/api/schema'

type Currency = components['schemas']['Currency']

// An amount typed on a decimal keypad, the currency beside it.
// Register it with registerAmount, and check it with amountField in the form's schema.
export function AmountInput({
  registration,
  currency,
  suffixClassName,
  ...input
}: {
  registration: UseFormRegisterReturn
  currency: Currency
  suffixClassName: string
} & Omit<ComponentProps<'input'>, keyof UseFormRegisterReturn>) {
  return (
    <div className="relative w-full">
      <input
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        {...input}
        {...registration}
      />
      <span aria-hidden="true" className={suffixClassName}>
        {currency}
      </span>
    </div>
  )
}
