import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { RequestBody } from '@/api/client'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { type Problem, signedInAs } from '@/test/sessionHandlers'
import { tag, tagsListed } from '@/test/tagHandlers'
import {
  type Subscription,
  subscription,
  subscriptionsEditing,
  subscriptionsFailing,
  subscriptionsListed,
  subscriptionsPaying,
  subscriptionsPending,
} from '@/test/subscriptionHandlers'

const bills = { id: 1, name: 'Bills', colour: 'sky' } as const
const health = { id: 2, name: 'Health', colour: 'rose' } as const

// The board's five as the API sorts them, today being 5 Dec 2026 in Warsaw.
const board = [
  subscription(11, 'OVH domain', {
    price: 5_988,
    cadence: 'yearly',
    next_charge_on: '2026-11-27',
    tags: [bills],
    notes: 'renews automatically',
    monthly_equivalent: 499,
    overdue: true,
  }),
  subscription(12, 'Netflix', {
    price: 6_000,
    next_charge_on: '2026-12-09',
    tags: [bills],
    notes: 'shared with roommates',
  }),
  subscription(13, 'iCloud+', {
    price: 1_299,
    next_charge_on: '2026-12-14',
    tags: [bills],
  }),
  subscription(14, 'Spotify', {
    price: 2_399,
    next_charge_on: '2027-01-03',
    tags: [bills],
  }),
  subscription(15, 'Zdrofit gym', {
    price: 12_900,
    next_charge_on: '2026-11-01',
    status: 'paused',
    tags: [health],
    notes: 'on hold until spring',
  }),
]
const totals = { monthly_equivalent: 10_197, charged_this_month: 2_399 }

// Half past midnight in Warsaw, still the 4th in UTC: labels must count from the user's today.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-04T23:30:00Z'))
  server.use(tagsListed([]))
})
afterEach(() => {
  vi.useRealTimers()
})

// The dated line keeps its date together with non-breaking spaces.
const spaced = (text: string) => text.replaceAll('\u00a0', ' ')

const rowOf = (name: string) =>
  screen.getByRole('row', { name: new RegExp(`^${name}`) })

test('the page lists my current subscriptions in a table with the summary above', async () => {
  server.use(signedInAs(), subscriptionsListed(board, totals))

  renderApp('/subscriptions')

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Subscriptions' }),
  ).toBeInTheDocument()
  await screen.findByRole('table')
  expect(screen.getByText('5 current')).toBeInTheDocument()
  expect(
    screen.getByRole('region', { name: 'Monthly equivalent' }),
  ).toHaveTextContent(
    'Monthly equivalent101,97 PLNActive only · weekly ×52⁄12, quarterly ÷3, yearly ÷12Charged this month23,99 PLN',
  )
  expect(
    screen.getAllByRole('columnheader').map((th) => th.textContent),
  ).toEqual([
    'Service',
    'Status',
    'Next charge',
    'Price',
    'Per month',
    'Actions',
  ])
  expect(rowOf('OVH domain')).toHaveTextContent(
    'OVH domainBills · renews automaticallyActive27 Nov 2026Overdue59,88 PLN / yr4,99 PLN',
  )
  expect(rowOf('Netflix')).toHaveTextContent(
    'NetflixBills · shared with roommatesActive9 Dec 2026in 4 days60,00 PLN / mo60,00 PLN',
  )
  expect(rowOf('iCloud+')).toHaveTextContent(/^iCloud\+BillsActive/)
  expect(rowOf('Zdrofit gym')).toHaveTextContent(
    'Zdrofit gymHealth · on hold until springPaused1 Nov 2026129,00 PLN / mo129,00 PLN',
  )
})

test('on a phone each subscription is a row with its status line and price', async () => {
  server.use(signedInAs(), subscriptionsListed(board, totals))

  renderApp('/subscriptions')

  const list = await screen.findByRole('list', { name: 'Subscriptions' })
  expect(
    within(list)
      .getAllByRole('listitem')
      .map((row) => spaced(row.textContent)),
  ).toEqual([
    'OVH domainBills · renews automaticallyOverdue · 27 Nov 202659,88 PLN / yr',
    'NetflixBills · shared with roommatesIn 4 days · 9 Dec 202660,00 PLN / mo',
    'iCloud+BillsIn 9 days · 14 Dec 202612,99 PLN / mo',
    'SpotifyBillsIn 29 days · 3 Jan 202723,99 PLN / mo',
    'Zdrofit gymHealth · on hold until springPaused · 1 Nov 2026129,00 PLN / mo',
  ])
})

test('the next charge reads Today and Tomorrow in the user’s zone, and each cadence has its suffix', async () => {
  server.use(
    signedInAs({ time_zone: 'Europe/Warsaw' }),
    subscriptionsListed([
      subscription(1, 'Gym', {
        next_charge_on: '2026-12-05',
        cadence: 'weekly',
      }),
      subscription(2, 'Paper', {
        next_charge_on: '2026-12-06',
        cadence: 'quarterly',
      }),
    ]),
  )

  renderApp('/subscriptions')

  await screen.findByRole('table')
  expect(rowOf('Gym')).toHaveTextContent('5 Dec 2026Today10,00 PLN / wk')
  expect(rowOf('Paper')).toHaveTextContent('6 Dec 2026Tomorrow10,00 PLN / qtr')
})

test('cancelled subscriptions stay out of the list and the count', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed([
      subscription(1, 'Netflix'),
      subscription(2, 'HBO', { status: 'cancelled' }),
    ]),
  )

  renderApp('/subscriptions')

  await screen.findByRole('table')
  expect(screen.getByText('1 current')).toBeInTheDocument()
  expect(screen.queryByText('HBO')).not.toBeInTheDocument()
})

test('while the list loads a skeleton stands in', async () => {
  server.use(signedInAs(), subscriptionsPending())

  renderApp('/subscriptions')

  const loading = await screen.findByText('Loading subscriptions')
  expect(loading.closest('[aria-busy="true"]')).not.toBeNull()
})

test('a list that fails to load hides the summary and offers to try again', async () => {
  server.use(signedInAs(), subscriptionsFailing())
  const { user } = renderApp('/subscriptions')

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Couldn’t load subscriptions.')
  expect(
    screen.queryByRole('region', { name: 'Monthly equivalent' }),
  ).not.toBeInTheDocument()
  server.use(subscriptionsListed(board, totals))
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))

  expect(await screen.findByRole('table')).toBeInTheDocument()
})

test('with no subscriptions the page says so over a zero summary', async () => {
  server.use(signedInAs(), subscriptionsListed([]))

  renderApp('/subscriptions')

  expect(
    await screen.findByRole('heading', {
      level: 2,
      name: 'No subscriptions yet',
    }),
  ).toBeInTheDocument()
  expect(
    screen.getByText(
      'Add one, then mark each charge paid when it lands. It records the transaction for you.',
    ),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('region', { name: 'Monthly equivalent' }),
  ).toHaveTextContent('Monthly equivalent0,00 PLN')
  expect(screen.getByText('0 current')).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

type NewSubscription = RequestBody<'createSubscription'>

// The inline card; the closed sheet's form is hidden, so this is the only one named so.
const card = () => screen.getByRole('form', { name: 'Add subscription' })

// The page header's own controls: on a phone, the bar holding the title and "+".
const headerBar = () =>
  screen.getByRole('heading', { level: 1, name: 'Subscriptions' })
    .parentElement as HTMLElement

const added = (
  onSent: (body: NewSubscription) => void,
  saved: Subscription,
  listedAfter: Subscription[],
) =>
  http.post('/api/subscriptions', async ({ request }) => {
    onSent((await request.json()) as NewSubscription)
    server.use(
      subscriptionsListed(listedAfter, {
        monthly_equivalent: 10_197 + 3_799,
        charged_this_month: 2_399,
      }),
    )
    return HttpResponse.json<Subscription>(saved, { status: 201 })
  })

const disney = subscription(16, 'Disney+', {
  price: 3_799,
  next_charge_on: '2026-12-08',
  tags: [bills],
})

test('the card starts on Monthly, dated today in the user’s zone, with the fields in the board’s order', async () => {
  server.use(signedInAs(), subscriptionsListed(board, totals))

  renderApp('/subscriptions')

  await screen.findByRole('table')
  const form = card()
  expect(
    within(form).getByRole('heading', { level: 2, name: 'Add subscription' }),
  ).toBeInTheDocument()
  expect(
    within(form)
      .getAllByText(/^(Service|Price|Cadence|Next charge|Tags|Notes)/)
      .map((label) => label.textContent),
  ).toEqual([
    'Service',
    'Price',
    'Cadence',
    'Next charge',
    'Tags',
    'Notes · optional',
  ])
  expect(within(form).getByLabelText('Price').parentElement).toHaveTextContent(
    'PLN',
  )
  const cadence = within(form).getByRole('group', { name: 'Cadence' })
  expect(
    within(cadence)
      .getAllByRole('button')
      .map((button) => [
        button.textContent,
        button.getAttribute('aria-pressed'),
      ]),
  ).toEqual([
    ['Weekly', 'false'],
    ['Monthly', 'true'],
    ['Quarterly', 'false'],
    ['Yearly', 'false'],
  ])
  expect(within(form).getByLabelText('Next charge')).toHaveValue('2026-12-05')
  expect(
    within(form).getByRole('combobox', { name: 'Tags' }),
  ).toHaveAccessibleDescription(
    /^Every charge from this subscription gets these tags\. /,
  )
  expect(
    within(form).getByRole('button', { name: 'Add subscription' }),
  ).toHaveAttribute('type', 'submit')
})

test('adding on the card sends the subscription, empties the form and lists the new row', async () => {
  let sent: NewSubscription | undefined
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    tagsListed([tag(1, 'Bills', { colour: 'sky' })]),
    added(
      (body) => {
        sent = body
      },
      disney,
      [...board.slice(0, 2), disney, ...board.slice(2)],
    ),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const form = card()

  await user.type(within(form).getByLabelText('Service'), ' Disney+ ')
  await user.type(within(form).getByLabelText('Price'), '37,99')
  await user.click(within(form).getByRole('button', { name: 'Yearly' }))
  await user.click(within(form).getByRole('button', { name: 'Monthly' }))
  await user.clear(within(form).getByLabelText('Next charge'))
  await user.type(within(form).getByLabelText('Next charge'), '2026-12-08')
  await user.type(
    within(form).getByRole('combobox', { name: 'Tags' }),
    'Bil{Enter}',
  )
  await user.type(within(form).getByLabelText(/Notes/), ' family ')
  await user.click(
    within(form).getByRole('button', { name: 'Add subscription' }),
  )

  expect(
    await screen.findByRole('row', { name: /^Disney\+/ }),
  ).toHaveTextContent(
    'Disney+BillsActive8 Dec 2026in 3 days37,99 PLN / mo37,99 PLN',
  )
  expect(sent).toEqual({
    name: 'Disney+',
    price: 3_799,
    cadence: 'monthly',
    next_charge_on: '2026-12-08',
    notes: 'family',
    tag_ids: [1],
  })
  expect(
    screen
      .getAllByRole('row')
      .map((row) => row.textContent.split(/Bills|Health/)[0]),
  ).toEqual([
    'ServiceStatusNext chargePricePer monthActions',
    'OVH domain',
    'Netflix',
    'Disney+',
    'iCloud+',
    'Spotify',
    'Zdrofit gym',
  ])
  expect(
    screen.getByRole('region', { name: 'Monthly equivalent' }),
  ).toHaveTextContent('139,96 PLN')
  expect(within(form).getByLabelText('Service')).toHaveValue('')
  expect(within(form).getByLabelText('Price')).toHaveValue('')
  expect(within(form).queryByText('Bills')).not.toBeInTheDocument()
})

test('the price reads a comma, a dot or spaced thousands, and names what is wrong otherwise', async () => {
  server.use(signedInAs(), subscriptionsListed(board, totals))
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const price = within(card()).getByLabelText('Price')
  const leave = async (typed: string) => {
    await user.clear(price)
    await user.type(price, typed)
    await user.tab()
  }

  await leave('37,99')
  expect(price).toHaveValue('37,99')
  await leave('37.99')
  expect(price).toHaveValue('37,99')
  await leave('1 200')
  expect(price).toHaveValue('1 200,00')
  expect(price).not.toHaveAccessibleDescription()
  await leave('-5')
  expect(price).toHaveAccessibleDescription('Enter an amount above 0.')
  await leave('0')
  expect(price).toHaveAccessibleDescription('Enter an amount above 0.')
})

test('each broken rule shows on its field before anything is sent', async () => {
  let posts = 0
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    http.post('/api/subscriptions', () => {
      posts += 1
      return new HttpResponse(null, { status: 500 })
    }),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const form = card()

  await user.type(within(form).getByLabelText('Service'), 'x'.repeat(61))
  await user.clear(within(form).getByLabelText('Next charge'))
  await user.type(within(form).getByLabelText('Next charge'), '2028-12-06')
  await user.click(
    within(form).getByRole('button', { name: 'Add subscription' }),
  )

  expect(within(form).getByLabelText('Service')).toHaveAccessibleDescription(
    'Keep it to 60 characters.',
  )
  expect(within(form).getByLabelText('Price')).toHaveAccessibleDescription(
    'Enter an amount above 0.',
  )
  expect(
    within(form).getByLabelText('Next charge'),
  ).toHaveAccessibleDescription('The next charge can’t be after 5 Dec 2028.')
  expect(within(form).getByLabelText('Service')).toHaveFocus()
  expect(posts).toBe(0)
})

test('an unknown tag says so, and a sixth tag meets the limit', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    tagsListed(
      ['A', 'B', 'C', 'D', 'E', 'F'].map((name, index) => tag(index + 1, name)),
    ),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const form = card()
  const field = within(form).getByRole('combobox', { name: 'Tags' })

  await user.type(field, 'Cinema')
  expect(within(form).getByRole('status')).toHaveTextContent(
    'No tag named “Cinema”',
  )
  await user.clear(field)
  await user.keyboard('{Enter}{Enter}{Enter}{Enter}{Enter}')

  expect(within(form).getByRole('status')).toHaveTextContent(
    'That’s the limit of 5 tags. Remove one to add another.',
  )
})

test('a field the server refuses shows its message, and focus moves to the first one refused', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    http.post('/api/subscriptions', () =>
      HttpResponse.json<Problem>(
        {
          type: 'about:blank',
          title: 'Check the highlighted fields',
          status: 422,
          errors: {
            notes: ['can’t contain a NUL character'],
            next_charge_on: ['can’t be more than 2 years away'],
          },
        },
        { status: 422 },
      ),
    ),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const form = card()

  await user.type(within(form).getByLabelText('Service'), 'Disney+')
  await user.type(within(form).getByLabelText('Price'), '37,99')
  await user.click(
    within(form).getByRole('button', { name: 'Add subscription' }),
  )

  await waitFor(() => {
    expect(within(form).getByLabelText('Next charge')).toHaveFocus()
  })
  expect(
    within(form).getByLabelText('Next charge'),
  ).toHaveAccessibleDescription('can’t be more than 2 years away')
  expect(within(form).getByLabelText(/Notes/)).toHaveAccessibleDescription(
    'can’t contain a NUL character',
  )
  expect(within(form).getByLabelText('Service')).toHaveValue('Disney+')
})

test('on a phone the header’s + opens the form as a sheet, and a save closes it and lists the row', async () => {
  let sent: NewSubscription | undefined
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    added(
      (body) => {
        sent = body
      },
      disney,
      [...board, disney],
    ),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('list', { name: 'Subscriptions' })

  await user.click(
    within(headerBar()).getByRole('button', { name: 'Add subscription' }),
  )
  const sheet = screen.getByRole('dialog', { name: 'Add subscription' })
  expect(
    within(sheet).getByRole('group', { name: 'Cadence' }),
  ).toBeInTheDocument()
  await user.type(within(sheet).getByLabelText('Service'), 'Disney+')
  await user.type(within(sheet).getByLabelText('Price'), '37.99')
  await user.click(
    within(sheet).getByRole('button', { name: 'Add subscription' }),
  )

  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  expect(sent?.price).toBe(3_799)
  expect(
    within(screen.getByRole('list', { name: 'Subscriptions' })).getByText(
      'Disney+',
    ),
  ).toBeInTheDocument()
})

test('the sheet closes with Escape, Cancel, or a drag down by its header', async () => {
  server.use(signedInAs(), subscriptionsListed(board, totals))
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const plus = within(headerBar()).getByRole('button', {
    name: 'Add subscription',
  })

  await user.click(plus)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  await user.click(plus)
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }),
  )
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  await user.click(plus)
  const title = within(screen.getByRole('dialog')).getByRole('heading', {
    name: 'Add subscription',
  })
  await user.pointer([
    { keys: '[TouchA>]', target: title, coords: { clientY: 100 } },
    { pointerName: 'TouchA', target: title, coords: { clientY: 500 } },
    { keys: '[/TouchA]', target: title, coords: { clientY: 500 } },
  ])
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

test('with no subscriptions, Add subscription takes me to the card’s Service field', async () => {
  server.use(signedInAs(), subscriptionsListed([]))
  const { user } = renderApp('/subscriptions')

  const empty = await screen.findByRole('region', {
    name: 'No subscriptions yet',
  })
  await user.click(
    within(empty).getByRole('button', { name: 'Add subscription' }),
  )

  expect(within(card()).getByLabelText('Service')).toHaveFocus()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('refused tags and notes focus Tags, which comes first on the board', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    http.post('/api/subscriptions', () =>
      HttpResponse.json<Problem>(
        {
          type: 'about:blank',
          title: 'Check the highlighted fields',
          status: 422,
          errors: {
            notes: ['can’t contain a NUL character'],
            tag_ids: ['can’t be more than 5'],
          },
        },
        { status: 422 },
      ),
    ),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const form = card()

  await user.type(within(form).getByLabelText('Service'), 'Disney+')
  await user.type(within(form).getByLabelText('Price'), '37,99')
  await user.click(
    within(form).getByRole('button', { name: 'Add subscription' }),
  )

  await waitFor(() => {
    expect(within(form).getByRole('combobox', { name: 'Tags' })).toHaveFocus()
  })
})

// OVH paid once: a year on from its charge date, no longer overdue.
const ovhPaid = (row: Subscription) => ({
  ...row,
  next_charge_on: '2027-11-27',
  overdue: false,
})
const table = () => screen.getByRole('table')
const upcoming = () => screen.getByRole('region', { name: 'Upcoming renewals' })

test('Upcoming renewals lists the active charges due within 30 days, overdue first, with their prices', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed([
      ...board,
      subscription(16, 'Later', { next_charge_on: '2027-01-05' }),
    ]),
  )

  renderApp('/subscriptions')

  await screen.findByRole('table')
  expect(
    within(upcoming())
      .getAllByRole('listitem')
      .map((row) => spaced(row.textContent)),
  ).toEqual([
    'OVH domainOverdue · 27 Nov 202659,88 PLN',
    'NetflixIn 4 days · 9 Dec 202660,00 PLN',
    'iCloud+In 9 days · 14 Dec 202612,99 PLN',
    'SpotifyIn 29 days · 3 Jan 202723,99 PLN',
  ])
  // A narrow row wraps before the date, never inside it.
  expect(within(upcoming()).getByText(/^Overdue/).textContent).toBe(
    'Overdue · 27\u00a0Nov\u00a02026',
  )
})

test('with nothing due in 30 days Upcoming renewals says so', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed([
      subscription(1, 'Later', { next_charge_on: '2027-01-05' }),
    ]),
  )

  renderApp('/subscriptions')

  await screen.findByRole('table')
  expect(upcoming()).toHaveTextContent(
    'Upcoming renewalsNothing due in the next 30 days.',
  )
})

test('a due row’s ⋯ marks it paid: the charge it showed is sent, a toast says what was recorded, the row moves on', async () => {
  const paying = subscriptionsPaying(board, ovhPaid)
  server.use(signedInAs(), ...paying.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await user.click(
    within(table()).getByRole('button', {
      name: 'More actions for OVH domain',
    }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Mark as paid' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Recorded 59,88 PLN for OVH domain.Next charge 27 Nov 2027.',
  )
  expect(paying.sent).toEqual([{ charge_on: '2026-11-27' }])
  expect(rowOf('OVH domain')).toHaveTextContent(
    'OVH domainBills · renews automaticallyActive27 Nov 2027in 357 days59,88 PLN / yr4,99 PLN',
  )
  expect(upcoming()).not.toHaveTextContent('OVH domain')
  // No longer due, it keeps its ⋯ for Edit and Delete, and focus returns there.
  await waitFor(() => {
    expect(
      within(table()).getByRole('button', {
        name: 'More actions for OVH domain',
      }),
    ).toHaveFocus()
  })
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
})

test('every row has ⋯: Mark as paid only while due, then Edit and Delete', async () => {
  server.use(signedInAs(), subscriptionsListed(board, totals))
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const itemsFor = async (name: string) => {
    await user.click(
      within(table()).getByRole('button', { name: `More actions for ${name}` }),
    )
    const items = within(screen.getByRole('menu'))
      .getAllByRole('menuitem')
      .map((item) => item.textContent)
    await user.keyboard('{Escape}')
    return items
  }

  expect(await itemsFor('OVH domain')).toEqual([
    'Mark as paid',
    'Edit',
    'Delete',
  ])
  expect(await itemsFor('Netflix')).toEqual(['Edit', 'Delete'])
  expect(await itemsFor('Zdrofit gym')).toEqual(['Edit', 'Delete'])
})

test('by keyboard the menu opens, moves, closes back to ⋯, and paying leaves focus on ⋯ while the row is still overdue', async () => {
  const behind = subscription(1, 'Gym', {
    next_charge_on: '2026-10-05',
    overdue: true,
  })
  const paying = subscriptionsPaying([behind], (row) => ({
    ...row,
    next_charge_on: '2026-11-05',
  }))
  server.use(signedInAs(), ...paying.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const more = within(table()).getByRole('button', {
    name: 'More actions for Gym',
  })

  more.focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('menuitem', { name: 'Mark as paid' })).toHaveFocus()
  await user.keyboard('{ArrowDown}{Escape}')
  expect(more).toHaveFocus()
  await user.keyboard(' ')
  await user.keyboard('{Enter}')

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Recorded 10,00 PLN for Gym.Next charge 5 Nov 2026.',
  )
  await waitFor(() => {
    expect(more).toHaveFocus()
  })
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
})

test('a double click on Mark as paid sends one request, as the item waits disabled', async () => {
  let answer = () => {}
  const paying = subscriptionsPaying(board, ovhPaid, {
    wait: new Promise((resolve) => {
      answer = resolve
    }),
  })
  server.use(signedInAs(), ...paying.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await user.click(
    within(table()).getByRole('button', {
      name: 'More actions for OVH domain',
    }),
  )
  const item = screen.getByRole('menuitem', { name: 'Mark as paid' })
  await user.dblClick(item)

  expect(item).toBeDisabled()
  answer()
  await screen.findByRole('status')
  expect(paying.sent).toHaveLength(1)
})

test('a row whose payment is still on its way keeps Mark as paid disabled while another row pays', async () => {
  const paying = subscriptionsPaying(
    [
      subscription(1, 'Gym', { next_charge_on: '2026-12-01', overdue: true }),
      subscription(2, 'Paper', { next_charge_on: '2026-12-02', overdue: true }),
    ],
    (row) => row,
    { wait: new Promise(() => {}) },
  )
  server.use(signedInAs(), ...paying.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const payFrom = async (name: string) => {
    await user.click(
      within(table()).getByRole('button', { name: `More actions for ${name}` }),
    )
    await user.click(screen.getByRole('menuitem', { name: 'Mark as paid' }))
  }

  await payFrom('Gym')
  await payFrom('Paper')
  await user.click(
    within(table()).getByRole('button', { name: 'More actions for Gym' }),
  )

  expect(screen.getByRole('menuitem', { name: 'Mark as paid' })).toBeDisabled()
  expect(paying.sent).toHaveLength(2)
})

test('on a phone the row’s ⋯ marks it paid the same way', async () => {
  const paying = subscriptionsPaying(board, ovhPaid)
  server.use(signedInAs(), ...paying.handlers)
  const { user } = renderApp('/subscriptions')
  const list = await screen.findByRole('list', { name: 'Subscriptions' })

  await user.click(
    within(list).getByRole('button', { name: 'More actions for OVH domain' }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Mark as paid' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Recorded 59,88 PLN for OVH domain.',
  )
  expect(paying.sent).toEqual([{ charge_on: '2026-11-27' }])
})

test('a charge already paid elsewhere reloads the list and says so', async () => {
  const refused = subscriptionsPaying(board, ovhPaid, {
    refusal: {
      type: 'charge-already-paid',
      title: 'This charge is already marked paid',
      status: 422,
    },
  })
  server.use(signedInAs(), ...refused.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await user.click(
    within(table()).getByRole('button', {
      name: 'More actions for OVH domain',
    }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Mark as paid' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Already marked paid.',
  )
  // The other tab's payment shows: the row moved on.
  expect(rowOf('OVH domain')).toHaveTextContent('27 Nov 2027')
})

test('any other failure names the service and leaves the row as it was', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    http.post('/api/subscriptions/:subscription_id/payments', () =>
      HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Server error', status: 500 },
        { status: 500 },
      ),
    ),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await user.click(
    within(table()).getByRole('button', {
      name: 'More actions for OVH domain',
    }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Mark as paid' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Couldn’t mark OVH domain paid.',
  )
  expect(rowOf('OVH domain')).toHaveTextContent('27 Nov 2026Overdue')
})

// An edit as the fake API saves it: the fields sent, its tags kept, a monthly price as its own equivalent.
const saveEdit = (
  row: Subscription,
  fields: RequestBody<'updateSubscription'>,
): Subscription => ({
  ...row,
  name: fields.name ?? row.name,
  price: fields.price ?? row.price,
  monthly_equivalent: fields.price ?? row.monthly_equivalent,
})

const openActions = async (
  user: ReturnType<typeof renderApp>['user'],
  name: string,
  item: 'Edit' | 'Delete',
) => {
  await user.click(
    within(table()).getByRole('button', { name: `More actions for ${name}` }),
  )
  await user.click(screen.getByRole('menuitem', { name: item }))
}

test('⋯ → Edit opens the dialog prefilled; a new price saves every field and updates the row and the totals', async () => {
  const editing = subscriptionsEditing(board, saveEdit)
  server.use(
    signedInAs(),
    ...editing.handlers,
    tagsListed([tag(1, 'Bills', { colour: 'sky' })]),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await openActions(user, 'Netflix', 'Edit')

  const dialog = screen.getByRole('dialog', { name: 'Edit subscription' })
  expect(within(dialog).getByLabelText('Service')).toHaveValue('Netflix')
  expect(within(dialog).getByLabelText('Price')).toHaveValue('60,00')
  expect(
    within(dialog).getByRole('button', { name: 'Monthly' }),
  ).toHaveAttribute('aria-pressed', 'true')
  expect(within(dialog).getByLabelText('Next charge')).toHaveValue('2026-12-09')
  expect(
    within(dialog).getByRole('button', { name: 'Remove tag Bills' }),
  ).toBeInTheDocument()
  expect(within(dialog).getByLabelText(/Notes/)).toHaveValue(
    'shared with roommates',
  )
  const price = within(dialog).getByLabelText('Price')
  await user.clear(price)
  await user.type(price, '67,00')
  await user.click(within(dialog).getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  expect(editing.edits).toEqual([
    {
      seen_next_charge_on: '2026-12-09',
      name: 'Netflix',
      price: 6_700,
      cadence: 'monthly',
      next_charge_on: '2026-12-09',
      notes: 'shared with roommates',
      tag_ids: [1],
    },
  ])
  expect(rowOf('Netflix')).toHaveTextContent('67,00 PLN / mo67,00 PLN')
  expect(
    screen.getByRole('region', { name: 'Monthly equivalent' }),
  ).toHaveTextContent('Monthly equivalent108,97 PLN')
})

test('a field the server refuses on Save lands on its field, and the dialog stays open', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    http.patch('/api/subscriptions/:id', () =>
      HttpResponse.json<Problem>(
        {
          type: 'about:blank',
          title: 'Check the highlighted fields',
          status: 422,
          errors: { next_charge_on: ['can’t be more than 2 years away'] },
        },
        { status: 422 },
      ),
    ),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await openActions(user, 'Netflix', 'Edit')
  const dialog = screen.getByRole('dialog', { name: 'Edit subscription' })
  await user.click(within(dialog).getByRole('button', { name: 'Save' }))

  const field = within(dialog).getByLabelText('Next charge')
  await waitFor(() => {
    expect(field).toHaveFocus()
  })
  expect(field).toHaveAccessibleDescription('can’t be more than 2 years away')
})

test('⋯ → Delete asks first; confirming drops the row and its renewal, reloads the totals and lands on the title', async () => {
  const editing = subscriptionsEditing(board, saveEdit)
  server.use(signedInAs(), ...editing.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await openActions(user, 'Netflix', 'Delete')

  const confirm = screen.getByRole('alertdialog', { name: 'Delete Netflix?' })
  expect(confirm).toHaveAccessibleDescription(
    'Its recorded charges stay in Transactions.',
  )
  await user.click(within(confirm).getByRole('button', { name: 'Delete' }))

  await waitFor(() => {
    expect(
      screen.getByRole('heading', { level: 1, name: 'Subscriptions' }),
    ).toHaveFocus()
  })
  expect(editing.deleted).toEqual([12])
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(within(table()).queryByText('Netflix')).not.toBeInTheDocument()
  expect(upcoming()).not.toHaveTextContent('Netflix')
  expect(
    screen.getByRole('region', { name: 'Monthly equivalent' }),
  ).toHaveTextContent('Monthly equivalent41,97 PLN')
  expect(screen.getByText('Subscription deleted.')).toBeInTheDocument()
})

test('a delete that fails offers to try again inside the confirmation', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    http.delete('/api/subscriptions/:id', () =>
      HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Server error', status: 500 },
        { status: 500 },
      ),
    ),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await openActions(user, 'Netflix', 'Delete')
  const confirm = screen.getByRole('alertdialog', { name: 'Delete Netflix?' })
  await user.click(within(confirm).getByRole('button', { name: 'Delete' }))

  expect(
    await within(confirm).findByText('Couldn’t delete the subscription.'),
  ).toBeInTheDocument()
  expect(
    within(confirm).getByRole('button', { name: 'Try again' }),
  ).toBeInTheDocument()
  expect(rowOf('Netflix')).toBeInTheDocument()
})

test('Escape closes the edit dialog and the delete confirmation, back on the ⋯ that opened them', async () => {
  server.use(signedInAs(), subscriptionsListed(board, totals))
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const more = within(table()).getByRole('button', {
    name: 'More actions for Netflix',
  })

  for (const item of ['Edit', 'Delete'] as const) {
    await openActions(user, 'Netflix', item)
    screen.getByRole(item === 'Edit' ? 'dialog' : 'alertdialog')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(more).toHaveFocus()
  }
})

test('on a phone tapping a row opens the edit sheet, and its ⋯ offers Edit and Delete', async () => {
  server.use(signedInAs(), subscriptionsListed(board, totals))
  const { user } = renderApp('/subscriptions')
  const list = await screen.findByRole('list', { name: 'Subscriptions' })

  await user.click(within(list).getByRole('button', { name: /^Netflix/ }))

  const sheet = screen.getByRole('dialog', { name: 'Edit subscription' })
  expect(within(sheet).getByLabelText('Service')).toHaveValue('Netflix')
  await user.keyboard('{Escape}')
  await user.click(
    within(list).getByRole('button', { name: 'More actions for Netflix' }),
  )
  expect(
    within(screen.getByRole('menu'))
      .getAllByRole('menuitem')
      .map((item) => item.textContent),
  ).toEqual(['Edit', 'Delete'])
})

test('an edit opened before the charge moved is refused; the form reloads the next charge, keeps my price and saves on the next try', async () => {
  const paidElsewhere = board.map((row) =>
    row.id === 12 ? { ...row, next_charge_on: '2027-01-09' } : row,
  )
  const editing = subscriptionsEditing(board, saveEdit)
  let refusedOnce = false
  server.use(
    signedInAs(),
    // Ahead of the editing handlers, so the first save meets the payment made elsewhere.
    http.patch('/api/subscriptions/:id', () => {
      if (refusedOnce) return
      refusedOnce = true
      server.use(subscriptionsListed(paidElsewhere, totals))
      return HttpResponse.json<Problem>(
        {
          type: 'subscription-changed',
          title: 'This subscription changed meanwhile',
          status: 409,
        },
        { status: 409 },
      )
    }),
    ...editing.handlers,
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await openActions(user, 'Netflix', 'Edit')
  const dialog = screen.getByRole('dialog', { name: 'Edit subscription' })
  const price = within(dialog).getByLabelText('Price')
  await user.clear(price)
  await user.type(price, '67,00')
  await user.click(within(dialog).getByRole('button', { name: 'Save' }))

  expect(
    await within(dialog).findByText(
      'This subscription changed meanwhile. Check and save again.',
    ),
  ).toBeInTheDocument()
  await waitFor(() => {
    expect(within(dialog).getByLabelText('Next charge')).toHaveValue(
      '2027-01-09',
    )
  })
  expect(price).toHaveValue('67,00')
  await user.click(within(dialog).getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  expect(editing.edits.at(-1)).toMatchObject({
    seen_next_charge_on: '2027-01-09',
    next_charge_on: '2027-01-09',
    price: 6_700,
  })
})

test('an edit of a subscription deleted elsewhere says so, and its row is gone once the dialog closes', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    http.patch('/api/subscriptions/:id', () => {
      // Its reload fails too, so only the dropped row shows the page knows it is gone.
      server.use(subscriptionsFailing())
      return HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Not found', status: 404 },
        { status: 404 },
      )
    }),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await openActions(user, 'Netflix', 'Edit')
  const dialog = screen.getByRole('dialog', { name: 'Edit subscription' })
  await user.click(within(dialog).getByRole('button', { name: 'Save' }))

  expect(
    await within(dialog).findByText('This subscription was deleted elsewhere.'),
  ).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByText('Netflix')).not.toBeInTheDocument()
})

test('a deleted subscription stays gone when the reload after it fails', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    http.delete('/api/subscriptions/:id', () => {
      server.use(subscriptionsFailing())
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await openActions(user, 'Netflix', 'Delete')
  await user.click(
    within(
      screen.getByRole('alertdialog', { name: 'Delete Netflix?' }),
    ).getByRole('button', { name: 'Delete' }),
  )

  await waitFor(() => {
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
  expect(screen.queryByText('Netflix')).not.toBeInTheDocument()
})
