import { z } from 'zod'
import { classes, type Holding } from '@/features/investments/investments'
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
  // The form shows the first branch’s message when neither matches.
  return z.union([
    amount,
    z
      .string()
      .trim()
      .regex(/^0+([,.]00?)?$/)
      .transform(() => 0),
  ])
}

export const rateField = balanceField('PLN').pipe(
  z.number().max(10000, 'Enter a rate up to 100 %.'),
)

export const assets = Object.keys(classes) as Holding['asset_class'][]
const blank = z.literal('').transform(() => null)
export const holdingSchema = (currency: Currency, today: string) =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(1, 'Enter a holding name.')
        .max(120, 'Keep it to 120 characters.'),
      asset_class: z.enum(assets),
      symbol: z
        .string()
        .trim()
        .max(32, 'Keep it to 32 characters.')
        .transform((value) => value || null),
      value: balanceField(currency),
      annual_rate_bps: rateField.or(blank),
      paid_in: amountField({
        ...amountMessages(currency),
        minus: 'Enter an amount above 0.',
      }).or(blank),
      paid_in_since: z.iso
        .date({ error: 'Enter a date.' })
        .refine((day) => day <= today, 'Choose today or earlier.')
        .or(blank),
      paid_in_regularly: z.boolean(),
    })
    .superRefine(({ paid_in, paid_in_since }, ctx) => {
      if (paid_in === null && paid_in_since !== null)
        ctx.addIssue({
          code: 'custom',
          path: ['paid_in'],
          message: 'Enter what you paid in.',
        })
    })
