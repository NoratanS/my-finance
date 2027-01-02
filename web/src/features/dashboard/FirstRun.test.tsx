import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import { budgetsListed } from '@/test/budgetHandlers'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'
import { row } from '@/test/transactionHandlers'

test('a new user lands on the first-run dashboard with one Add transaction action', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 12))
  onTestFinished(() => {
    vi.useRealTimers()
  })
  server.use(signedInAs({ currency: 'EUR' }))

  renderApp('/')

  expect(
    await screen.findByRole('heading', {
      name: 'Start with your first transaction',
    }),
  ).toBeInTheDocument()
  expect(screen.getByText('November 2026')).toBeInTheDocument()
  expect(
    screen.getAllByRole('button', { name: 'Add transaction' }),
  ).toHaveLength(1)
  const emptyState = screen.getByRole('region', {
    name: 'Start with your first transaction',
  })
  expect(emptyState).toHaveTextContent('Amounts are in EUR.')
  expect(
    within(emptyState).getByRole('link', { name: 'settings' }),
  ).toHaveAttribute('href', '/settings')
})

type Dashboard = components['schemas']['Dashboard']
type Session = components['schemas']['Session']

test('first run’s Add transaction opens the add dialog, and saving the first one shows the cards', async () => {
  let locked = false
  const first = row(1, 'Groceries', { amount: 8420, date: '2026-11-12' })
  server.use(
    http.get('/api/session', () =>
      HttpResponse.json<Session>({
        id: 1,
        email: 'marta@example.com',
        admin: false,
        currency: 'PLN',
        currency_locked: locked,
        time_zone: 'Europe/Warsaw',
        accent: '#7fb0ff',
      }),
    ),
    budgetsListed({}),
    http.post('/api/transactions', () => {
      locked = true
      return HttpResponse.json(first, { status: 201 })
    }),
    http.get('/api/dashboard', () =>
      HttpResponse.json<Dashboard>({
        totals: { expense: 8420, income: 0, net: -8420 },
        transaction_count: 1,
        untagged: { count: 1, amount: 8420 },
        recent: [first],
      }),
    ),
    tagsListed([]),
  )
  const { user } = renderApp('/')
  const firstRun = await screen.findByRole('region', {
    name: 'Start with your first transaction',
  })

  await user.click(
    within(firstRun).getByRole('button', { name: 'Add transaction' }),
  )

  const dialog = screen.getByRole('dialog', { name: 'Add transaction' })
  await user.type(within(dialog).getByLabelText('Amount'), '84,20')
  await user.click(
    within(dialog).getByRole('button', { name: 'Save transaction' }),
  )

  const card = await screen.findByRole('region', { name: 'This month' })
  expect(card).toHaveTextContent('1 transaction')
  expect(
    screen.queryByRole('region', { name: 'Start with your first transaction' }),
  ).not.toBeInTheDocument()
  // The dialog closes once the save's refreshes settle, which may be after the cards show.
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  // Its opener is gone with first run, so focus goes to the header's Add rather than the page.
  expect(document.activeElement).toHaveAccessibleName('Add transaction')
  expect(document.activeElement?.closest('header')).not.toBeNull()
})

test('a saved first expense leaves first run even if every session refresh fails, and retry only reads', async () => {
  const first = row(1, 'Coffee')
  let saves = 0
  let failedReads = 0
  server.use(
    signedInAs(),
    tagsListed([]),
    budgetsListed({}),
    http.post('/api/transactions', () => {
      saves += 1
      server.use(
        http.get('/api/session', () => {
          failedReads += 1
          return HttpResponse.error()
        }),
      )
      return HttpResponse.json(first, { status: 201 })
    }),
    http.get('/api/dashboard', () =>
      HttpResponse.json<Dashboard>({
        totals: { expense: 1000, income: 0, net: -1000 },
        transaction_count: 1,
        untagged: { count: 1, amount: 1000 },
        recent: [first],
      }),
    ),
  )
  const { user } = renderApp('/', { retries: true })
  await user.click(
    await screen.findByRole('button', { name: 'Add transaction' }),
  )
  const dialog = within(screen.getByRole('dialog'))
  await user.type(dialog.getByLabelText('Amount'), '10')
  await user.type(dialog.getByLabelText(/^Description/), 'Coffee')
  await user.click(dialog.getByRole('button', { name: 'Save transaction' }))

  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  )
  expect(failedReads).toBe(4)
  expect(
    screen.queryByText('Start with your first transaction'),
  ).not.toBeInTheDocument()
  expect(await screen.findByText('Coffee')).toBeInTheDocument()
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Couldn’t refresh your session.')
  server.use(signedInAs({ currency_locked: true }))
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(alert).not.toBeInTheDocument())
  expect(saves).toBe(1)
})
