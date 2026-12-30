import { act, screen } from '@testing-library/react'
import { expect, onTestFinished, test, vi } from 'vitest'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'

// Tags' code arrives only when the test lets it.
const tagsCode = vi.hoisted(() => {
  const code = { arrive: () => {}, promise: Promise.resolve() }
  code.promise = new Promise<void>((arrive) => {
    code.arrive = arrive
  })
  return code
})
vi.mock('@/features/tags/TagsPage', async () => {
  await tagsCode.promise
  return { TagsPage: () => <h1>Tags</h1> }
})

// A deploy between page loads leaves the old Settings chunk gone: its import rejects.
vi.mock('@/features/settings/SettingsPage', () => {
  throw new TypeError('Failed to fetch dynamically imported module')
})

test('a page whose code fails to load offers a reload inside the shell', async () => {
  server.use(signedInAs())
  const { user } = renderApp('/settings')

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('This page didn’t load.')
  expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()

  // jsdom can't reload, so the click meets a stand-in location.
  const reload = vi.fn()
  vi.stubGlobal('location', { reload })
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  await user.click(screen.getByRole('button', { name: 'Reload' }))
  expect(reload).toHaveBeenCalledOnce()
})

test('moving to a page whose code is still on its way shows a skeleton in its place', async () => {
  server.use(signedInAs())
  const { router } = renderApp('/')
  await screen.findByRole('heading', { name: 'Dashboard' })

  await act(() => router.navigate('/tags'))

  expect(await screen.findByText('Loading page')).toBeInTheDocument()
  expect(
    screen.queryByRole('heading', { name: 'Dashboard' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()

  tagsCode.arrive()

  expect(
    await screen.findByRole('heading', { name: 'Tags' }),
  ).toBeInTheDocument()
})
