import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { budgetsListed } from '@/test/budgetHandlers'
import {
  dayPeriods,
  insightAnswered,
  insightOf,
  monthPeriods,
  seriesOf,
} from '@/test/insightHandlers'
import { renderApp } from '@/test/renderApp'
import {
  savedInsight,
  savedInsightsFailing,
  savedInsightsListed,
  savedInsightsServer,
} from '@/test/savedInsightHandlers'
import { server } from '@/test/server'
import { signedInAs, type Problem } from '@/test/sessionHandlers'
import { tag, tagGroup, tagsListed } from '@/test/tagHandlers'
import { row } from '@/test/transactionHandlers'

type InsightPlan = components['schemas']['InsightPlan']
type Dashboard = components['schemas']['Dashboard']

const food = tag(7, 'Food')
const groceries = tag(8, 'Groceries')
const lidl = tag(11, 'Lidl', { group_id: 2 })
const biedronka = tag(12, 'Biedronka', { group_id: 2 })
const zabka = tag(13, 'Żabka', { group_id: 2 })
const shops = tagGroup(2, 'Shops')
const allTags = () =>
  tagsListed([food, groceries, lidl, biedronka, zabka], {}, [shops])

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
const groceriesMonthly = planOf({
  tag_ids: [8],
  interval: 'month',
  range: 'last_6_months',
})
const foodByShopsSaved = savedInsight(1, 'Food by Shops', {
  query: foodByShops,
  pinned: true,
})
const groceriesSaved = savedInsight(2, 'Groceries, monthly', {
  query: groceriesMonthly,
  pinned: true,
})

const october: Dashboard = {
  totals: { expense: 428_640, income: 820_000, net: 391_360 },
  transaction_count: 37,
  untagged: { count: 0, amount: 0 },
  recent: [],
}
const dashboardListed = () =>
  http.get('/api/dashboard', () => HttpResponse.json<Dashboard>(october))

// The Main board's two answers: Food by Shops as one total, and Groceries over six months.
const groceriesAmounts = [98_000, 104_000, 112_000, 101_000, 123_000, 118_400]
const boardAnswers = (plan: InsightPlan) =>
  plan.split === 'group'
    ? {
        transaction_count: 41,
        total: 295_000,
        series: [
          seriesOf({ id: 11, name: 'Lidl', colour: null }, 142_000),
          seriesOf({ id: 12, name: 'Biedronka', colour: null }, 98_000),
          seriesOf({ id: 13, name: 'Żabka', colour: null }, 31_000),
          seriesOf(null, 24_000),
        ],
      }
    : {
        from: '2026-05-01',
        transaction_count: 24,
        total: 656_400,
        periods: monthPeriods('2026-05', 6),
        amounts: groceriesAmounts,
      }

const pinned = () => screen.findByRole('region', { name: 'Pinned insights' })
const tile = (name: string) => screen.findByRole('article', { name })

test('pinned insights show as tiles in pin order, each with its own chart', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardListed(),
    allTags(),
    savedInsightsListed([
      foodByShopsSaved,
      groceriesSaved,
      savedInsight(3, 'Not pinned'),
    ]),
    insightAnswered(boardAnswers).handler,
  )

  renderApp('/')

  const section = await pinned()
  expect(
    within(section).getByRole('link', { name: 'All insights' }),
  ).toHaveAttribute('href', '/insights')
  expect(
    (await within(section).findAllByRole('article')).map(
      (article) => within(article).getByRole('heading').textContent,
    ),
  ).toEqual(['Food by Shops', 'Groceries, monthly'])

  const split = await tile('Food by Shops')
  expect(split).toHaveTextContent(
    'Spend tagged Food · split by Shops · last 3 months',
  )
  await waitFor(() => {
    expect(split).toHaveTextContent('2 950,00 PLN')
  })
  const rows = within(split).getAllByRole('listitem')
  expect(rows.map((each) => each.textContent)).toEqual([
    'Lidl1 420,00 PLN',
    'Biedronka980,00 PLN',
    'Żabka310,00 PLN',
    'No Shops tag240,00 PLN',
  ])
  expect(
    within(split).getByRole('link', { name: 'Open Food by Shops' }),
  ).toHaveAttribute('href', '/insights?saved=1')

  const monthly = await tile('Groceries, monthly')
  expect(
    await within(monthly).findByRole('img', {
      name: /^Monthly spend tagged Groceries: May 2026 980, June 2026 1 040/,
    }),
  ).toBeInTheDocument()
  // Over time, the tile shows its total too, and a column's value on focus.
  expect(monthly).toHaveTextContent('6 564,00 PLN')
  const chart = within(monthly).getByRole('img', { name: /^Monthly spend/ })
  chart.focus()
  expect(await within(chart).findByText('May 2026: 980')).toBeInTheDocument()
  expect(
    within(monthly).getByRole('link', { name: 'Open Groceries, monthly' }),
  ).toHaveAttribute('href', '/insights?saved=2')
})

test('a split monthly tile shows its own total beside the chart, even when rows overlap', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardListed(),
    allTags(),
    savedInsightsListed([
      savedInsight(4, 'Shop trends', {
        pinned: true,
        query: { ...foodByShops, interval: 'month' },
      }),
    ]),
    insightAnswered(() => ({
      transaction_count: 2,
      total: 3_000,
      overlap_count: 1,
      periods: monthPeriods('2026-08', 2),
      series: [
        seriesOf(lidl, 3_000, [1_000, 2_000]),
        seriesOf(zabka, 1_000, [1_000, 0]),
      ],
    })).handler,
  )
  renderApp('/')

  const trends = await tile('Shop trends')
  expect(
    await within(trends).findByRole('img', { name: /^Monthly spend/ }),
  ).toBeVisible()
  expect(trends).toHaveTextContent('30,00 PLN')
  expect(
    within(trends).getByRole('link', { name: 'Open Shop trends' }),
  ).toHaveAttribute('href', '/insights?saved=4')
})

test('an unsplit total shows its figure alone', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardListed(),
    allTags(),
    savedInsightsListed([
      savedInsight(4, 'Income', {
        query: planOf({ metric: 'net' }),
        pinned: true,
      }),
    ]),
    insightAnswered(() => ({ transaction_count: 3, total: 120_050 })).handler,
  )

  renderApp('/')

  const income = await tile('Income')
  await waitFor(() => {
    expect(income).toHaveTextContent('+1 200,50 PLN')
  })
  expect(within(income).queryByRole('img')).not.toBeInTheDocument()
  expect(within(income).queryByRole('list')).not.toBeInTheDocument()
})

test('a plan over the chart cap shows its total and sends to Insights for the table', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardListed(),
    allTags(),
    savedInsightsListed([
      savedInsight(5, 'Daily', {
        query: planOf({ interval: 'day' }),
        pinned: true,
      }),
    ]),
    insightAnswered(() => ({
      transaction_count: 70,
      total: 7_000,
      periods: dayPeriods('2026-08-01', 92),
      amounts: Array.from({ length: 92 }, () => 0),
    })).handler,
  )

  renderApp('/')

  const daily = await tile('Daily')
  expect(
    await within(daily).findByText(
      'Too many points to chart. Open shows them all.',
    ),
  ).toBeInTheDocument()
  expect(daily).toHaveTextContent('70,00 PLN')
  expect(within(daily).queryByRole('img')).not.toBeInTheDocument()
  expect(within(daily).queryByRole('table')).not.toBeInTheDocument()
})

test('nothing pinned shows the card that leads to Insights', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardListed(),
    allTags(),
    savedInsightsListed([savedInsight(3, 'Not pinned')]),
  )

  renderApp('/')

  const section = await pinned()
  expect(
    await within(section).findByRole('heading', {
      name: 'Pin an insight to see it here',
    }),
  ).toBeInTheDocument()
  expect(section).toHaveTextContent(
    'Ask a question in Insights, save it, then pin it. Up to four show here with their full chart or table.',
  )
  expect(
    within(section).getByRole('link', { name: 'Open Insights' }),
  ).toHaveAttribute('href', '/insights')
})

test('first run shows no pinned insights at all', async () => {
  server.use(signedInAs({ currency_locked: false }), allTags())

  renderApp('/')

  expect(
    await screen.findByRole('heading', { name: 'Dashboard' }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('region', { name: 'Pinned insights' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByText('Pin an insight to see it here'),
  ).not.toBeInTheDocument()
})

test('a pinned insight whose tag or group was deleted says so and runs nothing', async () => {
  const asked = insightAnswered(boardAnswers)
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardListed(),
    allTags(),
    savedInsightsListed([
      savedInsight(6, 'Alcohol + Party, monthly', {
        query: planOf({ tag_ids: [], interval: 'month' }),
        pinned: true,
        broken: { tags: ['Party'] },
      }),
      savedInsight(1, 'Food by Shops', {
        query: planOf({ tag_ids: [7] }),
        pinned: true,
        broken: { group: { name: 'Shops', tag_ids: [11, 12, 13] } },
      }),
    ]),
    asked.handler,
  )

  renderApp('/')

  const party = await tile('Alcohol + Party, monthly')
  expect(party).toHaveTextContent('Needs fixing: a tag was deleted')
  expect(
    within(party).getByRole('link', { name: 'Open Alcohol + Party, monthly' }),
  ).toHaveAttribute('href', '/insights?saved=6')
  expect(await tile('Food by Shops')).toHaveTextContent(
    'Needs fixing: a group was deleted',
  )
  expect(asked.asked).toEqual([])
})

test('one pinned insight failing offers its own retry while the rest of the dashboard shows', async () => {
  let failing = true
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardListed(),
    allTags(),
    savedInsightsListed([foodByShopsSaved, groceriesSaved]),
    http.get('/api/insight', ({ request }) => {
      const url = new URL(request.url)
      if (failing && url.searchParams.get('interval') === 'month')
        return HttpResponse.json<Problem>(
          { type: 'about:blank', title: 'Not found', status: 404 },
          { status: 404 },
        )
      const plan =
        url.searchParams.get('interval') === 'month'
          ? groceriesMonthly
          : foodByShops
      return HttpResponse.json(insightOf(plan, boardAnswers(plan)))
    }),
  )
  const { user } = renderApp('/')

  const monthly = await tile('Groceries, monthly')
  expect(
    await within(monthly).findByText('Couldn’t load this insight.'),
  ).toBeInTheDocument()
  expect(await tile('Food by Shops')).toHaveTextContent('2 950,00 PLN')
  expect(screen.getByRole('region', { name: 'This month' })).toBeInTheDocument()

  failing = false
  await user.click(within(monthly).getByRole('button', { name: 'Try again' }))

  expect(
    await within(monthly).findByRole('img', { name: /^Monthly spend/ }),
  ).toBeInTheDocument()
})

test('pinned insights that can’t load offer to try again', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardListed(),
    allTags(),
    savedInsightsFailing(),
  )

  renderApp('/')

  const section = await pinned()
  expect(
    await within(section).findByText('Couldn’t load your pinned insights.'),
  ).toBeInTheDocument()
  expect(
    within(section).getByRole('button', { name: 'Try again' }),
  ).toBeInTheDocument()
})

test('adding an expense from the dashboard updates the tiles', async () => {
  let latest = 118_400
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardListed(),
    allTags(),
    savedInsightsListed([groceriesSaved]),
    insightAnswered(() => ({
      from: '2026-05-01',
      transaction_count: 24,
      total: 538_000 + latest,
      periods: monthPeriods('2026-05', 6),
      amounts: [...groceriesAmounts.slice(0, 5), latest],
    })).handler,
    http.post('/api/transactions', () => {
      latest = 130_400
      return HttpResponse.json(
        row(9, 'Groceries', { amount: 12_000, date: '2026-10-10' }),
        { status: 201 },
      )
    }),
  )
  const { user } = renderApp('/')
  const monthly = await tile('Groceries, monthly')
  expect(
    await within(monthly).findByRole('img', {
      name: /October 2026 1 184 PLN$/,
    }),
  ).toBeInTheDocument()

  await user.click(
    screen
      .getAllByRole('button', { name: 'Add transaction' })
      .at(-1) as HTMLElement,
  )
  const dialog = screen.getByRole('dialog', { name: 'Add transaction' })
  await user.type(within(dialog).getByLabelText('Amount'), '120')
  await user.click(
    within(dialog).getByRole('button', { name: 'Save transaction' }),
  )

  expect(
    await within(monthly).findByRole('img', {
      name: /October 2026 1 304 PLN$/,
    }),
  ).toBeInTheDocument()
})

test('unpinning on Insights takes the tile off the dashboard', async () => {
  const saved = savedInsightsServer([foodByShopsSaved, groceriesSaved])
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    dashboardListed(),
    allTags(),
    insightAnswered(boardAnswers).handler,
    ...saved.handlers,
  )
  const { user, router } = renderApp('/')
  expect(await tile('Food by Shops')).toBeInTheDocument()

  await user.click(
    within(await tile('Food by Shops')).getByRole('link', {
      name: 'Open Food by Shops',
    }),
  )
  await user.click(
    await screen.findByRole('button', { name: 'Pinned Food by Shops' }),
  )
  await waitFor(() => {
    expect(
      screen.getByRole('button', { name: 'Pin Food by Shops' }),
    ).toBeInTheDocument()
  })
  await router.navigate('/')

  const section = await pinned()
  await waitFor(() => {
    expect(
      within(section)
        .getAllByRole('article')
        .map((article) => within(article).getByRole('heading').textContent),
    ).toEqual(['Groceries, monthly'])
  })
})
