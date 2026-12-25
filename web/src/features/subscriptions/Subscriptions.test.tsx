import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { RequestBody } from '@/api/client'
import type { components } from '@/api/schema'
import { budgetsListed } from '@/test/budgetHandlers'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { type Problem, signedInAs } from '@/test/sessionHandlers'
import { tag, tagsListed } from '@/test/tagHandlers'
import { row } from '@/test/transactionHandlers'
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
    'OVH domainBills · renews automaticallyMark the overdue charge paid, or change its next charge, before pausing.Active27 Nov 2026Overdue59,88 PLN / yr4,99 PLN',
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
    seen_currency: 'PLN',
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

test.each(['card', 'sheet'])(
  'adding from Cancelled on the %s shows Current and announces the new subscription',
  async (place) => {
    server.use(
      signedInAs(),
      subscriptionsListed(board),
      added(vi.fn(), disney, [...board, disney]),
    )
    const { user, router } = renderApp('/subscriptions?list=cancelled')
    await screen.findByText('Nothing cancelled.')
    if (place === 'sheet')
      await user.click(
        within(headerBar()).getByRole('button', { name: 'Add subscription' }),
      )
    const form = within(place === 'sheet' ? screen.getByRole('dialog') : card())
    await user.type(form.getByLabelText('Service'), 'Disney+')
    await user.type(form.getByLabelText('Price'), '37.99')
    await user.clear(form.getByLabelText('Next charge'))
    await user.type(form.getByLabelText('Next charge'), '2026-12-08')
    await user.click(form.getByRole('button', { name: 'Add subscription' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Added Disney+.',
    )
    expect(await screen.findByRole('row', { name: /^Disney\+/ })).toBeVisible()
    expect(
      within(listSwitch()).getByRole('button', {
        name: 'Current',
        pressed: true,
      }),
    ).toBeVisible()
    expect(router.state.location.search).toBe('')
  },
)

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

test('the sheet closes with Escape, Close, or a drag down by its header', async () => {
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
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }),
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
    'Recorded 59,88 PLN for OVH domain on 27 Nov.Next charge 27 Nov 2027.',
  )
  expect(paying.sent).toEqual([
    { charge_on: '2026-11-27', seen_currency: 'PLN', seen_price: 5_988 },
  ])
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

test('every current row has ⋯: Mark as paid only while due, then Edit, Cancel subscription and Delete', async () => {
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
    'Cancel subscription',
    'Delete',
  ])
  expect(await itemsFor('Netflix')).toEqual([
    'Edit',
    'Cancel subscription',
    'Delete',
  ])
  expect(await itemsFor('Zdrofit gym')).toEqual([
    'Edit',
    'Cancel subscription',
    'Delete',
  ])
})

test('Undo on the payment toast deletes the recorded charge, and the row is due again with Mark as paid in its ⋯', async () => {
  const paying = subscriptionsPaying(board, ovhPaid)
  server.use(signedInAs(), ...paying.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const more = () =>
    within(table()).getByRole('button', { name: 'More actions for OVH domain' })
  await user.click(more())
  await user.click(screen.getByRole('menuitem', { name: 'Mark as paid' }))
  const toast = await screen.findByRole('status')

  await user.click(within(toast).getByRole('button', { name: 'Undo' }))

  expect(
    await screen.findByText(
      'Undone: deleted the 59,88 PLN charge for OVH domain.',
    ),
  ).toBeVisible()
  expect(paying.undone).toEqual([900])
  // Undo left with its toast, so focus goes to the title rather than the body.
  expect(
    screen.getByRole('heading', { level: 1, name: 'Subscriptions' }),
  ).toHaveFocus()
  await waitFor(() => {
    expect(rowOf('OVH domain')).toHaveTextContent('27 Nov 2026')
  })
  expect(upcoming()).toHaveTextContent('OVH domain')
  await user.click(more())
  expect(
    screen.getByRole('menuitem', { name: 'Mark as paid' }),
  ).toBeInTheDocument()
})

test('an undone charge leaves the dashboard’s Recent even when the dashboard fails to reload', async () => {
  const paying = subscriptionsPaying(board, ovhPaid)
  const charge = row(900, 'OVH domain')
  const lidl = row(1, 'Lidl')
  server.use(
    signedInAs({ currency_locked: true }),
    budgetsListed({}),
    ...paying.handlers,
    http.get<never, never, components['schemas']['Dashboard'] | Problem>(
      '/api/dashboard',
      () => {
        if (paying.undone.length > 0)
          return HttpResponse.json<Problem>(
            { type: 'about:blank', title: 'Server error', status: 500 },
            { status: 500 },
          )
        return HttpResponse.json({
          totals: { expense: 0, income: 0, net: 0 },
          transaction_count: 2,
          untagged: { count: 0, amount: 0 },
          recent: [charge, lidl],
        })
      },
    ),
  )
  const { router, user } = renderApp('/')
  await screen.findByRole('region', { name: 'Recent transactions' })

  await act(() => router.navigate('/subscriptions'))
  await screen.findByRole('table')
  await user.click(
    within(table()).getByRole('button', {
      name: 'More actions for OVH domain',
    }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Mark as paid' }))
  const toast = await screen.findByRole('status')
  await user.click(within(toast).getByRole('button', { name: 'Undo' }))
  await screen.findByText(
    'Undone: deleted the 59,88 PLN charge for OVH domain.',
  )
  await act(() => router.navigate('/'))

  const card = await screen.findByRole('region', {
    name: 'Recent transactions',
  })
  expect(
    within(card)
      .getAllByRole('listitem')
      .map((each) => each.textContent),
  ).toEqual([expect.stringContaining('Lidl')])
})

test('an Undo after the subscription changed elsewhere says the charge went but the next charge stayed', async () => {
  const paying = subscriptionsPaying(board, ovhPaid, { changedSince: true })
  server.use(signedInAs(), ...paying.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  await user.click(
    within(table()).getByRole('button', {
      name: 'More actions for OVH domain',
    }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Mark as paid' }))
  const toast = await screen.findByRole('status')

  await user.click(within(toast).getByRole('button', { name: 'Undo' }))

  expect(
    await screen.findByText('Charge removed. Next charge unchanged.'),
  ).toBeVisible()
  expect(paying.undone).toEqual([900])
  expect(rowOf('OVH domain')).toHaveTextContent('27 Nov 2027')
})

test('an Undo that fails keeps the toast and its Undo, and says so', async () => {
  const paying = subscriptionsPaying(board, ovhPaid, { undoFails: true })
  server.use(signedInAs(), ...paying.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  await user.click(
    within(table()).getByRole('button', {
      name: 'More actions for OVH domain',
    }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Mark as paid' }))
  const toast = await screen.findByRole('status')

  await user.click(within(toast).getByRole('button', { name: 'Undo' }))

  expect(
    await within(toast).findByText('Couldn’t undo. Try again.'),
  ).toBeVisible()
  expect(within(toast).getByRole('button', { name: 'Undo' })).toBeVisible()
  expect(rowOf('OVH domain')).toHaveTextContent('27 Nov 2027')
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
    'Recorded 10,00 PLN for Gym on 5 Oct.Next charge 5 Nov 2026.',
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
    'Recorded 59,88 PLN for OVH domain on 27 Nov.',
  )
  expect(paying.sent).toEqual([
    { charge_on: '2026-11-27', seen_currency: 'PLN', seen_price: 5_988 },
  ])
})

test('a stale price reloads for confirmation and only a second press submits the new price', async () => {
  const gym = subscription(1, 'Gym', { price: 4_500 })
  const changed = subscription(1, 'Gym', { price: 6_500 })
  const refused = subscriptionsPaying([gym], () => changed, {
    refusal: {
      type: 'subscription-changed',
      title: 'This subscription changed meanwhile',
      status: 409,
    },
  })
  server.use(signedInAs(), ...refused.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  expect(rowOf('Gym')).toHaveTextContent('45,00 PLN')

  await openActions(user, 'Gym', 'Mark as paid')

  expect(await screen.findByRole('status')).toHaveTextContent('65,00 PLN')
  expect(rowOf('Gym')).toHaveTextContent('65,00 PLN')
  expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  expect(refused.sent).toEqual([
    { charge_on: '2026-12-05', seen_currency: 'PLN', seen_price: 4_500 },
  ])

  const accepted = subscriptionsPaying([changed], (row) => ({
    ...row,
    next_charge_on: '2027-01-05',
  }))
  server.use(...accepted.handlers)
  await openActions(user, 'Gym', 'Mark as paid')
  expect(await screen.findByRole('button', { name: 'Undo' })).toBeVisible()
  expect(accepted.sent).toEqual([
    { charge_on: '2026-12-05', seen_currency: 'PLN', seen_price: 6_500 },
  ])
  expect(screen.getByRole('status')).toHaveTextContent(
    'Recorded 65,00 PLN for Gym',
  )
})

test('confirmation and Undo describe the recorded payment even when the row showed another name and price', async () => {
  const paying = subscriptionsPaying(
    [subscription(1, 'Gym', { price: 4_500 })],
    () =>
      subscription(1, 'Fitness', {
        price: 6_500,
        next_charge_on: '2027-01-05',
      }),
  )
  server.use(signedInAs(), ...paying.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await openActions(user, 'Gym', 'Mark as paid')

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Recorded 65,00 PLN for Fitness on 5 Dec.',
  )
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(
    await screen.findByText(
      'Undone: deleted the 65,00 PLN charge for Fitness.',
    ),
  ).toBeVisible()
  expect(paying.undone).toEqual([900])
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

test('a charge whose row was paused elsewhere is refused, and the list reloads without Mark as paid', async () => {
  const paused = board.map((row) =>
    row.id === 11 ? { ...row, status: 'paused' as const, overdue: false } : row,
  )
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    http.post('/api/subscriptions/:subscription_id/payments', () => {
      server.use(subscriptionsListed(paused, totals))
      return HttpResponse.json<Problem>(
        {
          type: 'about:blank',
          title: 'Unprocessable',
          status: 422,
          errors: { status: ['isn’t active'] },
        },
        { status: 422 },
      )
    }),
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
  await waitFor(() => {
    expect(rowOf('OVH domain')).toHaveTextContent('Paused')
  })
  await user.click(
    within(table()).getByRole('button', {
      name: 'More actions for OVH domain',
    }),
  )
  expect(
    screen.queryByRole('menuitem', { name: 'Mark as paid' }),
  ).not.toBeInTheDocument()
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
  item: 'Edit' | 'Delete' | 'Mark as paid',
) => {
  await user.click(
    within(table()).getByRole('button', { name: `More actions for ${name}` }),
  )
  await user.click(screen.getByRole('menuitem', { name: item }))
}

test('⋯ → Edit opens the dialog prefilled; a new price saves only that field and updates the row and the totals', async () => {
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
      seen_currency: 'PLN',
      price: 6_700,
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
  await user.clear(within(dialog).getByLabelText('Next charge'))
  await user.type(within(dialog).getByLabelText('Next charge'), '2026-12-10')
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

test('on a phone tapping a row opens the edit sheet, and its ⋯ offers Pause, Edit, Cancel subscription and Delete', async () => {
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
  ).toEqual(['Pause', 'Edit', 'Cancel subscription', 'Delete'])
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
  expect(editing.edits.at(-1)).toEqual({
    seen_next_charge_on: '2027-01-09',
    seen_currency: 'PLN',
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
  await user.type(within(dialog).getByLabelText('Service'), ' Family')
  await user.click(within(dialog).getByRole('button', { name: 'Save' }))

  expect(
    await within(dialog).findByText('This subscription was deleted elsewhere.'),
  ).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Close' }))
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

// What the API does to a row for each status sent: Resume and Restore roll a past next charge to 1 Jan 2027.
const changeStatus = (
  row: Subscription,
  { status }: RequestBody<'updateSubscription'>,
): Subscription => {
  const next = status ?? row.status
  const rolled = next === 'active' && row.status !== 'active'
  return {
    ...row,
    status: next,
    next_charge_on: rolled ? '2027-01-01' : row.next_charge_on,
    overdue: next === 'active' && !rolled && row.overdue,
  }
}

const title = () =>
  screen.getByRole('heading', { level: 1, name: 'Subscriptions' })
const listSwitch = () => screen.getByRole('group', { name: 'List' })
// The switch changes the address, which the router commits in a transition, so wait for it before reading the list.
const switchList = async (
  user: ReturnType<typeof renderApp>['user'],
  name: 'Current' | 'Cancelled',
) => {
  const button = within(listSwitch()).getByRole('button', { name })
  await user.click(button)
  await waitFor(() => {
    expect(button).toHaveAttribute('aria-pressed', 'true')
  })
}

test('Pause greys the row as Paused below the active ones, drops it from the total and Upcoming, and keeps the count', async () => {
  const editing = subscriptionsEditing(board, changeStatus)
  server.use(signedInAs(), ...editing.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await user.click(screen.getByRole('button', { name: 'Pause Netflix' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Paused Netflix.')
  expect(editing.edits).toEqual([{ status: 'paused', seen_status: 'active' }])
  expect(rowOf('Netflix')).toHaveTextContent(
    'NetflixBills · shared with roommatesPaused9 Dec 202660,00 PLN / mo60,00 PLN',
  )
  expect(
    within(table())
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.firstElementChild?.firstElementChild?.textContent),
  ).toEqual(['OVH domain', 'iCloud+', 'Spotify', 'Zdrofit gym', 'Netflix'])
  expect(
    screen.getByRole('region', { name: 'Monthly equivalent' }),
  ).toHaveTextContent('Monthly equivalent41,97 PLN')
  expect(upcoming()).not.toHaveTextContent('Netflix')
  expect(screen.getByText('5 current')).toBeInTheDocument()
  // The row moved below the active ones; focus stays on its button, now Resume.
  expect(screen.getByRole('button', { name: 'Resume Netflix' })).toHaveFocus()
})

test('a double click on Pause sends one request', async () => {
  const editing = subscriptionsEditing(board, changeStatus)
  server.use(signedInAs(), ...editing.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await user.dblClick(screen.getByRole('button', { name: 'Pause Netflix' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Paused Netflix.')
  expect(editing.edits).toEqual([{ status: 'paused', seen_status: 'active' }])
})

test('Resume sends the next charge it showed, and the row turns Active on its rolled next charge', async () => {
  const editing = subscriptionsEditing(board, changeStatus)
  server.use(signedInAs(), ...editing.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await user.click(screen.getByRole('button', { name: 'Resume Zdrofit gym' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Resumed Zdrofit gym.Next charge 1 Jan 2027.',
  )
  expect(editing.edits).toEqual([
    {
      status: 'active',
      seen_status: 'paused',
      seen_next_charge_on: '2026-11-01',
    },
  ])
  expect(rowOf('Zdrofit gym')).toHaveTextContent(
    /^Zdrofit gymHealth · on hold until springActive1 Jan 2027in 27 days/,
  )
  // Active again and due within 30 days, so it joins Upcoming renewals.
  expect(upcoming()).toHaveTextContent('Zdrofit gymIn 27 days · 1 Jan 2027')
})

test('a Resume whose next charge moved elsewhere is refused, and the list reloads with the moved date', async () => {
  const moved = board.map((row) =>
    row.id === 15 ? { ...row, next_charge_on: '2026-11-20' } : row,
  )
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    http.patch('/api/subscriptions/:id', () => {
      server.use(subscriptionsListed(moved, totals))
      return HttpResponse.json<Problem>(
        {
          type: 'subscription-changed',
          title: 'This subscription changed meanwhile',
          status: 409,
        },
        { status: 409 },
      )
    }),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await user.click(screen.getByRole('button', { name: 'Resume Zdrofit gym' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Couldn’t resume Zdrofit gym.',
  )
  await waitFor(() => {
    expect(rowOf('Zdrofit gym')).toHaveTextContent('Paused20 Nov 2026')
  })
})

test('a status change that fails names the service and leaves the row', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed(board, totals),
    http.patch('/api/subscriptions/:id', () =>
      HttpResponse.json<Problem>(
        { type: 'about:blank', title: 'Server error', status: 500 },
        { status: 500 },
      ),
    ),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await user.click(screen.getByRole('button', { name: 'Pause Netflix' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Couldn’t pause Netflix.',
  )
  expect(rowOf('Netflix')).toHaveTextContent(/Active/)
})

test('Cancel subscription moves the row to Cancelled, lands on the title, and the switch keeps the list in the address', async () => {
  const editing = subscriptionsEditing(board, changeStatus)
  server.use(signedInAs(), ...editing.handlers)
  const { user, router } = renderApp('/subscriptions')
  await screen.findByRole('table')

  await user.click(
    within(table()).getByRole('button', { name: 'More actions for Netflix' }),
  )
  await user.click(
    screen.getByRole('menuitem', { name: 'Cancel subscription' }),
  )

  await waitFor(() => {
    expect(title()).toHaveFocus()
  })
  expect(editing.edits).toEqual([
    { status: 'cancelled', seen_status: 'active' },
  ])
  expect(screen.getByText('Cancelled Netflix.')).toBeInTheDocument()
  expect(screen.getByText('Netflix cancelled.')).toBeInTheDocument()
  expect(screen.getByText('4 current')).toBeInTheDocument()
  expect(within(table()).queryByText('Netflix')).not.toBeInTheDocument()

  await switchList(user, 'Cancelled')

  expect(router.state.location.search).toBe('?list=cancelled')
  expect(screen.getByText('1 cancelled')).toBeInTheDocument()
  expect(rowOf('Netflix')).toHaveTextContent(
    'NetflixBills · shared with roommatesCancelled—60,00 PLN / mo—',
  )
  // The summary and the right column still describe the current ones.
  expect(
    screen.getByRole('region', { name: 'Monthly equivalent' }),
  ).toHaveTextContent('Monthly equivalent41,97 PLN')

  await router.navigate(-1)

  expect(await screen.findByText('4 current')).toBeInTheDocument()
  expect(
    within(listSwitch()).getByRole('button', { name: 'Current' }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('the Cancelled list is A–Z; ⋯ offers Restore and Delete, and Restore brings the row back to Current', async () => {
  const editing = subscriptionsEditing(
    [
      ...board,
      subscription(21, 'Ł-Kino', { status: 'cancelled' }),
      subscription(22, 'HBO', {
        status: 'cancelled',
        next_charge_on: '2026-10-02',
      }),
    ],
    changeStatus,
  )
  server.use(signedInAs(), ...editing.handlers)
  const { user } = renderApp('/subscriptions?list=cancelled')
  await screen.findByRole('table')

  expect(screen.getByText('2 cancelled')).toBeInTheDocument()
  expect(
    within(table())
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.firstElementChild?.firstElementChild?.textContent),
  ).toEqual(['HBO', 'Ł-Kino'])
  expect(
    screen.queryByRole('button', { name: /^(Pause|Resume) / }),
  ).not.toBeInTheDocument()
  await user.click(
    within(table()).getByRole('button', { name: 'More actions for HBO' }),
  )
  expect(
    within(screen.getByRole('menu'))
      .getAllByRole('menuitem')
      .map((item) => item.textContent),
  ).toEqual(['Restore', 'Delete'])
  await user.click(screen.getByRole('menuitem', { name: 'Restore' }))

  await waitFor(() => {
    expect(title()).toHaveFocus()
  })
  expect(editing.edits).toEqual([
    {
      status: 'active',
      seen_status: 'cancelled',
      seen_next_charge_on: '2026-10-02',
    },
  ])
  expect(screen.getByRole('status')).toHaveTextContent(
    'Restored HBO.Next charge 1 Jan 2027.',
  )
  expect(screen.getByText('HBO restored.')).toBeInTheDocument()
  expect(screen.getByText('1 cancelled')).toBeInTheDocument()
  await switchList(user, 'Current')

  expect(rowOf('HBO')).toHaveTextContent(/^HBOActive1 Jan 2027/)
})

test('Restore brings one cancelled while paused back paused, outside the monthly equivalent', async () => {
  const editing = subscriptionsEditing(
    [
      ...board,
      subscription(23, 'Tidal', {
        status: 'cancelled',
        restores_to: 'paused',
        price: 2_399,
        next_charge_on: '2026-11-10',
      }),
    ],
    changeStatus,
  )
  server.use(signedInAs(), ...editing.handlers)
  const { user } = renderApp('/subscriptions')
  const summary = await screen.findByRole('region', {
    name: 'Monthly equivalent',
  })
  const monthly = summary.textContent
  await switchList(user, 'Cancelled')
  await user.click(
    within(table()).getByRole('button', { name: 'More actions for Tidal' }),
  )

  await user.click(screen.getByRole('menuitem', { name: 'Restore' }))

  await waitFor(() => {
    expect(title()).toHaveFocus()
  })
  expect(editing.edits).toEqual([
    { status: 'paused', seen_status: 'cancelled' },
  ])
  expect(screen.getByRole('status')).toHaveTextContent('Restored Tidal.')
  await switchList(user, 'Current')
  expect(rowOf('Tidal')).toHaveTextContent(/^TidalPaused10 Nov 2026/)
  expect(
    screen.getByRole('region', { name: 'Monthly equivalent' }).textContent,
  ).toBe(monthly)
})

test('an empty Cancelled list says so', async () => {
  server.use(signedInAs(), subscriptionsListed(board, totals))

  renderApp('/subscriptions?list=cancelled')

  expect(await screen.findByText('Nothing cancelled.')).toBeInTheDocument()
  expect(screen.getByText('0 cancelled')).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('with every subscription cancelled, Current says none is current, not that there are none', async () => {
  server.use(
    signedInAs(),
    subscriptionsListed([subscription(1, 'HBO', { status: 'cancelled' })]),
  )

  renderApp('/subscriptions')

  expect(
    await screen.findByRole('heading', {
      level: 2,
      name: 'No current subscriptions',
    }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('heading', { name: 'No subscriptions yet' }),
  ).not.toBeInTheDocument()
  expect(screen.getByText('0 current')).toBeInTheDocument()
})

test('on a phone ⋯ holds Pause or Resume and Mark as paid, and a cancelled row reads Cancelled and offers Restore and Delete', async () => {
  const editing = subscriptionsEditing(
    [...board, subscription(21, 'HBO', { status: 'cancelled' })],
    changeStatus,
  )
  server.use(signedInAs(), ...editing.handlers)
  const { user } = renderApp('/subscriptions')
  const phoneItems = async (name: string) => {
    const list = await screen.findByRole('list', { name: 'Subscriptions' })
    await user.click(
      within(list).getByRole('button', { name: `More actions for ${name}` }),
    )
    const items = within(screen.getByRole('menu'))
      .getAllByRole('menuitem')
      .map((item) => item.textContent)
    await user.keyboard('{Escape}')
    return items
  }

  expect(await phoneItems('OVH domain')).toEqual([
    'Pause',
    'Mark as paid',
    'Edit',
    'Cancel subscription',
    'Delete',
  ])
  expect(await phoneItems('Zdrofit gym')).toEqual([
    'Resume',
    'Edit',
    'Cancel subscription',
    'Delete',
  ])
  const list = screen.getByRole('list', { name: 'Subscriptions' })
  await user.click(
    within(list).getByRole('button', { name: 'More actions for Netflix' }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Pause' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Paused Netflix.')

  await switchList(user, 'Cancelled')

  const cancelled = within(
    screen.getByRole('list', { name: 'Subscriptions' }),
  ).getByRole('listitem')
  expect(spaced(cancelled.textContent)).toBe('HBOCancelled10,00 PLN / mo')
  expect(
    within(cancelled).queryByRole('button', { name: /^HBO/ }),
  ).not.toBeInTheDocument()
  expect(await phoneItems('HBO')).toEqual(['Restore', 'Delete'])
})

test('Pause is unavailable on an overdue row: it says to settle the charge first and sends nothing', async () => {
  const editing = subscriptionsEditing(board, changeStatus)
  server.use(signedInAs(), ...editing.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const hint =
    'Mark the overdue charge paid, or change its next charge, before pausing.'

  const pause = screen.getByRole('button', { name: 'Pause OVH domain' })
  expect(pause).toHaveAttribute('aria-disabled', 'true')
  expect(pause).toHaveAccessibleDescription(hint)
  await user.click(pause)

  expect(await screen.findByRole('status')).toHaveTextContent(hint)
  expect(editing.edits).toEqual([])
  expect(
    screen.getByRole('button', { name: 'Pause Netflix' }),
  ).not.toHaveAttribute('aria-disabled', 'true')
})

test('changing only notes leaves a concurrent price alone and checks the schedule', async () => {
  const editing = subscriptionsEditing(board, saveEdit)
  server.use(signedInAs(), ...editing.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  await openActions(user, 'Netflix', 'Edit')
  const dialog = within(
    screen.getByRole('dialog', { name: 'Edit subscription' }),
  )
  await user.clear(dialog.getByLabelText(/Notes/))
  await user.type(dialog.getByLabelText(/Notes/), 'Family')
  await user.click(dialog.getByRole('button', { name: 'Save' }))
  await waitFor(() => {
    expect(editing.edits).toHaveLength(1)
  })
  expect(editing.edits).toEqual([
    { notes: 'Family', seen_next_charge_on: '2026-12-09' },
  ])
})

test('Mark as paid shows the new currency on the row and blank form before a second press', async () => {
  const gym = subscription(1, 'Gym')
  const refused = subscriptionsPaying([gym], (row) => row, {
    refusal: {
      type: 'currency-changed',
      title: 'The ledger currency changed',
      currency: 'EUR',
      status: 409,
    },
  })
  server.use(signedInAs(), ...refused.handlers)
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  await openActions(user, 'Gym', 'Mark as paid')

  expect(await screen.findByRole('status')).toHaveTextContent(
    /currency changed to EUR/,
  )
  expect(rowOf('Gym')).toHaveTextContent('10,00 EUR')
  expect(card()).toHaveTextContent('EUR')
  expect(refused.sent).toEqual([
    { charge_on: '2026-12-05', seen_price: 1_000, seen_currency: 'PLN' },
  ])
  const accepted = subscriptionsPaying([gym], (row) => ({
    ...row,
    next_charge_on: '2027-01-05',
  }))
  server.use(
    ...accepted.handlers,
    signedInAs({ currency: 'EUR', currency_locked: true }),
  )
  await openActions(user, 'Gym', 'Mark as paid')
  expect(await screen.findByRole('button', { name: 'Undo' })).toBeVisible()
  expect(accepted.sent).toEqual([
    { charge_on: '2026-12-05', seen_price: 1_000, seen_currency: 'EUR' },
  ])
})
