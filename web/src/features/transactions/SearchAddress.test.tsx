import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'
import {
  row,
  type TransactionPage,
  transactionPage,
} from '@/test/transactionHandlers'

const rent = row(1, 'Rent', { amount: 210000 })

// Every list request's query, in order.
let asked: string[] = []
beforeEach(() => {
  asked = []
  server.use(
    signedInAs({ currency_locked: true }),
    tagsListed([]),
    http.get('/api/transaction_months', () =>
      HttpResponse.json<string[]>(['2026-10']),
    ),
    http.get('/api/transactions', ({ request }) => {
      asked.push(new URL(request.url).searchParams.toString())
      return HttpResponse.json<TransactionPage>(transactionPage([rent]))
    }),
  )
})

// Opens the page on `path`, once its list has loaded.
const openAt = async (path: string) => {
  const app = renderApp(path)
  await screen.findByRole('region', { name: 'Totals for these filters' })
  return {
    ...app,
    // Letters with no pause between them, as a fast typist sends them.
    user: userEvent.setup({ delay: null }),
    box: () => screen.getByLabelText('Search descriptions'),
  }
}

function controlSearchDelay() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })
}

test('a letter typed while Back lands leaves the address at the Back target', async () => {
  const { user, router, box } = await openAt('/transactions')
  await user.click(screen.getByRole('button', { name: 'Income' }))
  // Rendered, not only routed, so the letters are typed on the Income page.
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Income' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  controlSearchDelay()
  // Back has started (the router is loading it), and a letter arrives before it lands.
  const back = router.navigate(-1)
  expect(router.state.navigation.state).toBe('loading')
  fireEvent.change(box(), { target: { value: 'z' } })
  await act(() => back)
  await act(() => vi.advanceTimersByTimeAsync(250))

  expect(router.state.location.search).toBe('')
  expect(box()).toHaveValue('')
})

test('Enter pressed while Back lands doesn’t write the search over the Back target', async () => {
  const { user, router, box } = await openAt('/transactions')
  await user.click(screen.getByRole('button', { name: 'Income' }))
  // Rendered, not only routed, so the letters are typed on the Income page.
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Income' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
  controlSearchDelay()
  fireEvent.change(box(), { target: { value: 'z' } })

  const back = router.navigate(-1)
  expect(router.state.navigation.state).toBe('loading')
  fireEvent.keyDown(box(), { key: 'Enter' })
  await act(() => back)
  await act(() => vi.advanceTimersByTimeAsync(250))

  expect(router.state.location.search).toBe('')
  expect(box()).toHaveValue('')
})

test('five quick letters write the address once and ask for the list once', async () => {
  const { user, router, box } = await openAt('/transactions')
  const writes: string[] = []
  let shown = router.state.location
  const unsubscribe = router.subscribe(({ location }) => {
    if (location !== shown) writes.push(location.search)
    shown = location
  })
  const before = asked.length

  await user.type(box(), 'zabka')
  expect(router.state.location.search).toBe('')

  await waitFor(() => {
    expect(router.state.location.search).toBe('?q=zabka')
  })
  await waitFor(() => {
    expect(asked.slice(before)).toEqual(['q=zabka'])
  })
  unsubscribe()
  expect(writes).toEqual(['?q=zabka'])
  expect(box()).toHaveValue('zabka')
})

test('Enter writes the search at once', async () => {
  const { user, router, box } = await openAt('/transactions')

  await user.type(box(), 'rent{Enter}')

  expect(router.state.location.search).toBe('?q=rent')
})

test('leaving the box writes the search at once', async () => {
  const { user, router, box } = await openAt('/transactions')

  await user.type(box(), 'rent')
  await user.tab()

  expect(router.state.location.search).toBe('?q=rent')
})

test('Clear right after typing keeps the search cleared', async () => {
  const { router, box } = await openAt('/transactions?kind=income')

  controlSearchDelay()
  fireEvent.change(box(), { target: { value: 'z' } })
  await act(() => router.navigate('/transactions'))
  await act(() => vi.advanceTimersByTimeAsync(250))

  expect(router.state.location.search).toBe('')
  expect(box()).toHaveValue('')
})
