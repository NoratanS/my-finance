import { z } from 'zod'
import { classes, type Holding } from '@/features/investments/investments'
import { amountField } from '@/components/ui/amountField'
import type { Currency } from '@/features/signup/currencies'
import { amountMessages, parseAmount } from '@/lib/money'

export const balanceField = (currency: Currency) =>
  z.string().transform((typed, context) => {
    if (/^0+([,.]00?)?$/.test(typed.trim())) return 0
    const parsed = parseAmount(typed)
    if ('minor' in parsed) return parsed.minor
    const messages = {
      ...amountMessages(currency),
      minus: 'Enter zero or more.',
      notPositive: 'Enter a value.',
    }
    context.addIssue({ code: 'custom', message: messages[parsed.problem] })
    return z.NEVER
  })

export const capitalField = (currency: Currency) =>
  z
    .string()
    .trim()
    .transform((typed) => typed || null)
    .pipe(
      amountField({
        ...amountMessages(currency),
        minus: 'Enter an amount above 0.',
      }).nullable(),
    )

export const rateField = z
  .string()
  .trim()
  .transform((typed, context) => {
    if (!typed) return null
    if (/^0+([,.]00?)?$/.test(typed)) return 0
    const parsed = parseAmount(typed)
    if ('minor' in parsed && parsed.minor <= 10000) return parsed.minor
    context.addIssue({
      code: 'custom',
      message: 'Enter a rate from 0 to 100 with up to 2 decimals.',
    })
    return z.NEVER
  })

export const assets = Object.keys(classes) as Holding['asset_class'][]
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
      annual_rate_bps: rateField,
      paid_in: capitalField(currency),
      paid_in_since: z
        .string()
        .transform((value) => value || null)
        .pipe(
          z.iso
            .date('Choose a valid date.')
            .refine((day) => day <= today, 'Choose today or earlier.')
            .nullable(),
        ),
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
