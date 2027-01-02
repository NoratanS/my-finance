import { zodResolver } from '@hookform/resolvers/zod'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import { expect, test } from 'vitest'
import { z } from 'zod'
import { amountField, registerAmount } from '@/components/ui/amountField'
import { AmountInput } from '@/components/ui/AmountInput'
import { amountMessages } from '@/lib/money'

const schema = z.object({ price: amountField(amountMessages('PLN')) })

// One amount field in a form, as each dialog has it; Save shows what the schema made of it.
function PriceForm({ onSave }: { onSave: (price: number) => void }) {
  const form = useForm<
    z.input<typeof schema>,
    unknown,
    z.output<typeof schema>
  >({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: { price: '' },
  })
  const error = form.formState.errors.price?.message
  return (
    <form
      noValidate
      onSubmit={(event) =>
        void form.handleSubmit(({ price }) => {
          onSave(price)
        })(event)
      }
    >
      <label htmlFor="price">Price</label>
      <AmountInput
        registration={registerAmount(form, 'price')}
        currency="PLN"
        id="price"
        className="field"
        suffixClassName="suffix"
      />
      {error && <p role="alert">{error}</p>}
      <button type="submit">Save</button>
    </form>
  )
}

function renderPriceForm() {
  const saved: number[] = []
  render(<PriceForm onSave={(price) => saved.push(price)} />)
  return { saved, user: userEvent.setup() }
}

test('a dot-grouped amount with a decimal comma saves in minor units', async () => {
  const { saved, user } = renderPriceForm()

  await user.type(screen.getByLabelText('Price'), '1.234,50')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(saved).toEqual([123450])
})

test('leaving the field writes the amount the way the app shows it', async () => {
  const { user } = renderPriceForm()

  await user.type(screen.getByLabelText('Price'), '2200.5')
  await user.tab()

  expect(screen.getByLabelText('Price')).toHaveValue('2 200,50')
})

test('an amount that does not parse stays as typed and says why', async () => {
  const { saved, user } = renderPriceForm()

  await user.type(screen.getByLabelText('Price'), '0,001')
  await user.tab()

  expect(screen.getByLabelText('Price')).toHaveValue('0,001')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Use at most 2 decimals.',
  )
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(saved).toEqual([])
})

test('each problem shows its own message', async () => {
  const { user } = renderPriceForm()
  const price = screen.getByLabelText('Price')

  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Enter an amount above 0.',
  )
  await user.type(price, 'abc')
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter an amount like 84,20.',
  )
})

test('the field is a decimal keypad with the currency beside it', () => {
  renderPriceForm()

  const price = screen.getByLabelText('Price')
  expect(price).toHaveAttribute('inputmode', 'decimal')
  expect(price).toHaveAttribute('placeholder', '0,00')
  expect(price).toHaveClass('field')
  expect(screen.getByText('PLN')).toHaveAttribute('aria-hidden', 'true')
  expect(screen.getByText('PLN')).toHaveClass('suffix')
})
