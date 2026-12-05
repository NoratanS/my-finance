import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'
import {
  subscription,
  subscriptionsFailing,
  subscriptionsListed,
  subscriptionsPending,
} from '@/test/subscriptionHandlers'

const bills = { id: 1, name: 'Bills', colour: 'sky' } as const
const health = { id: 2, name: 'Health', colour: 'rose' } as const

// The board's five as the API sorts them, today being 5 Dec 2026 in Warsaw.
const board = [
  subscription(11, 'OVH domain', {
    price: 5_988,
    cadence: 'yearly',
    next_charge_on: '2026-11-27',
    tags: [bills],
    notes: 'renews automatically',
    monthly_equivalent: 499,
    overdue: true,
  }),
  subscription(12, 'Netflix', {
    price: 6_000,
    next_charge_on: '2026-12-09',
    tags: [bills],
    notes: 'shared with roommates',
  }),
  subscription(13, 'iCloud+', {
    price: 1_299,
    next_charge_on: '2026-12-14',
    tags: [bills],
  }),
  subscription(14, 'Spotify', {
    price: 2_399,
    next_charge_on: '2027-01-03',
    tags: [bills],
  }),
  subscription(15, 'Zdrofit gym', {
    price: 12_900,
    next_charge_on: '2026-11-01',
    status: 'paused',
    tags: [health],
    notes: 'on hold until spring',
  }),
]
const totals = { monthly_equivalent: 10_197, charged_this_month: 2_399 }

// Half past midnight in Warsaw, still the 4th in UTC: labels must count from the user's today.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-04T23:30:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

const rowOf = (name: string) =>
  screen.getByRole('row', { name: new RegExp(`^${name}`) })

test('the page lists my current subscriptions in a table with the summary above', async () => {
  server.use(signedInAs(), subscriptionsListed(board, totals))

  renderApp('/subscriptions')

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Subscriptions' }),
  ).toBeInTheDocument()
  await screen.findByRole('table')
  expect(screen.getByText('5 current')).toBeInTheDocument()
  expect(
    screen.getByRole('region', { name: 'Monthly equivalent' }),
  ).toHaveTextContent(
    'Monthly equivalent101,97 PLNActive only · weekly ×52⁄12, quarterly ÷3, yearly ÷12Charged this month23,99 PLN',
  )
  expect(
    screen.getAllByRole('columnheader').map((th) => th.textContent),
  ).toEqual([
    'Service',
    'Status',
    'Next charge',
    'Price',
    'Per month',
    'Actions',
  ])
  expect(rowOf('OVH domain')).toHaveTextContent(
    'OVH domainBills · renews automaticallyActive27 Nov 2026Overdue59,88 PLN / yr4,99 PLN',
  )
  expect(rowOf('Netflix')).toHaveTextContent(
    'NetflixBills · shared with roommatesActive9 Dec 2026in 4 days60,00 PLN / mo60,00 PLN',
  )
  expect(rowOf('iCloud+')).toHaveTextContent(/^iCloud\+BillsActive/)
  expect(rowOf('Zdrofit gym')).toHaveTextContent(
    'Zdrofit gymHealth · on hold until springPaused1 Nov 2026129,00 PLN / mo129,00 PLN',
  )
})

test('on a phone each subscription is a row with its status line and price', async () => {
  server.use(signedInAs(), subscriptionsListed(board, totals))

  renderApp('/subscriptions')

  const list = await screen.findByRole('list', { name: 'Subscriptions' })
  expect(
    within(list)
      .getAllByRole('listitem')
      .map((row) => row.textContent),
  ).toEqual([
    'OVH domainBills · renews automaticallyOverdue · 27 Nov 202659,88 PLN / yr',
    'NetflixBills · shared with roommatesin 4 days · 9 Dec 202660,00 PLN / mo',
    'iCloud+Billsin 9 days · 14 Dec 202612,99 PLN / mo',
    'SpotifyBillsin 29 days · 3 Jan 202723,99 PLN / mo',
    'Zdrofit gymHealth · on hold until springPaused · 1 Nov 2026129,00 PLN / mo',
  ])
})

test('the next charge reads Today and Tomorrow in the user’s zone, and each cadence has its suffix', async () => {
  server.use(
    signedInAs({ time_zone: 'Europe/Warsaw' }),
    subscriptionsListed([
      subscription(1, 'Gym', {
        next_charge_on: '2026-12-05',
        cadence: 'weekly',
      }),
      subscription(2, 'Paper', {
        next_charge_on: '2026-12-06',
        cadence: 'quarterly',
      }),
    ]),
  )

  renderApp('/subscriptions')

  await screen.findByRole('table')
  expect(rowOf('Gym')).toHaveTextContent('5 Dec 2026Today10,00 PLN / wk')
  expect(rowOf('Paper')).toHaveTextContent('6 Dec 2026Tomorrow10,00 PLN / qtr')
})

test('cancelled subscriptions stay out of the list and the count', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed([
      subscription(1, 'Netflix'),
      subscription(2, 'HBO', { status: 'cancelled' }),
    ]),
  )

  renderApp('/subscriptions')

  await screen.findByRole('table')
  expect(screen.getByText('1 current')).toBeInTheDocument()
  expect(screen.queryByText('HBO')).not.toBeInTheDocument()
})

test('while the list loads a skeleton stands in', async () => {
  server.use(signedInAs(), subscriptionsPending())

  renderApp('/subscriptions')

  const loading = await screen.findByText('Loading subscriptions')
  expect(loading.closest('[aria-busy="true"]')).not.toBeNull()
})

test('a list that fails to load hides the summary and offers to try again', async () => {
  server.use(signedInAs(), subscriptionsFailing())
  const { user } = renderApp('/subscriptions')

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Couldn’t load subscriptions.')
  expect(
    screen.queryByRole('region', { name: 'Monthly equivalent' }),
  ).not.toBeInTheDocument()
  server.use(subscriptionsListed(board, totals))
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))

  expect(await screen.findByRole('table')).toBeInTheDocument()
})

test('with no subscriptions the page says so over a zero summary', async () => {
  server.use(signedInAs(), subscriptionsListed([]))

  renderApp('/subscriptions')

  expect(
    await screen.findByRole('heading', {
      level: 2,
      name: 'No subscriptions yet',
    }),
  ).toBeInTheDocument()
  expect(
    screen.getByText(
      'Add one, then mark each charge paid when it lands. It records the transaction for you.',
    ),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('region', { name: 'Monthly equivalent' }),
  ).toHaveTextContent('Monthly equivalent0,00 PLN')
  expect(screen.getByText('0 current')).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})
