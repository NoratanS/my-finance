import { z } from 'zod'
import type {
  FieldPathByValue,
  FieldValues,
  PathValue,
  UseFormReturn,
} from 'react-hook-form'
import { type AmountProblem, formatAmountInput, parseAmount } from '@/lib/money'

// A typed amount as minor units; each problem says the form's own message on its field.
export const amountField = (messages: Record<AmountProblem, string>) =>
  z.string().transform((typed, context) => {
    const parsed = parseAmount(typed)
    if ('minor' in parsed) return parsed.minor
    context.addIssue({ code: 'custom', message: messages[parsed.problem] })
    return z.NEVER
  })

// The amount field's registration for <AmountInput>: leaving it shows a valid amount the app's way ("2 200,50").
// Call it where the field renders, as register is: the form focuses its first wrong field in that order.
export function registerAmount<Values extends FieldValues>(
  form: Pick<UseFormReturn<Values>, 'register' | 'setValue'>,
  name: FieldPathByValue<Values, string>,
  onChange?: (typed: string) => void,
) {
  return form.register(name, {
    onChange: (event: { target: HTMLInputElement }) =>
      onChange?.(event.target.value),
    onBlur: (event: { target: HTMLInputElement }) => {
      const parsed = parseAmount(event.target.value)
      if ('minor' in parsed)
        form.setValue(
          name,
          formatAmountInput(parsed.minor) as PathValue<Values, typeof name>,
        )
    },
  })
}
