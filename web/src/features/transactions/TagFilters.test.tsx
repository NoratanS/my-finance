import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test } from 'vitest'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'
import { tag, tagsFailing, tagsListed } from '@/test/tagHandlers'
import {
  row,
  type TransactionPage,
  transactionPage,
} from '@/test/transactionHandlers'

const groceries = tag(3, 'Groceries')
const biedronka = tag(7, 'Biedronka')
const food = tag(9, 'Food')

const rent = row(1, 'Rent', { amount: 210000 })

// Every list request's raw query string, as the client built it, answered with Rent.
function listAsked(meta: Partial<TransactionPage['meta']> = {}) {
  const asked: string[] = []
  server.use(
    http.get('/api/transactions', ({ request }) => {
      asked.push(decodeURIComponent(new URL(request.url).search))
      return HttpResponse.json(
        transactionPage([rent], {
          totals: { expense: 210000, income: 0, net: -210000 },
          untagged_count: 3,
          ...meta,
        }),
      )
    }),
  )
  return asked
}

const listedNothing = (period: string) =>
  http.get('/api/transactions', () =>
    HttpResponse.json(transactionPage([], { period })),
  )

beforeEach(() => {
  server.use(
    signedInAs({ currency_locked: true }),
    http.get('/api/transaction_months', () =>
      HttpResponse.json<string[]>(['2026-10']),
    ),
    tagsListed([groceries, biedronka, food]),
  )
})

const totals = () =>
  screen.getByRole('region', { name: 'Totals for these filters' })

test('picking tags narrows the list to all of them, keeps them in the address and names them in the caption', async () => {
  const asked = listAsked()
  const { router } = renderApp('/transactions')
  // No pause between actions: the second pick lands before the first one's navigation settles (#92).
  const user = userEvent.setup({ delay: null })

  await user.click(await screen.findByRole('button', { name: 'Filter by tag' }))
  const picker = screen.getByRole('dialog', { name: 'Filter by tag' })
  await user.click(
    await within(picker).findByRole('option', { name: 'Groceries' }),
  )
  await user.click(within(picker).getByRole('option', { name: 'Biedronka' }))

  await waitFor(() => {
    expect(router.state.location.search).toBe('?tag=3&tag=7')
  })
  // The array as Rails reads one: tag_ids[] repeated, not a bare tag_ids it would keep only the last of.
  await waitFor(() => {
    expect(asked.at(-1)).toBe('?tag_ids[]=3&tag_ids[]=7')
  })
  expect(
    await screen.findByRole('button', { name: 'Remove filter Biedronka' }),
  ).toBeInTheDocument()
  await waitFor(() => {
    expect(totals()).toHaveTextContent(
      'October 2026 · all types · Biedronka + Groceries',
    )
  })
})

test('after Back, a filter change builds on the address Back showed', async () => {
  listAsked()
  const { user, router } = renderApp('/transactions')

  await user.click(await screen.findByRole('button', { name: 'Filter by tag' }))
  await user.click(
    within(screen.getByRole('dialog', { name: 'Filter by tag' })).getByRole(
      'option',
      { name: 'Groceries' },
    ),
  )
  await waitFor(() => {
    expect(router.state.location.search).toBe('?tag=3')
  })
  await act(() => router.navigate(-1))
  await user.click(
    within(screen.getByRole('group', { name: 'Type' })).getByRole('button', {
      name: 'Income',
    }),
  )

  await waitFor(() => {
    expect(router.state.location.search).toBe('?kind=income')
  })
})

test('over All time, Untagged’s count needs no scope', async () => {
  listAsked({ untagged_count: 3 })
  renderApp('/transactions?period=all')

  expect(
    await screen.findByRole('button', { name: 'Untagged · 3' }),
  ).toBeInTheDocument()
})

test('Untagged shows the all-time count and says so, narrows the list, and turns the tag filter off while on', async () => {
  const asked = listAsked({ untagged_count: 3 })
  const { user, router } = renderApp('/transactions')

  const untagged = await screen.findByRole('button', {
    name: 'Untagged · 3 all time',
  })
  await user.click(untagged)

  // Query again: the chip can re-render after the click, leaving `untagged` stale.
  expect(
    await screen.findByRole('button', {
      name: 'Untagged · 3 all time',
      pressed: true,
    }),
  ).toBeInTheDocument()
  await waitFor(() => {
    expect(router.state.location.search).toBe('?untagged=true')
  })
  await waitFor(() => {
    expect(asked.at(-1)).toBe('?untagged=true')
  })
  expect(screen.getByRole('button', { name: 'Filter by tag' })).toBeDisabled()
  expect(
    screen.getByRole('button', { name: 'Filter by tag' }),
  ).toHaveAccessibleDescription('Turn off Untagged to filter by tag.')
  await waitFor(() => {
    expect(totals()).toHaveTextContent(
      'October 2026 · all types · untagged only',
    )
  })
})

test('with a tag chosen, Untagged is off', async () => {
  listAsked()

  renderApp('/transactions?tag=3')

  expect(
    await screen.findByRole('button', { name: 'Remove filter Groceries' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /^Untagged/ })).toBeDisabled()
})

test('a link with tags and Untagged opens on the tags alone', async () => {
  const asked = listAsked()

  renderApp('/transactions?tag=3&untagged=true')

  expect(
    await screen.findByRole('button', { name: 'Remove filter Groceries' }),
  ).toBeInTheDocument()
  await waitFor(() => {
    expect(asked).toEqual(['?tag_ids[]=3'])
  })
  expect(screen.getByRole('button', { name: /^Untagged/ })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
})

test('a tag that is gone drops from the address once the tags load', async () => {
  const asked = listAsked()
  const { router } = renderApp('/transactions?tag=3&tag=404&q=rent')

  await waitFor(() => {
    expect(router.state.location.search).toBe('?tag=3&q=rent')
  })
  await waitFor(() => {
    expect(asked.at(-1)).toBe('?q=rent&tag_ids[]=3')
  })
  expect(screen.getByLabelText('Search descriptions')).toHaveValue('rent')
})

test('the picker takes at most 5 tags', async () => {
  const many = [1, 2, 3, 4, 5, 6].map((id) => tag(id, `Tag ${String(id)}`))
  server.use(tagsListed(many))
  listAsked()
  const { user } = renderApp('/transactions?tag=1&tag=2&tag=3&tag=4&tag=5')

  await user.click(
    await screen.findByRole('button', { name: 'Add another tag filter' }),
  )
  const picker = screen.getByRole('dialog', { name: 'Filter by tag' })

  expect(within(picker).getByRole('option', { name: 'Tag 6' })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  expect(within(picker).getByRole('status')).toHaveTextContent(
    'That’s the limit of 5 tags. Remove one to add another.',
  )
})

test('Clear filters turns tags and Untagged off too', async () => {
  server.use(listedNothing('2026-10'))
  const { user, router } = renderApp('/transactions?tag=3&tag=7')

  const empty = await screen.findByRole('region', {
    name: 'No transactions match these filters',
  })
  expect(empty).toHaveTextContent(
    'They must carry every chosen tag. Try fewer tags, another month or All time.',
  )
  await user.click(within(empty).getByRole('button', { name: 'Clear filters' }))

  await waitFor(() => {
    expect(router.state.location.search).toBe('')
  })
})

test('with nothing over all time, the page offers other tags too', async () => {
  server.use(listedNothing('all'))

  renderApp('/transactions?period=all&tag=3')

  expect(
    await screen.findByRole('region', {
      name: 'No transactions match these filters',
    }),
  ).toHaveTextContent('Try a different search, type or tags.')
})

test('a link’s tags the API would refuse are dropped, so it still opens', async () => {
  const asked = listAsked()

  renderApp('/transactions?tag=0&tag=abc&tag=03&tag=3')

  expect(
    await screen.findByRole('button', { name: 'Remove filter Groceries' }),
  ).toBeInTheDocument()
  await waitFor(() => {
    expect(asked[0]).toBe('?tag_ids[]=3')
  })
})

test('a click inside the picker on something that takes no focus keeps it open', async () => {
  const many = [1, 2, 3, 4, 5, 6].map((id) => tag(id, `Tag ${String(id)}`))
  server.use(tagsListed(many))
  listAsked()
  const { user, router } = renderApp(
    '/transactions?tag=1&tag=2&tag=3&tag=4&tag=5',
  )
  await user.click(
    await screen.findByRole('button', { name: 'Add another tag filter' }),
  )
  const picker = screen.getByRole('dialog', { name: 'Filter by tag' })

  await user.click(within(picker).getByRole('status'))
  await user.click(within(picker).getByRole('option', { name: 'Tag 6' }))

  expect(
    screen.getByRole('dialog', { name: 'Filter by tag' }),
  ).toBeInTheDocument()
  expect(router.state.location.search).toBe('?tag=1&tag=2&tag=3&tag=4&tag=5')
})

test('unavailable tag names stay visible in totals and removable until an inline retry recovers them', async () => {
  server.use(tagsFailing())
  const asked = listAsked()
  const { user, router } = renderApp('/transactions?tag=3&tag=7')
  await screen.findByRole('region', { name: 'Totals for these filters' })
  expect(totals()).toHaveTextContent(
    'October 2026 · all types · Tag #3 + Tag #7',
  )
  const remove = screen.getByRole('button', { name: 'Remove filter Tag #7' })
  expect(remove).toHaveTextContent('Tag #7')
  await user.click(remove)
  await waitFor(() => {
    expect(asked.at(-1)).toBe('?tag_ids[]=3')
  })
  expect(router.state.location.search).toBe('?tag=3')
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Couldn’t load your tags.')
  server.use(tagsListed([groceries, biedronka]))
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))
  expect(
    await screen.findByRole('button', { name: 'Remove filter Groceries' }),
  ).toBeInTheDocument()
  expect(totals()).toHaveTextContent('October 2026 · all types · Groceries')
  expect(alert).not.toBeInTheDocument()
})

test('when months fail, a past month can still be cleared and the other months retried inline', async () => {
  server.use(http.get('/api/transaction_months', () => HttpResponse.error()))
  const asked = listAsked()
  const { user } = renderApp('/transactions?period=2025-10&kind=expense')
  const period = await screen.findByRole('combobox', { name: 'Time period' })
  expect(period).toHaveDisplayValue('October 2025')
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Couldn’t load transaction months.')
  await user.selectOptions(period, 'All time')
  await waitFor(() => {
    expect(asked.at(-1)).toBe('?period=all&kind=expense')
  })
  await user.selectOptions(period, 'This month')
  await waitFor(() => {
    expect(asked.at(-1)).toBe('?kind=expense')
  })
  server.use(
    http.get('/api/transaction_months', () =>
      HttpResponse.json<string[]>(['2026-10', '2026-09']),
    ),
  )
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))
  expect(
    await screen.findByRole('option', { name: 'September 2026' }),
  ).toBeInTheDocument()
  expect(alert).not.toBeInTheDocument()
})
