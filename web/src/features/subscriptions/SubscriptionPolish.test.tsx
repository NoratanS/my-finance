import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { RequestBody } from '@/api/client'
import type { components } from '@/api/schema'
import { PaymentToast } from '@/features/subscriptions/PaymentToast'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'
import {
  type Subscription,
  subscription,
  subscriptionsEditing,
  subscriptionsListed,
  subscriptionsPaying,
} from '@/test/subscriptionHandlers'

const hint =
  'Mark the overdue charge paid, or change its next charge, before pausing.'
const overdue = subscription(11, 'Netflix', {
  price: 6_000,
  next_charge_on: '2026-11-28',
  overdue: true,
})
const spotify = subscription(12, 'Spotify', {
  price: 2_399,
  next_charge_on: '2026-12-20',
})

// 5 Dec 2026 in Warsaw.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T10:00:00Z'))
  server.use(tagsListed([]))
})
afterEach(() => {
  vi.useRealTimers()
})

const table = () => screen.getByRole('table')
const phoneList = () => screen.getByRole('list', { name: 'Subscriptions' })

const saveEdit = (
  row: Subscription,
  fields: RequestBody<'updateSubscription'>,
): Subscription => ({
  ...row,
  name: fields.name ?? row.name,
  price: fields.price ?? row.price,
})

const openEdit = async (
  user: ReturnType<typeof renderApp>['user'],
  name: string,
) => {
  await user.click(
    within(table()).getByRole('button', { name: `More actions for ${name}` }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
  return screen.getByRole('dialog', { name: 'Edit subscription' })
}

test('an overdue row says why it can’t pause in text, under the row and in the phone menu', async () => {
  server.use(signedInAs(), subscriptionsListed([overdue, spotify]))
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  const pause = within(table()).getByRole('button', { name: 'Pause Netflix' })
  expect(pause).toHaveAccessibleDescription(hint)
  expect(pause).not.toHaveAttribute('title')
  expect(within(table()).getByText(hint)).toBeInTheDocument()
  expect(
    within(table()).getByRole('button', { name: 'Pause Spotify' }),
  ).not.toHaveAccessibleDescription()

  await user.click(
    within(phoneList()).getByRole('button', {
      name: 'More actions for Netflix',
    }),
  )
  const menu = screen.getByRole('menu')
  const item = within(menu).getByRole('menuitem', { name: 'Pause' })
  expect(item).toHaveAccessibleDescription(hint)
  expect(item).not.toHaveAttribute('title')
  expect(within(menu).getByText(hint)).toBeInTheDocument()
})

test('Escape on a changed subscription form asks before discarding; Keep editing keeps the changes', async () => {
  const editing = subscriptionsEditing([overdue, spotify], saveEdit)
  server.use(signedInAs(), ...editing.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  const dialog = await openEdit(user, 'Spotify')
  const price = within(dialog).getByLabelText('Price')
  await user.clear(price)
  await user.type(price, '99,99')
  await user.keyboard('{Escape}')

  const ask = screen.getByRole('alertdialog', {
    name: 'Discard this subscription?',
  })
  expect(ask).toHaveTextContent('Your changes won’t be saved.')
  await user.click(within(ask).getByRole('button', { name: 'Keep editing' }))
  expect(dialog).toBeVisible()
  expect(price).toHaveValue('99,99')

  // The browser returns focus to the field when the question closes; jsdom's stand-in doesn't.
  price.focus()
  await user.keyboard('{Escape}')
  await user.click(
    within(
      screen.getByRole('alertdialog', { name: 'Discard this subscription?' }),
    ).getByRole('button', { name: 'Discard' }),
  )
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  expect(editing.edits).toEqual([])
})

test('Escape on an unchanged subscription form just closes it', async () => {
  server.use(signedInAs(), subscriptionsListed([overdue, spotify]))
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await openEdit(user, 'Spotify')
  await user.keyboard('{Escape}')

  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('saving an edit says so by name, and the dialog’s header button reads Close', async () => {
  const editing = subscriptionsEditing([overdue, spotify], saveEdit)
  server.use(signedInAs(), ...editing.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  const dialog = await openEdit(user, 'Spotify')
  expect(
    within(dialog).queryByRole('button', { name: 'Cancel' }),
  ).not.toBeInTheDocument()
  expect(
    within(dialog).getByRole('button', { name: 'Close' }),
  ).toBeInTheDocument()
  await user.type(within(dialog).getByLabelText('Service'), ' Family')
  await user.click(within(dialog).getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Saved Spotify Family.',
  )
})

test('Mark as paid names the date it booked, with the year when it isn’t this one', async () => {
  const lastYear = subscription(13, 'Domain', {
    price: 5_000,
    cadence: 'yearly',
    next_charge_on: '2025-12-28',
    overdue: true,
  })
  const paying = subscriptionsPaying([overdue, lastYear], (row) => ({
    ...row,
    next_charge_on: '2027-01-28',
    overdue: false,
  }))
  server.use(signedInAs(), ...paying.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  const markPaid = async (name: string) => {
    await user.click(
      within(table()).getByRole('button', { name: `More actions for ${name}` }),
    )
    await user.click(screen.getByRole('menuitem', { name: 'Mark as paid' }))
  }
  await markPaid('Netflix')
  await waitFor(() => {
    expect(screen.getByRole('status')).toHaveTextContent(
      /^Recorded 60,00 PLN for Netflix on 28 Nov\.Next charge/,
    )
  })
  await markPaid('Domain')
  await waitFor(() => {
    expect(screen.getByRole('status')).toHaveTextContent(
      /^Recorded 50,00 PLN for Domain on 28 Dec 2025\./,
    )
  })
})

test('on a phone a long name keeps its full text as the row’s name', async () => {
  const long = 'Ubezpieczenie domu i samochodu (pakiet rodzinny)'
  server.use(
    signedInAs(),
    subscriptionsListed([
      subscription(14, long, { price: 99_999_999_999, cadence: 'yearly' }),
    ]),
  )
  renderApp('/subscriptions')

  const list = await screen.findByRole('list', { name: 'Subscriptions' })
  expect(
    within(list).getByRole('button', {
      name: new RegExp(`^${long.replace(/[()]/g, '\\$&')}`),
    }),
  ).toBeInTheDocument()
})

// The API decides overdue against its own today, so a page left open overnight has to ask again.
test('a page left open past midnight shows yesterday’s charge as overdue', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date('2026-12-05T22:59:30Z'))
  const due = subscription(11, 'Netflix', { next_charge_on: '2026-12-05' })
  server.use(
    signedInAs(),
    http.get('/api/subscriptions', () =>
      HttpResponse.json<components['schemas']['SubscriptionList']>({
        data: [
          { ...due, overdue: Date.now() >= Date.parse('2026-12-05T23:00:00Z') },
        ],
        meta: { monthly_equivalent: 1_000, charged_this_month: 0 },
      }),
    ),
  )
  renderApp('/subscriptions')
  await screen.findByRole('table')
  expect(within(table()).queryByText('Overdue')).not.toBeInTheDocument()

  await act(() => vi.advanceTimersByTime(60_000))

  expect(await within(table()).findByText('Overdue')).toBeInTheDocument()
})

test('Escape while an edit saves asks nothing, so no question outlives the form', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed([overdue, spotify]),
    http.patch('/api/subscriptions/:id', async () => {
      await delay(200)
      return HttpResponse.json({ ...spotify, price: 9_999 })
    }),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const dialog = await openEdit(user, 'Spotify')
  const price = within(dialog).getByLabelText('Price')
  await user.clear(price)
  await user.type(price, '99,99{Enter}')
  await waitFor(() => {
    expect(price).toHaveAttribute('readonly')
  })

  await user.keyboard('{Escape}')

  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

test('Undo pressed twice at once takes the payment back once', async () => {
  const undone: string[] = []
  server.use(
    http.delete('/api/payments/:id', async ({ params }) => {
      undone.push(String(params.id))
      await delay(50)
      return HttpResponse.json({ next_charge_moved_back: true })
    }),
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PaymentToast
        title="Paid"
        detail="Recorded"
        transactionId={31}
        undoneTitle="Undone"
        onUndoneFromToast={() => undefined}
        onDismiss={() => undefined}
      />
    </QueryClientProvider>,
  )
  const undo = screen.getByRole('button', { name: 'Undo' })

  act(() => {
    undo.click()
    undo.click()
  })

  expect(await screen.findByText('Undone')).toBeInTheDocument()
  expect(undone).toEqual(['31'])
})

test('a tap outside a changed subscription sheet asks before discarding; an unchanged one closes', async () => {
  server.use(signedInAs(), subscriptionsListed([overdue, spotify]))
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  await user.click(await openEdit(user, 'Spotify'))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  const dialog = await openEdit(user, 'Spotify')
  await user.type(within(dialog).getByLabelText('Service'), ' Family')
  await user.click(dialog)

  await user.click(
    within(
      screen.getByRole('alertdialog', { name: 'Discard this subscription?' }),
    ).getByRole('button', { name: 'Discard' }),
  )
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
