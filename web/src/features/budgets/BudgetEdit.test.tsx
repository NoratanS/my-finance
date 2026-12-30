import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import { type Budget, budget } from '@/test/budgetHandlers'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { type Problem, signedInAs } from '@/test/sessionHandlers'
import { tag, tagList, tagsListed } from '@/test/tagHandlers'

type BudgetList = components['schemas']['BudgetList']
type BudgetTiming = components['schemas']['BudgetTiming']
type BudgetUpdate = components['schemas']['BudgetUpdate']

const groceries = { id: 1, name: 'Groceries', colour: 'mint' } as const
const car = { id: 2, name: 'Car', colour: 'peach' } as const
const myTags = [
  tag(1, 'Groceries', { colour: 'mint' }),
  tag(2, 'Car', { colour: 'peach' }),
]

// Today is 20 Oct 2026 in Warsaw; the device's clock stands still from here.
function freezeOnOctober20() {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-20T10:00:00Z'))
  onTestFinished(() => {
    vi.useRealTimers()
  })
}

const timingOn20October = ({ starts_on, ends_on }: Budget): BudgetTiming =>
  ends_on < '2026-10-20'
    ? 'past'
    : starts_on > '2026-10-20'
      ? 'upcoming'
      : 'active'

// The API over these budgets, as of 20 Oct 2026: each timing lists its own, an edit changes the fields sent and a
// delete removes one. Every PATCH body is kept.
function stored(budgets: Budget[]) {
  let kept = [...budgets]
  const patched: BudgetUpdate[] = []
  server.use(
    signedInAs(),
    tagsListed(myTags),
    http.get('/api/budgets', ({ request }) => {
      const timing = (new URL(request.url).searchParams.get('timing') ??
        'active') as BudgetTiming
      const count = (each: BudgetTiming) =>
        kept.filter((one) => timingOn20October(one) === each).length
      return HttpResponse.json<BudgetList>({
        data: kept.filter((one) => timingOn20October(one) === timing),
        meta: {
          timing,
          counts: {
            active: count('active'),
            past: count('past'),
            upcoming: count('upcoming'),
          },
        },
      })
    }),
    http.patch('/api/budgets/:id', async ({ params, request }) => {
      const body = (await request.json()) as BudgetUpdate
      patched.push(body)
      const { tag_id, ...fields } = body
      const changed = kept.map((one) =>
        String(one.id) === params.id
          ? {
              ...one,
              ...fields,
              tag: tag_id === car.id ? car : tag_id ? groceries : one.tag,
            }
          : one,
      )
      kept = changed
      return HttpResponse.json(
        changed.find((one) => String(one.id) === params.id),
      )
    }),
    http.delete('/api/budgets/:id', ({ params }) => {
      kept = kept.filter((one) => String(one.id) !== params.id)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return { patched }
}

const card = (name: string) => screen.getByRole('article', { name })
const editDialog = () => screen.getByRole('dialog', { name: 'Edit budget' })
const field = (label: string) => within(editDialog()).getByLabelText(label)

test('Edit opens the budget prefilled, and a lower limit shows the card over without a reload', async () => {
  freezeOnOctober20()
  const { patched } = stored([
    budget(11, groceries, 120_000, { spent: 118_430 }),
  ])
  const { user } = renderApp('/budgets')
  await screen.findByRole('article', { name: 'Groceries' })

  await user.click(
    screen.getByRole('button', {
      name: 'Edit Groceries budget, 1 Oct – 31 Oct 2026',
    }),
  )

  const dialog = editDialog()
  await waitFor(() => {
    expect(field('Tag')).toHaveDisplayValue('Groceries')
  })
  expect(field('Limit')).toHaveValue('1 200,00')
  expect(field('From')).toHaveValue('2026-10-01')
  expect(field('To')).toHaveValue('2026-10-31')

  await user.clear(field('Limit'))
  await user.type(field('Limit'), '1000')
  await user.click(within(editDialog()).getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(card('Groceries')).toHaveTextContent('184,30 PLN over')
  })
  expect(card('Groceries')).toHaveTextContent('Over budget')
  expect(patched).toEqual([
    {
      seen_currency: 'PLN',
      amount: 100_000,
    },
  ])
  expect(dialog).not.toBeVisible()
})

test('moving a budget into next month switches to Upcoming, where it shows with focus on its Edit', async () => {
  freezeOnOctober20()
  stored([
    budget(11, groceries, 120_000, { spent: 118_430 }),
    budget(12, car, 40_000),
  ])
  const { user, router } = renderApp('/budgets')
  await screen.findByRole('article', { name: 'Groceries' })
  await user.click(
    screen.getByRole('button', {
      name: 'Edit Groceries budget, 1 Oct – 31 Oct 2026',
    }),
  )
  await user.clear(field('From'))
  await user.type(field('From'), '2026-11-01')
  await user.clear(field('To'))
  await user.type(field('To'), '2026-11-30')

  await user.click(within(editDialog()).getByRole('button', { name: 'Save' }))

  expect(await screen.findByText('Not started yet')).toBeInTheDocument()
  expect(router.state.location.search).toBe('?timing=upcoming')
  const moved = await screen.findByRole('button', {
    name: 'Edit Groceries budget, 1 Nov – 30 Nov 2026',
  })
  await waitFor(() => {
    expect(moved).toHaveFocus()
  })
  expect(screen.queryByRole('article', { name: 'Car' })).not.toBeInTheDocument()
})

test('Tag shows the budget’s own while my tags load, and keeps it once they do', async () => {
  freezeOnOctober20()
  const { patched } = stored([budget(11, groceries, 120_000)])
  let tagsArrive = () => {}
  server.use(
    http.get('/api/tags', async () => {
      await new Promise<void>((resolve) => {
        tagsArrive = resolve
      })
      return HttpResponse.json(tagList(myTags))
    }),
  )
  const { user } = renderApp('/budgets')
  await screen.findByRole('article', { name: 'Groceries' })
  await user.click(
    screen.getByRole('button', {
      name: 'Edit Groceries budget, 1 Oct – 31 Oct 2026',
    }),
  )
  expect(field('Tag')).toHaveDisplayValue('Groceries')

  tagsArrive()

  await waitFor(() => {
    expect(within(field('Tag')).getAllByRole('option')).toHaveLength(3)
  })
  expect(field('Tag')).toHaveDisplayValue('Groceries')
  await user.clear(field('Limit'))
  await user.type(field('Limit'), '100')
  await user.click(within(editDialog()).getByRole('button', { name: 'Save' }))
  await waitFor(() => {
    expect(patched).toHaveLength(1)
  })
  expect(patched).toEqual([{ amount: 10_000, seen_currency: 'PLN' }])
  expect(card('Groceries')).toBeVisible()
})

test('a budget deleted elsewhere closes the dialog, drops its card and puts focus on New budget', async () => {
  freezeOnOctober20()
  stored([budget(11, groceries, 120_000), budget(12, car, 40_000)])
  server.use(
    http.patch('/api/budgets/:id', () => {
      stored([budget(12, car, 40_000)])
      return HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Not found', status: 404 },
        { status: 404 },
      )
    }),
  )
  const { user } = renderApp('/budgets')
  await screen.findByRole('article', { name: 'Groceries' })
  await user.click(
    screen.getByRole('button', {
      name: 'Edit Groceries budget, 1 Oct – 31 Oct 2026',
    }),
  )

  await user.clear(field('Limit'))
  await user.type(field('Limit'), '100')
  await user.click(within(editDialog()).getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'New budget' })).toHaveFocus()
  })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('article', { name: 'Groceries' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent(
    'This budget was deleted elsewhere.',
  )
})

test('the last budget deleted elsewhere puts focus on the empty state’s New budget', async () => {
  freezeOnOctober20()
  stored([budget(11, groceries, 120_000)])
  server.use(
    http.patch('/api/budgets/:id', () => {
      stored([])
      return HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Not found', status: 404 },
        { status: 404 },
      )
    }),
  )
  const { user } = renderApp('/budgets')
  await screen.findByRole('article', { name: 'Groceries' })
  await user.click(
    screen.getByRole('button', {
      name: 'Edit Groceries budget, 1 Oct – 31 Oct 2026',
    }),
  )

  await user.clear(field('Limit'))
  await user.type(field('Limit'), '100')
  await user.click(within(editDialog()).getByRole('button', { name: 'Save' }))

  const empty = await screen.findByRole('region', { name: 'No budgets yet' })
  await waitFor(() => {
    expect(
      within(empty).getByRole('button', { name: 'New budget' }),
    ).toHaveFocus()
  })
})

test('a deleted budget stays gone when the reload after it fails, and no alert replaces the cards', async () => {
  freezeOnOctober20()
  stored([budget(11, groceries, 120_000), budget(12, car, 40_000)])
  server.use(
    http.delete('/api/budgets/:id', () => {
      server.use(
        http.get('/api/budgets', () =>
          HttpResponse.json<Problem>(
            { type: 'about:blank', title: 'Server error', status: 500 },
            { status: 500 },
          ),
        ),
      )
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp('/budgets')
  await screen.findByRole('article', { name: 'Groceries' })
  await user.click(
    screen.getByRole('button', {
      name: 'Delete Groceries budget, 1 Oct – 31 Oct 2026',
    }),
  )

  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Delete budget',
    }),
  )

  await waitFor(() => {
    expect(
      screen.queryByRole('article', { name: 'Groceries' }),
    ).not.toBeInTheDocument()
  })
  expect(screen.getByRole('article', { name: 'Car' })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

const deleteDialog = () => screen.getByRole('alertdialog')

test('two budgets on one tag name their buttons apart by their dates', async () => {
  freezeOnOctober20()
  stored([
    budget(11, groceries, 120_000),
    budget(12, groceries, 300_000, { ends_on: '2026-12-31' }),
  ])
  renderApp('/budgets')
  await screen.findAllByRole('article', { name: 'Groceries' })

  expect(
    screen
      .getAllByRole('button', { name: /Groceries budget/ })
      .map((button) => button.getAttribute('aria-label')),
  ).toEqual([
    'Edit Groceries budget, 1 Oct – 31 Oct 2026',
    'Delete Groceries budget, 1 Oct – 31 Oct 2026',
    'Edit Groceries budget, 1 Oct – 31 Dec 2026',
    'Delete Groceries budget, 1 Oct – 31 Dec 2026',
  ])
})

test('Delete confirms first, then the card goes, the counts update and focus moves to the next card’s Edit', async () => {
  freezeOnOctober20()
  stored([
    budget(11, groceries, 120_000, { spent: 118_430 }),
    budget(12, car, 40_000),
    budget(21, car, 40_000, { starts_on: '2026-09-01', ends_on: '2026-09-30' }),
  ])
  const { user } = renderApp('/budgets')
  await screen.findByRole('article', { name: 'Groceries' })

  await user.click(
    screen.getByRole('button', {
      name: 'Delete Groceries budget, 1 Oct – 31 Oct 2026',
    }),
  )

  const dialog = deleteDialog()
  expect(dialog).toHaveAccessibleName('Delete the Groceries budget?')
  expect(dialog).toHaveAccessibleDescription(
    '1 Oct – 31 Oct 2026 · Limit 1 200,00 PLN. Its transactions stay. This can’t be undone.',
  )
  // Cancel's autofocus is the browser's showModal(), checked there.

  await user.click(
    within(dialog).getByRole('button', { name: 'Delete budget' }),
  )

  await waitFor(() => {
    expect(
      screen.queryByRole('article', { name: 'Groceries' }),
    ).not.toBeInTheDocument()
  })
  expect(dialog).not.toBeVisible()
  expect(
    screen.getByRole('button', {
      name: 'Edit Car budget, 1 Oct – 31 Oct 2026',
    }),
  ).toHaveFocus()

  await user.click(
    screen.getByRole('button', {
      name: 'Delete Car budget, 1 Oct – 31 Oct 2026',
    }),
  )
  await user.click(
    within(deleteDialog()).getByRole('button', { name: 'Delete budget' }),
  )

  expect(
    await screen.findByText('No budget is active today.'),
  ).toBeInTheDocument()
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'New budget' })).toHaveFocus()
  })
})

test('deleting the last budget leaves focus on the empty state’s New budget', async () => {
  freezeOnOctober20()
  stored([budget(11, groceries, 120_000)])
  const { user } = renderApp('/budgets')
  await screen.findByRole('article', { name: 'Groceries' })
  await user.click(
    screen.getByRole('button', {
      name: 'Delete Groceries budget, 1 Oct – 31 Oct 2026',
    }),
  )

  await user.click(
    within(deleteDialog()).getByRole('button', { name: 'Delete budget' }),
  )

  const empty = await screen.findByRole('region', { name: 'No budgets yet' })
  await waitFor(() => {
    expect(
      within(empty).getByRole('button', { name: 'New budget' }),
    ).toHaveFocus()
  })
})

test('a budget already deleted elsewhere counts as deleted; a failed delete offers a retry', async () => {
  freezeOnOctober20()
  stored([budget(11, groceries, 120_000), budget(12, car, 40_000)])
  server.use(
    http.delete('/api/budgets/:id', ({ params }) =>
      params.id === '11'
        ? HttpResponse.json<Problem>(
            { type: 'about:blank', title: 'Not found', status: 404 },
            { status: 404 },
          )
        : HttpResponse.json<Problem>(
            { type: 'about:blank', title: 'Oops', status: 500 },
            { status: 500 },
          ),
    ),
  )
  const { user } = renderApp('/budgets')
  await screen.findByRole('article', { name: 'Groceries' })
  await user.click(
    screen.getByRole('button', {
      name: 'Delete Groceries budget, 1 Oct – 31 Oct 2026',
    }),
  )
  const first = deleteDialog()
  await user.click(within(first).getByRole('button', { name: 'Delete budget' }))
  await waitFor(() => {
    expect(first).not.toBeVisible()
  })

  await user.click(
    screen.getByRole('button', {
      name: 'Delete Car budget, 1 Oct – 31 Oct 2026',
    }),
  )
  await user.click(
    within(deleteDialog()).getByRole('button', { name: 'Delete budget' }),
  )

  expect(
    await within(deleteDialog()).findByText('Couldn’t delete the budget.'),
  ).toBeInTheDocument()
  expect(
    within(deleteDialog()).getByRole('button', { name: 'Try again' }),
  ).toBeInTheDocument()
})

test('changing only the end date leaves a concurrent start and limit alone', async () => {
  freezeOnOctober20()
  const { patched } = stored([budget(11, groceries, 1000)])
  const { user } = renderApp('/budgets')
  await user.click(
    await screen.findByRole('button', { name: /Edit Groceries budget/ }),
  )
  await user.clear(field('To'))
  await user.type(field('To'), '2026-10-30')
  await user.click(within(editDialog()).getByRole('button', { name: 'Save' }))
  await waitFor(() => {
    expect(patched).toHaveLength(1)
  })
  expect(patched).toEqual([{ ends_on: '2026-10-30' }])
})
