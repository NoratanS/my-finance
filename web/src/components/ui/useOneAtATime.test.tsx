import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { components } from '@/api/schema'
import { expect, test } from 'vitest'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { budget, budgetsListed } from '@/test/budgetHandlers'
import { type Session, signedInAs, signedOut } from '@/test/sessionHandlers'
import {
  subscription,
  subscriptionsListed,
  type Subscription,
} from '@/test/subscriptionHandlers'
import {
  type Tag,
  tag,
  tagDetailShown,
  tagGroup,
  tagsListed,
} from '@/test/tagHandlers'
import {
  row,
  type Transaction,
  transactionPage,
} from '@/test/transactionHandlers'

// Each form, double-clicked in one tick: a pending flag from render would still read false for the second click.
const clickTwiceAtOnce = (button: HTMLElement) => {
  act(() => {
    button.click()
    button.click()
  })
}

// Counts the requests a handler answers, answering each with `body`.
function counted(
  method: 'post' | 'patch' | 'put',
  path: string,
  body: () => Response,
) {
  const calls = { count: 0 }
  server.use(
    http[method](path, () => {
      calls.count += 1
      return body()
    }),
  )
  return calls
}

// Once the first request has arrived, a second sent with it would have too; a pause lets a straggler show.
async function expectSentOnce(calls: { count: number }) {
  await waitFor(() => {
    expect(calls.count).toBeGreaterThan(0)
  })
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  expect(calls.count).toBe(1)
}

const marta: Session = {
  id: 1,
  email: 'marta@example.com',
  admin: false,
  currency: 'PLN',
  currency_locked: false,
  time_zone: 'Europe/Warsaw',
  accent: '#7fb0ff',
}

test('Save transaction, clicked twice at once, saves once', async () => {
  const rent = row(1, 'Rent', { amount: 210000 })
  server.use(
    signedInAs({ currency_locked: true }),
    tagsListed([]),
    http.get('/api/transaction_months', () =>
      HttpResponse.json<string[]>(['2026-10']),
    ),
    http.get('/api/transactions', () =>
      HttpResponse.json(transactionPage([rent])),
    ),
  )
  const saves = counted('post', '/api/transactions', () =>
    HttpResponse.json<Transaction>(rent, { status: 201 }),
  )
  const { user } = renderApp('/transactions')
  await user.click(
    await screen.findByRole('button', { name: 'Add transaction' }),
  )
  const dialog = screen.getByRole('dialog', { name: 'Add transaction' })
  await user.type(within(dialog).getByLabelText('Amount'), '12')

  clickTwiceAtOnce(
    within(dialog).getByRole('button', { name: 'Save transaction' }),
  )

  await waitFor(() => {
    expect(dialog).not.toBeVisible()
  })
  expect(saves.count).toBe(1)
})

test('Create tag, clicked twice at once, creates once', async () => {
  const cinema = tag(4, 'Cinema')
  server.use(signedInAs(), tagsListed([tag(2, 'Groceries')]))
  const saves = counted('post', '/api/tags', () =>
    HttpResponse.json<Tag>(cinema, { status: 201 }),
  )
  const { user } = renderApp('/tags')
  await user.click(await screen.findByRole('button', { name: 'New tag' }))
  const dialog = screen.getByRole('dialog', { name: 'New tag' })
  await user.type(within(dialog).getByLabelText('Name'), 'Cinema')

  clickTwiceAtOnce(within(dialog).getByRole('button', { name: 'Create tag' }))

  await waitFor(() => {
    expect(dialog).not.toBeVisible()
  })
  expect(saves.count).toBe(1)
})

test('Create budget, clicked twice at once, creates once', async () => {
  const groceries = tag(1, 'Groceries')
  server.use(
    signedInAs(),
    tagsListed([groceries]),
    budgetsListed({ active: [budget(2, groceries, 50_000)] }),
  )
  const saves = counted('post', '/api/budgets', () =>
    HttpResponse.json(budget(3, groceries, 1_200), { status: 201 }),
  )
  const { user } = renderApp('/budgets')
  await screen.findByRole('article', { name: 'Groceries' })
  await user.click(screen.getByRole('button', { name: 'New budget' }))
  const dialog = screen.getByRole('dialog', { name: 'New budget' })
  await user.selectOptions(within(dialog).getByLabelText('Tag'), 'Groceries')
  await user.type(within(dialog).getByLabelText('Limit'), '12')

  clickTwiceAtOnce(
    within(dialog).getByRole('button', { name: 'Create budget' }),
  )

  await expectSentOnce(saves)
})

test('Add subscription, clicked twice at once, adds once', async () => {
  const netflix = subscription(1, 'Netflix')
  server.use(signedInAs(), tagsListed([]), subscriptionsListed([netflix]))
  const saves = counted('post', '/api/subscriptions', () =>
    HttpResponse.json<Subscription>(subscription(2, 'Disney+'), {
      status: 201,
    }),
  )
  const { user } = renderApp('/subscriptions')
  await screen.findByRole('table')
  const form = screen.getByRole('form', { name: 'Add subscription' })
  await user.type(within(form).getByLabelText('Service'), 'Disney+')
  await user.type(within(form).getByLabelText('Price'), '37,99')

  clickTwiceAtOnce(
    within(form).getByRole('button', { name: 'Add subscription' }),
  )

  await expectSentOnce(saves)
})

test('Create group, clicked twice at once, creates once', async () => {
  server.use(signedInAs(), tagsListed([tag(2, 'Groceries')]))
  const saves = counted('post', '/api/tag_groups', () =>
    HttpResponse.json(tagGroup(5, 'People'), { status: 201 }),
  )
  const { user } = renderApp('/tags')
  await user.click(await screen.findByRole('button', { name: 'New group' }))
  const dialog = screen.getByRole('dialog', { name: 'New group' })
  await user.type(within(dialog).getByLabelText('Name'), 'People')

  clickTwiceAtOnce(within(dialog).getByRole('button', { name: 'Create group' }))

  await expectSentOnce(saves)
})

// Opens a menu item of the tag's details, Restaurant's.
async function openTagAction(item: string) {
  const restaurant = tag(7, 'Restaurant', { colour: 'sky' })
  server.use(signedInAs(), tagsListed([restaurant]), tagDetailShown())
  const saves = counted('patch', '/api/tags/:id', () =>
    HttpResponse.json<Tag>(restaurant),
  )
  const { user } = renderApp('/tags?tag=7')
  const details = await screen.findByRole('complementary', {
    name: 'Tag details: Restaurant',
  })
  await user.click(
    await within(details).findByRole('button', {
      name: 'More actions for Restaurant: rename, change colour, merge, delete',
    }),
  )
  await user.click(screen.getByRole('menuitem', { name: item }))
  return { user, saves }
}

test('Save name on a tag, clicked twice at once, renames once', async () => {
  const { user, saves } = await openTagAction('Rename')
  const dialog = screen.getByRole('dialog', { name: 'Rename tag' })
  await user.type(within(dialog).getByLabelText('Name'), 's')

  clickTwiceAtOnce(within(dialog).getByRole('button', { name: 'Save name' }))

  await expectSentOnce(saves)
})

test('Save colour, clicked twice at once, saves once', async () => {
  const { user, saves } = await openTagAction('Change colour')
  const dialog = screen.getByRole('dialog', { name: 'Colour for “Restaurant”' })
  await user.click(within(dialog).getByRole('button', { name: 'No colour' }))

  clickTwiceAtOnce(within(dialog).getByRole('button', { name: 'Save colour' }))

  await expectSentOnce(saves)
})

test.each(['Currency', 'Time zone'])(
  'Save on %s, clicked twice at once, saves once',
  async (name) => {
    server.use(signedInAs())
    const saves = counted('patch', '/api/account', () =>
      HttpResponse.json<Session>(marta),
    )
    const { user } = renderApp('/settings')
    const ledger = await screen.findByRole('region', { name: 'Ledger' })
    const form = within(ledger).getByRole('form', { name })
    const field = within(form).getByLabelText(name)
    await user.selectOptions(
      field,
      name === 'Currency' ? 'EUR · Euro' : 'Pacific/Auckland (UTC+13:00)',
    )

    clickTwiceAtOnce(within(form).getByRole('button', { name: 'Save' }))

    await expectSentOnce(saves)
  },
)

test('Change password, clicked twice at once, changes it once', async () => {
  server.use(signedInAs())
  const saves = counted('patch', '/api/password', () =>
    HttpResponse.json<Session>(marta),
  )
  const { user } = renderApp('/settings')
  const password = await screen.findByRole('region', { name: 'Password' })
  await user.type(
    within(password).getByLabelText('Current password'),
    'correct horse battery',
  )
  await user.type(
    within(password).getByLabelText('New password'),
    'winter lights on the river',
  )

  clickTwiceAtOnce(
    within(password).getByRole('button', { name: 'Change password' }),
  )

  await expectSentOnce(saves)
})

test('Create invite link, clicked twice at once, creates one', async () => {
  server.use(
    signedInAs({ admin: true }),
    http.get('/api/users', () => HttpResponse.json([])),
    http.get('/api/invites', () => HttpResponse.json([])),
  )
  const saves = counted('post', '/api/invites', () =>
    HttpResponse.json<components['schemas']['CreatedInvite']>(
      {
        id: 1,
        email: 'piotr@example.com',
        expires_at: '2026-11-17T12:00:00.000Z',
        token: 'q7Kx2mPa9LrT',
      },
      { status: 201 },
    ),
  )
  const { user } = renderApp('/settings')
  await user.type(
    await screen.findByLabelText('Their email'),
    'piotr@example.com',
  )

  clickTwiceAtOnce(screen.getByRole('button', { name: 'Create invite link' }))

  await expectSentOnce(saves)
})

test('Sign in, clicked twice at once, signs in once', async () => {
  server.use(signedOut())
  const saves = counted('post', '/api/session', () =>
    HttpResponse.json<Session>(marta, { status: 201 }),
  )
  const { user } = renderApp('/sign-in')
  await user.type(await screen.findByLabelText('Email'), 'marta@example.com')
  await user.type(screen.getByLabelText('Password'), 'correct horse battery')

  clickTwiceAtOnce(screen.getByRole('button', { name: 'Sign in' }))

  await expectSentOnce(saves)
})

test('Create account, clicked twice at once, creates one', async () => {
  server.use(
    signedOut(),
    http.get('/api/signup', () =>
      HttpResponse.json({
        email: 'piotr@example.com',
        status: 'pending',
        expires_at: '2026-11-17T12:00:00.000Z',
      }),
    ),
  )
  const saves = counted('post', '/api/signup', () =>
    HttpResponse.json<Session>(marta, { status: 201 }),
  )
  const { user } = renderApp('/signup/piotrs-token')
  await user.type(
    await screen.findByLabelText('Password'),
    'tea before the long walk',
  )

  clickTwiceAtOnce(screen.getByRole('button', { name: 'Create account' }))

  await expectSentOnce(saves)
})

test('Save password from a reset link, clicked twice at once, saves once', async () => {
  server.use(
    signedOut(),
    http.get('/api/password_reset', () =>
      HttpResponse.json({ email: 'marta@example.com' }),
    ),
  )
  const saves = counted('patch', '/api/password_reset', () =>
    HttpResponse.json<Session>(marta),
  )
  const { user } = renderApp('/reset/martas-token')
  await user.type(
    await screen.findByLabelText('New password'),
    'a long and quiet evening',
  )

  clickTwiceAtOnce(screen.getByRole('button', { name: 'Save password' }))

  await expectSentOnce(saves)
})
