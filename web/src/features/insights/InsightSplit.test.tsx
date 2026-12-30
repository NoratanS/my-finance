import { screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import {
  dayPeriods,
  insightAnswered,
  monthPeriods,
  seriesOf,
} from '@/test/insightHandlers'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { signedInAs } from '@/test/sessionHandlers'
import { tag, tagGroup, tagsListed } from '@/test/tagHandlers'

const shops = tagGroup(1, 'Shops')
const people = tagGroup(2, 'People')
const food = tag(7, 'Food')
const lidl = tag(21, 'Lidl', { group_id: 1, colour: 'sky' })
const biedronka = tag(22, 'Biedronka', { group_id: 1, colour: 'butter' })
const zabka = tag(23, 'Żabka', { group_id: 1 })
const orlen = tag(24, 'Orlen', { group_id: 1 })
const mum = tag(31, 'Mum', { group_id: 2 })
const tags = [food, lidl, biedronka, zabka, orlen, mum]
const chip = ({ id, name, colour }: typeof food) => ({ id, name, colour })

// The board's Food by Shops: Orlen has nothing in range, so the API leaves it out.
const foodByShops = [
  seriesOf(chip(lidl), 142_000),
  seriesOf(chip(biedronka), 98_000),
  seriesOf(chip(zabka), 31_000),
  seriesOf(null, 24_000),
]

const plan = () => screen.getByRole('region', { name: 'Plan' })
const result = () => screen.getByRole('region', { name: 'Result' })
const resultHeading = async (name: string) =>
  within(await screen.findByRole('region', { name: 'Result' })).findByRole(
    'heading',
    { name },
  )
const rows = () =>
  within(within(result()).getByRole('list'))
    .getAllByRole('listitem')
    .map((row) => row.textContent)
const bars = () =>
  within(result())
    .getAllByRole('listitem')
    .map(
      (row) =>
        row.querySelector<HTMLElement>('[aria-hidden="true"] > span')?.style
          .width,
    )

test('a group split lists a row per tag and the rest, each with its share and a bar against the largest', async () => {
  const insight = insightAnswered(() => ({
    total: 295_000,
    transaction_count: 41,
    series: foodByShops,
  }))
  server.use(
    signedInAs(),
    tagsListed(tags, {}, [people, shops]),
    insight.handler,
  )

  renderApp('/insights?tag_ids=7&split=group&group_id=1')

  await resultHeading('Food by Shops')
  expect(insight.asked[0]).toMatchObject({ split: 'group', group_id: 1 })
  expect(
    within(plan()).getByText(
      'Spend tagged Food · split by Shops · last 3 months',
    ),
  ).toBeInTheDocument()
  expect(result()).toHaveTextContent('2 950,00 PLN')
  expect(rows()).toEqual([
    'Lidl1 420,00 PLN · 48%',
    'Biedronka980,00 PLN · 33%',
    'Żabka310,00 PLN · 11%',
    'No Shops tag240,00 PLN · 8%',
  ])
  // 980, 310 and 240 against Lidl's 1 420, as the board draws them (69%, 21.8%, 16.9%).
  expect(bars()).toEqual(['100%', '69.0141%', '21.831%', '16.9014%'])
  expect(
    within(result()).getByText(
      'The rows add up to the total: no Food transaction here carries two Shops tags.',
    ),
  ).toBeInTheDocument()
})

test('the Split by row picks a group, shows its tags, and links to edit it', async () => {
  const insight = insightAnswered()
  server.use(
    signedInAs(),
    tagsListed(tags, {}, [people, shops]),
    insight.handler,
  )
  const { user, router } = renderApp('/insights?tag_ids=7')
  await resultHeading('Food')
  const split = within(plan()).getByRole('group', { name: 'Split by' })
  expect(
    within(split)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['Nothing', 'Tag group', 'Tags I pick', 'All tags'])
  expect(
    within(plan()).queryByRole('combobox', { name: 'Tag group' }),
  ).not.toBeInTheDocument()

  await user.click(within(split).getByRole('button', { name: 'Tag group' }))

  const group = within(plan()).getByRole('combobox', { name: 'Tag group' })
  expect(group).toHaveDisplayValue('People')
  expect(
    within(group)
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['People', 'Shops'])
  await user.selectOptions(group, 'Shops')
  expect(
    within(plan()).getByRole('list', { name: 'Tags in Shops' }),
  ).toHaveTextContent('BiedronkaLidlOrlenŻabka')
  expect(
    within(plan()).getByRole('link', { name: 'Edit group' }),
  ).toHaveAttribute('href', '/tags')
  expect(
    within(plan()).getByText(
      'Spend tagged Food · split by Shops · last 3 months',
    ),
  ).toBeInTheDocument()

  await user.click(within(plan()).getByRole('button', { name: 'Run' }))

  await resultHeading('Food by Shops')
  expect(router.state.location.search).toBe('?split=group&group_id=1&tag_ids=7')
  expect(insight.asked.at(-1)).toMatchObject({ split: 'group', group_id: 1 })

  await user.click(within(plan()).getByRole('button', { name: 'Nothing' }))
  await user.click(within(plan()).getByRole('button', { name: 'Run' }))

  await resultHeading('Food')
  expect(router.state.location.search).toBe('?tag_ids=7')
})

test('with no groups Tag group is off and says where to make one; Untagged only holds the split at Nothing', async () => {
  server.use(signedInAs(), tagsListed([food]), insightAnswered().handler)
  const { user } = renderApp('/insights')
  await resultHeading('Spend')
  const split = within(plan()).getByRole('group', { name: 'Split by' })
  expect(
    within(split).getByRole('button', { name: 'Tag group' }),
  ).toBeDisabled()
  expect(plan()).toHaveTextContent(
    'No groups yet. Create one on the Tags page.',
  )
  expect(
    within(plan()).getByRole('link', { name: 'Create one on the Tags page.' }),
  ).toHaveAttribute('href', '/tags')

  await user.click(
    within(plan()).getByRole('button', { name: 'Untagged only' }),
  )

  expect(within(split).getByRole('button', { name: 'Nothing' })).toBeDisabled()
  expect(
    within(split).getByRole('button', { name: 'Nothing' }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('Untagged only drops a group split from the draft', async () => {
  const insight = insightAnswered()
  server.use(signedInAs(), tagsListed(tags, {}, [shops]), insight.handler)
  const { user, router } = renderApp('/insights?split=group&group_id=1')
  await resultHeading('Spend by Shops')

  await user.click(
    within(plan()).getByRole('button', { name: 'Untagged only' }),
  )
  await user.click(within(plan()).getByRole('button', { name: 'Run' }))

  await resultHeading('Untagged')
  expect(router.state.location.search).toBe('?untagged=true')
})

test('an address naming a group that no longer exists, or a split with untagged, asks without a split', async () => {
  const insight = insightAnswered()
  server.use(signedInAs(), tagsListed(tags, {}, [shops]), insight.handler)

  renderApp('/insights?split=group&group_id=9')

  await resultHeading('Spend')
  expect(insight.asked[0]).toMatchObject({ split: 'none', group_id: null })
})

test('a transaction carrying two of the group’s tags is counted in each, and the note says the rows add up to more', async () => {
  server.use(
    signedInAs(),
    tagsListed(tags, {}, [shops]),
    insightAnswered(() => ({
      total: 10_000,
      transaction_count: 2,
      overlap_count: 1,
      series: [seriesOf(chip(lidl), 10_000), seriesOf(chip(zabka), 4_000)],
    })).handler,
  )

  renderApp('/insights?tag_ids=7&split=group&group_id=1')

  await resultHeading('Food by Shops')
  expect(
    within(result()).getByText(
      '1 Food transaction here carries two or more Shops tags, so it counts in each of those rows and the rows add up to more than the total.',
    ),
  ).toBeInTheDocument()
})

test('with no filter tag, several overlaps read in the plural', async () => {
  server.use(
    signedInAs(),
    tagsListed(tags, {}, [shops]),
    insightAnswered(() => ({
      total: 10_000,
      transaction_count: 5,
      overlap_count: 3,
      series: [seriesOf(chip(lidl), 10_000), seriesOf(chip(zabka), 4_000)],
    })).handler,
  )

  renderApp('/insights?split=group&group_id=1')

  await resultHeading('Spend by Shops')
  expect(
    within(result()).getByText(
      '3 transactions here carry two or more Shops tags, so they count in each of those rows and the rows add up to more than the total.',
    ),
  ).toBeInTheDocument()
})

test('net rows carry their sign and no share, a loss drawing a bar of its size', async () => {
  server.use(
    signedInAs(),
    tagsListed(tags, {}, [shops]),
    insightAnswered(() => ({
      total: 28_000,
      transaction_count: 4,
      series: [seriesOf(chip(lidl), 40_000), seriesOf(null, -12_000)],
    })).handler,
  )

  renderApp('/insights?metric=net&split=group&group_id=1')

  await resultHeading('Net by Shops')
  expect(rows()).toEqual(['Lidl+400,00 PLN', 'No Shops tag−120,00 PLN'])
  expect(bars()).toEqual(['100%', '30%'])
})

test('per month with a split draws grouped columns with a legend, and the table has a column per row', async () => {
  server.use(
    signedInAs(),
    tagsListed(tags, {}, [shops]),
    insightAnswered(() => ({
      total: 3_000,
      transaction_count: 4,
      periods: monthPeriods('2026-08', 2),
      series: [
        seriesOf(chip(lidl), 2_000, [500, 1_500]),
        seriesOf(chip(zabka), 700, [700, 0]),
        seriesOf(null, 300, [0, 300]),
      ],
    })).handler,
  )
  const { user } = renderApp('/insights?split=group&group_id=1&interval=month')

  await resultHeading('Spend by Shops, monthly')
  const chart = within(result()).getByRole('img', {
    name: 'Monthly spend by Shops: Lidl: August 2026 5, September 2026 15; Żabka: August 2026 7, September 2026 0; No Shops tag: August 2026 0, September 2026 3 PLN',
  })
  // Lidl's own sky, the first colour no row's tag has for Żabka, the rest's grey.
  expect(
    within(chart)
      .getAllByRole('listitem', { hidden: true })
      .map((entry) => [
        entry.textContent,
        entry.querySelector('span')?.style.backgroundColor,
      ]),
  ).toEqual([
    ['Lidl', 'rgb(168, 205, 236)'],
    ['Żabka', 'rgb(195, 179, 238)'],
    ['No Shops tag', 'rgb(107, 107, 117)'],
  ])

  await user.click(within(result()).getByRole('button', { name: 'Table' }))

  const table = within(result()).getByRole('table')
  expect(
    within(table)
      .getAllByRole('row')
      .map((row) => row.textContent),
  ).toEqual([
    'PeriodLidlŻabkaNo Shops tag',
    'Aug 20265,00 PLN7,00 PLN0,00 PLN',
    'Sep 202615,00 PLN0,00 PLN3,00 PLN',
    'Total20,00 PLN7,00 PLN3,00 PLN',
  ])
})

test('the chart cap counts every series: 21 days of 3 rows open on Table', async () => {
  const days = dayPeriods('2026-10-01', 21)
  const daily = (total: number) => [total, ...Array<number>(20).fill(0)]
  server.use(
    signedInAs(),
    tagsListed(tags, {}, [shops]),
    insightAnswered(() => ({
      total: 3_000,
      transaction_count: 3,
      periods: days,
      series: [
        seriesOf(chip(lidl), 2_000, daily(2_000)),
        seriesOf(chip(zabka), 700, daily(700)),
        seriesOf(null, 300, daily(300)),
      ],
    })).handler,
  )

  renderApp('/insights?split=group&group_id=1&interval=day&range=this_month')

  await resultHeading('Spend by Shops, daily')
  expect(within(result()).getByRole('button', { name: 'Chart' })).toBeDisabled()
  expect(within(result()).getByRole('table')).toBeInTheDocument()
})

test('two rows whose tags share a colour are told apart: the later takes the first colour nobody has', async () => {
  const lidlSky = { ...chip(lidl), colour: 'sky' as const }
  const zabkaSky = { ...chip(zabka), colour: 'sky' as const }
  server.use(
    signedInAs(),
    tagsListed(tags, {}, [shops]),
    insightAnswered(() => ({
      total: 3_000,
      transaction_count: 2,
      periods: monthPeriods('2026-08', 2),
      series: [
        seriesOf(lidlSky, 2_000, [500, 1_500]),
        seriesOf(zabkaSky, 1_000, [1_000, 0]),
      ],
    })).handler,
  )

  renderApp('/insights?split=group&group_id=1&interval=month')

  await resultHeading('Spend by Shops, monthly')
  expect(
    within(within(result()).getByRole('img'))
      .getAllByRole('listitem', { hidden: true })
      .map((entry) => entry.querySelector('span')?.style.backgroundColor),
  ).toEqual(['rgb(168, 205, 236)', 'rgb(195, 179, 238)'])
})

test('a grouped chart shows a column’s value on focus, stepping with the arrows, and on hover', async () => {
  server.use(
    signedInAs(),
    tagsListed(tags, {}, [shops]),
    insightAnswered(() => ({
      total: 3_000,
      transaction_count: 4,
      periods: monthPeriods('2026-08', 2),
      series: [
        seriesOf(chip(lidl), 2_000, [500, 1_500]),
        seriesOf(chip(zabka), 700, [700, 0]),
      ],
    })).handler,
  )
  const { user } = renderApp('/insights?split=group&group_id=1&interval=month')
  await resultHeading('Spend by Shops, monthly')
  const chart = within(result()).getByRole('img', { name: /^Monthly spend/ })
  // The value shown over the column in focus or under the pointer.
  const tip = () => within(chart).queryByText(/ · /)?.closest('p') ?? null

  expect(tip()).toBeNull()
  chart.focus()
  await user.keyboard('{ArrowRight}')
  expect(chart).toHaveFocus()
  expect(tip()).toHaveTextContent('Aug 2026 · Żabka: 7')
  await user.keyboard('{ArrowRight}')
  expect(tip()).toHaveTextContent('Sep 2026 · Lidl: 15')
  await user.keyboard('{ArrowLeft}{ArrowLeft}')
  expect(tip()).toHaveTextContent('Aug 2026 · Lidl: 5')

  await user.tab()
  expect(tip()).toBeNull()
  // Each column's own label, hidden in CSS while its slot is narrow.
  await user.hover(within(chart).getByText('0'))
  expect(tip()).toHaveTextContent('Sep 2026 · Żabka: 0')
})

test('a year of daily amounts for 100 series pages by period and keeps full totals', async () => {
  const many = Array.from({ length: 100 }, (_, i) =>
    tag(i + 1, `Tag ${String(i + 1)}`),
  )
  const amounts = Array.from({ length: 365 }, (_, i) => i + 1)
  const insight = insightAnswered(() => ({
    from: '2026-01-01',
    to: '2026-12-31',
    total: 6_679_500,
    transaction_count: 36_500,
    periods: dayPeriods('2026-01-01', 365),
    series: many.map((each) => seriesOf(chip(each), 66_795, amounts)),
  }))
  server.use(signedInAs(), tagsListed(many), insight.handler)
  const { user } = renderApp(
    '/insights?range=last_12_months&interval=day&split=all_tags',
  )
  await resultHeading('Spend by tag, daily')
  const table = within(result()).getByRole('table')
  expect(table.querySelectorAll('tbody td')).toHaveLength(1000)
  expect(table.querySelector('tbody tr')).toHaveTextContent(
    /^1 Jan 20260,01 PLN/,
  )
  expect(table.querySelector('tfoot')).toHaveTextContent('667,95 PLN')
  const previous = within(result()).getByRole('button', {
    name: 'Previous page',
  })
  expect(previous).toBeDisabled()
  await user.click(within(result()).getByRole('button', { name: 'Next page' }))

  expect(table.querySelector('tbody tr')).toHaveTextContent(
    /^11 Jan 20260,11 PLN/,
  )
  expect(table.querySelector('tfoot th')).toHaveTextContent(
    'Total (full range)',
  )
  expect(table.querySelector('tfoot')).toHaveTextContent('667,95 PLN')
  expect(result()).toHaveTextContent('66 795,00 PLN')
  expect(result()).toHaveTextContent('Page 2 of 37')
  await user.tab()
  expect(
    within(result()).getByRole('region', { name: 'Scrollable results' }),
  ).toHaveFocus()
  await user.click(previous)
  expect(table.querySelector('tbody tr')).toHaveTextContent(
    /^1 Jan 20260,01 PLN/,
  )
  expect(insight.asked).toHaveLength(1)
})

test('All tags splits by every tag with nothing to pick, the untagged last, and the address keeps it', async () => {
  const insight = insightAnswered(({ split }) =>
    split === 'all_tags'
      ? {
          total: 10_000,
          transaction_count: 3,
          overlap_count: 1,
          series: [
            seriesOf({ id: 21, name: 'Lidl', colour: 'sky' }, 7_000),
            seriesOf({ id: 7, name: 'Food', colour: null }, 4_000),
            seriesOf(null, 1_000),
          ],
        }
      : {},
  )
  server.use(
    signedInAs(),
    tagsListed([tag(7, 'Food'), tag(21, 'Lidl', { colour: 'sky' })]),
    insight.handler,
  )
  const { user, router } = renderApp('/insights')
  await user.click(await screen.findByRole('button', { name: 'All tags' }))
  const plan = screen.getByRole('region', { name: 'Plan' })
  expect(
    within(plan).getByText('Spend · split by all tags · last 3 months'),
  ).toBeInTheDocument()
  await user.click(within(plan).getByRole('button', { name: 'Run' }))

  const result = screen.getByRole('region', { name: 'Result' })
  expect(
    await within(result).findByRole('heading', { name: 'Spend by tag' }),
  ).toBeInTheDocument()
  expect(router.state.location.search).toBe('?split=all_tags')
  expect(
    within(result)
      .getAllByRole('listitem')
      .map((row) => row.textContent),
  ).toEqual([
    'Lidl70,00 PLN · 70%',
    'Food40,00 PLN · 40%',
    'Untagged10,00 PLN · 10%',
  ])
  expect(result).toHaveTextContent(
    '1 transaction here carries two or more tags, so it counts in each of those rows and the rows add up to more than the total.',
  )
})

test('a full-length legend name wraps and cannot truncate the keyboard amount', async () => {
  const long = tag(9, 'W'.repeat(40))
  server.use(
    signedInAs(),
    tagsListed([long]),
    insightAnswered(() => ({
      transaction_count: 1,
      total: 123400,
      periods: monthPeriods('2026-08', 2),
      series: [seriesOf(chip(long), 123400, [0, 123400])],
    })).handler,
  )
  const { user } = renderApp('/insights?split=all_tags&interval=month')
  const chart = await screen.findByRole('img', { name: /^Monthly spend/ })

  chart.focus()
  await user.keyboard('{ArrowRight}')

  expect(
    within(chart)
      .getByText(long.name, { selector: 'li' })
      .closest('.wrap-anywhere'),
  ).toBeInTheDocument()
  const amount = within(chart).getByText(': 1 234')
  const tip = amount.closest('p')
  expect(tip).toHaveTextContent(`Sep 2026 · ${long.name}: 1 234`)
  expect(tip).not.toHaveClass('truncate')
  expect(amount).toHaveClass('shrink-0')
})
