import { act, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import { budgetsListed } from '@/test/budgetHandlers'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs, type Problem } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'
import { row, transactionPage } from '@/test/transactionHandlers'

type Dashboard = components['schemas']['Dashboard']

const october: Dashboard = {
  totals: { expense: 428_640, income: 820_000, net: 391_360 },
  transaction_count: 37,
  untagged: { count: 0, amount: 0 },
  recent: [],
}

// All time, as the list it opens: the month above it isn't its scope.
const nudgeName = '3 untagged all time 142,30 PLN Add tags'

// Answers every month with `dashboard`, and keeps the months asked for.
function dashboardOf(dashboard: Dashboard) {
  const months: (string | null)[] = []
  const handler = http.get('/api/dashboard', ({ request }) => {
    months.push(new URL(request.url).searchParams.get('month'))
    return HttpResponse.json<Dashboard>(dashboard)
  })
  return { handler, months }
}

// The device is still in October; the user's own zone has already turned to November.
test('the dashboard heads with this month in the user’s time zone, not the device’s', async () => {
  vi.stubEnv('TZ', 'America/Los_Angeles')
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-31T23:30:00Z'))
  onTestFinished(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })
  server.use(signedInAs({ time_zone: 'Europe/Warsaw' }))

  renderApp('/')

  expect(await screen.findByText('November 2026')).toBeInTheDocument()
  expect(screen.queryByText('October 2026')).not.toBeInTheDocument()
})

test('the figures asked for are the month the header names, in the user’s time zone', async () => {
  vi.stubEnv('TZ', 'America/Los_Angeles')
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-31T23:30:00Z'))
  onTestFinished(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })
  const dashboard = dashboardOf(october)
  server.use(
    signedInAs({ time_zone: 'Europe/Warsaw', currency_locked: true }),
    dashboard.handler,
  )

  renderApp('/')

  expect(
    await screen.findByRole('region', { name: 'This month' }),
  ).toBeInTheDocument()
  expect(screen.getByText('November 2026')).toBeInTheDocument()
  expect(dashboard.months).toEqual(['2026-11'])
})

test('this month’s card shows the signed net, spent, income and how many transactions', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardOf(october).handler,
  )

  renderApp('/')

  const card = await screen.findByRole('region', { name: 'This month' })
  expect(card).toHaveTextContent('Net this month')
  expect(card).toHaveTextContent('+3 913,60 PLN')
  expect(card).toHaveTextContent(
    'Income minus expenses · 37 transactions this month',
  )
  expect(card).toHaveTextContent('Spent4 286,40 PLN')
  expect(card).toHaveTextContent('Income8 200,00 PLN')
})

test('a net below zero carries its minus', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardOf({
      totals: { expense: 14_260, income: 0, net: -14_260 },
      transaction_count: 1,
      untagged: { count: 0, amount: 0 },
      recent: [],
    }).handler,
  )

  renderApp('/')

  const card = await screen.findByRole('region', { name: 'This month' })
  expect(card).toHaveTextContent('−142,60 PLN')
  expect(card).toHaveTextContent('· 1 transaction this month')
})

test('a month with nothing yet shows zeros, not first run', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardOf({
      totals: { expense: 0, income: 0, net: 0 },
      transaction_count: 0,
      untagged: { count: 0, amount: 0 },
      recent: [],
    }).handler,
  )

  renderApp('/')

  const card = await screen.findByRole('region', { name: 'This month' })
  expect(card).toHaveTextContent('Net this month0,00 PLN')
  expect(card).toHaveTextContent('Spent0,00 PLN')
  expect(card).toHaveTextContent('Income0,00 PLN')
  expect(card).toHaveTextContent('0 transactions this month')
  expect(
    screen.queryByRole('heading', {
      name: 'Start with your first transaction',
    }),
  ).not.toBeInTheDocument()
})

test('a user with no transactions sees first run, and the dashboard is never asked for', async () => {
  const dashboard = dashboardOf(october)
  server.use(signedInAs({ currency_locked: false }), dashboard.handler)

  renderApp('/')

  expect(
    await screen.findByRole('heading', {
      name: 'Start with your first transaction',
    }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('region', { name: 'This month' }),
  ).not.toBeInTheDocument()
  expect(dashboard.months).toEqual([])
})

test('while the dashboard loads, a busy skeleton holds its place', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    http.get('/api/dashboard', async () => {
      await delay('infinite')
      return HttpResponse.json(null)
    }),
  )

  renderApp('/')

  const loading = await screen.findByText('Loading dashboard')
  expect(loading.closest('[aria-busy="true"]')).not.toBeNull()
})

test('a dashboard that fails to load offers to try again', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    http.get('/api/dashboard', () => {
      server.use(dashboardOf(october).handler)
      return HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Not found', status: 404 },
        { status: 404 },
      )
    }),
  )
  const { user } = renderApp('/')

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t load your dashboard.',
  )
  await user.click(screen.getByRole('button', { name: 'Try again' }))

  expect(
    await screen.findByRole('region', { name: 'This month' }),
  ).toHaveTextContent('+3 913,60 PLN')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('a background refresh that fails keeps the figures already shown', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardOf(october).handler,
  )
  const { queryClient } = renderApp('/')
  await screen.findByRole('region', { name: 'This month' })
  server.use(
    http.get('/api/dashboard', () =>
      HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Server error', status: 500 },
        { status: 500 },
      ),
    ),
  )

  // Inside act, with a macrotask after it: TanStack notifies its observers on a timeout.
  await act(async () => {
    await queryClient.invalidateQueries({ queryKey: ['transactions'] })
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

  expect(screen.getByRole('region', { name: 'This month' })).toHaveTextContent(
    '+3 913,60 PLN',
  )
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('a background refresh that fails keeps the nudge and its figures', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardOf({ ...october, untagged: { count: 3, amount: 14_230 } }).handler,
  )
  const { queryClient } = renderApp('/')
  await screen.findByRole('link', { name: nudgeName })
  server.use(
    http.get('/api/dashboard', () =>
      HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Server error', status: 500 },
        { status: 500 },
      ),
    ),
  )

  // Inside act, with a macrotask after it: TanStack notifies its observers on a timeout.
  await act(async () => {
    await queryClient.invalidateQueries({ queryKey: ['transactions'] })
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

  expect(screen.getByRole('link', { name: nudgeName })).toHaveAttribute(
    'href',
    '/transactions?period=all&untagged=true',
  )
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

// Today is 12 October 2026 in the user's zone, so a date from 2025 carries its year.
function inOctober2026() {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-12T10:00:00Z'))
  onTestFinished(() => {
    vi.useRealTimers()
  })
}

const groceries = { id: 1, name: 'Groceries', colour: null }
const biedronka = { id: 2, name: 'Biedronka', colour: null }

test('recent transactions list the newest rows with their tags A–Z, date and signed amount', async () => {
  inOctober2026()
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardOf({
      ...october,
      recent: [
        row(1, 'Weekly groceries', {
          amount: 8_640,
          date: '2026-10-10',
          tags: [groceries, biedronka],
        }),
        row(2, 'October salary', {
          amount: 820_000,
          kind: 'income',
          date: '2026-10-05',
        }),
        row(3, '', { amount: 5_820, date: '2025-12-02' }),
      ],
    }).handler,
  )

  renderApp('/')

  const card = await screen.findByRole('region', {
    name: 'Recent transactions',
  })
  const rows = within(card).getAllByRole('listitem')
  expect(rows.map((each) => each.textContent)).toEqual([
    'Weekly groceriesBiedronka · Groceries · 10 Oct−86,40 PLN',
    'October salaryNo tags · 5 Oct+8 200,00 PLN',
    'No descriptionNo tags · 2 Dec 2025−58,20 PLN',
  ])
  expect(within(card).getByText('+8 200,00 PLN')).toHaveClass('text-income')
  expect(within(card).getByText('No description')).toHaveClass(
    'text-text-muted',
  )
})

test('a recent row opens its month’s transactions, and View all opens all time', async () => {
  inOctober2026()
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardOf({
      ...october,
      recent: [
        row(1, 'Weekly groceries', { date: '2026-10-10' }),
        row(2, 'Prescription', { date: '2025-12-02' }),
      ],
    }).handler,
  )

  renderApp('/')

  const card = await screen.findByRole('region', {
    name: 'Recent transactions',
  })
  expect(
    within(card).getByRole('link', { name: /Weekly groceries/ }),
  ).toHaveAttribute('href', '/transactions?period=2026-10')
  expect(
    within(card).getByRole('link', { name: /Prescription/ }),
  ).toHaveAttribute('href', '/transactions?period=2025-12')
  expect(within(card).getByRole('link', { name: 'View all' })).toHaveAttribute(
    'href',
    '/transactions?period=all',
  )
})

test('with no recent transactions the card is left out, not drawn empty', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardOf(october).handler,
  )

  renderApp('/')

  await screen.findByRole('region', { name: 'This month' })
  expect(
    screen.queryByRole('region', { name: 'Recent transactions' }),
  ).not.toBeInTheDocument()
})

test('the untagged nudge names how many and their expenses over all time, and opens them over all time', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardOf({ ...october, untagged: { count: 3, amount: 14_230 } }).handler,
  )

  renderApp('/')

  expect(await screen.findByRole('link', { name: nudgeName })).toHaveAttribute(
    'href',
    '/transactions?period=all&untagged=true',
  )
})

test('with nothing untagged the nudge is left out', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardOf(october).handler,
  )

  renderApp('/')

  await screen.findByRole('region', { name: 'This month' })
  expect(
    screen.queryByRole('link', { name: /untagged/ }),
  ).not.toBeInTheDocument()
})

test('the nudge waits for the dashboard, and stays out when it fails to load', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    http.get('/api/dashboard', async () => {
      await delay(50)
      return HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Not found', status: 404 },
        { status: 404 },
      )
    }),
  )

  renderApp('/')

  await screen.findByText('Loading dashboard')
  expect(
    screen.queryByRole('link', { name: /untagged/ }),
  ).not.toBeInTheDocument()
  await screen.findByRole('alert')
  expect(
    screen.queryByRole('link', { name: /untagged/ }),
  ).not.toBeInTheDocument()
})

test('a transaction deleted elsewhere leaves Recent even when the dashboard fails to reload', async () => {
  inOctober2026()
  const rent = row(1, 'Rent')
  const lidl = row(2, 'Lidl')
  let deleted = false
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    tagsListed([]),
    http.get<never, never, Dashboard | Problem>('/api/dashboard', () => {
      if (!deleted)
        return HttpResponse.json<Dashboard>({
          ...october,
          recent: [rent, lidl],
        })
      return HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Server error', status: 500 },
        { status: 500 },
      )
    }),
    http.get('/api/transaction_months', () =>
      HttpResponse.json<string[]>(['2026-10']),
    ),
    http.get('/api/transactions', () =>
      HttpResponse.json(transactionPage(deleted ? [lidl] : [rent, lidl])),
    ),
    http.delete('/api/transactions/:id', () => {
      deleted = true
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { router, user } = renderApp('/')
  await screen.findByRole('region', { name: 'Recent transactions' })

  await act(() => router.navigate('/transactions'))
  await user.click(
    await screen.findByRole('button', { name: 'Delete transaction Rent' }),
  )
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Delete transaction',
    }),
  )
  await waitFor(() => {
    expect(
      screen.queryByRole('button', { name: 'Delete transaction Rent' }),
    ).not.toBeInTheDocument()
  })
  await act(() => router.navigate('/'))

  const card = await screen.findByRole('region', {
    name: 'Recent transactions',
  })
  expect(
    within(card)
      .getAllByRole('listitem')
      .map((each) => each.textContent),
  ).toEqual([expect.stringContaining('Lidl')])
})

test('a dashboard left open past midnight into a new month turns to that month and its figures', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date('2026-11-30T22:59:30Z'))
  onTestFinished(() => {
    vi.useRealTimers()
  })
  const dashboard = dashboardOf(october)
  server.use(
    signedInAs({ time_zone: 'Europe/Warsaw', currency_locked: true }),
    budgetsListed({}),
    tagsListed([]),
    dashboard.handler,
  )
  renderApp('/')
  await screen.findByRole('region', { name: 'This month' })
  expect(screen.getByText('November 2026')).toBeInTheDocument()

  await act(() => vi.advanceTimersByTime(60_000))

  expect(await screen.findByText('December 2026')).toBeInTheDocument()
  await waitFor(() => {
    expect(dashboard.months).toEqual(['2026-11', '2026-12'])
  })
})

test('a dashboard brought back into focus after midnight turns to the new month', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-30T22:59:30Z'))
  onTestFinished(() => {
    vi.useRealTimers()
  })
  server.use(
    signedInAs({ time_zone: 'Europe/Warsaw', currency_locked: true }),
    budgetsListed({}),
    tagsListed([]),
    dashboardOf(october).handler,
  )
  renderApp('/')
  await screen.findByRole('region', { name: 'This month' })
  expect(screen.getByText('November 2026')).toBeInTheDocument()

  vi.setSystemTime(new Date('2026-12-01T07:00:00Z'))
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })

  expect(await screen.findByText('December 2026')).toBeInTheDocument()
})
