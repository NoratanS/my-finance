import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { RequestBody } from '@/api/client'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { signedInAs } from '@/test/sessionHandlers'
import { subscription, subscriptionsListed } from '@/test/subscriptionHandlers'
import { tag, tagsFailing, tagsListed } from '@/test/tagHandlers'
import { transactionPage } from '@/test/transactionHandlers'

const coffee = tag(50, 'Coffee')

async function openTransaction() {
  server.use(
    signedInAs({ currency_locked: true }),
    tagsListed([tag(1, 'Bills')]),
    http.get('/api/transactions', () => HttpResponse.json(transactionPage([]))),
    http.get('/api/transaction_months', () => HttpResponse.json([])),
  )
  const { user } = renderApp('/transactions')
  await user.click(
    await screen.findByRole('button', { name: 'Add transaction' }),
  )
  const dialog = within(screen.getByRole('dialog', { name: 'Add transaction' }))
  const field = dialog.getByRole('combobox', { name: 'Tags' })
  await user.click(field)
  await dialog.findByRole('option', { name: /^Bills/ })
  return { user, dialog, field }
}

test('a created tag stays visible and removable after the list fails to reload', async () => {
  const { user, dialog, field } = await openTransaction()
  server.use(
    http.post('/api/tags', () => {
      server.use(tagsFailing())
      return HttpResponse.json(coffee, { status: 201 })
    }),
  )

  await user.type(field, 'Coffee{Enter}')

  await dialog.findByText('1 of 5')
  const remove = dialog.getByRole('button', { name: 'Remove tag Coffee' })
  await user.click(remove)
  expect(dialog.getByText('0 of 5')).toBeInTheDocument()
  expect(dialog.getByRole('option', { name: /^Coffee/ })).toBeInTheDocument()
})

test('the phone transaction row keeps the focus outline and a 44px remove button', async () => {
  const { user, dialog, field } = await openTransaction()

  await user.keyboard('{Enter}')

  expect(field).toHaveFocus()
  expect(field.parentElement).toHaveClass(
    'focus-within:outline-2',
    'focus-within:outline-accent',
  )
  expect(field.parentElement).not.toHaveClass(
    'max-md:focus-within:outline-none',
  )
  expect(dialog.getByRole('button', { name: 'Remove tag Bills' })).toHaveClass(
    'size-11',
    'shrink-0',
  )
})

test('the inline subscription waits for its tag even if I open a different subscription meanwhile', async () => {
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  const sent: RequestBody<'createSubscription'>[] = []
  server.use(
    signedInAs(),
    subscriptionsListed([subscription(1, 'Netflix')]),
    tagsListed([]),
    http.post('/api/tags', async () => {
      await held
      server.use(tagsListed([coffee]))
      return HttpResponse.json(coffee, { status: 201 })
    }),
    http.post('/api/subscriptions', async ({ request }) => {
      sent.push((await request.json()) as RequestBody<'createSubscription'>)
      return HttpResponse.json(subscription(2, 'Beans'), { status: 201 })
    }),
  )
  const { user } = renderApp('/subscriptions')
  const table = await screen.findByRole('table')
  const card = within(screen.getByRole('form', { name: 'Add subscription' }))
  await user.type(card.getByLabelText('Service'), 'Beans')
  await user.type(card.getByLabelText('Price'), '25')
  await user.type(card.getByRole('combobox', { name: 'Tags' }), 'Coffee{Enter}')
  await card.findByText('Creating “Coffee”')
  await user.click(card.getByRole('button', { name: 'Add subscription' }))
  await user.click(
    within(table).getByRole('button', { name: 'More actions for Netflix' }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
  const edit = screen.getByRole('dialog', { name: 'Edit subscription' })
  expect(sent).toEqual([])

  release()

  await waitFor(() => {
    expect(sent).toMatchObject([{ name: 'Beans', tag_ids: [coffee.id] }])
  })
  expect(within(edit).getByLabelText('Service')).toHaveValue('Netflix')
  expect(edit).toHaveAttribute('open')
})
