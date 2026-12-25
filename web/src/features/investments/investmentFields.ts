import { z } from 'zod'
import { amountField } from '@/components/ui/amountField'
import type { Currency } from '@/features/signup/currencies'
import { amountMessages } from '@/lib/money'

export const balanceField = (currency: Currency) => {
  const messages = amountMessages(currency)
  const amount = amountField({
    ...messages,
    minus: 'Enter zero or more.',
    notPositive: 'Enter a value.',
  })
  return z.union([
    z
      .string()
      .trim()
      .regex(/^0+([,.]00?)?$/)
      .transform(() => 0),
    amount,
  ])
}

export const rateField = balanceField('PLN').pipe(
  z.number().max(10000, 'Enter a rate up to 100 %.'),
)
