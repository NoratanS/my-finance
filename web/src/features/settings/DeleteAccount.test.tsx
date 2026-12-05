import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, onTestFinished, test, vi } from 'vitest'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { type Problem, signedInAs } from '@/test/sessionHandlers'
import { tooManyAttempts } from '@/test/tooManyAttempts'

const wrongPassword = () =>
  HttpResponse.json<Problem>(
    {
      type: 'about:blank',
      title: 'Check the highlighted fields',
      status: 422,
      errors: { current_password: ['That’s not your current password.'] },
    },
    { status: 422 },
  )

const openDialog = async (user: ReturnType<typeof renderApp>['user']) => {
  const section = await screen.findByRole('region', { name: 'Delete account' })
  await user.click(
    within(section).getByRole('button', { name: 'Delete account' }),
  )
  return screen.getByRole('alertdialog', { name: 'Delete your account?' })
}

const confirmWith = async (
  user: ReturnType<typeof renderApp>['user'],
  dialog: HTMLElement,
  password: string,
) => {
  await user.type(within(dialog).getByLabelText('Current password'), password)
  await user.click(
    within(dialog).getByRole('button', { name: 'Delete account' }),
  )
}

test('a member’s last section offers to delete the account, after Your data', async () => {
  server.use(signedInAs())
  renderApp('/settings')

  const section = await screen.findByRole('region', { name: 'Delete account' })

  expect(section).toHaveTextContent(
    'Deletes your account and everything in your ledger. It can’t be undone, so download a backup first.',
  )
  const sections = screen.getAllByRole('region')
  expect(sections.at(-1)).toBe(section)
  expect(sections.at(-2)).toHaveAccessibleName('Your data')
})

test('the admin has no Delete account section', async () => {
  server.use(signedInAs({ admin: true }))
  renderApp('/settings')

  expect(
    await screen.findByRole('heading', { name: 'Admin' }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('region', { name: 'Delete account' }),
  ).not.toBeInTheDocument()
})

test('the dialog says what goes and asks for the current password', async () => {
  server.use(signedInAs())
  const { user } = renderApp('/settings')

  const dialog = await openDialog(user)

  expect(dialog).toHaveAccessibleDescription(
    'Your transactions, tags, budgets, subscriptions and insights are deleted with it. This can’t be undone.',
  )
  expect(within(dialog).getByLabelText('Current password')).toBeVisible()
})

test('deleting with the right password lands on sign in, which says the account is gone', async () => {
  let sent: unknown
  server.use(
    signedInAs(),
    http.delete('/api/account', async ({ request }) => {
      sent = await request.json()
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { queryClient, router, user } = renderApp('/settings')

  await confirmWith(user, await openDialog(user), 'correct horse battery')

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Your account and its data were deleted.',
  )
  expect(router.state.location.pathname).toBe('/sign-in')
  expect(sent).toEqual({ current_password: 'correct horse battery' })
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
})

test('Enter in the password field confirms', async () => {
  server.use(
    signedInAs(),
    http.delete('/api/account', () => new HttpResponse(null, { status: 204 })),
  )
  const { router, user } = renderApp('/settings')

  const dialog = await openDialog(user)
  await user.type(
    within(dialog).getByLabelText('Current password'),
    'correct horse battery{Enter}',
  )

  await waitFor(() => {
    expect(router.state.location.pathname).toBe('/sign-in')
  })
})

test('a wrong password says so on its field and keeps the dialog open', async () => {
  server.use(signedInAs(), http.delete('/api/account', wrongPassword))
  const { user } = renderApp('/settings')

  const dialog = await openDialog(user)
  await confirmWith(user, dialog, 'wrong horse battery')

  const field = within(dialog).getByLabelText('Current password')
  await waitFor(() => {
    expect(field).toHaveAccessibleDescription(
      'That’s not your current password.',
    )
  })
  expect(field).toBeInvalid()
  expect(field).toHaveFocus()
  expect(dialog).toHaveAttribute('open')
  expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
})

test('an empty password is asked for without calling the API', async () => {
  let called = false
  server.use(
    signedInAs(),
    http.delete('/api/account', () => {
      called = true
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp('/settings')

  const dialog = await openDialog(user)
  await user.click(
    within(dialog).getByRole('button', { name: 'Delete account' }),
  )

  const field = within(dialog).getByLabelText('Current password')
  await waitFor(() => {
    expect(field).toHaveAccessibleDescription('Enter your current password.')
  })
  expect(called).toBe(false)
  expect(dialog).toHaveAttribute('open')
})

test('too many attempts turn Delete off for the wait the API asks for, then clear', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  onTestFinished(() => {
    vi.useRealTimers()
  })
  server.use(
    signedInAs(),
    http.delete('/api/account', () => tooManyAttempts(45)),
  )
  const { user } = renderApp('/settings')

  const dialog = await openDialog(user)
  await confirmWith(user, dialog, 'correct horse battery')

  expect(await within(dialog).findByRole('status')).toHaveTextContent(
    'Too many attempts. Try again in a few minutes.',
  )
  const confirm = within(dialog).getByRole('button', { name: 'Delete account' })
  expect(confirm).toBeDisabled()
  expect(dialog).toHaveAttribute('open')
  expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()

  await act(() => vi.advanceTimersByTimeAsync(45_000))
  expect(confirm).toBeEnabled()
  expect(within(dialog).queryByRole('status')).not.toBeInTheDocument()
})

test('an unreachable API says so in the dialog, and Delete tries again', async () => {
  let calls = 0
  server.use(
    signedInAs(),
    http.delete('/api/account', () => {
      calls += 1
      return calls === 1
        ? new HttpResponse(null, { status: 500 })
        : new HttpResponse(null, { status: 204 })
    }),
  )
  const { router, user } = renderApp('/settings')

  const dialog = await openDialog(user)
  await confirmWith(user, dialog, 'correct horse battery')

  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'Couldn’t reach my-finance. Try again.',
  )
  expect(within(dialog).getAllByRole('alert')).toHaveLength(1)
  await user.click(
    within(dialog).getByRole('button', { name: 'Delete account' }),
  )
  await waitFor(() => {
    expect(router.state.location.pathname).toBe('/sign-in')
  })
})

test('Escape closes the dialog', async () => {
  server.use(signedInAs())
  const { user } = renderApp('/settings')

  const dialog = await openDialog(user)
  await user.keyboard('{Escape}')

  await waitFor(() => {
    expect(dialog).not.toHaveAttribute('open')
  })
})
