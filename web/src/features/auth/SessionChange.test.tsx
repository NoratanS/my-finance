import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, onTestFinished, test, vi } from 'vitest'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { type Session, signedInAs, signedOut } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'
import { row, transactionPage } from '@/test/transactionHandlers'

function otherTab() {
  const channel = new BroadcastChannel('session')
  onTestFinished(() => {
    channel.close()
  })
  return channel
}

async function openDraft() {
  server.use(
    signedInAs({ currency_locked: true }),
    tagsListed([]),
    http.get('/api/transaction_months', () =>
      HttpResponse.json<string[]>(['2026-10']),
    ),
    http.get('/api/transactions', () =>
      HttpResponse.json(transactionPage([row(1, 'Marta’s rent')])),
    ),
  )
  const app = renderApp('/transactions')
  expect(await screen.findByRole('table')).toHaveTextContent('Marta’s rent')
  await app.user.click(screen.getByRole('button', { name: 'Add transaction' }))
  const dialog = screen.getByRole('dialog', { name: 'Add transaction' })
  await app.user.type(
    within(dialog).getByLabelText(/Description/),
    'Private draft',
  )
  return app
}

const otherUser = () =>
  signedInAs({
    email: 'piotr@example.com',
    currency_locked: true,
    currency: 'EUR',
  })

async function expectFreshScreen() {
  expect(
    await screen.findByRole('button', { name: /piotr@example\.com/ }),
  ).toBeVisible()
  expect(screen.queryAllByText(/Marta’s rent/)).toHaveLength(0)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByDisplayValue('Private draft')).not.toBeInTheDocument()
}

test('a session refresh discards the old ledger and draft even if the new list fails', async () => {
  const { queryClient } = await openDraft()
  const oldQueries = queryClient.getQueryCache().getAll()
  server.use(
    otherUser(),
    http.get(
      '/api/transactions',
      () => new HttpResponse(null, { status: 500 }),
    ),
  )

  await queryClient.refetchQueries(sessionQueries.current())

  await expectFreshScreen()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t load transactions.',
  )
  for (const oldQuery of oldQueries) {
    expect(queryClient.getQueryCache().getAll()).not.toContain(oldQuery)
  }
})

test.each(['focus', 'visibilitychange'])(
  'without BroadcastChannel, %s checks who owns the session',
  async (event) => {
    vi.stubGlobal('BroadcastChannel', undefined)
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    await openDraft()
    server.use(
      otherUser(),
      http.get('/api/transactions', () =>
        HttpResponse.json(transactionPage([row(2, 'Piotr’s train')])),
      ),
    )

    act(() => {
      if (event === 'focus') window.dispatchEvent(new Event('focus'))
      else
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
    })

    await expectFreshScreen()
    expect(await screen.findByRole('table')).toHaveTextContent('Piotr’s train')
  },
)

test('signing out in another tab dismisses an open draft', async () => {
  const channel = otherTab()
  await openDraft()
  server.use(signedOut())

  channel.postMessage('sign-out')

  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('signing in and out notifies other tabs without sharing the account', async () => {
  const channel = otherTab()
  const changes: unknown[] = []
  channel.onmessage = (event) => changes.push(event.data)
  server.use(
    http.post('/api/session', () =>
      HttpResponse.json<Session>(
        {
          email: 'marta@example.com',
          admin: false,
          currency: 'PLN',
          currency_locked: false,
          time_zone: 'Europe/Warsaw',
        },
        { status: 201 },
      ),
    ),
    http.delete('/api/session', () => new HttpResponse(null, { status: 204 })),
  )
  const { user } = renderApp('/sign-in')
  await user.type(await screen.findByLabelText('Email'), 'marta@example.com')
  await user.type(screen.getByLabelText('Password'), 'a long passphrase')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  await user.click(await screen.findByRole('button', { name: /account menu/ }))
  await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))

  await screen.findByRole('heading', { name: 'Sign in' })
  await waitFor(() => {
    expect(changes).toEqual(['sign-in', 'sign-out'])
  })
})

test('another tab’s sign-out clears the screen even if the API goes offline', async () => {
  const channel = otherTab()
  const { queryClient } = await openDraft()
  server.use(http.get('/api/session', () => HttpResponse.error()))

  channel.postMessage('sign-out')

  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
})

test('another tab’s sign-in switches the open ledger and the new session still refreshes', async () => {
  const channel = otherTab()
  const { queryClient } = await openDraft()
  server.use(
    otherUser(),
    http.get('/api/transactions', () =>
      HttpResponse.json(transactionPage([row(2, 'Piotr’s train')])),
    ),
  )

  channel.postMessage('sign-in')

  await expectFreshScreen()
  expect(await screen.findByRole('table')).toHaveTextContent('Piotr’s train')
  server.use(signedOut())
  await queryClient.refetchQueries(sessionQueries.current())
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('a session refresh for the same account keeps the open draft', async () => {
  const { queryClient } = await openDraft()
  server.use(signedInAs({ currency_locked: true, time_zone: 'Europe/London' }))

  await queryClient.refetchQueries(sessionQueries.current())

  const dialog = screen.getByRole('dialog', { name: 'Add transaction' })
  expect(within(dialog).getByLabelText(/Description/)).toHaveValue(
    'Private draft',
  )
})
