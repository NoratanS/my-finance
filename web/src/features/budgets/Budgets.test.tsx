import { screen, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import {
  budget,
  budgetsFailing,
  budgetsListed,
  budgetsPending,
} from '@/test/budgetHandlers'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'

type Transaction = components['schemas']['Transaction']
type TransactionPage = components['schemas']['TransactionPage']

const groceries = { id: 1, name: 'Groceries', colour: 'mint' } as const
const car = { id: 2, name: 'Car', colour: 'peach' } as const
const health = { id: 3, name: 'Health', colour: 'rose' } as const
const leisure = { id: 4, name: 'Leisure', colour: 'butter' } as const

// The board's four, as the API sorts them: most spent first.
const board = [
  budget(11, groceries, 120_000, { spent: 118_430 }),
  budget(12, car, 40_000, { spent: 41_260 }),
  budget(13, health, 25_000, {
    spent: 21_000,
    ends_on: '2026-12-31',
  }),
  budget(14, leisure, 30_000, { spent: 15_000 }),
]

const card = (name: string) => screen.getByRole('article', { name })

test('the page shows each active budget as a card with what is left, % used, spent and limit', async () => {
  server.use(signedInAs(), budgetsListed({ active: board }))

  renderApp('/budgets')

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Budgets' }),
  ).toBeInTheDocument()
  await screen.findByRole('article', { name: 'Groceries' })
  expect(
    screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent),
  ).toEqual(['Groceries', 'Car', 'Health', 'Leisure'])
  expect(screen.getByText('Active today')).toBeInTheDocument()
  expect(
    screen.getByText(
      'Each budget counts every expense that carries its tag. A transaction with two budgeted tags counts in both.',
    ),
  ).toBeInTheDocument()
  expect(card('Groceries')).toHaveTextContent(
    /^Groceries1 Oct – 31 Oct 202615,70 PLN left99% usedSpent 1 184,30 PLNLimit 1 200,00 PLN$/,
  )
  expect(card('Car')).toHaveTextContent('12,60 PLN over')
  expect(card('Car')).toHaveTextContent('Over budget')
  expect(card('Car')).not.toHaveTextContent('% used')
  expect(card('Health')).toHaveTextContent('1 Oct – 31 Dec 2026')
  expect(card('Health')).toHaveTextContent('40,00 PLN left84% used')
  expect(card('Leisure')).toHaveTextContent('150,00 PLN left50% used')
})

test('a budget at its limit has nothing left and is not over; 99.6% reads 99%', async () => {
  server.use(
    signedInAs(),
    budgetsListed({
      active: [
        budget(11, groceries, 100_000, { spent: 100_000 }),
        budget(12, car, 100_000, { spent: 99_600 }),
      ],
    }),
  )

  renderApp('/budgets')

  const atLimit = await screen.findByRole('article', { name: 'Groceries' })
  expect(atLimit).toHaveTextContent('0,00 PLN left100% used')
  expect(atLimit).not.toHaveTextContent('Over budget')
  expect(card('Car')).toHaveTextContent('4,00 PLN left99% used')
})

test('a budget across a new year names both years; a one-day budget names one date', async () => {
  server.use(
    signedInAs(),
    budgetsListed({
      active: [
        budget(11, groceries, 100_000, {
          starts_on: '2026-12-15',
          ends_on: '2027-01-15',
        }),
        budget(12, car, 100_000, {
          starts_on: '2026-10-01',
          ends_on: '2026-10-01',
        }),
      ],
    }),
  )

  renderApp('/budgets')

  expect(
    await screen.findByRole('article', { name: 'Groceries' }),
  ).toHaveTextContent('15 Dec 2026 – 15 Jan 2027')
  expect(card('Car')).toHaveTextContent(/^Car1 Oct 2026/)
})

test('the segments show past and upcoming budgets, kept in the address, and Back returns', async () => {
  server.use(
    signedInAs(),
    budgetsListed({
      active: board,
      past: [budget(21, groceries, 120_000, { spent: 118_430 })],
      upcoming: [
        budget(31, leisure, 30_000, {
          starts_on: '2027-01-01',
          ends_on: '2027-01-31',
        }),
      ],
    }),
  )
  const { user, router } = renderApp('/budgets')
  const segments = await screen.findByRole('group', { name: 'Period' })
  expect(
    within(segments).getByRole('button', { name: 'Active' }),
  ).toHaveAttribute('aria-pressed', 'true')

  await user.click(within(segments).getByRole('button', { name: 'Past' }))

  expect(await screen.findByText('Ended')).toBeInTheDocument()
  expect(
    await screen.findByRole('article', { name: 'Groceries' }),
  ).toHaveTextContent('15,70 PLN under99% used')
  expect(router.state.location.search).toBe('?timing=past')
  expect(
    within(segments).getByRole('button', { name: 'Past' }),
  ).toHaveAttribute('aria-pressed', 'true')

  await user.click(within(segments).getByRole('button', { name: 'Upcoming' }))

  expect(await screen.findByText('Not started yet')).toBeInTheDocument()
  const upcoming = await screen.findByRole('article', { name: 'Leisure' })
  expect(upcoming).toHaveTextContent('300,00 PLN left0% used')
  expect(upcoming).toHaveTextContent('1 Jan – 31 Jan 2027')

  await router.navigate(-1)

  expect(await screen.findByText('Ended')).toBeInTheDocument()
  expect(router.state.location.search).toBe('?timing=past')

  await user.click(within(segments).getByRole('button', { name: 'Active' }))

  expect(router.state.location.search).toBe('')
})

test('a link to past budgets opens on them', async () => {
  let asked: string | null | undefined
  server.use(
    signedInAs(),
    // First, so it sees the request and lets the list answer.
    http.get('/api/budgets', ({ request }) => {
      asked = new URL(request.url).searchParams.get('timing')
    }),
    budgetsListed({ past: [budget(21, car, 40_000, { spent: 41_260 })] }),
  )

  renderApp('/budgets?timing=past')

  expect(await screen.findByRole('article', { name: 'Car' })).toHaveTextContent(
    '12,60 PLN overOver budget',
  )
  expect(asked).toBe('past')
})

test('while the first list loads, skeleton cards stand in and no segments show until the counts arrive', async () => {
  server.use(signedInAs(), budgetsPending())

  renderApp('/budgets')

  expect(await screen.findByText('Loading budgets')).toBeInTheDocument()
  expect(
    screen.queryByRole('group', { name: 'Period' }),
  ).not.toBeInTheDocument()
})

test('switching segments keeps the segments up while the next list loads, without the last cards', async () => {
  server.use(
    signedInAs(),
    // First, so the past list never answers.
    http.get('/api/budgets', async ({ request }) => {
      if (new URL(request.url).searchParams.get('timing') === 'past')
        await delay('infinite')
    }),
    budgetsListed({ active: board, past: [budget(21, car, 40_000)] }),
  )
  const { user } = renderApp('/budgets')
  const segments = await screen.findByRole('group', { name: 'Period' })
  await screen.findByRole('article', { name: 'Groceries' })

  await user.click(within(segments).getByRole('button', { name: 'Past' }))

  expect(await screen.findByText('Loading budgets')).toBeInTheDocument()
  expect(screen.queryByRole('article')).not.toBeInTheDocument()
  expect(
    within(screen.getByRole('group', { name: 'Period' })).getByRole('button', {
      name: 'Past',
    }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('a list that fails to load offers to try again', async () => {
  server.use(signedInAs(), budgetsFailing())
  const { user } = renderApp('/budgets')

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Couldn’t load your budgets.')
  server.use(budgetsListed({ active: board }))
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))

  expect(
    await screen.findByRole('article', { name: 'Groceries' }),
  ).toBeInTheDocument()
})

test('with no budgets at all, the page explains budgets instead of offering segments', async () => {
  server.use(signedInAs(), budgetsListed({}))

  renderApp('/budgets')

  expect(
    await screen.findByRole('heading', { level: 2, name: 'No budgets yet' }),
  ).toBeInTheDocument()
  expect(
    screen.getByText(
      'Set a spending limit for a tag over any dates: a month, a trip, a quarter.',
    ),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('group', { name: 'Period' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByText(/Each budget counts every expense/),
  ).not.toBeInTheDocument()
})

test('an empty segment says so while the segments stay', async () => {
  server.use(signedInAs(), budgetsListed({ past: [budget(21, car, 40_000)] }))
  const { user } = renderApp('/budgets')

  expect(
    await screen.findByText('No budget is active today.'),
  ).toBeInTheDocument()
  const segments = screen.getByRole('group', { name: 'Period' })
  await user.click(within(segments).getByRole('button', { name: 'Upcoming' }))

  expect(await screen.findByText('No budget starts later.')).toBeInTheDocument()
  await user.click(within(segments).getByRole('button', { name: 'Past' }))
  expect(
    await screen.findByRole('article', { name: 'Car' }),
  ).toBeInTheDocument()
})

test('an expense added on Transactions shows on its budget when the page opens again', async () => {
  const lunch: Transaction = {
    id: 9,
    amount: 5_000,
    kind: 'expense',
    date: '2026-10-05',
    description: 'Lunch',
    tags: [groceries],
  }
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({ active: [budget(11, groceries, 120_000)] }),
    tagsListed([]),
    http.get('/api/transaction_months', () =>
      HttpResponse.json<string[]>(['2026-10']),
    ),
    http.get('/api/transactions', () =>
      HttpResponse.json<TransactionPage>({
        data: [],
        meta: {
          page: 1,
          total_pages: 1,
          total_count: 0,
          period: '2026-10',
          totals: { expense: 0, income: 0, net: 0 },
          untagged_count: 0,
        },
      }),
    ),
    http.post('/api/transactions', () => {
      server.use(
        budgetsListed({
          active: [budget(11, groceries, 120_000, { spent: 5_000 })],
        }),
      )
      return HttpResponse.json<Transaction>(lunch, { status: 201 })
    }),
  )
  const { user } = renderApp('/budgets')
  expect(
    await screen.findByRole('article', { name: 'Groceries' }),
  ).toHaveTextContent('1 200,00 PLN left')
  const nav = screen.getByRole('navigation', { name: 'Main' })

  await user.click(within(nav).getByRole('link', { name: 'Transactions' }))
  await user.click(
    await screen.findByRole('button', { name: 'Add transaction' }),
  )
  const dialog = screen.getByRole('dialog', { name: 'Add transaction' })
  await user.type(within(dialog).getByLabelText('Amount'), '50')
  await user.click(
    within(dialog).getByRole('button', { name: 'Save transaction' }),
  )
  await screen.findByRole('heading', { level: 1, name: 'Transactions' })
  await user.click(within(nav).getByRole('link', { name: 'Budgets' }))

  expect(
    await screen.findByRole('article', { name: 'Groceries' }),
  ).toHaveTextContent('1 150,00 PLN left')
})
