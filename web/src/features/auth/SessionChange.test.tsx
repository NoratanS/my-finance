import { act, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { expect, onTestFinished, test, vi } from 'vitest'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { backupRestoredState } from '@/features/settings/RestoreDialog'
import { tagQueries } from '@/features/tags/tagQueries'
import { emptyBackup } from '@/test/emptyBackup'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import {
  type Problem,
  type Session,
  signedInAs,
  signedOut,
} from '@/test/sessionHandlers'
import { tag, tagsListed } from '@/test/tagHandlers'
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
    id: 2,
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
          id: 1,
          email: 'marta@example.com',
          admin: false,
          currency: 'PLN',
          currency_locked: false,
          time_zone: 'Europe/Warsaw',
          accent: '#7fb0ff',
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

test('a refused draft reloads the actual account without replaying the save', async () => {
  const { user } = await openDraft()
  const accounts: (string | null)[] = []
  server.use(
    otherUser(),
    http.post('/api/transactions', ({ request }) => {
      accounts.push(request.headers.get('X-Account-Id'))
      return HttpResponse.json<Problem>(
        { type: 'account-changed', title: 'Account changed', status: 409 },
        { status: 409 },
      )
    }),
    http.get('/api/transactions', () =>
      HttpResponse.json(transactionPage([row(2, 'Piotr’s train')])),
    ),
  )
  const dialog = within(screen.getByRole('dialog', { name: 'Add transaction' }))
  await user.type(dialog.getByLabelText('Amount'), '12')
  await user.click(dialog.getByRole('button', { name: 'Save transaction' }))

  await expectFreshScreen()
  expect(await screen.findByText(/Nothing was saved/)).toBeVisible()
  expect(accounts).toEqual(['1'])
})

test('a refused download checks the session and never retries against the new ledger', async () => {
  const accounts: (string | null)[] = []
  server.use(
    signedInAs(),
    http.get('/api/backup', ({ request }) => {
      accounts.push(request.headers.get('X-Account-Id'))
      server.use(otherUser())
      return HttpResponse.json<Problem>(
        { type: 'account-changed', title: 'Account changed', status: 409 },
        { status: 409 },
      )
    }),
  )
  const { user } = renderApp('/settings', { retries: true })

  await user.click(await screen.findByRole('button', { name: 'Download CSV' }))

  await expectFreshScreen()
  expect(await screen.findByText(/Nothing was saved/)).toBeVisible()
  expect(accounts).toEqual(['1'])
})

test('a late settings save cannot bring back the previous account', async () => {
  let finish: () => void = () => undefined
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  server.use(
    signedInAs(),
    http.patch('/api/account', async () => {
      await pending
      return HttpResponse.json<Session>({
        id: 1,
        email: 'marta@example.com',
        admin: false,
        currency: 'EUR',
        currency_locked: false,
        time_zone: 'Europe/Warsaw',
        accent: '#7fb0ff',
      })
    }),
  )
  const { user, queryClient } = renderApp('/settings')
  const form = within(await screen.findByRole('form', { name: 'Currency' }))
  await user.selectOptions(form.getByLabelText('Currency'), 'EUR · Euro')
  await user.click(form.getByRole('button', { name: 'Save' }))
  const [save] = queryClient.getMutationCache().getAll()
  server.use(otherUser())
  await queryClient.refetchQueries(sessionQueries.current())
  await expectFreshScreen()

  finish()
  await waitFor(() => {
    expect(save?.state.status).toBe('success')
  })
  expect(
    queryClient.getQueryData(sessionQueries.current().queryKey)?.email,
  ).toBe('piotr@example.com')
})

// A request the test answers when it chooses, after the session has moved on.
function held() {
  let answer: () => void = () => undefined
  const until = new Promise<void>((resolve) => {
    answer = resolve
  })
  return {
    until,
    answer: () => {
      answer()
    },
  }
}

test('a refused save leaves the old ledger even when the session can’t be read', async () => {
  const { user, queryClient } = await openDraft()
  server.use(
    http.get('/api/session', () => HttpResponse.error()),
    http.post('/api/transactions', () =>
      HttpResponse.json<Problem>(
        { type: 'account-changed', title: 'Account changed', status: 409 },
        { status: 409 },
      ),
    ),
  )
  const dialog = within(screen.getByRole('dialog', { name: 'Add transaction' }))
  await user.type(dialog.getByLabelText('Amount'), '12')
  await user.click(dialog.getByRole('button', { name: 'Save transaction' }))

  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(screen.queryAllByText(/Marta’s rent/)).toHaveLength(0)
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
})

test('a refused save doesn’t wait for a session read already under way', async () => {
  const { user, queryClient } = await openDraft()
  server.use(
    http.get(
      '/api/session',
      async () => {
        await delay('infinite')
      },
      { once: true },
    ),
    http.get('/api/session', () => HttpResponse.error()),
    http.post('/api/transactions', () =>
      HttpResponse.json<Problem>(
        { type: 'account-changed', title: 'Account changed', status: 409 },
        { status: 409 },
      ),
    ),
  )
  void queryClient.refetchQueries(sessionQueries.current())
  const dialog = within(screen.getByRole('dialog', { name: 'Add transaction' }))
  await user.type(dialog.getByLabelText('Amount'), '12')
  await user.click(dialog.getByRole('button', { name: 'Save transaction' }))

  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('another account doesn’t inherit the search text', async () => {
  const asked: string[] = []
  server.use(
    signedInAs({ currency_locked: true }),
    tagsListed([]),
    http.get('/api/transaction_months', () => HttpResponse.json<string[]>([])),
    http.get('/api/transactions', ({ request }) => {
      asked.push(
        `${String(request.headers.get('X-Account-Id'))}${new URL(request.url).search}`,
      )
      return HttpResponse.json(transactionPage([row(1, 'Rent')]))
    }),
  )
  const { queryClient, router } = renderApp(
    '/transactions?period=all&q=private',
  )
  await screen.findByRole('table')
  server.use(otherUser())

  await queryClient.refetchQueries(sessionQueries.current())

  expect(
    await screen.findByRole('button', { name: /piotr@example\.com/ }),
  ).toBeVisible()
  expect(await screen.findByRole('table')).toBeVisible()
  expect(router.state.location.search).toBe('')
  expect(screen.queryByDisplayValue('private')).not.toBeInTheDocument()
  const theirs = asked.filter((request) => request.startsWith('2'))
  expect(theirs).not.toHaveLength(0)
  expect(theirs.join()).not.toContain('private')
})

test('Back doesn’t bring an earlier search to the next account', async () => {
  const { queryClient, router } = await openDraft()
  await act(() => router.navigate('/transactions?period=all&q=private'))
  await act(() => router.navigate('/transactions?period=all'))
  server.use(otherUser())
  await queryClient.refetchQueries(sessionQueries.current())
  await expectFreshScreen()

  await act(() => router.navigate(-1))

  expect(router.state.location.pathname).toBe('/transactions')
  expect(router.state.location.search).toBe('')
})

test('a notice for the previous account isn’t shown to the next one', async () => {
  server.use(signedInAs())
  const { queryClient, router } = renderApp('/')
  await screen.findByRole('heading', { name: 'Dashboard' })
  await act(() => router.navigate('/', { state: backupRestoredState }))
  expect(await screen.findByText('Backup restored.')).toBeVisible()
  server.use(otherUser())

  await queryClient.refetchQueries(sessionQueries.current())

  await expectFreshScreen()
  expect(screen.queryByText('Backup restored.')).not.toBeInTheDocument()
})

test('a refused save that finds the session ended says so', async () => {
  const { router } = await openDraft()
  server.use(signedOut())

  act(() => {
    window.dispatchEvent(new Event('account-changed'))
  })

  await screen.findByRole('heading', { name: 'Sign in' })
  await waitFor(() => {
    expect(router.state.navigation.state).toBe('idle')
  })
  expect(screen.getByRole('status')).toHaveTextContent('Your session ended.')
})

test.each(['signs out', 'switches account'])(
  'a download still being prepared isn’t saved once the user %s',
  async (change) => {
    const saved = vi.spyOn(URL, 'createObjectURL')
    onTestFinished(() => {
      saved.mockRestore()
    })
    const backup = held()
    server.use(
      signedInAs(),
      http.get('/api/backup', async () => {
        await backup.until
        return HttpResponse.json(emptyBackup)
      }),
      http.delete(
        '/api/session',
        () => new HttpResponse(null, { status: 204 }),
      ),
    )
    const { user, queryClient } = renderApp('/settings')
    await user.click(
      await screen.findByRole('button', { name: 'Download CSV' }),
    )
    const [download] = queryClient.getMutationCache().getAll()
    if (change === 'signs out') {
      await user.click(screen.getByRole('button', { name: /account menu/ }))
      await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))
      await screen.findByRole('heading', { name: 'Sign in' })
    } else {
      server.use(otherUser())
      await queryClient.refetchQueries(sessionQueries.current())
      await expectFreshScreen()
    }

    backup.answer()

    await waitFor(() => {
      expect(download?.state.status).not.toBe('pending')
    })
    expect(saved).not.toHaveBeenCalled()
  },
)

test('a tag created by the previous account never joins the next one’s list', async () => {
  const creation = held()
  const { user, queryClient } = await openDraft()
  server.use(
    http.post('/api/tags', async () => {
      await creation.until
      return HttpResponse.json(tag(9, 'Marta’s secret'), { status: 201 })
    }),
  )
  const dialog = within(screen.getByRole('dialog', { name: 'Add transaction' }))
  await user.type(
    dialog.getByRole('combobox', { name: /Tags/ }),
    'Marta’s secret',
  )
  await user.click(await dialog.findByRole('option', { name: /^Create / }))
  const create = queryClient.getMutationCache().getAll().at(-1)
  server.use(otherUser(), tagsListed([tag(1, 'Piotr’s own')]))
  await queryClient.refetchQueries(sessionQueries.current())
  await expectFreshScreen()
  await queryClient.query(tagQueries.list())
  server.use(http.get('/api/tags', () => HttpResponse.error()))

  creation.answer()

  await waitFor(() => {
    expect(create?.state.status).toBe('success')
  })
  expect(
    queryClient
      .getQueryData(tagQueries.list().queryKey)
      ?.data.map(({ name }) => name),
  ).toEqual(['Piotr’s own'])
})
