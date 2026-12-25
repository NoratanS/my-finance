import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import {
  budget,
  budgetsFailing,
  budgetsListed,
  budgetsPending,
} from '@/test/budgetHandlers'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { type Problem, signedInAs } from '@/test/sessionHandlers'
import { tag, tagsListed } from '@/test/tagHandlers'

type BudgetInput = components['schemas']['BudgetInput']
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

  await waitFor(() => {
    expect(router.state.location.search).toBe('')
  })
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

test('a list that fails to load offers to try again, and New budget still works', async () => {
  server.use(signedInAs(), budgetsFailing(), tagsListed(myTags))
  const { user } = renderApp('/budgets')

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Couldn’t load your budgets.')
  expect(
    screen.getByText(
      'New budget stays available; the list fills in once it loads.',
    ),
  ).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'New budget' }))
  expect(screen.getByRole('dialog', { name: 'New budget' })).toBeVisible()
  await user.keyboard('{Escape}')
  server.use(budgetsListed({ active: board }))
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))

  expect(
    await screen.findByRole('article', { name: 'Groceries' }),
  ).toBeInTheDocument()
})

test('with no budgets at all, the page explains budgets instead of offering segments, and offers New budget once', async () => {
  server.use(signedInAs(), budgetsListed({}), tagsListed(myTags))

  const { user } = renderApp('/budgets')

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
  expect(screen.getAllByRole('button', { name: 'New budget' })).toHaveLength(1)

  const empty = screen.getByRole('region', { name: 'No budgets yet' })
  await user.click(within(empty).getByRole('button', { name: 'New budget' }))

  expect(screen.getByRole('dialog', { name: 'New budget' })).toBeVisible()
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
    subscription: null,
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

// Today is 20 Oct 2026 in Warsaw; the device's clock stands still from here.
function freezeOnOctober20() {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-20T10:00:00Z'))
  onTestFinished(() => {
    vi.useRealTimers()
  })
}

// Sent A–Z the way the API sorts: by code point, so Łazienka last until the dialog sorts it.
const myTags = [
  tag(1, 'Groceries', { colour: 'mint' }),
  tag(5, 'Apteka'),
  tag(6, 'Łazienka'),
  tag(7, 'Mleko'),
]

// Every POST is kept; it answers 201 with the budget saved, unless an answer is given.
function budgetsCreated(answer?: () => Response) {
  const sent: BudgetInput[] = []
  const handler = http.post('/api/budgets', async ({ request }) => {
    const body = (await request.json()) as BudgetInput
    sent.push(body)
    if (answer) return answer()
    const picked = myTags.find((each) => each.id === body.tag_id)
    return HttpResponse.json(
      budget(
        99,
        { id: body.tag_id, name: picked?.name ?? '', colour: null },
        body.amount,
        {
          starts_on: body.starts_on,
          ends_on: body.ends_on,
        },
      ),
      { status: 201 },
    )
  })
  return { sent, handler }
}

const newBudgetDialog = () => screen.getByRole('dialog', { name: 'New budget' })
const field = (label: string) => within(newBudgetDialog()).getByLabelText(label)

async function openNewBudget(user: ReturnType<typeof renderApp>['user']) {
  await screen.findByRole('article', { name: 'Groceries' })
  await user.click(screen.getByRole('button', { name: 'New budget' }))
  return newBudgetDialog()
}

test('New budget offers my tags A–Z and this month’s dates; Escape closes it', async () => {
  freezeOnOctober20()
  server.use(signedInAs(), budgetsListed({ active: board }), tagsListed(myTags))
  const { user } = renderApp('/budgets')

  const dialog = await openNewBudget(user)

  expect(dialog).toBeVisible()
  // Opening on Tag and returning to the button are the browser's showModal(), checked there.
  const tagSelect = field('Tag')
  await waitFor(() => {
    expect(
      within(tagSelect)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Pick a tag', 'Apteka', 'Groceries', 'Łazienka', 'Mleko'])
  })
  expect(field('From')).toHaveValue('2026-10-01')
  expect(field('To')).toHaveValue('2026-10-31')
  expect(field('From')).toHaveAttribute('min', '2000-01-01')
  expect(field('Limit')).toHaveAttribute('inputmode', 'decimal')
  expect(within(dialog).getByText('PLN')).toBeInTheDocument()

  await user.keyboard('{Escape}')

  expect(dialog).not.toBeVisible()
})

test('each rule shows on its own field before anything is sent', async () => {
  freezeOnOctober20()
  const created = budgetsCreated()
  server.use(
    signedInAs(),
    budgetsListed({ active: board }),
    tagsListed(myTags),
    created.handler,
  )
  const { user } = renderApp('/budgets')
  const dialog = await openNewBudget(user)
  await user.clear(field('From'))
  await user.clear(field('To'))

  await user.click(
    within(dialog).getByRole('button', { name: 'Create budget' }),
  )

  await waitFor(() => {
    expect(field('Tag')).toHaveAccessibleDescription('Pick a tag.')
  })
  expect(field('Limit')).toHaveAccessibleDescription('Enter a limit above 0.')
  expect(field('From')).toHaveAccessibleDescription('Pick a start date.')
  expect(field('To')).toHaveAccessibleDescription('Pick an end date.')

  for (const [typed, message] of [
    ['12,345', 'Use at most 2 decimals.'],
    ['abc', 'Enter a limit like 400,00.'],
    ['0', 'Enter a limit above 0.'],
    ['-5', 'Type the limit without a minus.'],
    ['1000000000', 'Limits go up to 999 999 999,99 PLN.'],
  ] as const) {
    await user.clear(field('Limit'))
    await user.type(field('Limit'), typed)
    await user.click(
      within(dialog).getByRole('button', { name: 'Create budget' }),
    )
    await waitFor(() => {
      expect(field('Limit')).toHaveAccessibleDescription(message)
    })
  }

  await user.type(field('From'), '1999-12-01')
  await user.type(field('To'), '1999-11-30')
  await user.click(
    within(dialog).getByRole('button', { name: 'Create budget' }),
  )

  await waitFor(() => {
    expect(field('From')).toHaveAccessibleDescription(
      'Budgets start in 2000 or later.',
    )
  })
  expect(field('To')).toHaveAccessibleDescription(
    'The end can’t be before the start.',
  )
  expect(created.sent).toEqual([])
})

test('a duplicate refused by the API shows on the Tag field', async () => {
  freezeOnOctober20()
  const created = budgetsCreated(() =>
    HttpResponse.json<Problem>(
      {
        type: 'about:blank',
        title: 'Check the highlighted fields',
        status: 422,
        errors: {
          tag_id: ['Groceries already has a budget for exactly these dates.'],
        },
      },
      { status: 422 },
    ),
  )
  server.use(
    signedInAs(),
    budgetsListed({ active: board }),
    tagsListed(myTags),
    created.handler,
  )
  const { user } = renderApp('/budgets')
  const dialog = await openNewBudget(user)
  await user.selectOptions(field('Tag'), 'Groceries')
  await user.type(field('Limit'), '1200,5')

  await user.click(
    within(dialog).getByRole('button', { name: 'Create budget' }),
  )

  await waitFor(() => {
    expect(field('Tag')).toHaveAccessibleDescription(
      'Groceries already has a budget for exactly these dates.',
    )
  })
  expect(created.sent).toEqual([
    {
      tag_id: 1,
      starts_on: '2026-10-01',
      ends_on: '2026-10-31',
      seen_currency: 'PLN',
      amount: 120_050,
    },
  ])
  expect(dialog).toBeVisible()
})

test('a tag deleted elsewhere says so on the Tag field and drops from it', async () => {
  freezeOnOctober20()
  const created = budgetsCreated(() => {
    server.use(tagsListed(myTags.filter((each) => each.id !== 7)))
    return HttpResponse.json<Problem>(
      {
        type: 'tag-not-found',
        title: 'A tag was deleted elsewhere',
        status: 404,
      },
      { status: 404 },
    )
  })
  server.use(
    signedInAs(),
    budgetsListed({ active: board }),
    tagsListed(myTags),
    created.handler,
  )
  const { user } = renderApp('/budgets')
  const dialog = await openNewBudget(user)
  await user.selectOptions(field('Tag'), 'Mleko')
  await user.type(field('Limit'), '50')

  await user.click(
    within(dialog).getByRole('button', { name: 'Create budget' }),
  )

  await waitFor(() => {
    expect(field('Tag')).toHaveAccessibleDescription(
      'This tag was deleted elsewhere. Pick another.',
    )
  })
  await waitFor(() => {
    expect(
      within(field('Tag')).queryByRole('option', { name: 'Mleko' }),
    ).not.toBeInTheDocument()
  })
  expect(field('Tag')).toHaveDisplayValue('Pick a tag')
  expect(field('Tag')).toHaveFocus()
  expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
})

test('a budget for next month moves the page to Upcoming, where its card shows', async () => {
  freezeOnOctober20()
  const created = budgetsCreated(() => {
    server.use(budgetsListed({ active: board, upcoming: [nextMonth] }))
    return HttpResponse.json(nextMonth, { status: 201 })
  })
  const nextMonth = budget(99, groceries, 50_000, {
    starts_on: '2026-11-01',
    ends_on: '2026-11-30',
  })
  server.use(
    signedInAs(),
    budgetsListed({ active: board }),
    tagsListed(myTags),
    created.handler,
  )
  const { user, router } = renderApp('/budgets')
  const dialog = await openNewBudget(user)
  await user.selectOptions(field('Tag'), 'Groceries')
  await user.type(field('Limit'), '500')
  await user.clear(field('From'))
  await user.type(field('From'), '2026-11-01')
  await user.clear(field('To'))
  await user.type(field('To'), '2026-11-30')

  await user.click(
    within(dialog).getByRole('button', { name: 'Create budget' }),
  )

  expect(await screen.findByText('Not started yet')).toBeInTheDocument()
  expect(router.state.location.search).toBe('?timing=upcoming')
  expect(
    await screen.findByRole('article', { name: 'Groceries' }),
  ).toHaveTextContent('1 Nov – 30 Nov 2026')
  expect(dialog).not.toBeVisible()
})

test('a budget for this month keeps the page on Active, and the list reloads with it', async () => {
  freezeOnOctober20()
  const created = budgetsCreated(() => {
    server.use(budgetsListed({ active: [...board, saved] }))
    return HttpResponse.json(saved, { status: 201 })
  })
  const saved = budget(99, { id: 5, name: 'Apteka', colour: null }, 10_000)
  server.use(
    signedInAs(),
    budgetsListed({ active: board }),
    tagsListed(myTags),
    created.handler,
  )
  const { user, router } = renderApp('/budgets')
  const dialog = await openNewBudget(user)
  await user.selectOptions(field('Tag'), 'Apteka')
  await user.type(field('Limit'), '100')

  await user.click(
    within(dialog).getByRole('button', { name: 'Create budget' }),
  )

  expect(
    await screen.findByRole('article', { name: 'Apteka' }),
  ).toBeInTheDocument()
  expect(router.state.location.search).toBe('')
  expect(dialog).not.toBeVisible()
})

test('with no tags at all, New budget says to create one first and links to Tags', async () => {
  server.use(signedInAs(), budgetsListed({ active: board }), tagsListed([]))
  const { user, router } = renderApp('/budgets')
  const dialog = await openNewBudget(user)

  expect(
    await within(dialog).findByText(
      'Budgets follow a tag. Create one on the Tags page first.',
    ),
  ).toBeInTheDocument()
  expect(within(dialog).queryByLabelText('Limit')).not.toBeInTheDocument()

  await user.click(within(dialog).getByRole('link', { name: 'Go to Tags' }))

  await waitFor(() => {
    expect(router.state.location.pathname).toBe('/tags')
  })
})

test('the first budget, made from the empty state, leaves focus on the header’s New budget', async () => {
  freezeOnOctober20()
  const saved = budget(99, { id: 5, name: 'Apteka', colour: null }, 10_000)
  const created = budgetsCreated(() => {
    server.use(budgetsListed({ active: [saved] }))
    return HttpResponse.json(saved, { status: 201 })
  })
  server.use(
    signedInAs(),
    budgetsListed({}),
    tagsListed(myTags),
    created.handler,
  )
  const { user } = renderApp('/budgets')
  const empty = await screen.findByRole('region', { name: 'No budgets yet' })
  await user.click(within(empty).getByRole('button', { name: 'New budget' }))
  await user.selectOptions(field('Tag'), 'Apteka')
  await user.type(field('Limit'), '100')

  await user.click(
    within(newBudgetDialog()).getByRole('button', { name: 'Create budget' }),
  )

  expect(
    await screen.findByRole('article', { name: 'Apteka' }),
  ).toBeInTheDocument()
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'New budget' })).toHaveFocus()
  })
})

test('two clicks on Delete in one tick send one DELETE', async () => {
  let deletes = 0
  server.use(
    signedInAs(),
    budgetsListed({ active: board }),
    http.delete('/api/budgets/:id', async () => {
      deletes += 1
      await delay(50)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp('/budgets')
  await screen.findByRole('article', { name: 'Groceries' })
  await user.click(
    screen.getByRole('button', { name: /^Delete Groceries budget/ }),
  )
  const confirm = within(screen.getByRole('alertdialog')).getByRole('button', {
    name: 'Delete budget',
  })

  // Both in one act, so no render lands between them: a guard read from render state would let the second through.
  act(() => {
    fireEvent.click(confirm)
    fireEvent.click(confirm)
  })

  await waitFor(() => {
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
  expect(deletes).toBe(1)
})
