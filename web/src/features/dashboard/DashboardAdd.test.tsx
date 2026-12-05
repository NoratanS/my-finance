import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { budgetsListed } from '@/test/budgetHandlers'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs, type Problem } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'
import { row } from '@/test/transactionHandlers'

type Dashboard = components['schemas']['Dashboard']

// jsdom applies no CSS, so the phone's "+" and the wider screens' button both show; the latter comes last.
const headerAdd = () =>
  screen
    .getAllByRole('button', { name: 'Add transaction' })
    .at(-1) as HTMLElement

const rent = row(1, 'Rent', { amount: 210_000, date: '2026-10-03' })
const before: Dashboard = {
  totals: { expense: 210_000, income: 0, net: -210_000 },
  transaction_count: 1,
  untagged: { count: 1, amount: 210_000 },
  recent: [rent],
}

test('adding from the dashboard header refreshes the net, the counts and Recent', async () => {
  const coffee = row(2, 'Coffee', { amount: 1_200, date: '2026-10-04' })
  let dashboard = before
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    tagsListed([]),
    http.get('/api/dashboard', () => HttpResponse.json<Dashboard>(dashboard)),
    http.post('/api/transactions', () => {
      dashboard = {
        totals: { expense: 211_200, income: 0, net: -211_200 },
        transaction_count: 2,
        untagged: { count: 2, amount: 211_200 },
        recent: [coffee, rent],
      }
      return HttpResponse.json(coffee, { status: 201 })
    }),
  )
  const { user } = renderApp('/')
  const card = await screen.findByRole('region', { name: 'This month' })
  expect(card).toHaveTextContent('· 1 transaction this month')

  await user.click(headerAdd())
  const dialog = screen.getByRole('dialog', { name: 'Add transaction' })
  await user.type(within(dialog).getByLabelText('Amount'), '12')
  await user.click(
    within(dialog).getByRole('button', { name: 'Save transaction' }),
  )

  await waitFor(() => {
    expect(card).toHaveTextContent('· 2 transactions this month')
  })
  expect(card).toHaveTextContent('−2 112,00 PLN')
  expect(screen.getByRole('link', { name: /^2 untagged/ })).toBeInTheDocument()
  const recent = screen.getByRole('region', { name: 'Recent transactions' })
  expect(
    within(recent).getAllByRole('link', { name: /Coffee|Rent/ }),
  ).toHaveLength(2)
})

test('Add transaction still opens while the dashboard can’t load', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    tagsListed([]),
    http.get('/api/dashboard', () =>
      HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Not found', status: 404 },
        { status: 404 },
      ),
    ),
  )
  const { user } = renderApp('/')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t load your dashboard.',
  )

  await user.click(headerAdd())

  expect(screen.getByRole('dialog', { name: 'Add transaction' })).toBeVisible()
})

test('Tab reaches the nudge’s Add tags before Add transaction, as they are drawn', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    http.get('/api/dashboard', () => HttpResponse.json<Dashboard>(before)),
  )
  const { user } = renderApp('/')
  const addTags = await screen.findByRole('link', { name: /^1 untagged/ })
  addTags.focus()

  await user.tab()

  expect(headerAdd()).toHaveFocus()
})
