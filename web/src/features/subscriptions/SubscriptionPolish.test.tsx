import { act, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { RequestBody } from '@/api/client'
import type { components } from '@/api/schema'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'
import {
  type Subscription,
  subscription,
  subscriptionsEditing,
  subscriptionsListed,
} from '@/test/subscriptionHandlers'

const netflix = subscription(11, 'Netflix', {
  price: 6_000,
  next_charge_on: '2026-12-09',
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

test('Escape on a changed subscription form asks before discarding; Keep editing keeps the changes', async () => {
  const editing = subscriptionsEditing([netflix, spotify], saveEdit)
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
  server.use(signedInAs(), subscriptionsListed([netflix, spotify]))
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await openEdit(user, 'Spotify')
  await user.keyboard('{Escape}')

  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('saving an edit says so by name, and the dialog’s header button reads Close', async () => {
  const editing = subscriptionsEditing([netflix, spotify], saveEdit)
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

// The API records what falls due when it is asked, so a page left open overnight has to ask again.
test('a page left open past midnight moves on to the next charge', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date('2026-12-05T22:59:30Z'))
  server.use(
    signedInAs(),
    http.get('/api/subscriptions', () =>
      HttpResponse.json<components['schemas']['SubscriptionList']>({
        data: [
          subscription(11, 'Netflix', {
            next_charge_on:
              Date.now() >= Date.parse('2026-12-05T23:00:00Z')
                ? '2027-01-06'
                : '2026-12-06',
          }),
        ],
        meta: { monthly_equivalent: 1_000, charged_this_month: 0 },
      }),
    ),
  )
  renderApp('/subscriptions')
  await screen.findByRole('table')
  expect(within(table()).getByText('6 Dec 2026')).toBeInTheDocument()

  await act(() => vi.advanceTimersByTime(60_000))

  expect(await within(table()).findByText('6 Jan 2027')).toBeInTheDocument()
})

test('Escape while an edit saves asks nothing, so no question outlives the form', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed([netflix, spotify]),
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

test('a tap outside a changed subscription sheet asks before discarding; an unchanged one closes', async () => {
  server.use(signedInAs(), subscriptionsListed([netflix, spotify]))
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
