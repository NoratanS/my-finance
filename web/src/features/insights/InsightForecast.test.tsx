import { screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import {
  forecastPeriods,
  insightAnswered,
  monthPeriods,
  seriesOf,
} from '@/test/insightHandlers'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { signedInAs } from '@/test/sessionHandlers'
import { tag, tagGroup, tagsListed } from '@/test/tagHandlers'

const lidl = tag(21, 'Lidl', { colour: 'sky' })
const biedronka = tag(22, 'Biedronka', { colour: 'butter' })
const chip = ({ id, name, colour }: typeof lidl) => ({ id, name, colour })

const plan = () => screen.getByRole('region', { name: 'Plan' })
const result = () => screen.getByRole('region', { name: 'Result' })
const resultHeading = async (name: string) =>
  within(await screen.findByRole('region', { name: 'Result' })).findByRole(
    'heading',
    { name },
  )
const forecastSelect = () =>
  within(plan()).getByRole('combobox', { name: 'Forecast' })

// July to December 2026, December partial, then 1 141 PLN for each of the next three months from 3 full months.
const sixMonths = [98_000, 104_000, 112_000, 101_000, 123_000, 5_000]
const withForecast = (months = 3, forecast = 114_100) =>
  insightAnswered(() => ({
    from: '2026-07-01',
    to: '2026-12-31',
    total: 543_000,
    transaction_count: 30,
    periods: [
      ...monthPeriods('2026-07', 6),
      ...(months > 0 ? forecastPeriods('2026-12') : []),
    ],
    amounts: [
      ...sixMonths,
      ...(months > 0 ? [forecast, forecast, forecast] : []),
    ],
    forecast_months: months,
  }))

test('+3 months draws three dashed forecast columns after the months, labelled, said in the chart’s text, with its note', async () => {
  const insight = withForecast()
  server.use(signedInAs(), tagsListed([]), insight.handler)

  renderApp('/insights?range=last_6_months&interval=month&forecast=true')

  await resultHeading('Spend, monthly')
  expect(insight.asked[0]?.forecast).toBe(true)
  expect(forecastSelect()).toHaveDisplayValue('+3 months')
  expect(forecastSelect()).toBeEnabled()
  const chart = within(result()).getByRole('img', {
    name: 'Monthly spend: July 2026 980, August 2026 1 040, September 2026 1 120, October 2026 1 010, November 2026 1 230, December 2026 50 PLN; forecast January to March 2027: 1 141 PLN each',
  })
  const dashed = (label: HTMLElement) =>
    label.parentElement?.classList.contains('border-dashed')
  expect(within(chart).getAllByText('1 141').map(dashed)).toEqual([
    true,
    true,
    true,
  ])
  expect(dashed(within(chart).getByText('1 230'))).toBe(false)
  expect(within(chart).getByText('Forecast')).toBeInTheDocument()
  // Told apart by the outline and the label, not by colour alone.
  for (const month of ['Jan', 'Feb', 'Mar'])
    expect(within(chart).getByText(month)).toBeInTheDocument()
  expect(
    within(result()).getByText(
      'Forecast: the average of the last 3 full months.',
    ),
  ).toBeInTheDocument()
})

test('the table marks the forecast months and keeps them out of the total', async () => {
  server.use(signedInAs(), tagsListed([]), withForecast().handler)
  const { user } = renderApp(
    '/insights?range=last_6_months&interval=month&forecast=true',
  )
  await resultHeading('Spend, monthly')

  await user.click(within(result()).getByRole('button', { name: 'Table' }))

  const rows = within(within(result()).getByRole('table'))
    .getAllByRole('row')
    .map((row) => row.textContent)
  expect(rows.slice(-6)).toEqual([
    'Nov 20261 230,00 PLN',
    'Dec 202650,00 PLN',
    'Jan 2027 (forecast)1 141,00 PLN',
    'Feb 2027 (forecast)1 141,00 PLN',
    'Mar 2027 (forecast)1 141,00 PLN',
    'Total (actual)5 430,00 PLN',
  ])
  // A heavier line sets the forecast rows apart, at the first of them only.
  const divided = within(within(result()).getByRole('table'))
    .getAllByRole('row')
    .filter((row) => row.classList.contains('border-t-2'))
    .map((row) => row.textContent)
  expect(divided).toEqual(['Jan 2027 (forecast)1 141,00 PLN'])
  expect(result()).toHaveTextContent('5 430,00 PLN')
  expect(
    within(result()).getByText(
      'Forecast: the average of the last 3 full months.',
    ),
  ).toBeInTheDocument()
})

test('a younger ledger says how many months the forecast averages, or that it needs one', async () => {
  server.use(signedInAs(), tagsListed([]), withForecast(2).handler)
  renderApp('/insights?range=last_6_months&interval=month&forecast=true')
  expect(
    await within(
      await screen.findByRole('region', { name: 'Result' }),
    ).findByText('Forecast averages the last 2 full months.'),
  ).toBeInTheDocument()
})

test('with one full month the note says the last full month', async () => {
  server.use(signedInAs(), tagsListed([]), withForecast(1).handler)
  renderApp('/insights?range=last_6_months&interval=month&forecast=true')
  expect(
    await within(
      await screen.findByRole('region', { name: 'Result' }),
    ).findByText('Forecast averages the last full month.'),
  ).toBeInTheDocument()
})

test('with no full month yet there are no forecast columns, and the note says why', async () => {
  server.use(signedInAs(), tagsListed([]), withForecast(0).handler)
  renderApp('/insights?range=last_6_months&interval=month&forecast=true')
  await resultHeading('Spend, monthly')

  const chart = within(result()).getByRole('img')
  expect(within(chart).queryByText('Forecast')).not.toBeInTheDocument()
  expect(chart).toHaveAccessibleName(/December 2026 50 PLN$/)
  expect(
    within(result()).getByText('Forecast needs one full month of history.'),
  ).toBeInTheDocument()
})

test('a split says each series’ forecast', async () => {
  const insight = insightAnswered(() => ({
    total: 10_000,
    transaction_count: 3,
    periods: [...monthPeriods('2026-12', 1), ...forecastPeriods('2026-12')],
    series: [
      seriesOf(chip(lidl), 6_000, [6_000, 50_000, 50_000, 50_000]),
      seriesOf(chip(biedronka), 4_000, [4_000, 20_000, 20_000, 20_000]),
      seriesOf(null, 0, [0, 1_000, 1_000, 1_000]),
    ],
    forecast_months: 3,
  }))
  server.use(signedInAs(), tagsListed([lidl, biedronka]), insight.handler)

  renderApp(
    '/insights?split=tags&split_tag_ids=21&split_tag_ids=22&range=this_month&interval=month&forecast=true',
  )

  await screen.findByRole('region', { name: 'Result' })
  expect(
    await within(result()).findByRole('img', {
      name: /; forecast January to March 2027: Lidl 500, Biedronka 200, None of these 10 PLN each$/,
    }),
  ).toBeInTheDocument()
})

test('Forecast needs Per month: off it, the select is disabled and says so; leaving Per month resets it', async () => {
  const insight = insightAnswered()
  server.use(signedInAs(), tagsListed([]), insight.handler)
  const { user, router } = renderApp('/insights')
  await resultHeading('Spend')

  expect(forecastSelect()).toBeDisabled()
  expect(forecastSelect()).toHaveDisplayValue('No forecast')
  // It sits in the Over row's controls with Range and Interval, not on a line of its own.
  expect(
    within(within(plan()).getByRole('group', { name: 'Over' }))
      .getAllByRole('combobox')
      .map((select) => select.getAttribute('aria-label')),
  ).toEqual(['Range', 'Interval', 'Forecast'])
  expect(forecastSelect()).toHaveAccessibleDescription(
    'Forecast needs “Per month”.',
  )

  await user.selectOptions(
    within(plan()).getByRole('combobox', { name: 'Interval' }),
    'Per month',
  )
  expect(forecastSelect()).toBeEnabled()
  expect(
    within(plan()).queryByText('Forecast needs “Per month”.'),
  ).not.toBeInTheDocument()
  await user.selectOptions(forecastSelect(), '+3 months')
  await user.selectOptions(
    within(plan()).getByRole('combobox', { name: 'Interval' }),
    'Per quarter',
  )

  expect(forecastSelect()).toBeDisabled()
  expect(forecastSelect()).toHaveDisplayValue('No forecast')
  await user.click(within(plan()).getByRole('button', { name: 'Run' }))
  expect(router.state.location.search).toBe('?interval=quarter')
  expect(insight.asked.at(-1)?.forecast).toBe(false)
})

test('+3 months runs into the address, and an address forecasting off Per month asks none', async () => {
  const insight = insightAnswered()
  server.use(signedInAs(), tagsListed([]), insight.handler)
  const { user, router } = renderApp('/insights?forecast=true')
  await resultHeading('Spend')
  expect(insight.asked[0]?.forecast).toBe(false)

  await user.selectOptions(
    within(plan()).getByRole('combobox', { name: 'Interval' }),
    'Per month',
  )
  await user.selectOptions(forecastSelect(), '+3 months')
  await user.click(within(plan()).getByRole('button', { name: 'Run' }))

  expect(router.state.location.search).toBe('?interval=month&forecast=true')
  await resultHeading('Spend, monthly')
  expect(insight.asked.at(-1)?.forecast).toBe(true)
})

test('a split with nothing in range keeps the rows that have a forecast, and draws them', async () => {
  const insight = insightAnswered(() => ({
    total: 0,
    transaction_count: 0,
    periods: [...monthPeriods('2026-12', 1), ...forecastPeriods('2026-12')],
    series: [
      seriesOf(chip(lidl), 0, [0, 20_000, 20_000, 20_000]),
      seriesOf(null, 0, [0, 1_000, 1_000, 1_000]),
    ],
    forecast_months: 3,
  }))
  server.use(signedInAs(), tagsListed([lidl, biedronka]), insight.handler)

  renderApp(
    '/insights?split=tags&split_tag_ids=21&range=this_month&interval=month&forecast=true',
  )

  expect(
    await within(
      await screen.findByRole('region', { name: 'Result' }),
    ).findByRole('img', {
      name: /; forecast January to March 2027: Lidl 200, None of these 10 PLN each$/,
    }),
  ).toBeInTheDocument()
})

test.each([
  [
    'unsplit',
    '/insights?range=this_month&interval=month&forecast=true',
    [{ kind: 'all' as const, tag: null, total: 0, amounts: [0, 0, 0, 0] }],
  ],
  [
    'by a group',
    '/insights?split=group&group_id=1&range=this_month&interval=month&forecast=true',
    [],
  ],
])(
  'nothing in range and no forecast (%s) is the empty state, with no bare Forecast chart',
  async (_, address, series) => {
    server.use(
      signedInAs(),
      tagsListed([lidl], {}, [tagGroup(1, 'Shops')]),
      insightAnswered(() => ({
        periods: [...monthPeriods('2026-12', 1), ...forecastPeriods('2026-12')],
        series,
        forecast_months: 3,
      })).handler,
    )

    renderApp(address)

    expect(
      await within(
        await screen.findByRole('region', { name: 'Result' }),
      ).findByText('No transactions match this plan.'),
    ).toBeInTheDocument()
    expect(within(result()).queryByRole('img')).not.toBeInTheDocument()
    expect(within(result()).queryByText('Forecast')).not.toBeInTheDocument()
  },
)

test('the forecast months don’t count towards the chart cap', async () => {
  const months = monthPeriods('2026-01', 12)
  server.use(
    signedInAs(),
    tagsListed([lidl]),
    insightAnswered(() => ({
      total: 6_000,
      transaction_count: 12,
      periods: [...months, ...forecastPeriods('2026-12')],
      series: [1, 2, 3, 4, 5].map((at) =>
        seriesOf(at === 5 ? null : { ...chip(lidl), id: at }, 1_200, [
          ...months.map(() => 100),
          100,
          100,
          100,
        ]),
      ),
      forecast_months: 3,
    })).handler,
  )

  renderApp(
    '/insights?split=tags&split_tag_ids=21&range=last_12_months&interval=month&forecast=true',
  )

  await screen.findByRole('region', { name: 'Result' })
  expect(
    await within(result()).findByRole('button', { name: 'Chart' }),
  ).toBeEnabled()
  expect(within(result()).getByRole('img')).toBeInTheDocument()
})
