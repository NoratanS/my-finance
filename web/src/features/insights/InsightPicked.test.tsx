import { screen, waitFor, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import {
  askedPlan,
  insightAnswered,
  insightOf,
  monthPeriods,
  seriesOf,
} from '@/test/insightHandlers'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { type Problem, signedInAs } from '@/test/sessionHandlers'
import { http, HttpResponse } from 'msw'
import {
  tag,
  tagGroup,
  tagList,
  tagsFailing,
  tagsListed,
} from '@/test/tagHandlers'

const food = tag(7, 'Food', { expense: 295_000 })
const lidl = tag(21, 'Lidl', { colour: 'sky', expense: 149_000 })
const biedronka = tag(22, 'Biedronka', { colour: 'butter', expense: 98_000 })
const zabka = tag(23, 'Żabka')
const orlen = tag(24, 'Orlen')
const tags = [food, lidl, biedronka, zabka, orlen]
const chip = ({ id, name, colour }: typeof food) => ({ id, name, colour })

const plan = () => screen.getByRole('region', { name: 'Plan' })
const result = () => screen.getByRole('region', { name: 'Result' })
const starters = () =>
  screen.getByRole('region', { name: 'Start from a question' })
const resultHeading = async (name: string) =>
  within(await screen.findByRole('region', { name: 'Result' })).findByRole(
    'heading',
    { name },
  )
// Each row's text, its dot's colour (none for the rest) and its bar's colour.
const rows = () =>
  within(within(result()).getByRole('list'))
    .getAllByRole('listitem')
    .map((row) => [
      row.textContent,
      row.querySelector<HTMLElement>('span > [aria-hidden="true"]')?.style
        .backgroundColor ?? null,
      row.querySelector<HTMLElement>('[aria-hidden="true"] > span')?.style
        .backgroundColor,
    ])

test('picked tags each get a row with their own colour, then None of these in grey, and the note explains it', async () => {
  const insight = insightAnswered(() => ({
    total: 295_000,
    transaction_count: 41,
    series: [
      seriesOf(chip(lidl), 142_000),
      seriesOf(chip(biedronka), 98_000),
      seriesOf(null, 55_000),
    ],
  }))
  server.use(signedInAs(), tagsListed(tags), insight.handler)

  renderApp('/insights?tag_ids=7&split=tags&split_tag_ids=21&split_tag_ids=22')

  await resultHeading('Food: Lidl vs Biedronka')
  expect(insight.asked).toContainEqual(
    expect.objectContaining({
      tag_ids: [7],
      split: 'tags',
      split_tag_ids: [21, 22],
    }),
  )
  expect(
    within(plan()).getByText(
      'Spend tagged Food · split by tags I pick · last 3 months',
    ),
  ).toBeInTheDocument()
  expect(within(plan()).getByText('2 of 8')).toBeInTheDocument()
  expect(rows()).toEqual([
    ['Lidl1 420,00 PLN · 48%', 'rgb(168, 205, 236)', 'rgb(168, 205, 236)'],
    ['Biedronka980,00 PLN · 33%', 'rgb(236, 220, 160)', 'rgb(236, 220, 160)'],
    ['None of these550,00 PLN · 19%', null, 'rgb(107, 107, 117)'],
  ])
  expect(result()).toHaveTextContent(
    '“None of these” is Food spend that carries neither picked tag. Picked tags use their own colours so the two series can be told apart.',
  )
})

test('an overlap adds its sentence, and three picked tags read "none of the picked tags"', async () => {
  server.use(
    signedInAs(),
    tagsListed(tags),
    insightAnswered(() => ({
      total: 10_000,
      transaction_count: 3,
      overlap_count: 1,
      series: [
        seriesOf(chip(lidl), 6_000),
        seriesOf(chip(biedronka), 5_000),
        seriesOf(chip(zabka), 0),
        seriesOf(null, 1_000),
      ],
    })).handler,
  )

  renderApp(
    '/insights?split=tags&split_tag_ids=21&split_tag_ids=22&split_tag_ids=23',
  )

  await resultHeading('Spend: Lidl vs Biedronka vs Żabka')
  expect(result()).toHaveTextContent(
    '“None of these” is spend that carries none of the picked tags. Picked tags use their own colours so the three series can be told apart. 1 transaction here carries two or more of the picked tags, so it counts in each of those rows and the rows add up to more than the total.',
  )
})

test('picked tags with no colour get two different colours, the legend matching the columns', async () => {
  server.use(
    signedInAs(),
    tagsListed(tags),
    insightAnswered(() => ({
      total: 3_000,
      transaction_count: 2,
      periods: monthPeriods('2026-08', 2),
      series: [
        seriesOf(chip(zabka), 2_000, [500, 1_500]),
        seriesOf(chip(orlen), 1_000, [1_000, 0]),
      ],
    })).handler,
  )

  renderApp(
    '/insights?split=tags&split_tag_ids=23&split_tag_ids=24&interval=month',
  )

  await resultHeading('Spend: Żabka vs Orlen, monthly')
  const chart = within(result()).getByRole('img')
  const legend = within(chart)
    .getAllByRole('listitem', { hidden: true })
    .map((entry) => entry.querySelector('span')?.style.backgroundColor)
  expect(legend).toEqual(['rgb(195, 179, 238)', 'rgb(164, 217, 198)'])
  const columns = [
    ...chart.querySelectorAll<HTMLElement>('[style*="background-color"]'),
  ]
    .filter((each) => each.closest('ul') === null)
    .map((each) => each.style.backgroundColor)
  expect(new Set(columns)).toEqual(new Set(legend))
})

test('Tags I pick counts the picks, refuses a ninth, and Run puts them in the address in the order picked', async () => {
  const many = Array.from({ length: 9 }, (_, index) =>
    tag(40 + index, `Tag ${String(index + 1)}`),
  )
  const insight = insightAnswered()
  server.use(signedInAs(), tagsListed(many), insight.handler)
  const { user, router } = renderApp('/insights')
  await resultHeading('Spend')

  await user.click(within(plan()).getByRole('button', { name: 'Tags I pick' }))
  expect(within(plan()).getByText('0 of 8')).toBeInTheDocument()
  await user.click(
    within(plan()).getByRole('button', { name: 'Add a tag to split by' }),
  )
  const picker = within(plan()).getByRole('dialog', { name: 'Split by tag' })
  for (const name of ['Tag 2', 'Tag 1', ...many.slice(2, 8).map((t) => t.name)])
    await user.click(within(picker).getByRole('option', { name }))

  expect(within(plan()).getByText('8 of 8')).toBeInTheDocument()
  // The chips keep the picked order, as the title and table do.
  expect(
    within(plan())
      .getAllByRole('button', { name: /^Remove split tag/ })
      .slice(0, 2)
      .map((chip) => chip.getAttribute('aria-label')),
  ).toEqual(['Remove split tag Tag 2', 'Remove split tag Tag 1'])
  expect(within(picker).getByRole('option', { name: 'Tag 9' })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  expect(picker).toHaveTextContent(
    'That’s the limit of 8 tags. Remove one to add another.',
  )
  await user.keyboard('{Escape}')
  expect(
    within(plan()).queryByRole('dialog', { name: 'Split by tag' }),
  ).not.toBeInTheDocument()
  expect(
    within(plan()).getByRole('button', { name: 'Add a tag to split by' }),
  ).toHaveFocus()

  await user.click(within(plan()).getByRole('button', { name: 'Run' }))

  await resultHeading(
    'Spend: Tag 2 vs Tag 1 vs Tag 3 vs Tag 4 vs Tag 5 vs Tag 6 vs Tag 7 vs Tag 8',
  )
  expect(router.state.location.search).toBe(
    '?split=tags&split_tag_ids=41&split_tag_ids=40&split_tag_ids=42&split_tag_ids=43&split_tag_ids=44&split_tag_ids=45&split_tag_ids=46&split_tag_ids=47',
  )
})

test('Which of two tags costs more? fills the plan with the two most-spent tags, and the result waits for Run', async () => {
  const insight = insightAnswered()
  server.use(signedInAs(), tagsListed(tags), insight.handler)
  const { user } = renderApp('/insights')
  await resultHeading('Spend')

  await user.click(
    within(starters()).getByRole('button', {
      name: /Which of two tags costs more\?/,
    }),
  )

  expect(
    within(plan()).getByRole('button', { name: 'Tags I pick' }),
  ).toHaveAttribute('aria-pressed', 'true')
  expect(
    within(plan()).getByRole('button', { name: 'Remove split tag Food' }),
  ).toBeInTheDocument()
  expect(
    within(plan()).getByRole('button', { name: 'Remove split tag Lidl' }),
  ).toBeInTheDocument()
  expect(
    within(plan()).getByRole('combobox', { name: 'Interval' }),
  ).toHaveDisplayValue('Per month')
  expect(
    within(plan()).getByRole('combobox', { name: 'Range' }),
  ).toHaveDisplayValue('Last 3 months')
  expect(
    within(plan()).queryByRole('button', { name: /^Remove tag/ }),
  ).not.toBeInTheDocument()
  expect(insight.asked).not.toContainEqual(
    expect.objectContaining({ split_tag_ids: [7, 21], interval: 'month' }),
  )
  expect(within(result()).getByRole('heading')).toHaveTextContent('Spend')

  await user.click(within(plan()).getByRole('button', { name: 'Run' }))

  await resultHeading('Spend: Food vs Lidl, monthly')
  // The Plan stays mounted through Run, so Run keeps focus.
  expect(within(plan()).getByRole('button', { name: 'Run' })).toHaveFocus()
})

test('Income vs spending fills Net, no tags, per month, last 12 months', async () => {
  server.use(signedInAs(), tagsListed(tags), insightAnswered().handler)
  const { user } = renderApp('/insights?tag_ids=7')
  await resultHeading('Food')

  await user.click(
    within(starters()).getByRole('button', { name: /Income vs spending/ }),
  )

  expect(within(plan()).getByRole('button', { name: 'Net' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(
    within(plan()).queryByRole('button', { name: 'Remove tag Food' }),
  ).not.toBeInTheDocument()
  expect(
    within(plan()).getByText('Net · per month · last 12 months'),
  ).toBeInTheDocument()
})

const startersEnabled = () =>
  within(starters())
    .getAllByRole('button')
    .map((button) => [
      button.firstChild?.textContent,
      !(button as HTMLButtonElement).disabled,
    ])

test('a starter needing a group is off with no groups', async () => {
  server.use(signedInAs(), tagsListed(tags), insightAnswered().handler)

  renderApp('/insights')

  await resultHeading('Spend')
  await waitFor(() => {
    expect(startersEnabled()).toEqual([
      ['How much do I spend on one tag?', true],
      ["Where does a tag's money go?", false],
      ['Which of two tags costs more?', true],
      ['What do two tags cost together?', false],
      ['Income vs spending', true],
    ])
  })
})

test('with no tags every starter but Income vs spending is off, its example kept', async () => {
  server.use(
    signedInAs(),
    tagsListed([], {}, [tagGroup(1, 'Shops')]),
    insightAnswered().handler,
  )

  renderApp('/insights')

  await resultHeading('Spend')
  expect(startersEnabled()).toEqual([
    ['How much do I spend on one tag?', false],
    ["Where does a tag's money go?", false],
    ['Which of two tags costs more?', false],
    ['What do two tags cost together?', false],
    ['Income vs spending', true],
  ])
  expect(
    within(starters()).getByText(
      'One tag split by a group, like Food by Shops.',
    ),
  ).toBeInTheDocument()
})

test('the page asks for its tags once, over the last 3 months, and the Plan still lists them A–Z', async () => {
  const asked: string[] = []
  server.use(
    signedInAs(),
    http.get('/api/tags', ({ request }) => {
      asked.push(new URL(request.url).search)
      return HttpResponse.json(tagList(tags))
    }),
    insightAnswered().handler,
  )
  const { user } = renderApp('/insights')
  await resultHeading('Spend')

  await user.click(
    within(plan()).getByRole('button', { name: 'Add a tag to the filter' }),
  )

  expect(
    within(screen.getByRole('dialog', { name: 'Filter by tag' }))
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['Biedronka', 'Food', 'Lidl', 'Orlen', 'Żabka'])
  expect(asked).toEqual(['?period=3'])
})

test('starters take only tags with spend in the last 3 months, and say so when too few have it', async () => {
  server.use(
    signedInAs(),
    tagsListed([zabka, lidl, orlen]),
    insightAnswered().handler,
  )
  const { user } = renderApp('/insights')
  await resultHeading('Spend')
  await waitFor(() => {
    expect(startersEnabled()).toEqual([
      ['How much do I spend on one tag?', true],
      ["Where does a tag's money go?", false],
      ['Which of two tags costs more?', false],
      ['What do two tags cost together?', false],
      ['Income vs spending', true],
    ])
  })
  expect(
    within(starters()).getByRole('button', {
      name: /Which of two tags costs more\?/,
    }),
  ).toHaveTextContent('Needs two tags with spending in the last 3 months.')

  await user.click(
    within(starters()).getByRole('button', {
      name: /How much do I spend on one tag\?/,
    }),
  )

  expect(
    within(plan()).getByRole('button', { name: 'Remove tag Lidl' }),
  ).toBeInTheDocument()
})

test('starters offer the page’s retry when the tags fail to load', async () => {
  server.use(signedInAs(), tagsFailing(), insightAnswered().handler)
  const { user } = renderApp('/insights')

  const card = await screen.findByRole('region', {
    name: 'Start from a question',
  })
  const retry = await within(card).findByRole('button', {
    name: 'Try again',
  })
  expect(starters()).toHaveTextContent('Couldn’t load your tags.')
  server.use(tagsListed(tags))
  await user.click(retry)

  expect(
    await within(starters()).findByRole('button', {
      name: /Which of two tags costs more\?/,
    }),
  ).toBeEnabled()
})

test('starters wait for the main answer, then distinguish checking from a partial failure', async () => {
  const asked: string[] = []
  let answer: () => void = () => undefined
  let finishChecks: () => void = () => undefined
  const main = new Promise<void>((resolve) => {
    answer = resolve
  })
  const checks = new Promise<void>((resolve) => {
    finishChecks = resolve
  })
  server.use(
    signedInAs(),
    tagsListed(tags, {}, [tagGroup(5, 'Shops')]),
    http.get('/api/insight', async ({ request }) => {
      const plan = askedPlan(request.url)
      asked.push(plan.split)
      if (plan.split === 'none') await main
      else {
        await checks
        if (plan.tag_ids[0] === food.id)
          return HttpResponse.json<Problem>(
            {
              type: 'about:blank',
              title: 'Pick a plan the page offers',
              status: 400,
            },
            { status: 400 },
          )
      }
      return HttpResponse.json(insightOf(plan))
    }),
  )

  renderApp('/insights')

  await waitFor(() => {
    expect(asked).toEqual(['none'])
  })
  const together = within(starters()).getByRole('button', {
    name: /cost together\?/,
  })
  const grouped = within(starters()).getByRole('button', { name: /money go\?/ })
  expect(together).toHaveTextContent('Checking')
  expect(grouped).toHaveTextContent('Checking')
  answer()
  await resultHeading('Spend')
  await waitFor(() => {
    expect(asked).toEqual(['none', 'tags', 'tags', 'tags'])
  })
  expect(together).toHaveTextContent('Checking')
  expect(grouped).toHaveTextContent('Checking')
  finishChecks()
  await waitFor(() => {
    expect(together).toHaveTextContent('Couldn’t check')
    expect(grouped).toHaveTextContent('Couldn’t check')
  })
  expect(together).toBeDisabled()
  expect(grouped).toBeDisabled()
  expect(
    within(starters()).getByRole('button', { name: /Which of two tags/ }),
  ).toBeEnabled()
})

test('an empty sample only rules out matches among the tags checked', async () => {
  const five = tags.map((tag) => ({ ...tag, expense: tag.expense || 100 }))
  const insight = insightAnswered()
  server.use(
    signedInAs(),
    tagsListed(five, {}, [tagGroup(5, 'Shops')]),
    insight.handler,
  )

  renderApp('/insights')

  await resultHeading('Spend')
  await waitFor(() => {
    expect(
      within(starters()).getByRole('button', { name: /cost together\?/ }),
    ).toHaveTextContent('No match among the tags checked.')
    expect(
      within(starters()).getByRole('button', { name: /money go\?/ }),
    ).toHaveTextContent('No match among the tags checked.')
  })
  expect(insight.asked).toHaveLength(4)
})

test('the two starters about shared transactions pick from the top tag’s spend split by the other spending tags', async () => {
  const shops = tagGroup(5, 'Shops')
  const places = tagGroup(6, 'Places')
  const grouped = [
    { ...food, group_id: 6 },
    { ...lidl, group_id: 5 },
    { ...biedronka, group_id: 5 },
  ]
  const insight = insightAnswered((asked) =>
    asked.split === 'tags' && asked.tag_ids[0] === 7
      ? {
          total: 295_000,
          transaction_count: 12,
          series: [
            seriesOf(chip(lidl), 0),
            seriesOf(chip(biedronka), 40_000),
            seriesOf(null, 255_000),
          ],
        }
      : {},
  )
  server.use(
    signedInAs(),
    tagsListed(grouped, {}, [places, shops]),
    insight.handler,
  )
  const { user } = renderApp('/insights')
  await resultHeading('Spend')
  await waitFor(() => {
    expect(startersEnabled()).toEqual([
      ['How much do I spend on one tag?', true],
      ["Where does a tag's money go?", true],
      ['Which of two tags costs more?', true],
      ['What do two tags cost together?', true],
      ['Income vs spending', true],
    ])
  })
  expect(insight.asked).toContainEqual(
    expect.objectContaining({
      tag_ids: [7],
      split: 'tags',
      split_tag_ids: [21, 22],
      range: 'last_3_months',
      interval: 'total',
    }),
  )

  await user.click(
    within(starters()).getByRole('button', { name: /money go\?/ }),
  )
  expect(
    within(plan()).getByRole('button', { name: 'Remove tag Food' }),
  ).toBeInTheDocument()
  expect(
    within(plan()).getByRole('combobox', { name: 'Tag group' }),
  ).toHaveDisplayValue('Shops')

  await user.click(
    within(starters()).getByRole('button', { name: /cost together\?/ }),
  )
  expect(
    within(plan()).getByRole('button', { name: 'Remove tag Biedronka' }),
  ).toBeInTheDocument()
  expect(
    within(plan()).getByRole('button', { name: 'Remove tag Food' }),
  ).toBeInTheDocument()
})

test('with no spending tag sharing the top tag’s transactions, those two starters are off and say why', async () => {
  server.use(
    signedInAs(),
    tagsListed([{ ...food, group_id: 5 }, lidl], {}, [
      tagGroup(5, 'Shops'),
      tagGroup(6, 'Places'),
    ]),
    insightAnswered().handler,
  )
  renderApp('/insights')
  await resultHeading('Spend')

  await waitFor(() => {
    expect(
      within(starters()).getByRole('button', { name: /money go\?/ }),
    ).toHaveTextContent(
      'Needs a tag whose transactions also carry another group’s tag.',
    )
  })
  expect(
    within(starters()).getByRole('button', { name: /money go\?/ }),
  ).toBeDisabled()
  expect(
    within(starters()).getByRole('button', { name: /cost together\?/ }),
  ).toBeDisabled()
  expect(
    within(starters()).getByRole('button', { name: /cost together\?/ }),
  ).toHaveTextContent('Needs two tags on the same transactions.')
})

test('when the top tag shares no transactions, the shared-transaction starters take the next tag that does', async () => {
  const rent = tag(9, 'Rent', { expense: 500_000 })
  const insight = insightAnswered((asked) =>
    asked.split === 'tags' && asked.tag_ids[0] === 7
      ? {
          total: 295_000,
          transaction_count: 3,
          series: [seriesOf(chip(rent), 0), seriesOf(chip(lidl), 40_000)],
        }
      : {},
  )
  server.use(
    signedInAs(),
    tagsListed([rent, food, { ...lidl, group_id: 5 }], {}, [
      tagGroup(5, 'Shops'),
    ]),
    insight.handler,
  )
  const { user } = renderApp('/insights')
  await resultHeading('Spend')
  await waitFor(() => {
    expect(
      within(starters()).getByRole('button', { name: /cost together\?/ }),
    ).toBeEnabled()
  })

  await user.click(
    within(starters()).getByRole('button', { name: /money go\?/ }),
  )
  expect(
    within(plan()).getByRole('button', { name: 'Remove tag Food' }),
  ).toBeInTheDocument()
  expect(
    within(plan()).getByRole('combobox', { name: 'Tag group' }),
  ).toHaveDisplayValue('Shops')
})
