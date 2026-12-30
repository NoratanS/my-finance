import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { askedPlan, insightAnswered, insightOf } from '@/test/insightHandlers'
import { renderApp } from '@/test/renderApp'
import {
  savedInsight,
  savedInsightsFailing,
  savedInsightsServer,
} from '@/test/savedInsightHandlers'
import { server } from '@/test/server'
import { signedInAs } from '@/test/sessionHandlers'
import { tag, tagGroup, tagList, tagsListed } from '@/test/tagHandlers'

type InsightPlan = components['schemas']['InsightPlan']

const food = tag(7, 'Food')
const shops = tagGroup(2, 'Shops')
const planOf = (extra: Partial<InsightPlan>): InsightPlan => ({
  metric: 'spend',
  tag_ids: [],
  untagged: false,
  split: 'none',
  group_id: null,
  split_tag_ids: [],
  range: 'last_3_months',
  interval: 'total',
  forecast: false,
  ...extra,
})
const foodByShops = planOf({ tag_ids: [7], split: 'group', group_id: 2 })
const foodMonthly = planOf({ tag_ids: [7], interval: 'month' })

const saveForm = () => screen.findByRole('form', { name: 'Save this insight' })
const saved = () => screen.getByRole('region', { name: 'Saved' })
const savedLinks = () =>
  within(saved())
    .getAllByRole('link')
    .map((link) => link.textContent)

function expectConfirmation(message: string) {
  const status = within(saved()).getByRole('status')
  expect(status).toHaveTextContent(message)
  expect(status).toBeVisible()
  expect(status).not.toHaveClass('sr-only')
}

test('Save stores the plan on screen under its title, lists it and opens it in the address', async () => {
  const savedList = savedInsightsServer()
  server.use(
    signedInAs(),
    tagsListed([food], {}, [shops]),
    insightAnswered().handler,
    ...savedList.handlers,
  )
  const { user, router } = renderApp(
    '/insights?tag_ids=7&split=group&group_id=2',
  )
  const form = await saveForm()
  const name = within(form).getByRole('textbox', { name: 'Insight name' })
  await waitFor(() => {
    expect(name).toHaveValue('Food by Shops')
  })

  await user.click(within(form).getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(router.state.location.search).toBe('?saved=100')
  })

  const link = await within(saved()).findByRole('link', {
    name: 'Food by Shops',
  })
  // The router renders a new address in a transition, after its state has moved.
  await waitFor(() => {
    expect(link).toHaveAttribute('aria-current', 'page')
  })
  expect(link).toHaveAttribute('href', '/insights?saved=100')
  expect(savedList.requests).toEqual([
    { method: 'POST', body: { name: 'Food by Shops', query: foodByShops } },
  ])
  // The new row takes focus, and the save is said.
  await waitFor(() => {
    expect(link).toHaveFocus()
  })
  expectConfirmation('Saved “Food by Shops”.')
  expect(screen.getByText('Saved “Food by Shops”.')).toHaveAttribute(
    'role',
    'status',
  )
})

test('Save waits for Income instead of storing the previous Spend answer', async () => {
  const savedList = savedInsightsServer()
  let release: () => void = () => undefined
  const income = new Promise<void>((resolve) => {
    release = resolve
  })
  server.use(
    signedInAs(),
    tagsListed([]),
    http.get('/api/insight', async ({ request }) => {
      const plan = askedPlan(request.url)
      if (plan.metric === 'income') await income
      return HttpResponse.json(insightOf(plan))
    }),
    ...savedList.handlers,
  )
  const { user } = renderApp('/insights')
  const form = await saveForm()
  const save = within(form).getByRole('button', { name: 'Save' })
  await user.click(screen.getByRole('button', { name: 'Income' }))
  await user.click(screen.getByRole('button', { name: 'Run' }))
  await waitFor(() => {
    expect(screen.getByRole('region', { name: 'Result' })).toHaveAttribute(
      'aria-busy',
      'true',
    )
  })

  await user.click(save)

  expect(savedList.requests).toEqual([])
  expect(save).toBeDisabled()
  expect(within(form).getByRole('textbox')).toBeDisabled()
  expect(within(form).getByRole('status')).toHaveTextContent(
    'Loading the new answer',
  )
  release()
  await screen.findByDisplayValue('Income')
  await user.click(
    within(await saveForm()).getByRole('button', { name: 'Save' }),
  )
  await waitFor(() => {
    expect(savedList.requests).toEqual([
      {
        method: 'POST',
        body: { name: 'Income', query: planOf({ metric: 'income' }) },
      },
    ])
  })
})

test('a taken name shows the server’s message under the field, which stays editable', async () => {
  const savedList = savedInsightsServer([savedInsight(1, 'Food by Shops')])
  server.use(
    signedInAs(),
    tagsListed([food], {}, [shops]),
    insightAnswered().handler,
    ...savedList.handlers,
  )
  const { user } = renderApp('/insights?tag_ids=7&split=group&group_id=2')
  const form = await saveForm()
  const name = within(form).getByRole('textbox', { name: 'Insight name' })
  await waitFor(() => {
    expect(name).toHaveValue('Food by Shops')
  })

  await user.click(within(form).getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(name).toHaveAccessibleDescription(
      'You already have an insight named “Food by Shops”.',
    )
  })
  expect(name).toHaveAttribute('aria-invalid', 'true')
  expect(name).not.toHaveAttribute('readonly')
  expect(name).toHaveFocus()
})

test('an empty name is refused before it is sent', async () => {
  const savedList = savedInsightsServer()
  server.use(
    signedInAs(),
    tagsListed([food]),
    insightAnswered().handler,
    ...savedList.handlers,
  )
  const { user } = renderApp('/insights?tag_ids=7')
  const form = await saveForm()
  const name = within(form).getByRole('textbox', { name: 'Insight name' })
  await waitFor(() => {
    expect(name).toHaveValue('Food')
  })

  await user.clear(name)
  await user.click(within(form).getByRole('button', { name: 'Save' }))

  expect(name).toHaveAccessibleDescription('Give it a name.')
  expect(savedList.requests).toEqual([])
})

test('Rename edits just the name in place, keeping the open plan and pin', async () => {
  const list = savedInsightsServer([
    savedInsight(1, 'Food', { pinned: true, query: foodMonthly }),
    savedInsight(2, 'Shopping'),
  ])
  server.use(
    signedInAs(),
    tagsListed([food]),
    insightAnswered().handler,
    ...list.handlers,
  )
  const { user, router } = renderApp('/insights?saved=1')

  await user.click(await screen.findByRole('button', { name: 'Rename Food' }))
  const editor = within(saved()).getByRole('textbox', { name: 'Insight name' })
  expect(editor).toHaveFocus()
  expect(editor).toHaveValue('Food')
  await user.clear(editor)
  await user.keyboard('{Enter}')
  expect(editor).toHaveAccessibleDescription('Give it a name.')
  await user.paste('🎉'.repeat(61))
  await user.keyboard('{Enter}')
  expect(editor).toHaveAccessibleDescription('Up to 60 characters.')
  expect(list.requests).toEqual([])

  await user.clear(editor)
  await user.type(editor, ' shopping {Enter}')
  await waitFor(() => {
    expect(editor).toHaveAccessibleDescription(
      'You already have an insight named “Shopping”.',
    )
  })
  expect(editor).toHaveFocus()
  await user.clear(editor)
  await user.type(editor, ' Monthly food ')
  await user.click(within(saved()).getByRole('button', { name: 'Save name' }))

  const link = await within(saved()).findByRole('link', {
    name: 'Monthly food',
  })
  expect(link).toHaveFocus()
  expect(link).toHaveAttribute('aria-current', 'page')
  expect(router.state.location.search).toBe('?saved=1')
  expect(
    within(saved()).getByRole('button', { name: 'Pinned Monthly food' }),
  ).toHaveAttribute('aria-pressed', 'true')
  expectConfirmation('Renamed to “Monthly food”.')
  expect(list.requests).toEqual([
    { method: 'PATCH', id: 1, body: { name: 'shopping' } },
    { method: 'PATCH', id: 1, body: { name: 'Monthly food' } },
  ])
})

test('cancelling a rename leaves the original link and sends nothing', async () => {
  const list = savedInsightsServer([savedInsight(1, 'Food')])
  server.use(
    signedInAs(),
    tagsListed([food]),
    insightAnswered().handler,
    ...list.handlers,
  )
  const { user } = renderApp('/insights')

  await user.click(await screen.findByRole('button', { name: 'Rename Food' }))
  await user.keyboard(' draft')
  await user.click(within(saved()).getByRole('button', { name: 'Cancel' }))

  expect(within(saved()).queryByRole('textbox')).not.toBeInTheDocument()
  expect(within(saved()).getByRole('link', { name: 'Food' })).toHaveFocus()
  expect(list.requests).toEqual([])
})

test('Pin turns a row to Pinned and moves it to the top', async () => {
  const savedList = savedInsightsServer([
    savedInsight(1, 'Groceries, monthly'),
    savedInsight(2, 'Alcohol + Party, monthly'),
  ])
  server.use(
    signedInAs(),
    tagsListed([food]),
    insightAnswered().handler,
    ...savedList.handlers,
  )
  const { user } = renderApp('/insights')
  const pin = await screen.findByRole('button', {
    name: 'Pin Groceries, monthly',
  })
  expect(savedLinks()).toEqual([
    'Alcohol + Party, monthly',
    'Groceries, monthly',
  ])
  expect(pin).toHaveTextContent(/^Pin$/)
  expect(pin).toHaveAttribute('aria-pressed', 'false')

  await user.click(pin)

  // Named by its visible text, so the name a voice user says matches what they see.
  const unpin = await within(saved()).findByRole('button', {
    name: 'Pinned Groceries, monthly',
  })
  expect(unpin).toHaveAttribute('aria-pressed', 'true')
  expect(unpin).toHaveTextContent('Pinned')
  expect(
    await screen.findByText('Pinned “Groceries, monthly” to the dashboard.'),
  ).toHaveAttribute('role', 'status')
  expectConfirmation('Pinned “Groceries, monthly” to the dashboard.')
  await waitFor(() => {
    expect(savedLinks()).toEqual([
      'Groceries, monthly',
      'Alcohol + Party, monthly',
    ])
  })
  expect(savedList.requests).toEqual([
    { method: 'PATCH', id: 1, body: { pinned: true } },
  ])

  await user.click(unpin)

  expect(
    await screen.findByText('Unpinned “Groceries, monthly”.'),
  ).toHaveAttribute('role', 'status')
  expectConfirmation('Unpinned “Groceries, monthly”.')
})

test('with four pinned, the other Pin buttons are off and a line says why', async () => {
  const savedList = savedInsightsServer([
    ...[1, 2, 3, 4].map((id) =>
      savedInsight(id, `Pinned ${String(id)}`, { pinned: true }),
    ),
    savedInsight(5, 'Fifth'),
  ])
  server.use(
    signedInAs(),
    tagsListed([food]),
    insightAnswered().handler,
    ...savedList.handlers,
  )
  const { user } = renderApp('/insights')
  const pin = await screen.findByRole('button', { name: 'Pin Fifth' })

  expect(pin).toHaveAttribute('aria-disabled', 'true')
  expect(
    within(saved()).getByText('Four are pinned. Unpin one to pin another.'),
  ).toBeInTheDocument()
  await user.click(pin)
  expect(savedList.requests).toEqual([])
})

test('Delete asks first, then the row goes and focus moves to the next row, or to the heading', async () => {
  const savedList = savedInsightsServer([
    savedInsight(1, 'Groceries, monthly'),
    savedInsight(2, 'Alcohol + Party, monthly'),
  ])
  server.use(
    signedInAs(),
    tagsListed([food]),
    insightAnswered().handler,
    ...savedList.handlers,
  )
  const { user } = renderApp('/insights')

  await user.click(
    await screen.findByRole('button', {
      name: 'Delete Alcohol + Party, monthly',
    }),
  )
  const dialog = screen.getByRole('alertdialog', {
    name: 'Delete “Alcohol + Party, monthly”?',
  })
  expect(dialog).toHaveAccessibleDescription(
    'Its plan is removed. Your transactions don’t change.',
  )
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

  await waitFor(() => {
    expect(
      within(saved()).getByRole('link', { name: 'Groceries, monthly' }),
    ).toHaveFocus()
  })
  expect(savedLinks()).toEqual(['Groceries, monthly'])
  expectConfirmation('Deleted “Alcohol + Party, monthly”.')

  await user.click(
    within(saved()).getByRole('button', { name: 'Delete Groceries, monthly' }),
  )
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Delete',
    }),
  )

  await waitFor(() => {
    expect(
      within(saved()).getByRole('heading', { name: 'Saved' }),
    ).toHaveFocus()
  })
  expect(
    within(saved()).getByText(
      'Nothing saved yet. Run a question, then save it.',
    ),
  ).toBeInTheDocument()
  expectConfirmation('Deleted “Groceries, monthly”.')
  expect(savedList.requests).toEqual([
    { method: 'DELETE', id: 2, body: null },
    { method: 'DELETE', id: 1, body: null },
  ])
})

test('opening ?saved= runs that saved plan and marks its row; Run with an edit puts plain plan params back', async () => {
  const insight = insightAnswered()
  const savedList = savedInsightsServer([
    savedInsight(5, 'Food, monthly', { query: foodMonthly }),
    savedInsight(6, 'Everything'),
  ])
  server.use(
    signedInAs(),
    tagsListed([food]),
    insight.handler,
    ...savedList.handlers,
  )
  const { user, router } = renderApp('/insights?saved=5')

  const link = await screen.findByRole('link', { name: 'Food, monthly' })
  expect(link).toHaveAttribute('aria-current', 'page')
  expect(
    within(saved()).getByRole('link', { name: 'Everything' }),
  ).not.toHaveAttribute('aria-current')
  await waitFor(() => {
    expect(insight.asked).toEqual([foodMonthly])
  })

  const planCard = screen.getByRole('region', { name: 'Plan' })
  await user.click(within(planCard).getByRole('button', { name: 'Income' }))
  await user.click(within(planCard).getByRole('button', { name: 'Run' }))

  expect(router.state.location.search).toBe(
    '?metric=income&interval=month&tag_ids=7',
  )
  await waitFor(() => {
    expect(link).not.toHaveAttribute('aria-current')
  })
})

test('opening a broken saved insight says what broke and runs nothing', async () => {
  const insight = insightAnswered()
  const savedList = savedInsightsServer([
    savedInsight(5, 'Party, monthly', {
      query: planOf({ split: 'tags', interval: 'month' }),
      broken: { split_tags: ['Party'] },
    }),
  ])
  server.use(
    signedInAs(),
    tagsListed([food]),
    insight.handler,
    ...savedList.handlers,
  )
  renderApp('/insights?saved=5')

  const card = await screen.findByRole('region', { name: 'Party, monthly' })
  expect(within(card).getByRole('alert')).toHaveTextContent(
    'The tag “Party” no longer exists',
  )
  expect(screen.getByRole('link', { name: 'Party, monthly' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  expect(
    screen.queryByRole('form', { name: 'Save this insight' }),
  ).not.toBeInTheDocument()
  expect(insight.asked).toEqual([])
})

test('deleting the insight that is open keeps its plan in the address, and its result', async () => {
  const insight = insightAnswered()
  const savedList = savedInsightsServer([
    savedInsight(5, 'Food, monthly', { query: foodMonthly }),
  ])
  server.use(
    signedInAs(),
    tagsListed([food]),
    insight.handler,
    ...savedList.handlers,
  )
  const { user, router } = renderApp('/insights?saved=5')

  await user.click(
    await screen.findByRole('button', { name: 'Delete Food, monthly' }),
  )
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Delete',
    }),
  )

  await waitFor(() => {
    expect(router.state.location.search).toBe('?interval=month&tag_ids=7')
  })
  await waitFor(() => {
    expect(savedList.requests).toHaveLength(1)
  })
  expect(insight.asked).toEqual([foodMonthly])
})

test('a saved list that fails to load runs the default plan and offers a retry', async () => {
  const insight = insightAnswered()
  server.use(
    signedInAs(),
    tagsListed([food]),
    insight.handler,
    savedInsightsFailing(),
  )
  renderApp('/insights?saved=5')

  expect(
    await within(
      await screen.findByRole('region', { name: 'Saved' }),
    ).findByText('Couldn’t load your saved insights.'),
  ).toBeInTheDocument()
  await waitFor(() => {
    expect(insight.asked).toEqual([planOf({})])
  })
})

const refused = (status: number, body: Record<string, unknown>) =>
  HttpResponse.json(
    { type: 'about:blank', title: 'Refused', status, ...body },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )

test('a pin the server refuses says why', async () => {
  const savedList = savedInsightsServer([savedInsight(1, 'Groceries, monthly')])
  server.use(
    signedInAs(),
    tagsListed([food]),
    insightAnswered().handler,
    http.patch('/api/saved_insights/:id', () =>
      refused(422, {
        errors: { pinned: ['Up to four insights can be pinned.'] },
      }),
    ),
    ...savedList.handlers,
  )
  const { user } = renderApp('/insights')

  await user.click(
    await screen.findByRole('button', { name: 'Pin Groceries, monthly' }),
  )

  expect(await within(saved()).findByRole('alert')).toHaveTextContent(
    'Up to four insights can be pinned.',
  )
})

test('the 50-insight cap is said as the server says it', async () => {
  server.use(
    signedInAs(),
    tagsListed([food]),
    insightAnswered().handler,
    http.post('/api/saved_insights', () =>
      refused(422, {
        errors: {
          base: ['You have 50 saved insights. Delete one to save another.'],
        },
      }),
    ),
  )
  const { user } = renderApp('/insights')
  const form = await saveForm()

  await user.click(within(form).getByRole('button', { name: 'Save' }))

  expect(await within(form).findByRole('alert')).toHaveTextContent(
    'You have 50 saved insights. Delete one to save another.',
  )
})

test('a save whose tag was deleted elsewhere reloads the tags, drops it from the plan and says so', async () => {
  const insight = insightAnswered()
  let tagLoads = 0
  server.use(
    signedInAs(),
    http.get('/api/tags', () => {
      tagLoads += 1
      return HttpResponse.json(tagList(tagLoads === 1 ? [food] : []))
    }),
    insight.handler,
    http.post('/api/saved_insights', () =>
      refused(404, { type: 'tag-not-found' }),
    ),
  )
  const { user } = renderApp('/insights?tag_ids=7')
  const form = await saveForm()

  await user.click(within(form).getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(insight.asked.at(-1)).toEqual(planOf({}))
  })
  expect(
    await within(await saveForm()).findByText(
      'A tag in this plan was deleted elsewhere, so it’s gone from the plan. Save again to keep the rest.',
    ),
  ).toBeInTheDocument()
})

test('a save whose group was deleted elsewhere reloads the groups, drops the split and says so', async () => {
  const insight = insightAnswered()
  let tagLoads = 0
  server.use(
    signedInAs(),
    http.get('/api/tags', () => {
      tagLoads += 1
      return HttpResponse.json(
        tagList([food], {}, tagLoads === 1 ? [shops] : []),
      )
    }),
    insight.handler,
    http.post('/api/saved_insights', () =>
      refused(404, { type: 'tag-group-not-found' }),
    ),
  )
  const { user } = renderApp('/insights?tag_ids=7&split=group&group_id=2')
  const form = await saveForm()

  await user.click(within(form).getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(insight.asked.at(-1)).toEqual(planOf({ tag_ids: [7] }))
  })
  expect(
    await within(await saveForm()).findByText(
      'The tag group in this plan was deleted elsewhere, so the split is gone. Save again to keep the rest.',
    ),
  ).toBeInTheDocument()
  expect(
    within(await saveForm()).getByRole('textbox', { name: 'Insight name' }),
  ).toHaveValue('Food')
})

test('saving while the saved list failed to load keeps the plan in the address and the list’s retry', async () => {
  const savedList = savedInsightsServer([savedInsight(1, 'Groceries')])
  server.use(
    signedInAs(),
    tagsListed([food]),
    insightAnswered().handler,
    savedInsightsFailing(),
    ...savedList.handlers,
  )
  const { user, router } = renderApp('/insights?tag_ids=7')
  expect(
    await within(
      await screen.findByRole('region', { name: 'Saved' }),
    ).findByText('Couldn’t load your saved insights.'),
  ).toBeInTheDocument()

  await user.click(
    within(await saveForm()).getByRole('button', { name: 'Save' }),
  )

  await waitFor(() => {
    expect(savedList.requests).toHaveLength(1)
  })
  await waitFor(() => {
    expect(within(saved()).queryByRole('alert')).toBeInTheDocument()
  })
  expect(within(saved()).queryByRole('link')).not.toBeInTheDocument()
  expect(router.state.location.search).toBe('?tag_ids=7')
})

test('a long title is cut to 60 characters, counting an emoji as one', async () => {
  const party = tag(9, `${'a'.repeat(59)}🎉🎉`)
  const savedList = savedInsightsServer()
  server.use(
    signedInAs(),
    tagsListed([party]),
    insightAnswered().handler,
    ...savedList.handlers,
  )
  const { user } = renderApp('/insights?tag_ids=9')
  const form = await saveForm()
  const name = within(form).getByRole('textbox', { name: 'Insight name' })
  await waitFor(() => {
    expect(name).toHaveValue(`${'a'.repeat(59)}🎉`)
  })

  await user.click(within(form).getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(savedList.requests).toEqual([
      {
        method: 'POST',
        body: { name: `${'a'.repeat(59)}🎉`, query: planOf({ tag_ids: [9] }) },
      },
    ])
  })
})

test('a name of 60 emoji is not too long, and 61 is', async () => {
  const savedList = savedInsightsServer()
  server.use(
    signedInAs(),
    tagsListed([food]),
    insightAnswered().handler,
    ...savedList.handlers,
  )
  const { user } = renderApp('/insights?tag_ids=7')
  const form = await saveForm()
  const name = within(form).getByRole('textbox', { name: 'Insight name' })
  await waitFor(() => {
    expect(name).toHaveValue('Food')
  })

  await user.clear(name)
  await user.click(name)
  await user.paste('🎉'.repeat(60))
  await user.click(within(form).getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(savedList.requests).toHaveLength(1)
  })
  expect(name).not.toHaveAttribute('aria-invalid')

  await user.clear(name)
  await user.paste('🎉'.repeat(61))
  await user.click(within(form).getByRole('button', { name: 'Save' }))

  expect(name).toHaveAccessibleDescription('Up to 60 characters.')
  expect(savedList.requests).toHaveLength(1)
})

test('Save pressed twice at once saves once', async () => {
  const savedList = savedInsightsServer()
  server.use(
    signedInAs(),
    tagsListed([food], {}, [shops]),
    insightAnswered().handler,
    ...savedList.handlers,
  )
  const { router } = renderApp('/insights')
  const save = within(await saveForm()).getByRole('button', { name: 'Save' })

  act(() => {
    save.click()
    save.click()
  })

  await waitFor(() => {
    expect(router.state.location.search).toMatch(/^\?saved=/)
  })
  expect(savedList.requests.map(({ method }) => method)).toEqual(['POST'])
})

test('a saved plan that changed since it was cached, as after a merge, shows in the Plan too', async () => {
  const lidl = tag(8, 'Lidl')
  server.use(
    signedInAs(),
    tagsListed([lidl, food]),
    insightAnswered().handler,
    ...savedInsightsServer([
      savedInsight(1, 'Shopping', { query: planOf({ tag_ids: [8] }) }),
    ]).handlers,
  )
  const { user, router, queryClient } = renderApp('/insights?saved=1')
  await screen.findByRole('button', { name: 'Remove tag Lidl' })

  server.use(
    tagsListed([food]),
    ...savedInsightsServer([
      savedInsight(1, 'Shopping', { query: planOf({ tag_ids: [7] }) }),
    ]).handlers,
  )
  await act(() => queryClient.refetchQueries())
  expect(
    await screen.findByRole('button', { name: 'Remove tag Food' }),
  ).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Run' }))

  await waitFor(() => {
    expect(router.state.location.search).toBe('?tag_ids=7')
  })
})

test('a saved plan keeps its filter and split even when the tag list knows neither', async () => {
  const savedList = savedInsightsServer([
    savedInsight(5, 'Food by Shops', { query: foodByShops }),
  ])
  const runs = insightAnswered((plan) => ({
    total: plan.tag_ids.includes(food.id) ? 1000 : 25000,
    transaction_count: 1,
  }))
  server.use(signedInAs(), tagsListed([]), runs.handler, ...savedList.handlers)

  const { user } = renderApp('/insights?saved=5')

  await screen.findByText('10,00')
  expect(runs.asked).toEqual([foodByShops])
  const result = screen.getByRole('region', { name: 'Result' })
  expect(result).toHaveTextContent('10,00 PLN')
  expect(result).toHaveTextContent('Everything tagged Tag #7 in this range')
  expect(result).toHaveTextContent('Tag #7 by Group #2')
  const plan = within(screen.getByRole('region', { name: 'Plan' }))
  expect(plan.queryByRole('button', { name: 'Run' })).toBeNull()

  server.use(tagsListed([food], {}, [shops]))
  await user.click(plan.getByRole('button', { name: 'Try again' }))
  expect(
    await screen.findByRole('button', { name: 'Remove tag Food' }),
  ).toBeVisible()
  expect(result).toHaveTextContent('Food by Shops')
  expect(within(await saveForm()).getByRole('textbox')).toHaveValue(
    'Food by Shops',
  )
})
