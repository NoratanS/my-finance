import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import {
  budget,
  budgetsFailing,
  budgetsListed,
  budgetsPending,
  type Budget,
} from '@/test/budgetHandlers'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'
import { row } from '@/test/transactionHandlers'

type Dashboard = components['schemas']['Dashboard']

const chip = (id: number, name: string) => ({ id, name, colour: null })
const groceries = chip(1, 'Groceries')

// Main's six, in the API's own order (most spent first), not the card's.
const board = [
  budget(11, groceries, 120_000, { spent: 118_430 }),
  budget(12, chip(2, 'Eating out'), 60_000, { spent: 31_800 }),
  budget(13, chip(3, 'Car'), 40_000, { spent: 41_260 }),
  budget(14, chip(4, 'Party'), 60_000, { spent: 38_600 }),
  budget(15, chip(5, 'Bills'), 30_000, { spent: 22_950 }),
  budget(16, chip(6, 'Health'), 25_000, { spent: 21_000 }),
]

const october: Dashboard = {
  totals: { expense: 118_430, income: 0, net: -118_430 },
  transaction_count: 1,
  untagged: { count: 0, amount: 0 },
  recent: [row(1, 'Weekly groceries', { amount: 8_640, date: '2026-10-10' })],
}

const dashboardShown = () =>
  http.get('/api/dashboard', () => HttpResponse.json<Dashboard>(october))

const budgetsCard = () => screen.findByRole('region', { name: 'Budgets' })
const rowNames = (card: HTMLElement) =>
  within(card)
    .getAllByRole('listitem')
    .map((item) => item.firstElementChild?.firstElementChild?.textContent)

test('the card lists active budgets most used first, saying what is over or left', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    dashboardShown(),
    budgetsListed({ active: board }),
  )

  renderApp('/')

  const card = await budgetsCard()
  await within(card).findByText('Car')
  expect(rowNames(card)).toEqual([
    'Car',
    'Groceries',
    'Health',
    'Bills',
    'Party',
    'Eating out',
  ])
  const [car, groceriesRow] = within(card).getAllByRole('listitem')
  expect(car).toHaveTextContent(/^CarOver by 12,60 PLN412,60 of 400,00 PLN$/)
  expect(groceriesRow).toHaveTextContent(
    /^Groceries15,70 PLN left1 184,30 of 1 200,00 PLN$/,
  )
  expect(
    within(card).getByRole('heading', { level: 2, name: 'Budgets' }),
  ).toBeInTheDocument()
})

test('a budget exactly at its limit has nothing left and is not over', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    dashboardShown(),
    budgetsListed({
      active: [budget(11, groceries, 120_000, { spent: 120_000 })],
    }),
  )

  renderApp('/')

  const card = await budgetsCard()
  expect(await within(card).findByRole('listitem')).toHaveTextContent(
    /^Groceries0,00 PLN left1 200,00 of 1 200,00 PLN$/,
  )
})

test('with eight active budgets the card shows six, and All budgets opens the Active list', async () => {
  const eight: Budget[] = Array.from({ length: 8 }, (_, index) =>
    budget(index + 1, chip(index + 1, `Tag ${String(index + 1)}`), 10_000, {
      spent: index * 1_000,
    }),
  )
  server.use(
    signedInAs({ currency_locked: true }),
    dashboardShown(),
    budgetsListed({ active: eight }),
  )
  const { user, router } = renderApp('/')

  const card = await budgetsCard()
  await within(card).findByText('Tag 8')

  expect(rowNames(card)).toEqual([
    'Tag 8',
    'Tag 7',
    'Tag 6',
    'Tag 5',
    'Tag 4',
    'Tag 3',
  ])
  await user.click(within(card).getByRole('link', { name: 'All budgets' }))
  await waitFor(() => {
    expect(router.state.location.pathname).toBe('/budgets')
  })
  expect(
    await screen.findByRole('button', { name: 'Active', pressed: true }),
  ).toBeInTheDocument()
})

test('with no budget running today the card says so and links to Budgets; past and upcoming never show', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    dashboardShown(),
    budgetsListed({
      past: [budget(1, chip(1, 'September'), 10_000)],
      upcoming: [budget(2, chip(2, 'November'), 10_000)],
    }),
  )
  const { user, router } = renderApp('/')

  const card = await budgetsCard()
  expect(
    await within(card).findByText('No budget is running today.'),
  ).toBeInTheDocument()
  expect(within(card).queryByRole('listitem')).not.toBeInTheDocument()
  expect(card).not.toHaveTextContent(/September|November/)

  await user.click(within(card).getByRole('link', { name: 'New budget' }))
  await waitFor(() => {
    expect(router.state.location.pathname).toBe('/budgets')
  })
})

test('while budgets load, the card holds three skeleton rows', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    dashboardShown(),
    budgetsPending(),
  )

  renderApp('/')

  const card = await budgetsCard()
  expect(within(card).getByText('Loading budgets')).toBeInTheDocument()
  expect(card.querySelector('[aria-busy="true"]')).not.toBeNull()
})

test('budgets that fail to load offer to try again inside the card only', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    dashboardShown(),
    budgetsFailing(),
  )
  const { user } = renderApp('/')

  const card = await budgetsCard()
  const alert = await within(card).findByRole('alert')
  expect(alert).toHaveTextContent('Couldn’t load your budgets.')
  // The dashboard is its own request, so it may land after budgets fail.
  expect(
    await screen.findByRole('region', { name: 'This month' }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('region', { name: 'Recent transactions' }),
  ).toBeInTheDocument()
  expect(screen.getAllByRole('alert')).toHaveLength(1)

  server.use(budgetsListed({ active: board }))
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))

  expect(await within(card).findByText('Car')).toBeInTheDocument()
})

// The card stays mounted throughout, so only the save's own invalidation can refresh it.
test('an expense added from the dashboard refreshes the card’s spent figure without a reload', async () => {
  const lunch = row(2, 'Lunch', { amount: 5_000, date: '2026-10-11' })
  server.use(
    signedInAs({ currency_locked: true }),
    tagsListed([]),
    dashboardShown(),
    budgetsListed({
      active: [budget(11, groceries, 120_000, { spent: 10_000 })],
    }),
    http.post('/api/transactions', () => {
      server.use(
        budgetsListed({
          active: [budget(11, groceries, 120_000, { spent: 15_000 })],
        }),
      )
      return HttpResponse.json(lunch, { status: 201 })
    }),
  )
  const { user } = renderApp('/')
  const card = await budgetsCard()
  expect(await within(card).findByRole('listitem')).toHaveTextContent(
    '100,00 of 1 200,00 PLN',
  )

  // jsdom applies no CSS, so both Adds show; the wider screens' comes last.
  await user.click(
    screen
      .getAllByRole('button', { name: 'Add transaction' })
      .at(-1) as HTMLElement,
  )
  const dialog = screen.getByRole('dialog', { name: 'Add transaction' })
  await user.type(within(dialog).getByLabelText('Amount'), '50')
  await user.click(
    within(dialog).getByRole('button', { name: 'Save transaction' }),
  )

  await waitFor(() => {
    expect(within(card).getByRole('listitem')).toHaveTextContent(
      /^Groceries1 050,00 PLN left150,00 of 1 200,00 PLN$/,
    )
  })
})

// The card has its own query, so it neither waits for the dashboard's nor goes with it.
test('the card shows while the dashboard fails to load, beside the dashboard’s one retry', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    http.get('/api/dashboard', () =>
      HttpResponse.json(
        { type: 'about:blank', title: 'Server error', status: 500 },
        { status: 500 },
      ),
    ),
    budgetsListed({ active: board }),
  )

  renderApp('/')

  const card = await budgetsCard()
  expect(await within(card).findByText('Car')).toBeInTheDocument()
  expect(
    await screen.findByRole('alert', {}, { timeout: 10_000 }),
  ).toHaveTextContent('Couldn’t load your dashboard.')
  expect(within(card).getAllByRole('listitem')).toHaveLength(6)
  expect(
    screen.queryByRole('region', { name: 'Recent transactions' }),
  ).not.toBeInTheDocument()
}, 15_000)
