import { act, screen, waitFor, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import {
  dayPeriods,
  insightAnswered,
  insightFailing,
  insightPending,
  monthPeriods,
} from '@/test/insightHandlers'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { signedInAs } from '@/test/sessionHandlers'
import { insightQueries } from '@/features/insights/insightQueries'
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
      split: 'none',
      group_id: null,
      split_tag_ids: [],
      range: 'last_3_months',
      interval: 'total',
      forecast: false,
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

  const { router } = renderApp('/insights?tag_ids=99&tag_ids=7')

  await resultHeading('Food')
  expect(insight.asked.map((asked) => asked.tag_ids)).toEqual([[7]])
  expect(
    screen.getByText(
      'A tag in this link no longer exists, so it was left out.',
    ),
  ).toBeInTheDocument()
  await waitFor(() => {
    expect(router.state.location.search).toBe('?tag_ids=7')
  })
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

  // The run lands on the next render, so wait for it rather than read the card mid-update.
  await waitFor(() => {
    expect(result()).toHaveAttribute('aria-busy', 'true')
  })
  // Keep the previous answer readable while the request is in flight.
  expect(result()).toHaveClass('opacity-90')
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
    expect(
      queryClient.getQueryState(insightQueries.tags().queryKey)?.status,
    ).toBe('error')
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

  await waitFor(() => {
    expect(router.state.location.search).toBe('?tag_ids=7')
  })
})

const groceries = tag(11, 'Groceries')
const groceryMonths = [98_000, 104_000, 112_000, 101_000, 123_000, 118_430]
const monthlyGroceries = () =>
  insightAnswered(() => ({
    from: '2026-05-01',
    to: '2026-10-31',
    total: 656_430,
    transaction_count: 48,
    periods: monthPeriods('2026-05', 6),
    amounts: groceryMonths,
  }))

test('per month draws a column for each month, labelled, with every value in its text', async () => {
  const insight = monthlyGroceries()
  server.use(signedInAs(), tagsListed([groceries]), insight.handler)

  renderApp('/insights?tag_ids=11&range=last_6_months&interval=month')

  await resultHeading('Groceries, monthly')
  expect(insight.asked[0]?.interval).toBe('month')
  expect(
    within(plan()).getByRole('combobox', { name: 'Interval' }),
  ).toHaveDisplayValue('Per month')
  expect(
    within(plan()).getByText(
      'Spend tagged Groceries · per month · last 6 months',
    ),
  ).toBeInTheDocument()
  const view = within(result()).getByRole('group', { name: 'View' })
  expect(within(view).getByRole('button', { name: 'Chart' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const chart = within(result()).getByRole('img', {
    name: 'Monthly spend tagged Groceries: May 2026 980, June 2026 1 040, July 2026 1 120, August 2026 1 010, September 2026 1 230, October 2026 1 184 PLN',
  })
  for (const label of ['980', '1 040', '1 120', '1 010', '1 230', '1 184'])
    expect(within(chart).getByText(label)).toBeInTheDocument()
  for (const month of ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'])
    expect(within(chart).getByText(month)).toBeInTheDocument()
  expect(within(result()).queryByRole('table')).not.toBeInTheDocument()
})

test('Table shows each period and the total exactly; Chart brings the chart back and keeps focus', async () => {
  server.use(signedInAs(), tagsListed([groceries]), monthlyGroceries().handler)
  const { user } = renderApp(
    '/insights?tag_ids=11&range=last_6_months&interval=month',
  )
  await resultHeading('Groceries, monthly')

  await user.click(within(result()).getByRole('button', { name: 'Table' }))

  const table = within(result()).getByRole('table', {
    name: 'Groceries, monthly',
  })
  const rows = within(table)
    .getAllByRole('row')
    .map((row) => row.textContent)
  expect(rows).toEqual([
    'PeriodAmount',
    'May 2026980,00 PLN',
    'Jun 20261 040,00 PLN',
    'Jul 20261 120,00 PLN',
    'Aug 20261 010,00 PLN',
    'Sep 20261 230,00 PLN',
    'Oct 20261 184,30 PLN',
    'Total6 564,30 PLN',
  ])
  expect(within(result()).queryByRole('img')).not.toBeInTheDocument()
  expect(
    within(result()).getByRole('button', { name: 'Table' }),
  ).toHaveAttribute('aria-pressed', 'true')

  const chartButton = within(result()).getByRole('button', { name: 'Chart' })
  await user.click(chartButton)

  expect(within(result()).getByRole('img')).toBeInTheDocument()
  expect(within(result()).queryByRole('table')).not.toBeInTheDocument()
  expect(chartButton).toHaveFocus()
  expect(chartButton).toHaveAttribute('aria-pressed', 'true')
})

test('net below zero hangs under the zero line, labelled with a minus', async () => {
  server.use(
    signedInAs(),
    tagsListed([]),
    insightAnswered(() => ({
      from: '2026-09-01',
      to: '2026-11-30',
      total: 13_000,
      transaction_count: 7,
      periods: monthPeriods('2026-09', 3),
      amounts: [20_000, -12_000, 5_000],
    })).handler,
  )

  renderApp('/insights?metric=net&interval=month')

  await resultHeading('Net, monthly')
  const chart = within(result()).getByRole('img', {
    name: 'Monthly net: September 2026 200, October 2026 −120, November 2026 50 PLN',
  })
  expect(within(chart).getByText('−120')).toBeInTheDocument()
})

test('too many points to chart open on Table, with Chart disabled', async () => {
  server.use(
    signedInAs(),
    tagsListed([]),
    insightAnswered(() => ({
      total: 9_200,
      transaction_count: 92,
      periods: dayPeriods('2026-08-01', 92),
      amounts: Array.from({ length: 92 }, () => 100),
    })).handler,
  )

  renderApp('/insights?interval=day')

  await resultHeading('Spend, daily')
  expect(within(result()).getByRole('button', { name: 'Chart' })).toBeDisabled()
  expect(
    within(result()).getByRole('button', { name: 'Table' }),
  ).toHaveAttribute('aria-pressed', 'true')
  expect(
    within(result()).getByText(
      'Too many points to chart. The table shows them all.',
    ),
  ).toBeInTheDocument()
  expect(within(result()).queryByRole('img')).not.toBeInTheDocument()
  // 92 days and the header and Total rows.
  expect(within(result()).getAllByRole('row')).toHaveLength(94)
})

test('as one total keeps only the figure, with no switch and no chart', async () => {
  server.use(
    signedInAs(),
    tagsListed([]),
    insightAnswered(() => ({ total: 100, transaction_count: 1 })).handler,
  )

  renderApp('/insights')

  await resultHeading('Spend')
  expect(
    within(result()).queryByRole('group', { name: 'View' }),
  ).not.toBeInTheDocument()
  expect(within(result()).queryByRole('img')).not.toBeInTheDocument()
  expect(within(result()).queryByRole('table')).not.toBeInTheDocument()
})

test('All time hides Per day and Per week, and moves a per-week draft to Per month', async () => {
  const insight = insightAnswered()
  server.use(signedInAs(), tagsListed([]), insight.handler)
  const { user, router } = renderApp('/insights')
  await resultHeading('Spend')
  const interval = within(plan()).getByRole('combobox', { name: 'Interval' })
  expect(
    within(interval)
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual([
    'As one total',
    'Per day',
    'Per week',
    'Per month',
    'Per quarter',
    'Per year',
  ])

  await user.selectOptions(interval, 'Per week')
  await user.selectOptions(
    within(plan()).getByRole('combobox', { name: 'Range' }),
    'All time',
  )

  expect(interval).toHaveDisplayValue('Per month')
  expect(
    within(interval)
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['As one total', 'Per month', 'Per quarter', 'Per year'])
  await user.click(within(plan()).getByRole('button', { name: 'Run' }))
  await waitFor(() => {
    expect(router.state.location.search).toBe('?range=all_time&interval=month')
  })
})

test('an address asking all time per week asks per month', async () => {
  const insight = insightAnswered()
  server.use(signedInAs(), tagsListed([]), insight.handler)

  renderApp('/insights?range=all_time&interval=week')

  await resultHeading('Spend, monthly')
  expect(insight.asked.map((asked) => asked.interval)).toEqual(['month'])
})

test('a Run that changes the address keeps the Plan and focus on Run, and says what it found', async () => {
  const insight = insightAnswered((asked) => ({
    total: asked.metric === 'income' ? 820_000 : 4_000,
    transaction_count: 3,
  }))
  server.use(signedInAs(), tagsListed([food]), insight.handler)
  const { user, router } = renderApp('/insights')
  await resultHeading('Spend')
  const run = within(plan()).getByRole('button', { name: 'Run' })

  await user.click(within(plan()).getByRole('button', { name: 'Income' }))
  await user.click(run)

  await resultHeading('Income')
  expect(router.state.location.search).toBe('?metric=income')
  expect(within(plan()).getByRole('button', { name: 'Run' })).toBe(run)
  expect(run).toHaveFocus()
  expect(await screen.findByText('Income: 8 200,00 PLN')).toHaveAttribute(
    'role',
    'status',
  )
})

test('a starter moves focus to the Plan’s first control', async () => {
  const insight = insightAnswered(() => ({
    total: 4_000,
    transaction_count: 3,
  }))
  server.use(
    signedInAs(),
    tagsListed([{ ...food, expense: 5_000 }]),
    insight.handler,
  )
  const { user } = renderApp('/insights')
  await resultHeading('Spend')

  await user.click(screen.getByRole('button', { name: /Income vs spending/ }))

  expect(within(plan()).getByRole('button', { name: 'Spend' })).toHaveFocus()
  const run = within(plan()).getByRole('button', { name: 'Run' })
  run.focus()
  await user.keyboard('{Enter}')
  await resultHeading('Net, monthly')
  expect(run).toHaveFocus()
})

test('a figure of 12 digits or more steps down a size on a phone', async () => {
  const insight = insightAnswered(() => ({
    total: 99_999_999_999,
    transaction_count: 1,
  }))
  server.use(signedInAs(), tagsListed([food]), insight.handler)
  renderApp('/insights')
  await resultHeading('Spend')

  expect(
    within(result()).getByText('999 999 999,99').parentElement,
  ).toHaveClass('max-md:text-3xl')
})

test('a signed ten-billion net takes a further step down on a phone', async () => {
  server.use(
    signedInAs(),
    tagsListed([]),
    insightAnswered(() => ({
      total: -1_000_000_000_000,
      transaction_count: 11,
    })).handler,
  )
  renderApp('/insights?metric=net')
  await resultHeading('Net')

  expect(
    within(result()).getByText('−10 000 000 000,00').parentElement,
  ).toHaveClass('max-md:text-2xl')
})

test('Back after running a starter leaves the starter behind: the Plan is the address’s again', async () => {
  server.use(signedInAs(), tagsListed([food]), insightAnswered().handler)
  const { user, router } = renderApp('/insights')
  const metric = (name: string) =>
    within(screen.getByRole('region', { name: 'Plan' })).getByRole('button', {
      name,
    })
  await user.click(
    await screen.findByRole('button', { name: /Income vs spending/ }),
  )
  expect(metric('Net')).toHaveAttribute('aria-pressed', 'true')
  await user.click(
    within(screen.getByRole('region', { name: 'Plan' })).getByRole('button', {
      name: 'Run',
    }),
  )
  await waitFor(() => {
    expect(router.state.location.search).toContain('metric=net')
  })

  await act(() => router.navigate(-1))

  await waitFor(() => {
    expect(metric('Spend')).toHaveAttribute('aria-pressed', 'true')
  })
})

test('the line about a deleted tag goes once another address opens', async () => {
  server.use(signedInAs(), tagsListed([food]), insightAnswered().handler)
  const { router } = renderApp('/insights?tag_ids=999')
  const line = 'A tag in this link no longer exists, so it was left out.'
  expect(await screen.findByText(line)).toBeInTheDocument()
  await waitFor(() => {
    expect(router.state.location.search).toBe('')
  })
  expect(screen.getByText(line)).toBeInTheDocument()

  await act(() => router.navigate('/insights?tag_ids=7'))

  await waitFor(() => {
    expect(screen.queryByText(line)).not.toBeInTheDocument()
  })
})
