import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { insightAnswered } from '@/test/insightHandlers'
import { renderApp } from '@/test/renderApp'
import { savedInsight, savedInsightsServer } from '@/test/savedInsightHandlers'
import { server } from '@/test/server'
import { signedInAs } from '@/test/sessionHandlers'
import { tag, tagGroup, tagsListed } from '@/test/tagHandlers'

type InsightPlan = components['schemas']['InsightPlan']
type SavedInsight = components['schemas']['SavedInsight']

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

const alcohol = tag(3, 'Alcohol')
const food = tag(7, 'Food')
const eatingOut = tag(9, 'Eating out')
const lidl = tag(11, 'Lidl')
const biedronka = tag(12, 'Biedronka')
const zabka = tag(13, 'Żabka')
const orlen = tag(14, 'Orlen')
const brands = tagGroup(4, 'Brands')
const tags = [alcohol, food, eatingOut, lidl, biedronka, zabka, orlen]

// "Alcohol + Party, monthly" after Party was deleted: Party has left the plan and is named in broken.
const alcoholAndParty = savedInsight(5, 'Alcohol + Party, monthly', {
  query: planOf({ tag_ids: [3], interval: 'month' }),
  broken: { tags: ['Party'] },
})
// "Food by shop" after the group Shops was deleted: the split keeps no group, broken keeps what the group was.
const foodByShop = (former = [12, 11, 14, 13]) =>
  savedInsight(6, 'Food by shop', {
    query: planOf({ tag_ids: [7], split: 'group' }),
    broken: { group: { name: 'Shops', tag_ids: former } },
  })

function openBroken(saved: SavedInsight, groups = [brands]) {
  const insight = insightAnswered()
  const savedList = savedInsightsServer([saved])
  server.use(
    signedInAs(),
    tagsListed(tags, {}, groups),
    insight.handler,
    ...savedList.handlers,
  )
  const rendered = renderApp(`/insights?saved=${String(saved.id)}`)
  return { ...rendered, insight, savedList }
}

const brokenCard = (name: string) => screen.findByRole('region', { name })
const fixAlert = () => screen.getByRole('alert')
const savedRow = (name: string) =>
  within(screen.getByRole('region', { name: 'Saved' }))
    .getByRole('link', { name })
    .closest('li')

test('a saved insight whose tag was deleted shows the plan with the dead tag, the fixes, and Run off, and runs nothing', async () => {
  const { insight } = openBroken(alcoholAndParty)

  const card = await brokenCard('Alcohol + Party, monthly')

  expect(card).toHaveTextContent(
    'Saved insight · opened after the tag Party was deleted',
  )
  const tagged = within(card).getByRole('list', { name: 'Tagged' })
  expect(
    within(tagged)
      .getAllByRole('listitem')
      .map((chip) => chip.textContent),
  ).toEqual(['Alcohol', 'Party · deleted'])
  const alert = fixAlert()
  expect(
    within(alert).getByRole('heading', {
      name: 'The tag “Party” no longer exists',
    }),
  ).toHaveFocus()
  expect(alert).toHaveTextContent(
    "This insight can't run until its plan is fixed. Nothing else about it has changed.",
  )
  expect(
    within(alert)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['Choose another tag', 'Remove it from the plan'])
  expect(within(card).getByRole('button', { name: 'Run' })).toBeDisabled()
  expect(screen.getAllByRole('button', { name: 'Run' })).toHaveLength(1)
  expect(
    within(savedRow('Alcohol + Party, monthly') as HTMLElement).getByText(
      'Needs fixing',
    ),
  ).toBeInTheDocument()
  expect(insight.asked).toEqual([])
})

test('Remove it from the plan saves the plan without the tag, then runs it with focus on the result', async () => {
  const { user, insight, savedList } = openBroken(alcoholAndParty)
  await brokenCard('Alcohol + Party, monthly')

  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Remove it from the plan' }),
  )

  const fixed = planOf({ tag_ids: [3], interval: 'month' })
  await waitFor(() => {
    expect(insight.asked).toEqual([fixed])
  })
  // Its name was the plan's own title, so it takes the fixed plan's.
  expect(savedList.requests).toEqual([
    {
      method: 'PATCH',
      id: 5,
      body: {
        query: fixed,
        expected_name: alcoholAndParty.name,
        name: 'Alcohol, monthly',
      },
    },
  ])
  const result = await screen.findByRole('region', { name: 'Result' })
  await waitFor(() => {
    expect(within(result).getByRole('heading', { level: 2 })).toHaveFocus()
  })
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(
    within(savedRow('Alcohol, monthly') as HTMLElement).queryByText(
      'Needs fixing',
    ),
  ).not.toBeInTheDocument()
})

test('Choose another tag puts the pick in the dead tag’s list and saves it', async () => {
  const { user, insight, savedList } = openBroken(alcoholAndParty)
  await brokenCard('Alcohol + Party, monthly')

  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Choose another tag' }),
  )
  await user.click(screen.getByRole('option', { name: 'Eating out' }))

  const fixed = planOf({ tag_ids: [3, 9], interval: 'month' })
  await waitFor(() => {
    expect(insight.asked).toEqual([fixed])
  })
  expect(savedList.requests).toEqual([
    {
      method: 'PATCH',
      id: 5,
      body: {
        query: fixed,
        expected_name: alcoholAndParty.name,
        name: 'Alcohol + Eating out, monthly',
      },
    },
  ])
})

test('a truncated suggested name follows the fixed plan without the deleted tag', async () => {
  const gone = 'A'.repeat(40)
  const old = `${gone} + Alcohol + Eating out + Food`.slice(0, 60).trim()
  const { user } = openBroken(
    savedInsight(8, old, {
      query: planOf({ tag_ids: [3, 7, 9] }),
      broken: { tags: [gone] },
    }),
  )
  await brokenCard(old)
  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Remove it from the plan' }),
  )

  const fixed = 'Alcohol + Eating out + Food'
  expect(
    await screen.findByRole('textbox', { name: 'Insight name' }),
  ).toHaveValue(fixed)
  expect(savedRow(fixed)).toBeInTheDocument()
})

test.each([
  { old: 'Spend: Party vs Lidl, monthly', deleted: ['Party'] },
  {
    old: 'Spend: Party vs Disco vs Lidl, monthly',
    deleted: ['Disco', 'Party'],
  },
])(
  'a suggested split name drops deleted picks from $old regardless of deletion order',
  async ({ old, deleted }) => {
    const { user } = openBroken(
      savedInsight(8, old, {
        query: planOf({
          split: 'tags',
          split_tag_ids: [11],
          interval: 'month',
        }),
        broken: { split_tags: deleted },
      }),
    )
    await brokenCard(old)
    await user.click(
      within(fixAlert()).getByRole('button', {
        name: 'Remove it from the plan',
      }),
    )

    const fixed = 'Spend: Lidl, monthly'
    expect(
      await screen.findByRole('textbox', { name: 'Insight name' }),
    ).toHaveValue(fixed)
    expect(savedRow(fixed)).toBeInTheDocument()
  },
)

test('a fixed insight with a name of its own keeps it', async () => {
  const { user, insight, savedList } = openBroken({
    ...alcoholAndParty,
    name: 'Friday nights',
  })
  await brokenCard('Friday nights')

  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Remove it from the plan' }),
  )

  const fixed = planOf({ tag_ids: [3], interval: 'month' })
  await waitFor(() => {
    expect(insight.asked).toEqual([fixed])
  })
  expect(savedList.requests).toEqual([
    { method: 'PATCH', id: 5, body: { query: fixed } },
  ])
})

test('the picker leaves out tags the plan already has', async () => {
  const { user } = openBroken(alcoholAndParty)
  await brokenCard('Alcohol + Party, monthly')

  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Choose another tag' }),
  )

  expect(
    screen.queryByRole('option', { name: 'Alcohol' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('option', { name: 'Food' })).toBeInTheDocument()
})

test('a dead split tag shows in Split by, and a pick joins the split', async () => {
  const { user, insight } = openBroken(
    savedInsight(8, 'Lidl vs Party', {
      query: planOf({ split: 'tags', split_tag_ids: [11] }),
      broken: { split_tags: ['Party', 'Disco'] },
    }),
  )
  const card = await brokenCard('Lidl vs Party')
  expect(card).toHaveTextContent(
    'Saved insight · opened after the tags Party and Disco were deleted',
  )
  expect(
    within(within(card).getByRole('list', { name: 'Split by' }))
      .getAllByRole('listitem')
      .map((chip) => chip.textContent),
  ).toEqual(['Lidl', 'Party · deleted', 'Disco · deleted'])
  expect(
    within(fixAlert()).getByRole('heading', {
      name: 'The tags “Party” and “Disco” no longer exist',
    }),
  ).toBeInTheDocument()

  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Choose another tag' }),
  )
  await user.click(screen.getByRole('option', { name: 'Biedronka' }))

  await waitFor(() => {
    expect(insight.asked).toEqual([
      planOf({ split: 'tags', split_tag_ids: [11, 12] }),
    ])
  })
})

test('removing the only split tags left splits by nothing', async () => {
  const { user, savedList } = openBroken(
    savedInsight(8, 'Party, monthly', {
      query: planOf({ split: 'tags', interval: 'month' }),
      broken: { split_tags: ['Party'] },
    }),
  )
  await brokenCard('Party, monthly')

  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Remove it from the plan' }),
  )

  await waitFor(() => {
    expect(savedList.requests).toEqual([
      {
        method: 'PATCH',
        id: 8,
        body: { query: planOf({ interval: 'month' }) },
      },
    ])
  })
})

test('a saved insight whose group was deleted names its former tags and offers to split by them', async () => {
  const { user, insight, savedList } = openBroken(foodByShop())
  const card = await brokenCard('Food by shop')

  expect(card).toHaveTextContent(
    'Saved insight · opened after the group Shops was deleted',
  )
  expect(
    within(within(card).getByRole('list', { name: 'Split by' }))
      .getAllByRole('listitem')
      .map((chip) => chip.textContent),
  ).toEqual(['Group Shops · deleted'])
  const alert = fixAlert()
  expect(
    within(alert).getByRole('heading', {
      name: 'The group “Shops” no longer exists',
    }),
  ).toHaveFocus()
  expect(alert).toHaveTextContent(
    'Its tags are still there, in No group: Biedronka, Lidl, Orlen, Żabka.',
  )
  expect(
    within(alert)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['Split by these 4 tags', 'Choose another group', "Don't split"])
  expect(card).toHaveTextContent(
    "“Split by these 4 tags” keeps the question the same by switching the plan to “Tags I pick” with the group's former tags.",
  )

  await user.click(
    within(alert).getByRole('button', { name: 'Split by these 4 tags' }),
  )

  const fixed = planOf({
    tag_ids: [7],
    split: 'tags',
    split_tag_ids: [12, 11, 14, 13],
  })
  await waitFor(() => {
    expect(insight.asked).toEqual([fixed])
  })
  expect(savedList.requests).toEqual([
    { method: 'PATCH', id: 6, body: { query: fixed } },
  ])
})

test('Don’t split saves the plan splitting by nothing', async () => {
  const { user, savedList } = openBroken(foodByShop())
  await brokenCard('Food by shop')

  await user.click(
    within(fixAlert()).getByRole('button', { name: "Don't split" }),
  )

  await waitFor(() => {
    expect(savedList.requests).toEqual([
      { method: 'PATCH', id: 6, body: { query: planOf({ tag_ids: [7] }) } },
    ])
  })
})

test('Choose another group shows the groups, and the one picked is saved', async () => {
  const { user, savedList } = openBroken(foodByShop())
  await brokenCard('Food by shop')

  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Choose another group' }),
  )
  await user.selectOptions(
    within(fixAlert()).getByRole('combobox', { name: 'Group to split by' }),
    'Brands',
  )

  await waitFor(() => {
    expect(savedList.requests).toEqual([
      {
        method: 'PATCH',
        id: 6,
        body: { query: planOf({ tag_ids: [7], split: 'group', group_id: 4 }) },
      },
    ])
  })
})

test('a group whose former tags are more than 8 offers no split by them, nor its explainer', async () => {
  const many = Array.from({ length: 9 }, (_, at) =>
    tag(20 + at, `Shop ${String(at)}`),
  )
  const insight = insightAnswered()
  const savedList = savedInsightsServer([
    foodByShop(many.map((each) => each.id)),
  ])
  server.use(
    signedInAs(),
    tagsListed([food, ...many], {}, []),
    insight.handler,
    ...savedList.handlers,
  )
  renderApp('/insights?saved=6')
  const card = await brokenCard('Food by shop')

  expect(
    within(fixAlert())
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(["Don't split"])
  expect(card).not.toHaveTextContent('keeps the question the same')
})

test('a failed fix says so with Try again, keeps the alert, and Try again sends it again', async () => {
  const { user, insight, savedList } = openBroken(alcoholAndParty)
  await brokenCard('Alcohol + Party, monthly')
  let refused = 0
  server.use(
    http.patch(
      '/api/saved_insights/:id',
      () => {
        refused += 1
        return HttpResponse.json(null, { status: 500 })
      },
      { once: true },
    ),
  )

  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Remove it from the plan' }),
  )

  const failure = await screen.findByText('Couldn’t save the fix.')
  expect(refused).toBe(1)
  expect(
    screen.getByRole('heading', { name: 'The tag “Party” no longer exists' }),
  ).toBeInTheDocument()
  expect(insight.asked).toEqual([])

  await user.click(
    within(failure.closest('[role="alert"]') as HTMLElement).getByRole(
      'button',
      { name: 'Try again' },
    ),
  )

  await waitFor(() => {
    expect(insight.asked).toEqual([planOf({ tag_ids: [3], interval: 'month' })])
  })
  expect(savedList.requests).toHaveLength(1)
})

test('a tag and a group both gone are fixed one after the other, and saved once', async () => {
  const { user, savedList } = openBroken(
    savedInsight(7, 'Party by shop', {
      query: planOf({ split: 'group' }),
      broken: { tags: ['Party'], group: { name: 'Shops', tag_ids: [11] } },
    }),
  )
  const card = await brokenCard('Party by shop')
  expect(card).toHaveTextContent(
    'Saved insight · opened after the tag Party and the group Shops were deleted',
  )

  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Choose another tag' }),
  )
  await user.click(screen.getByRole('option', { name: 'Alcohol' }))
  await waitFor(() => {
    expect(
      within(fixAlert()).getByRole('heading', {
        name: 'The group “Shops” no longer exists',
      }),
    ).toHaveFocus()
  })
  expect(savedList.requests).toEqual([])
  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Split by this tag' }),
  )

  await waitFor(() => {
    expect(savedList.requests).toEqual([
      {
        method: 'PATCH',
        id: 7,
        body: {
          query: planOf({ tag_ids: [3], split: 'tags', split_tag_ids: [11] }),
        },
      },
    ])
  })
})

test('a starter picked while a broken insight is open leaves it and fills the plan', async () => {
  const { user, router } = openBroken(alcoholAndParty)
  await brokenCard('Alcohol + Party, monthly')

  await user.click(screen.getByRole('button', { name: /Income vs spending/ }))

  await waitFor(() => {
    expect(router.state.location.search).toBe('')
  })
  const plan = screen.getByRole('region', { name: 'Plan' })
  expect(within(plan).getByRole('button', { name: 'Net' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('a held tag fix whose tag is then deleted elsewhere starts over from the tags', async () => {
  const { user } = openBroken(
    savedInsight(7, 'Party by shop', {
      query: planOf({ split: 'group' }),
      broken: { tags: ['Party'], group: { name: 'Shops', tag_ids: [11] } },
    }),
  )
  await brokenCard('Party by shop')
  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Choose another tag' }),
  )
  await user.click(screen.getByRole('option', { name: 'Alcohol' }))
  await waitFor(() => {
    expect(fixAlert()).toHaveTextContent('The group “Shops” no longer exists')
  })
  server.use(
    http.patch('/api/saved_insights/:id', () =>
      HttpResponse.json(
        {
          type: 'tag-not-found',
          title: 'A tag was deleted elsewhere',
          status: 404,
        },
        {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        },
      ),
    ),
  )

  await user.click(
    within(fixAlert()).getByRole('button', { name: 'Split by this tag' }),
  )

  expect(
    await screen.findByRole('button', { name: 'Choose another tag' }),
  ).toBeInTheDocument()
})
