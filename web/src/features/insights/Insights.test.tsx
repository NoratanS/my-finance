import { screen, waitFor, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import {
  insightAnswered,
  insightFailing,
  insightPending,
} from '@/test/insightHandlers'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { signedInAs } from '@/test/sessionHandlers'
import { tag, tagsFailing, tagsListed } from '@/test/tagHandlers'
import { tagQueries } from '@/features/tags/tagQueries'

const food = tag(7, 'Food', { colour: 'mint' })
const party = tag(3, 'Party')
const sixTags = [
  food,
  party,
  tag(1, 'Alcohol'),
  tag(2, 'Lidl'),
  tag(4, 'Biedronka'),
  tag(5, 'Żabka'),
]

const plan = () => screen.getByRole('region', { name: 'Plan' })
const result = () => screen.getByRole('region', { name: 'Result' })
const resultHeading = async (name: string) =>
  within(await screen.findByRole('region', { name: 'Result' })).findByRole(
    'heading',
    { name },
  )

test('the page asks the address’s plan and shows its one total', async () => {
  const insight = insightAnswered(() => ({
    total: 295_000,
    transaction_count: 41,
  }))
  server.use(signedInAs(), tagsListed([food, party]), insight.handler)

  renderApp('/insights?tag_ids=7')

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Insights' }),
  ).toBeInTheDocument()
  expect(screen.getByText('One question at a time')).toBeInTheDocument()
  await resultHeading('Food')
  const metric = within(plan()).getByRole('group', { name: 'Metric' })
  expect(within(metric).getByRole('button', { name: 'Spend' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(
    within(plan()).getByRole('button', { name: 'Remove tag Food' }),
  ).toBeInTheDocument()
  expect(
    within(plan()).getByRole('button', { name: 'Add a tag to the filter' }),
  ).toBeInTheDocument()
  expect(
    within(plan()).getByRole('button', { name: 'Untagged only' }),
  ).toHaveAttribute('aria-pressed', 'false')
  expect(
    within(plan()).getByText(
      'With several tags, a transaction must carry all of them. No tags means every transaction.',
    ),
  ).toBeInTheDocument()
  expect(within(plan()).getByRole('combobox', { name: 'Range' })).toHaveValue(
    'last_3_months',
  )
  expect(
    within(plan()).getByRole('combobox', { name: 'Interval' }),
  ).toHaveDisplayValue('As one total')
  expect(
    within(plan()).getByText('Spend tagged Food · last 3 months'),
  ).toBeInTheDocument()
  expect(result()).toHaveTextContent(
    /^FoodAugust to October 2026 · 41 transactions2 950,00 PLNEverything tagged Food in this range$/,
  )
  expect(insight.asked).toEqual([
    {
      metric: 'spend',
      tag_ids: [7],
      untagged: false,
      range: 'last_3_months',
      interval: 'total',
    },
  ])
})

test('an edited plan waits for Run, which puts it in the address; Back brings the last result back', async () => {
  const insight = insightAnswered((asked) => ({
    total: asked.metric === 'income' ? 820_000 : 4_000,
    transaction_count: 3,
  }))
  server.use(signedInAs(), tagsListed([food]), insight.handler)
  const { user, router } = renderApp('/insights')
  await resultHeading('Spend')

  await user.click(within(plan()).getByRole('button', { name: 'Income' }))
  await user.selectOptions(
    within(plan()).getByRole('combobox', { name: 'Range' }),
    'Last 12 months',
  )

  expect(
    within(plan()).getByText('Income · last 12 months'),
  ).toBeInTheDocument()
  expect(result()).toHaveTextContent('40,00 PLN')
  expect(insight.asked).toHaveLength(1)

  await user.click(within(plan()).getByRole('button', { name: 'Run' }))

  await resultHeading('Income')
  expect(result()).toHaveTextContent('8 200,00 PLN')
  expect(router.state.location.search).toBe(
    '?metric=income&range=last_12_months',
  )

  await router.navigate(-1)

  await resultHeading('Spend')
  expect(result()).toHaveTextContent('40,00 PLN')
  expect(within(plan()).getByRole('button', { name: 'Spend' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(within(plan()).getByText('Spend · last 3 months')).toBeInTheDocument()
})

test('a tag the address names that no longer exists is dropped, not asked for', async () => {
  const insight = insightAnswered()
  server.use(signedInAs(), tagsListed([food]), insight.handler)

  renderApp('/insights?tag_ids=99&tag_ids=7')

  await resultHeading('Food')
  expect(insight.asked.map((asked) => asked.tag_ids)).toEqual([[7]])
})

test('Untagged only turns the picker off and drops the tags; a sixth tag can’t be added', async () => {
  server.use(signedInAs(), tagsListed(sixTags), insightAnswered().handler)
  const { user } = renderApp('/insights?tag_ids=7')
  await resultHeading('Food')
  const untagged = within(plan()).getByRole('button', { name: 'Untagged only' })

  await user.click(untagged)

  expect(untagged).toHaveAttribute('aria-pressed', 'true')
  expect(
    within(plan()).queryByRole('button', { name: 'Remove tag Food' }),
  ).not.toBeInTheDocument()
  expect(
    within(plan()).getByRole('button', { name: 'Add a tag to the filter' }),
  ).toBeDisabled()
  expect(
    within(plan()).getByText('Spend with no tags · last 3 months'),
  ).toBeInTheDocument()

  await user.click(untagged)
  const add = within(plan()).getByRole('button', {
    name: 'Add a tag to the filter',
  })
  await user.click(add)
  for (const name of ['Alcohol', 'Biedronka', 'Food', 'Lidl', 'Party'])
    await user.click(screen.getByRole('option', { name }))

  expect(untagged).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByRole('option', { name: 'Żabka' })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await user.click(screen.getByRole('option', { name: 'Żabka' }))
  expect(
    within(plan()).getByText(
      'Spend tagged Alcohol + Biedronka + Food + Lidl + Party · last 3 months',
    ),
  ).toBeInTheDocument()
})

test('an address with Untagged only opens with the picker off, and turning it off lets a tag be picked', async () => {
  server.use(signedInAs(), tagsListed([food]), insightAnswered().handler)
  const { user } = renderApp('/insights?untagged=true')
  await resultHeading('Untagged')
  const untagged = within(plan()).getByRole('button', { name: 'Untagged only' })
  expect(untagged).toHaveAttribute('aria-pressed', 'true')
  expect(
    within(plan()).getByRole('button', { name: 'Add a tag to the filter' }),
  ).toBeDisabled()

  await user.click(untagged)
  await user.click(
    within(plan()).getByRole('button', { name: 'Add a tag to the filter' }),
  )
  await user.click(screen.getByRole('option', { name: 'Food' }))

  expect(untagged).toHaveAttribute('aria-pressed', 'false')
  expect(
    within(plan()).getByRole('button', { name: 'Remove tag Food' }),
  ).toBeInTheDocument()
})

test('the Result card shows a skeleton on first load', async () => {
  server.use(signedInAs(), tagsListed([]), insightPending())

  renderApp('/insights')

  expect(await screen.findByText('Running this insight')).toBeInTheDocument()
  expect(result()).toHaveAttribute('aria-busy', 'true')
})

test('the last result stays, dimmed and busy, while the next run loads', async () => {
  server.use(
    signedInAs(),
    tagsListed([]),
    insightAnswered(() => ({ total: 100, transaction_count: 1 })).handler,
  )
  const { user } = renderApp('/insights')
  await resultHeading('Spend')
  server.use(insightPending())

  await user.click(within(plan()).getByRole('button', { name: 'Net' }))
  await user.click(within(plan()).getByRole('button', { name: 'Run' }))

  expect(result()).toHaveAttribute('aria-busy', 'true')
  expect(result()).toHaveTextContent('Spend')
  expect(result()).toHaveTextContent('1,00 PLN')
})

test('a failed run offers Try again', async () => {
  server.use(signedInAs(), tagsListed([]), insightFailing())
  const { user } = renderApp('/insights')

  const alert = await within(
    await screen.findByRole('region', { name: 'Result' }),
  ).findByRole('alert')
  expect(alert).toHaveTextContent('Couldn’t run this insight.')
  server.use(
    insightAnswered(() => ({ total: 500, transaction_count: 1 })).handler,
  )

  await user.click(within(alert).getByRole('button', { name: 'Try again' }))

  await resultHeading('Spend')
  expect(result()).toHaveTextContent('5,00 PLN')
})

test('nothing matching reads so at zero, and net carries its sign', async () => {
  server.use(
    signedInAs(),
    tagsListed([]),
    insightAnswered((asked) =>
      asked.metric === 'net' ? { total: -150_000, transaction_count: 3 } : {},
    ).handler,
  )
  const { router } = renderApp('/insights')

  await resultHeading('Spend')
  expect(result()).toHaveTextContent('0,00 PLN')
  expect(result()).toHaveTextContent('No transactions match this plan.')
  expect(
    within(plan()).getByRole('link', {
      name: 'Create tags on the Tags page first',
    }),
  ).toHaveAttribute('href', '/tags')

  await router.navigate('/insights?metric=net')

  await resultHeading('Net')
  expect(result()).toHaveTextContent('−1 500,00 PLN')
  expect(result()).not.toHaveTextContent('No transactions match this plan.')
})

test('a failed background refresh of the tags keeps the result up', async () => {
  server.use(
    signedInAs(),
    tagsListed([food]),
    insightAnswered(() => ({ total: 295_000, transaction_count: 41 })).handler,
  )
  const { queryClient } = renderApp('/insights?tag_ids=7')
  await resultHeading('Food')
  server.use(tagsFailing())

  await queryClient.refetchQueries({ queryKey: tagQueries.all() })
  await waitFor(() => {
    expect(queryClient.getQueryState(tagQueries.list().queryKey)?.status).toBe(
      'error',
    )
  })

  expect(result()).toHaveTextContent('2 950,00 PLN')
  expect(within(result()).queryByRole('alert')).not.toBeInTheDocument()
})

test('a tag deleted while it sits in the draft is left out of the run and the address', async () => {
  server.use(signedInAs(), tagsListed([food, party]), insightAnswered().handler)
  const { user, queryClient, router } = renderApp(
    '/insights?metric=income&tag_ids=7',
  )
  await resultHeading('Food')
  await user.click(
    within(plan()).getByRole('button', { name: 'Add a tag to the filter' }),
  )
  await user.click(screen.getByRole('option', { name: 'Party' }))
  await user.keyboard('{Escape}')
  await user.click(within(plan()).getByRole('button', { name: 'Spend' }))
  server.use(tagsListed([food]))
  await queryClient.refetchQueries({ queryKey: tagQueries.all() })

  await user.click(within(plan()).getByRole('button', { name: 'Run' }))

  expect(router.state.location.search).toBe('?tag_ids=7')
})
