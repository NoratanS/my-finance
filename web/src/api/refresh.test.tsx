import { screen, waitFor, within } from '@testing-library/react'
import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import { dropAfter, staleAfter } from '@/api/refresh'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import { dashboardQueries } from '@/features/dashboard/dashboardQueries'
import { insightQueries } from '@/features/insights/insightQueries'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { tagQueries } from '@/features/tags/tagQueries'
import { transactionQueries } from '@/features/transactions/transactionQueries'
import { budgetsListed } from '@/test/budgetHandlers'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'
import { subscription, subscriptionsPaying } from '@/test/subscriptionHandlers'
import {
  mergePreviewShown,
  type Tag,
  tag,
  tagDetailUntilGone,
  tagsListed,
} from '@/test/tagHandlers'
import { row } from '@/test/transactionHandlers'

type Dashboard = components['schemas']['Dashboard']

const sources = import.meta.glob<string>('/src/**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const files = Object.entries(sources).filter(
  ([path]) => !/\.test\.tsx?$|\/test\/|schema\.d\.ts$/.test(path),
)
const rootOf = (key: QueryKey) => JSON.stringify(key[0])

// A refused invite or reset link re-reads only itself (see useSignup, useResetPassword); no change makes it stale.
const linkRoots = ['"signups"', '"password-resets"']

test('every query family root is refreshed by some kind of change', () => {
  const factories = files.filter(([path]) => path.endsWith('Queries.ts'))
  expect(factories.length).toBeGreaterThan(10)
  const refreshed = new Set(Object.values(staleAfter).flat().map(rootOf))
  for (const [path, code] of factories) {
    const root = /(?:all: \(\) => |queryKey: )\['([\w-]+)'/.exec(code)?.[1]
    expect(root, `${path} has no root`).toBeDefined()
    const key = JSON.stringify(root)
    if (!linkRoots.includes(key)) expect(refreshed, path).toContain(key)
  }
})

// Their results are read off transactions: whatever makes the list stale makes them stale too.
test('every change that refreshes transactions refreshes the dashboard and insight results', () => {
  const derived = [dashboardQueries.all(), insightQueries.all()].map(rootOf)
  for (const [kind, keys] of Object.entries(staleAfter)) {
    const roots = keys.map(rootOf)
    if (roots.includes(rootOf(transactionQueries.all())))
      expect(roots, kind).toEqual(expect.arrayContaining(derived))
  }
})

test('a restore refreshes the session and every ledger query', () => {
  expect(staleAfter.restore).toEqual(
    expect.arrayContaining([
      sessionQueries.current().queryKey,
      transactionQueries.all(),
      tagQueries.all(),
      budgetQueries.all(),
      subscriptionQueries.all(),
      dashboardQueries.all(),
      savedInsightQueries.all(),
      insightQueries.all(),
    ]),
  )
})

// A tag's details count the saved insights naming it, for its delete and merge dialogs.
test('a saved insight saved, pinned or deleted makes the tags stale', () => {
  expect(staleAfter.savedInsight.map(rootOf)).toContain(
    rootOf(tagQueries.all()),
  )
})

// A refused link re-reads only itself; a gone tag's detail reloads the lists only, or the 404ing detail would loop;
// a new day re-reads everything, no change in particular.
const exempt = [
  '/src/features/signup/useSignup.ts',
  '/src/features/password-reset/useResetPassword.ts',
  '/src/features/tags/tagQueries.ts',
  '/src/lib/useToday.ts',
]

test('no query is made stale outside the refresh table', () => {
  const invalidating = files
    .filter(([, code]) => code.includes('invalidateQueries'))
    .map(([path]) => path)
  expect(invalidating.toSorted()).toEqual(
    ['/src/api/refresh.ts', ...exempt].toSorted(),
  )
})

// These change no listed data: they set or end the session, read a backup, or make a link nothing lists.
const changeNoList = [
  '/src/features/auth/useSessionMutation.ts',
  '/src/features/auth/useSignOut.ts',
  '/src/features/auth/SignInPage.tsx',
  '/src/features/settings/LedgerSection.tsx',
  '/src/features/settings/PasswordSection.tsx',
  '/src/features/settings/useDownload.ts',
  '/src/features/settings/useCreateResetLink.ts',
  '/src/features/settings/useDeleteAccount.ts',
  ...exempt,
]

// useForgetTag refreshes for the tag deletes and merges that end in it.
test('every mutation hook refreshes through useRefresh', () => {
  const hooks = files.filter(
    ([path, code]) =>
      code.includes('useMutation(') && !changeNoList.includes(path),
  )
  expect(hooks.length).toBeGreaterThanOrEqual(19)
  for (const [path, code] of hooks)
    expect(code, path).toMatch(/import \{[^}]*\buse(Refresh|ForgetTag)\b/)
})

test('every kind of change says which rows it drops', () => {
  expect(Object.keys(dropAfter).toSorted()).toEqual(
    Object.keys(staleAfter).toSorted(),
  )
})

// A list a delete leaves behind: a reload that fails keeps the cached list, which must not hold the removed row.
test('every listed query family drops a removed row through some kind of change', () => {
  const factories = files.filter(
    ([path, code]) => path.endsWith('Queries.ts') && code.includes('lists: ('),
  )
  expect(factories.length).toBeGreaterThanOrEqual(5)
  const dropped = new Set(
    Object.values(dropAfter)
      .flat()
      .map(({ queryKey }) => rootOf(queryKey)),
  )
  for (const [path, code] of factories) {
    const root = /all: \(\) => \['([\w-]+)'/.exec(code)?.[1]
    expect(root, `${path} has no root`).toBeDefined()
    expect(dropped, path).toContain(JSON.stringify(root))
  }
})

test('the dashboard drops a removed transaction from Recent', () => {
  for (const kind of ['transaction', 'payment'] as const)
    expect(dropAfter[kind], kind).toContainEqual({
      queryKey: dashboardQueries.all(),
      rows: 'recent',
    })
})

test('no rows are dropped outside the drop table', () => {
  const dropping = files
    .filter(([, code]) => code.includes('setQueriesData'))
    .map(([path]) => path)
  expect(dropping).toEqual(['/src/api/refresh.ts'])
})

const seed = (queryClient: QueryClient, keys: QueryKey[]) => {
  for (const key of keys) queryClient.setQueryData(key, { data: [] })
}
const isStale = (queryClient: QueryClient, key: QueryKey) =>
  queryClient.getQueryState(key)?.isInvalidated

afterEach(() => {
  vi.useRealTimers()
})

test('a transaction save refreshes the subscriptions list and the dashboard', async () => {
  const coffee = row(2, 'Coffee', { amount: 1_200, date: '2026-10-04' })
  let dashboard: Dashboard = {
    totals: { expense: 0, income: 0, net: 0 },
    transaction_count: 1,
    untagged: { count: 0, amount: 0 },
    recent: [],
  }
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    tagsListed([]),
    http.get('/api/dashboard', () => HttpResponse.json<Dashboard>(dashboard)),
    http.post('/api/transactions', () => {
      dashboard = { ...dashboard, transaction_count: 2, recent: [coffee] }
      return HttpResponse.json(coffee, { status: 201 })
    }),
  )
  const { queryClient, user } = renderApp('/')
  const card = await screen.findByRole('region', { name: 'This month' })
  const subscriptions = subscriptionQueries.list().queryKey
  seed(queryClient, [subscriptions])

  await user.click(
    // jsdom applies no CSS, so the phone's "+" shows too; the header's button comes last.
    screen
      .getAllByRole('button', { name: 'Add transaction' })
      .at(-1) as HTMLElement,
  )
  const dialog = screen.getByRole('dialog', { name: 'Add transaction' })
  await user.type(within(dialog).getByLabelText('Amount'), '12')
  await user.click(
    within(dialog).getByRole('button', { name: 'Save transaction' }),
  )

  await waitFor(() => {
    expect(card).toHaveTextContent('· 2 transactions this month')
  })
  expect(isStale(queryClient, subscriptions)).toBe(true)
})

test('a tag merge refreshes the saved insights', async () => {
  const restaurant = tag(7, 'Restaurant', { transaction_count: 3 })
  const eatingOut = tag(8, 'Eating out')
  const { state: detail, handler } = tagDetailUntilGone(restaurant.id, 3)
  server.use(
    signedInAs(),
    mergePreviewShown(),
    tagsListed([restaurant, eatingOut]),
    handler,
    http.post('/api/tags/:tagId/merges', () => {
      detail.gone = true
      server.use(tagsListed([eatingOut]))
      return HttpResponse.json<Tag>(eatingOut, { status: 201 })
    }),
  )
  const { queryClient, router, user } = renderApp('/tags?tag=7')
  const details = await screen.findByRole('complementary', {
    name: 'Tag details: Restaurant',
  })
  const saved = savedInsightQueries.list().queryKey
  seed(queryClient, [saved])

  await user.click(
    await within(details).findByRole('button', {
      name: 'More actions for Restaurant: rename, change colour, merge, delete',
    }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Merge into…' }))
  const picker = screen.getByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  await user.selectOptions(
    within(picker).getByLabelText('Tag to keep'),
    'Eating out',
  )
  await user.click(within(picker).getByRole('button', { name: 'Continue' }))
  await user.click(screen.getByRole('button', { name: 'Merge tags' }))

  await waitFor(() => {
    expect(router.state.location.search).toBe('')
  })
  await waitFor(() => {
    expect(isStale(queryClient, saved)).toBe(true)
  })
})

test('a payment refreshes transactions and budgets', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-04T23:30:00Z'))
  const netflix = subscription(12, 'Netflix', {
    next_charge_on: '2026-12-01',
    overdue: true,
  })
  const paying = subscriptionsPaying([netflix], (paid) => ({
    ...paid,
    next_charge_on: '2027-01-01',
    overdue: false,
  }))
  server.use(signedInAs(), tagsListed([]), ...paying.handlers)
  const { queryClient, user } = renderApp('/subscriptions')
  const table = await screen.findByRole('table')
  const transactions = [...transactionQueries.lists(), 'seeded']
  const budgets = [...budgetQueries.lists(), 'seeded']
  seed(queryClient, [transactions, budgets])

  await user.click(
    within(table).getByRole('button', { name: 'More actions for Netflix' }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Mark as paid' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Netflix')
  expect(isStale(queryClient, transactions)).toBe(true)
  expect(isStale(queryClient, budgets)).toBe(true)
})
