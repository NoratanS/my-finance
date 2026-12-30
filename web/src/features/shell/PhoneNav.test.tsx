import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs, signedOut } from '@/test/sessionHandlers'
import { subscriptionsListed } from '@/test/subscriptionHandlers'
import { tagsListed } from '@/test/tagHandlers'

async function phoneMoreButton() {
  const tabs = await screen.findByRole('navigation', { name: 'Tab bar' })
  return within(tabs).getByRole('button', { name: 'More' })
}

test('the tab bar marks the current page and links only pages that exist', async () => {
  server.use(signedInAs())

  renderApp('/')

  const tabs = await screen.findByRole('navigation', { name: 'Tab bar' })
  expect(within(tabs).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  expect(within(tabs).getByRole('button', { name: 'More' })).toHaveAttribute(
    'aria-haspopup',
    'dialog',
  )
  expect(
    within(tabs).getByRole('link', { name: 'Transactions' }),
  ).toHaveAttribute('href', '/transactions')
  expect(within(tabs).getByRole('link', { name: 'Budgets' })).toHaveAttribute(
    'href',
    '/budgets',
  )
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('More opens a sheet with the other pages and your account', async () => {
  server.use(signedInAs({ email: 'chris@example.com' }))
  const { user } = renderApp('/')

  await user.click(await phoneMoreButton())

  const sheet = screen.getByRole('dialog', { name: 'More' })
  const pages = within(sheet).getByRole('navigation', { name: 'More pages' })
  expect(within(pages).getByRole('link', { name: 'Settings' })).toHaveAttribute(
    'href',
    '/settings',
  )
  expect(within(pages).getByRole('link', { name: 'Tags' })).toHaveAttribute(
    'href',
    '/tags',
  )
  expect(within(pages).getByRole('link', { name: 'Insights' })).toHaveAttribute(
    'href',
    '/insights',
  )
  expect(
    within(pages).getByRole('link', { name: 'Subscriptions' }),
  ).toHaveAttribute('href', '/subscriptions')
  const account = within(sheet).getByRole('region', { name: 'Account' })
  expect(within(account).getByText('chris@example.com')).toBeInTheDocument()
  expect(
    within(account).getByRole('button', { name: 'Sign out' }),
  ).toBeInTheDocument()
})

test('Done closes the sheet', async () => {
  server.use(signedInAs())
  const { user } = renderApp('/')

  await user.click(await phoneMoreButton())
  await user.click(screen.getByRole('button', { name: 'Done' }))

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('choosing a page closes the sheet and opens the page', async () => {
  server.use(signedInAs())
  const { user, router } = renderApp('/')

  await user.click(await phoneMoreButton())
  const sheet = screen.getByRole('dialog', { name: 'More' })
  await user.click(within(sheet).getByRole('link', { name: 'Settings' }))

  expect(
    await screen.findByRole('heading', { name: 'Settings' }),
  ).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/settings')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('signing out from the sheet ends the session', async () => {
  server.use(
    signedInAs(),
    http.delete('/api/session', () => {
      server.use(signedOut())
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user, router } = renderApp('/')

  await user.click(await phoneMoreButton())
  const sheet = screen.getByRole('dialog', { name: 'More' })
  await user.click(within(sheet).getByRole('button', { name: 'Sign out' }))

  expect(
    await screen.findByRole('heading', { name: 'Sign in' }),
  ).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/sign-in')
})

test('a reopened sheet forgets a failed sign out', async () => {
  server.use(
    signedInAs(),
    http.delete('/api/session', () => new HttpResponse(null, { status: 500 })),
  )
  const { user } = renderApp('/')
  const more = await phoneMoreButton()

  await user.click(more)
  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t sign out. Try again.',
  )
  await user.click(screen.getByRole('button', { name: 'Done' }))
  await user.click(more)

  const sheet = screen.getByRole('dialog', { name: 'More' })
  expect(within(sheet).queryByRole('alert')).not.toBeInTheDocument()
})

test('the sheet closes when the page changes under it', async () => {
  server.use(signedInAs())
  const { user, router } = renderApp('/settings')

  await user.click(await phoneMoreButton())
  await router.navigate('/')

  expect(
    await screen.findByRole('heading', { name: 'Dashboard' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('More is the current tab on a page it lists, and not on a tab’s own page', async () => {
  server.use(signedInAs(), tagsListed([]))
  const { router } = renderApp('/tags')

  const tabs = await screen.findByRole('navigation', { name: 'Tab bar' })
  expect(within(tabs).getByRole('button', { name: 'More' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await router.navigate('/')

  expect(
    await screen.findByRole('heading', { name: 'Dashboard' }),
  ).toBeInTheDocument()
  expect(within(tabs).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  expect(
    within(tabs).getByRole('button', { name: 'More' }),
  ).not.toHaveAttribute('aria-current')
})

test('Subscriptions opens from the sheet, and More stays current on it', async () => {
  server.use(signedInAs(), subscriptionsListed([]), tagsListed([]))
  const { user, router } = renderApp('/')

  await user.click(await phoneMoreButton())
  const sheet = screen.getByRole('dialog', { name: 'More' })
  await user.click(within(sheet).getByRole('link', { name: 'Subscriptions' }))

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Subscriptions' }),
  ).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/subscriptions')
  const tabs = screen.getByRole('navigation', { name: 'Tab bar' })
  expect(within(tabs).getByRole('button', { name: 'More' })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('More is the current tab on Settings', async () => {
  server.use(signedInAs())
  renderApp('/settings')

  const tabs = await screen.findByRole('navigation', { name: 'Tab bar' })
  expect(within(tabs).getByRole('button', { name: 'More' })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('the tablet More menu lists the overflow pages and marks the current one', async () => {
  server.use(signedInAs(), tagsListed([]))
  const { user } = renderApp('/tags')
  const main = await screen.findByRole('navigation', { name: 'Main' })
  const more = within(main).getByRole('button', { name: 'More' })
  expect(more).toHaveAttribute('aria-current', 'page')

  await user.click(more)

  const menu = screen.getByRole('menu', { name: 'More' })
  expect(
    within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent),
  ).toEqual(['Tags', 'Subscriptions', 'Insights'])
  expect(within(menu).getByRole('menuitem', { name: 'Tags' })).toHaveFocus()
})
