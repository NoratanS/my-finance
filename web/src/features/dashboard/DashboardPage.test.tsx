import { act, screen } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs, type Problem } from '@/test/sessionHandlers'

type Dashboard = components['schemas']['Dashboard']

const october: Dashboard = {
  totals: { expense: 428_640, income: 820_000, net: 391_360 },
  transaction_count: 37,
}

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
    dashboardOf({
      totals: { expense: 14_260, income: 0, net: -14_260 },
      transaction_count: 1,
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
    dashboardOf({
      totals: { expense: 0, income: 0, net: 0 },
      transaction_count: 0,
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
