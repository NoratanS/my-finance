import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { RequestBody } from '@/api/client'
import { tagDependents } from '@/features/tags/tagDependents'
import { countOf } from '@/lib/countOf'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { type Problem, signedInAs } from '@/test/sessionHandlers'
import {
  mergePreview,
  mergePreviewShown,
  type Tag,
  tag,
  tagDetail,
  tagDetailsById,
  tagDetailShown,
  tagDetailUntilGone,
  tagsListed,
} from '@/test/tagHandlers'
import { subscription, subscriptionsListed } from '@/test/subscriptionHandlers'
import { insightAnswered } from '@/test/insightHandlers'
import { savedInsight, savedInsightsListed } from '@/test/savedInsightHandlers'

const restaurant = tag(7, 'Restaurant', { colour: 'sky', transaction_count: 3 })
const eatingOut = tag(8, 'Eating out')
const alcohol = tag(9, 'Alcohol')

const detailsOf = (name: string) =>
  screen.findByRole('complementary', { name: `Tag details: ${name}` })

const openTagMenu = async (
  user: ReturnType<typeof renderApp>['user'],
  name: string,
) => {
  const details = await detailsOf(name)
  await user.click(
    await within(details).findByRole('button', {
      name: `More actions for ${name}: rename, change colour, merge, delete`,
    }),
  )
  return within(details).getByRole('menu', { name: `Actions for ${name}` })
}

test('the tag menu offers Rename, Change colour, Merge into… and Delete tag', async () => {
  server.use(
    signedInAs(),
    tagsListed([restaurant, eatingOut]),
    tagDetailShown(),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')

  expect(
    within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent),
  ).toEqual(['Rename', 'Change colour', 'Merge into…', 'Delete tag'])
})

test('Rename starts from the current name, says how many transactions follow it, and saves the new one', async () => {
  let sent: RequestBody<'updateTag'> | undefined
  server.use(
    signedInAs(),
    tagsListed([restaurant]),
    tagDetailShown(tagDetail({ transaction_count: 7 })),
    http.patch('/api/tags/:id', async ({ request }) => {
      sent = (await request.json()) as RequestBody<'updateTag'>
      server.use(tagsListed([{ ...restaurant, name: 'Restaurants' }]))
      return HttpResponse.json<Tag>({ ...restaurant, name: 'Restaurants' })
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Rename' }))
  const dialog = screen.getByRole('dialog', { name: 'Rename tag' })
  const name = within(dialog).getByLabelText('Name')
  expect(name).toHaveValue('Restaurant')
  expect(name).toHaveAccessibleDescription(
    'Its 7 transactions show the new name.',
  )
  await user.type(name, 's')
  await user.click(within(dialog).getByRole('button', { name: 'Save name' }))

  expect(await detailsOf('Restaurants')).toBeInTheDocument()
  expect(sent).toEqual({ name: 'Restaurants' })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('renaming to a name I already have offers to merge into that tag, confirms what moves, and merging forgets the selection', async () => {
  const { state: detail, handler } = tagDetailUntilGone(restaurant.id, 14)
  let merged: { id: string; body: RequestBody<'mergeTag'> } | undefined
  server.use(
    signedInAs(),
    mergePreviewShown({ transaction_count: 14 }),
    tagsListed([restaurant, eatingOut]),
    handler,
    http.patch('/api/tags/:id', () =>
      HttpResponse.json<Problem>(
        {
          type: 'tag-name-taken',
          title: 'You already have a tag with this name',
          status: 422,
          existing_id: eatingOut.id,
          errors: {
            name: [
              'You already have “Eating out”. Letter case and spaces don’t make a new tag.',
            ],
          },
        },
        { status: 422 },
      ),
    ),
    http.post('/api/tags/:tagId/merges', async ({ request, params }) => {
      merged = {
        id: String(params.tagId),
        body: (await request.json()) as RequestBody<'mergeTag'>,
      }
      detail.gone = true
      server.use(tagsListed([{ ...eatingOut, transaction_count: 14 }]))
      return HttpResponse.json<Tag>(eatingOut, { status: 201 })
    }),
  )
  const { router, user } = renderApp('/tags?period=3&tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Rename' }))
  const rename = screen.getByRole('dialog', { name: 'Rename tag' })
  await user.clear(within(rename).getByLabelText('Name'))
  await user.type(within(rename).getByLabelText('Name'), 'eating out')
  await user.click(within(rename).getByRole('button', { name: 'Save name' }))

  await waitFor(() => {
    expect(within(rename).getByLabelText('Name')).toHaveAccessibleDescription(
      'A tag named “Eating out” already exists.',
    )
  })
  expect(rename).toHaveTextContent(
    'You can merge Restaurant into it instead: its 14 transactions will carry Eating out.',
  )
  await user.click(
    within(rename).getByRole('button', { name: 'Merge into Eating out…' }),
  )

  const confirm = screen.getByRole('alertdialog', {
    name: 'Merge “Restaurant” into “Eating out”?',
  })
  expect(confirm).toHaveAccessibleDescription(
    'Everything tagged Restaurant becomes Eating out, and the tag Restaurant is removed. This can’t be undone.',
  )
  expect(confirm).toHaveTextContent('14 transactionsmove to Eating out')
  expect(merged).toBeUndefined()
  await user.click(within(confirm).getByRole('button', { name: 'Merge tags' }))

  await waitFor(() => {
    expect(router.state.location.search).toBe('?period=3')
  })
  expect(merged).toEqual({ id: '7', body: { target_id: eatingOut.id } })
  await waitFor(() => {
    expect(
      screen.queryByRole('link', { name: /^Restaurant/ }),
    ).not.toBeInTheDocument()
  })
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(detail.asksAfterGone).toBe(0)
})

test('Merge into… picks the tag to keep from my other tags A–Z, then confirms', async () => {
  server.use(
    signedInAs(),
    mergePreviewShown({ transaction_count: 3 }),
    tagsListed([restaurant, eatingOut, alcohol]),
    tagDetailShown(tagDetail({ transaction_count: 3 })),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Merge into…' }))
  const picker = screen.getByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  const keep = within(picker).getByLabelText('Tag to keep')
  expect(
    within(keep)
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['Choose a tag…', 'Alcohol', 'Eating out'])
  await user.selectOptions(keep, 'Eating out')
  await user.click(within(picker).getByRole('button', { name: 'Continue' }))

  const confirm = screen.getByRole('alertdialog', {
    name: 'Merge “Restaurant” into “Eating out”?',
  })
  expect(confirm).toHaveTextContent('3 transactionsmove to Eating out')
  expect(confirm).not.toHaveTextContent('budget')
  expect(picker).not.toBeVisible()
})

test('Change colour saves the colour picked, back to No colour', async () => {
  let sent: RequestBody<'updateTag'> | undefined
  server.use(
    signedInAs(),
    tagsListed([restaurant]),
    tagDetailShown(),
    http.patch('/api/tags/:id', async ({ request }) => {
      sent = (await request.json()) as RequestBody<'updateTag'>
      server.use(tagsListed([{ ...restaurant, colour: null }]))
      return HttpResponse.json<Tag>({ ...restaurant, colour: null })
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(
    within(menu).getByRole('menuitem', { name: 'Change colour' }),
  )
  const dialog = screen.getByRole('dialog', { name: 'Colour for “Restaurant”' })
  expect(within(dialog).getByRole('button', { name: 'Sky' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await user.click(within(dialog).getByRole('button', { name: 'No colour' }))
  await user.click(within(dialog).getByRole('button', { name: 'Save colour' }))

  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  expect(sent).toEqual({ colour: null })
})

test('deleting a tag says how many transactions lose it, then forgets the selection', async () => {
  const { state: detail, handler } = tagDetailUntilGone(restaurant.id, 17)
  let deleted: string | undefined
  server.use(
    signedInAs(),
    tagsListed([restaurant, eatingOut]),
    handler,
    http.delete('/api/tags/:id', ({ params }) => {
      deleted = String(params.id)
      detail.gone = true
      server.use(tagsListed([eatingOut]))
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { router, user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete tag' }))
  const dialog = screen.getByRole('alertdialog', {
    name: 'Delete the tag “Restaurant”?',
  })
  expect(dialog).toHaveAccessibleDescription(
    'The transactions stay. They lose this tag, and this can’t be undone.',
  )
  expect(dialog).toHaveTextContent('17 transactionslose the tag')
  await user.click(within(dialog).getByRole('button', { name: 'Delete tag' }))

  await waitFor(() => {
    expect(router.state.location.search).toBe('')
  })
  expect(deleted).toBe('7')
  await waitFor(() => {
    expect(
      screen.queryByRole('link', { name: /^Restaurant/ }),
    ).not.toBeInTheDocument()
  })
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(detail.asksAfterGone).toBe(0)
})

test('deleting a tag with a budget says the budget is deleted too; without one, no budget row shows', async () => {
  server.use(
    signedInAs(),
    tagsListed([restaurant, eatingOut]),
    tagDetailsById({
      7: tagDetail({
        transaction_count: 17,
        budgets: [
          {
            id: 41,
            starts_on: '2026-10-01',
            ends_on: '2026-10-31',
            amount: 20_000,
          },
        ],
      }),
      8: tagDetail({ transaction_count: 2 }),
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete tag' }))
  const dialog = screen.getByRole('alertdialog', {
    name: 'Delete the tag “Restaurant”?',
  })
  expect(dialog).toHaveTextContent(
    '17 transactionslose the tag1 budgetis deleted',
  )
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

  await user.click(screen.getByRole('link', { name: /^Eating out/ }))
  const other = await openTagMenu(user, 'Eating out')
  await user.click(within(other).getByRole('menuitem', { name: 'Delete tag' }))
  const without = screen.getByRole('alertdialog', {
    name: 'Delete the tag “Eating out”?',
  })
  expect(without).toHaveTextContent('2 transactionslose the tag')
  expect(without).not.toHaveTextContent('budget')
})

test('deleting a tag says how many subscriptions lose it, in the number', async () => {
  server.use(
    signedInAs(),
    tagsListed([restaurant, eatingOut]),
    tagDetailsById({
      7: tagDetail({ transaction_count: 17, subscription_count: 1 }),
      8: tagDetail({ transaction_count: 2, subscription_count: 2 }),
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete tag' }))
  const dialog = screen.getByRole('alertdialog', {
    name: 'Delete the tag “Restaurant”?',
  })
  expect(dialog).toHaveTextContent(
    '17 transactionslose the tag1 subscriptionloses the tag',
  )
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

  await user.click(screen.getByRole('link', { name: /^Eating out/ }))
  const other = await openTagMenu(user, 'Eating out')
  await user.click(within(other).getByRole('menuitem', { name: 'Delete tag' }))
  expect(
    screen.getByRole('alertdialog', { name: 'Delete the tag “Eating out”?' }),
  ).toHaveTextContent('2 transactionslose the tag2 subscriptionslose the tag')
})

const october = { starts_on: '2026-10-01', ends_on: '2026-10-31' }

test('deleting a tag says how many saved insights will need fixing, in the number, under the subscriptions', async () => {
  server.use(
    signedInAs(),
    tagsListed([restaurant, eatingOut]),
    tagDetailsById({
      7: tagDetail({
        transaction_count: 17,
        subscription_count: 1,
        saved_insight_count: 1,
      }),
      8: tagDetail({ transaction_count: 2, saved_insight_count: 2 }),
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete tag' }))
  const dialog = screen.getByRole('alertdialog', {
    name: 'Delete the tag “Restaurant”?',
  })
  expect(dialog).toHaveTextContent(
    '17 transactionslose the tag1 subscriptionloses the tag1 saved insightwill ask you to fix its plan',
  )
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

  await user.click(screen.getByRole('link', { name: /^Eating out/ }))
  const other = await openTagMenu(user, 'Eating out')
  await user.click(within(other).getByRole('menuitem', { name: 'Delete tag' }))
  expect(
    screen.getByRole('alertdialog', { name: 'Delete the tag “Eating out”?' }),
  ).toHaveTextContent(
    '2 transactionslose the tag2 saved insightswill ask you to fix their plans',
  )
})

const confirmMergeIntoEatingOut = async (
  user: ReturnType<typeof renderApp>['user'],
) => {
  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Merge into…' }))
  const picker = screen.getByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  await user.selectOptions(
    within(picker).getByLabelText('Tag to keep'),
    'Eating out',
  )
  await user.click(within(picker).getByRole('button', { name: 'Continue' }))
  return screen.getByRole('alertdialog', {
    name: 'Merge “Restaurant” into “Eating out”?',
  })
}

test.each(['delete', 'merge'])(
  'the %s confirmation explains every registered tag dependent',
  async (action) => {
    const populated = {
      transaction_count: 7,
      subscription_count: 3,
      saved_insight_count: 2,
      budgets: [{ id: 41, ...october, amount: 20_000 }],
    }
    server.use(
      signedInAs(),
      tagsListed([restaurant, eatingOut]),
      tagDetailShown(tagDetail(populated)),
      mergePreviewShown(populated),
    )
    const { user } = renderApp('/tags?tag=7')

    if (action === 'merge') await confirmMergeIntoEatingOut(user)
    else {
      const menu = await openTagMenu(user, 'Restaurant')
      await user.click(
        within(menu).getByRole('menuitem', { name: 'Delete tag' }),
      )
    }

    const rows = await within(screen.getByRole('alertdialog')).findByRole(
      'list',
    )
    for (const { detail, noun } of tagDependents) {
      const value = populated[detail]
      const count = Array.isArray(value) ? value.length : value
      expect(count).toBeGreaterThan(0)
      const label = countOf(count, noun)
      const row = within(rows).getByText(label).closest('li')
      expect(row).toHaveTextContent(new RegExp(`^${label}.+`))
    }
  },
)

test('the merge confirmation says which budgets move, names a budget both tags have for the same dates, and has no subscription row for a tag on none', async () => {
  server.use(
    signedInAs(),
    mergePreviewShown({
      transaction_count: 14,
      budgets: [
        {
          id: 42,
          starts_on: '2026-11-01',
          ends_on: '2026-11-30',
          amount: 30_000,
        },
        {
          id: 43,
          starts_on: '2026-12-01',
          ends_on: '2026-12-31',
          amount: 30_000,
        },
      ],
      budget_clashes: [
        {
          kept: { id: 51, ...october, amount: 60_000 },
          removed: { id: 41, ...october, amount: 20_000 },
        },
      ],
    }),
    tagsListed([restaurant, eatingOut]),
    tagDetailsById({
      7: tagDetail({
        transaction_count: 14,
        budgets: [
          { id: 41, ...october, amount: 20_000 },
          {
            id: 42,
            starts_on: '2026-11-01',
            ends_on: '2026-11-30',
            amount: 30_000,
          },
          {
            id: 43,
            starts_on: '2026-12-01',
            ends_on: '2026-12-31',
            amount: 30_000,
          },
        ],
      }),
      8: tagDetail({ budgets: [{ id: 51, ...october, amount: 60_000 }] }),
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const confirm = await confirmMergeIntoEatingOut(user)

  expect(
    await within(confirm).findByText(
      'Both tags have a budget for 1 Oct – 31 Oct 2026',
    ),
  ).toBeInTheDocument()
  expect(confirm).toHaveTextContent(
    'Eating out keeps its 600,00 PLN budget. Restaurant’s 200,00 PLN budget is removed.',
  )
  expect(confirm).toHaveTextContent(
    '14 transactionsmove to Eating out2 budgetsmove to Eating out',
  )
  expect(confirm).not.toHaveTextContent('subscription')
})

test('the merge confirmation says how many subscriptions move, under the transactions', async () => {
  server.use(
    signedInAs(),
    mergePreviewShown({ transaction_count: 14, subscription_count: 1 }),
    subscriptionsListed([
      subscription(1, 'Spotify', { tags: [restaurant] }),
      subscription(2, 'Netflix', { tags: [alcohol] }),
    ]),
    tagsListed([restaurant, eatingOut]),
    tagDetailsById({
      7: tagDetail({ transaction_count: 14, subscription_count: 1 }),
      8: tagDetail(),
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const confirm = await confirmMergeIntoEatingOut(user)

  expect(confirm).toHaveTextContent(
    '14 transactionsmove to Eating out1 subscriptionmoves to Eating out',
  )
  expect(confirm).not.toHaveTextContent('saved insight')
})

test('the merge confirmation says how many saved insights move, under the subscriptions', async () => {
  server.use(
    signedInAs(),
    mergePreviewShown({
      transaction_count: 14,
      subscription_count: 1,
      saved_insight_count: 1,
    }),
    subscriptionsListed([subscription(1, 'Spotify', { tags: [restaurant] })]),
    tagsListed([restaurant, eatingOut]),
    tagDetailsById({
      7: tagDetail({
        transaction_count: 14,
        subscription_count: 1,
        saved_insight_count: 1,
      }),
      8: tagDetail(),
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const confirm = await confirmMergeIntoEatingOut(user)

  expect(confirm).toHaveTextContent(
    '14 transactionsmove to Eating out1 subscriptionmoves to Eating out1 saved insightmoves to Eating out',
  )
})

test('after a merge, the saved insight opened again runs with the kept tag, and nothing in between', async () => {
  const insight = insightAnswered()
  const plan = (tagId: number) => ({
    metric: 'spend' as const,
    tag_ids: [tagId],
    untagged: false,
    split: 'none' as const,
    group_id: null,
    split_tag_ids: [],
    range: 'last_3_months' as const,
    interval: 'total' as const,
    forecast: false,
  })
  server.use(
    signedInAs(),
    mergePreviewShown({ saved_insight_count: 1 }),
    tagsListed([restaurant, eatingOut]),
    tagDetailsById({ 7: tagDetail({ saved_insight_count: 1 }) }),
    insight.handler,
    savedInsightsListed([savedInsight(5, 'Dinners', { query: plan(7) })]),
    http.post('/api/tags/:tagId/merges', () => {
      server.use(
        tagsListed([eatingOut]),
        savedInsightsListed([savedInsight(5, 'Dinners', { query: plan(8) })]),
      )
      return HttpResponse.json<Tag>(eatingOut, { status: 201 })
    }),
  )
  const { user, router } = renderApp('/insights?saved=5')
  await waitFor(() => {
    expect(insight.asked).toEqual([plan(7)])
  })
  await act(() => router.navigate('/tags?tag=7'))

  const confirm = await confirmMergeIntoEatingOut(user)
  await user.click(within(confirm).getByRole('button', { name: 'Merge tags' }))
  await waitFor(() => {
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
  await act(() => router.navigate('/insights?saved=5'))

  await waitFor(() => {
    expect(insight.asked).toEqual([plan(7), plan(8)])
  })
})

test('with only overlapping budgets, the merge confirmation counts them all as moving and names no clash', async () => {
  server.use(
    signedInAs(),
    mergePreviewShown({
      transaction_count: 3,
      budgets: [
        { id: 41, ...october, amount: 20_000 },
        {
          id: 42,
          starts_on: '2026-10-01',
          ends_on: '2026-12-31',
          amount: 50_000,
        },
      ],
    }),
    tagsListed([restaurant, eatingOut, alcohol]),
    tagDetailsById({
      7: tagDetail({
        transaction_count: 3,
        budgets: [
          { id: 41, ...october, amount: 20_000 },
          {
            id: 42,
            starts_on: '2026-10-01',
            ends_on: '2026-12-31',
            amount: 50_000,
          },
        ],
      }),
      8: tagDetail({
        budgets: [
          {
            id: 51,
            starts_on: '2026-10-01',
            ends_on: '2026-11-30',
            amount: 60_000,
          },
        ],
      }),
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const confirm = await confirmMergeIntoEatingOut(user)

  expect(await within(confirm).findByText('2 budgets')).toBeInTheDocument()
  expect(confirm).toHaveTextContent(
    '3 transactionsmove to Eating out2 budgetsmove to Eating out',
  )
  expect(confirm).not.toHaveTextContent('Both tags')
})

test('a target deleted elsewhere before the confirmation counts sends the merge back to the picker, which says so', async () => {
  server.use(
    signedInAs(),
    http.get('/api/tags/:tagId/merge_preview', () =>
      HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Not found', status: 404 },
        { status: 404 },
      ),
    ),
    tagsListed([restaurant, eatingOut, alcohol]),
    http.get('/api/tags/:id', ({ params }) =>
      params.id === '7'
        ? HttpResponse.json(
            tagDetail({
              transaction_count: 3,
              budgets: [{ id: 41, ...october, amount: 20_000 }],
            }),
          )
        : HttpResponse.json<Problem>(
            { type: 'about:blank', title: 'Not found', status: 404 },
            { status: 404 },
          ),
    ),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Merge into…' }))
  await user.selectOptions(screen.getByLabelText('Tag to keep'), 'Eating out')
  await user.click(screen.getByRole('button', { name: 'Continue' }))

  const again = await screen.findByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  expect(await within(again).findByRole('alert')).toHaveTextContent(
    '“Eating out” was deleted elsewhere. Pick another tag.',
  )
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})

test('Merge… in the delete confirmation opens Merge into… instead', async () => {
  server.use(
    signedInAs(),
    tagsListed([restaurant, eatingOut]),
    tagDetailShown(tagDetail({ transaction_count: 17 })),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete tag' }))
  const dialog = screen.getByRole('alertdialog', {
    name: 'Delete the tag “Restaurant”?',
  })
  expect(dialog).toHaveTextContent(
    'Or keep everything by merging it into another tag',
  )
  await user.click(within(dialog).getByRole('button', { name: 'Merge…' }))

  expect(
    screen.getByRole('dialog', { name: 'Merge “Restaurant” into…' }),
  ).toBeVisible()
  expect(dialog).not.toBeVisible()
})

test('one transaction reads in the singular in Rename and Delete tag', async () => {
  server.use(
    signedInAs(),
    tagsListed([restaurant]),
    tagDetailShown(tagDetail({ transaction_count: 1 })),
  )
  const { user } = renderApp('/tags?tag=7')

  let menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Rename' }))
  const rename = screen.getByRole('dialog', { name: 'Rename tag' })
  expect(within(rename).getByLabelText('Name')).toHaveAccessibleDescription(
    'Its 1 transaction shows the new name.',
  )
  await user.click(within(rename).getByRole('button', { name: 'Cancel' }))
  menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete tag' }))

  const remove = screen.getByRole('alertdialog', {
    name: 'Delete the tag “Restaurant”?',
  })
  expect(remove).toHaveTextContent('1 transactionloses the tag')
  expect(within(remove).queryByRole('button', { name: 'Merge…' })).toBeNull()
})

test('Merge into… is off when there is no other tag to keep', async () => {
  server.use(signedInAs(), tagsListed([restaurant]), tagDetailShown())
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')

  expect(
    within(menu).getByRole('menuitem', { name: 'Merge into…' }),
  ).toBeDisabled()
})

test('a target deleted elsewhere sends the merge back to the picker, which says so and no longer offers it', async () => {
  server.use(
    signedInAs(),
    mergePreviewShown(),
    tagsListed([restaurant, eatingOut, alcohol]),
    tagDetailShown(),
    http.post('/api/tags/:tagId/merges', () => {
      server.use(tagsListed([restaurant, alcohol]))
      return HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Not found', status: 404 },
        { status: 404 },
      )
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Merge into…' }))
  const picker = screen.getByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  await user.selectOptions(
    within(picker).getByLabelText('Tag to keep'),
    'Eating out',
  )
  await user.click(within(picker).getByRole('button', { name: 'Continue' }))
  const confirm = screen.getByRole('alertdialog', {
    name: 'Merge “Restaurant” into “Eating out”?',
  })
  await user.click(within(confirm).getByRole('button', { name: 'Merge tags' }))

  const again = await screen.findByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  expect(within(again).getByRole('alert')).toHaveTextContent(
    '“Eating out” was deleted elsewhere. Pick another tag.',
  )
  expect(
    within(within(again).getByLabelText('Tag to keep'))
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['Choose a tag…', 'Alcohol'])
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})

const tagsStatus = () => screen.getByRole('status')

test('after a tag is deleted, focus moves to the card after it and a status says so', async () => {
  const { state: detail, handler } = tagDetailUntilGone(restaurant.id, 3)
  server.use(
    signedInAs(),
    tagsListed([restaurant, eatingOut]),
    handler,
    http.delete('/api/tags/:id', () => {
      detail.gone = true
      server.use(tagsListed([eatingOut]))
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete tag' }))
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Delete tag',
    }),
  )

  await waitFor(() => {
    expect(screen.getByRole('link', { name: /^Eating out/ })).toHaveFocus()
  })
  // Focus moves at once; the words come with the next render.
  await waitFor(() => {
    expect(tagsStatus()).toHaveTextContent('Deleted the tag “Restaurant”.')
  })
})

test('after the last card’s tag is deleted, focus moves to the Tags heading', async () => {
  const { state: detail, handler } = tagDetailUntilGone(restaurant.id, 3)
  server.use(
    signedInAs(),
    tagsListed([eatingOut, restaurant]),
    handler,
    http.delete('/api/tags/:id', () => {
      detail.gone = true
      server.use(tagsListed([eatingOut]))
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete tag' }))
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Delete tag',
    }),
  )

  await waitFor(() => {
    expect(
      screen.getByRole('heading', { level: 1, name: 'Tags' }),
    ).toHaveFocus()
  })
  // Focus moves at once; the words come with the next render.
  await waitFor(() => {
    expect(tagsStatus()).toHaveTextContent('Deleted the tag “Restaurant”.')
  })
})

test('after a merge, focus moves to the kept tag’s card and a status says so', async () => {
  const { state: detail, handler } = tagDetailUntilGone(restaurant.id, 3)
  server.use(
    signedInAs(),
    mergePreviewShown({ transaction_count: 3 }),
    tagsListed([restaurant, alcohol, eatingOut]),
    handler,
    http.post('/api/tags/:tagId/merges', () => {
      detail.gone = true
      server.use(tagsListed([alcohol, { ...eatingOut, transaction_count: 3 }]))
      return HttpResponse.json<Tag>(eatingOut, { status: 201 })
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Merge into…' }))
  const picker = screen.getByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  await user.selectOptions(
    within(picker).getByLabelText('Tag to keep'),
    'Eating out',
  )
  await user.click(within(picker).getByRole('button', { name: 'Continue' }))
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Merge tags',
    }),
  )

  await waitFor(() => {
    expect(screen.getByRole('link', { name: /^Eating out/ })).toHaveFocus()
  })
  // Focus moves at once; the words come with the next render.
  await waitFor(() => {
    expect(tagsStatus()).toHaveTextContent(
      'Merged “Restaurant” into “Eating out”.',
    )
  })
})

test('two clicks on Merge tags in one tick send one merge', async () => {
  let merges = 0
  const { state: detail, handler } = tagDetailUntilGone(restaurant.id, 3)
  server.use(
    signedInAs(),
    mergePreviewShown({ transaction_count: 3 }),
    tagsListed([restaurant, alcohol, eatingOut]),
    handler,
    http.post('/api/tags/:tagId/merges', async () => {
      merges += 1
      await delay(50)
      detail.gone = true
      server.use(tagsListed([alcohol, { ...eatingOut, transaction_count: 3 }]))
      return HttpResponse.json<Tag>(eatingOut, { status: 201 })
    }),
  )
  const { user } = renderApp('/tags?tag=7')
  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Merge into…' }))
  const picker = screen.getByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  await user.selectOptions(
    within(picker).getByLabelText('Tag to keep'),
    'Eating out',
  )
  await user.click(within(picker).getByRole('button', { name: 'Continue' }))
  const confirm = within(screen.getByRole('alertdialog')).getByRole('button', {
    name: 'Merge tags',
  })

  // Both in one act, so no render lands between them: a guard read from render state would let the second through.
  act(() => {
    fireEvent.click(confirm)
    fireEvent.click(confirm)
  })

  await waitFor(() => {
    expect(screen.getByRole('link', { name: /^Eating out/ })).toHaveFocus()
  })
  expect(merges).toBe(1)
})

test('the merge confirmation counts only the transactions that gain the kept tag', async () => {
  let asked: URLSearchParams | undefined
  server.use(
    signedInAs(),
    tagsListed([restaurant, eatingOut]),
    tagDetailShown(tagDetail({ transaction_count: 3 })),
    http.get('/api/tags/:tagId/merge_preview', ({ request, params }) => {
      asked = new URL(request.url).searchParams
      asked.set('tag', String(params.tagId))
      return HttpResponse.json(mergePreview({ transaction_count: 1 }))
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Merge into…' }))
  const picker = screen.getByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  await user.selectOptions(
    within(picker).getByLabelText('Tag to keep'),
    'Eating out',
  )
  await user.click(within(picker).getByRole('button', { name: 'Continue' }))

  const confirm = screen.getByRole('alertdialog', {
    name: 'Merge “Restaurant” into “Eating out”?',
  })
  await waitFor(() => {
    expect(confirm).toHaveTextContent('1 transactionmoves to Eating out')
  })
  expect(asked?.get('tag')).toBe('7')
  expect(asked?.get('into')).toBe('8')
})

test('when every transaction already carries the kept tag, the merge confirmation has no transactions row', async () => {
  server.use(
    signedInAs(),
    tagsListed([restaurant, eatingOut]),
    tagDetailShown(tagDetail({ transaction_count: 3 })),
    mergePreviewShown(),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Merge into…' }))
  const picker = screen.getByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  await user.selectOptions(
    within(picker).getByLabelText('Tag to keep'),
    'Eating out',
  )
  await user.click(within(picker).getByRole('button', { name: 'Continue' }))

  const confirm = screen.getByRole('alertdialog', {
    name: 'Merge “Restaurant” into “Eating out”?',
  })
  await waitFor(() => {
    expect(confirm).not.toHaveTextContent('Checking')
  })
  expect(confirm).not.toHaveTextContent('transaction')
})

test('Tag to keep starts on Choose a tag…, and Continue asks for one', async () => {
  server.use(
    signedInAs(),
    tagsListed([restaurant, eatingOut, alcohol]),
    tagDetailShown(tagDetail({ transaction_count: 3 })),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Merge into…' }))
  const picker = screen.getByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  const keep = within(picker).getByLabelText('Tag to keep')
  expect(keep).toHaveDisplayValue('Choose a tag…')
  await user.click(within(picker).getByRole('button', { name: 'Continue' }))

  expect(keep).toHaveAccessibleDescription('Choose the tag to keep.')
  expect(keep).toHaveFocus()
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})

test('renaming a tag with no transactions to a taken name offers the merge without counting', async () => {
  const empty = tag(7, 'Restaurant', { transaction_count: 0 })
  server.use(
    signedInAs(),
    tagsListed([empty, eatingOut]),
    tagDetailShown(tagDetail({ transaction_count: 0 })),
    http.patch('/api/tags/:id', () =>
      HttpResponse.json<Problem>(
        {
          type: 'tag-name-taken',
          title: 'You already have a tag with this name',
          status: 422,
          existing_id: eatingOut.id,
          errors: { name: ['taken'] },
        },
        { status: 422 },
      ),
    ),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Rename' }))
  const rename = screen.getByRole('dialog', { name: 'Rename tag' })
  await user.clear(within(rename).getByLabelText('Name'))
  await user.type(within(rename).getByLabelText('Name'), 'Eating out')
  await user.click(within(rename).getByRole('button', { name: 'Save name' }))

  await within(rename).findByRole('button', { name: 'Merge into Eating out…' })
  expect(rename).toHaveTextContent('You can merge Restaurant into it instead.')
  expect(rename).not.toHaveTextContent('0 transactions')
})

test('until the transactions both tags carry are counted, the merge confirmation says it is checking; a failed count offers a retry', async () => {
  let fail = true
  server.use(
    signedInAs(),
    tagsListed([restaurant, eatingOut]),
    tagDetailShown(tagDetail({ transaction_count: 3 })),
    http.get('/api/tags/:tagId/merge_preview', async () => {
      await delay(50)
      if (fail)
        return HttpResponse.json<Problem>(
          { type: 'about:blank', title: 'Bad request', status: 400 },
          { status: 400 },
        )
      return HttpResponse.json(mergePreview({ transaction_count: 2 }))
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Merge into…' }))
  const picker = screen.getByRole('dialog', {
    name: 'Merge “Restaurant” into…',
  })
  await user.selectOptions(
    within(picker).getByLabelText('Tag to keep'),
    'Eating out',
  )
  await user.click(within(picker).getByRole('button', { name: 'Continue' }))

  const confirm = screen.getByRole('alertdialog')
  expect(confirm).toHaveTextContent('Checking transactions…')
  expect(confirm).not.toHaveTextContent('move to')
  const alert = await within(confirm).findByRole('alert')
  expect(alert).toHaveTextContent('Couldn’t count what moves to Eating out.')
  fail = false
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))

  await waitFor(() => {
    expect(confirm).toHaveTextContent('2 transactionsmove to Eating out')
  })
})

test('a subscription already carrying both tags isn’t counted as moving, and a line at 0 is hidden', async () => {
  server.use(
    signedInAs(),
    mergePreviewShown({ transaction_count: 14, subscription_count: 1 }),
    subscriptionsListed([
      subscription(1, 'Spotify', { tags: [restaurant, eatingOut] }),
      subscription(2, 'Tidal', { tags: [restaurant], status: 'cancelled' }),
      subscription(3, 'Netflix', { tags: [eatingOut] }),
    ]),
    tagsListed([restaurant, eatingOut]),
    tagDetailsById({
      7: tagDetail({ transaction_count: 14, subscription_count: 2 }),
      8: tagDetail(),
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const confirm = await confirmMergeIntoEatingOut(user)

  expect(await within(confirm).findByText('1 subscription')).toBeInTheDocument()
  expect(confirm).toHaveTextContent(
    '14 transactionsmove to Eating out1 subscriptionmoves to Eating out',
  )
})

test('when every subscription already carries both tags, the merge confirmation has no subscription line', async () => {
  server.use(
    signedInAs(),
    mergePreviewShown({ transaction_count: 3 }),
    subscriptionsListed([
      subscription(1, 'Spotify', { tags: [restaurant, eatingOut] }),
    ]),
    tagsListed([restaurant, eatingOut]),
    tagDetailsById({
      7: tagDetail({ transaction_count: 5, subscription_count: 1 }),
      8: tagDetail(),
    }),
  )
  const { user } = renderApp('/tags?tag=7')

  const confirm = await confirmMergeIntoEatingOut(user)

  expect(await within(confirm).findByText('3 transactions')).toBeInTheDocument()
  expect(confirm).not.toHaveTextContent('subscription')
})

test('deleting a tag hides a line at 0: a tag on no transactions lists only what it holds', async () => {
  server.use(
    signedInAs(),
    tagsListed([restaurant]),
    tagDetailShown(tagDetail({ transaction_count: 0, subscription_count: 1 })),
  )
  const { user } = renderApp('/tags?tag=7')

  const menu = await openTagMenu(user, 'Restaurant')
  await user.click(within(menu).getByRole('menuitem', { name: 'Delete tag' }))
  const dialog = screen.getByRole('alertdialog', {
    name: 'Delete the tag “Restaurant”?',
  })

  expect(dialog).toHaveTextContent('1 subscriptionloses the tag')
  expect(dialog).not.toHaveTextContent('transactions lose')
  expect(dialog).not.toHaveTextContent('0 ')
})
