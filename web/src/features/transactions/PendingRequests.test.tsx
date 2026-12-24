import { onlineManager } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, expect, onTestFinished, test } from 'vitest'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { signedInAs } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'
import { row, transactionPage } from '@/test/transactionHandlers'

// What the screen does while a save or delete is still on its way, or can't leave.

const rent = row(1, 'Rent')
const lidl = row(2, 'Lidl')

beforeEach(() => {
  let rows = [rent, lidl]
  server.use(
    signedInAs({ currency_locked: true }),
    tagsListed([]),
    http.get('/api/transaction_months', () => HttpResponse.json(['2026-10'])),
    http.get('/api/transactions', () =>
      HttpResponse.json(transactionPage(rows)),
    ),
    http.delete('/api/transactions/:id', async ({ params }) => {
      await delay(300)
      rows = rows.filter(({ id }) => String(id) !== params.id)
      return new HttpResponse(null, { status: 204 })
    }),
    http.patch('/api/transactions/:id', async () => {
      await delay(200)
      return HttpResponse.json(rent)
    }),
  )
})

type User = ReturnType<typeof renderApp>['user']

const openEdit = async (user: User, name: string) => {
  await user.click(
    await screen.findByRole('button', { name: `Edit transaction ${name}` }),
  )
  return screen.getByRole('dialog', { name: 'Edit transaction' })
}

const deleteAndCancel = async (user: User) => {
  await user.click(
    screen.getByRole('button', { name: 'Delete transaction Rent' }),
  )
  const confirm = screen.getByRole('alertdialog')
  await user.click(
    within(confirm).getByRole('button', { name: 'Delete transaction' }),
  )
  const [cancel] = within(confirm).getAllByRole('button', { name: 'Cancel' })
  if (cancel) await user.click(cancel)
}

const rentGone = () =>
  waitFor(() => {
    expect(
      screen.queryByRole('button', { name: 'Delete transaction Rent' }),
    ).not.toBeInTheDocument()
  })

test('a save while offline fails at once with Try again, and isn’t sent later', async () => {
  let posts = 0
  server.use(
    http.post('/api/transactions', () => {
      posts += 1
      return HttpResponse.error()
    }),
  )
  const { user } = renderApp('/transactions')
  await screen.findByRole('button', { name: 'Edit transaction Rent' })
  await user.click(screen.getByRole('button', { name: 'Add transaction' }))
  const dialog = screen.getByRole('dialog', { name: 'Add transaction' })
  await user.type(within(dialog).getByLabelText('Amount'), '12')
  onTestFinished(() => {
    onlineManager.setOnline(true)
  })
  onlineManager.setOnline(false)

  await user.click(
    within(dialog).getByRole('button', { name: 'Save transaction' }),
  )

  expect(
    await within(dialog).findByText('Couldn’t save the transaction.'),
  ).toBeInTheDocument()
  const tried = posts
  onlineManager.setOnline(true)
  await delay(50)
  expect(posts).toBe(tried)
})

test('a slow delete, cancelled meanwhile, leaves another transaction’s edit open as typed', async () => {
  const { user } = renderApp('/transactions')
  await screen.findByRole('button', { name: 'Delete transaction Rent' })
  await deleteAndCancel(user)
  const dialog = await openEdit(user, 'Lidl')
  const description = within(dialog).getByLabelText(/Description/)
  await user.type(description, ' and more')

  await rentGone()

  expect(dialog).toBeVisible()
  expect(description).toHaveValue('Lidl and more')
})

test('a slow delete, cancelled meanwhile, leaves another transaction’s confirmation open', async () => {
  const { user } = renderApp('/transactions')
  await screen.findByRole('button', { name: 'Delete transaction Rent' })
  await deleteAndCancel(user)
  await user.click(
    screen.getByRole('button', { name: 'Delete transaction Lidl' }),
  )

  await rentGone()

  expect(screen.getByRole('alertdialog')).toHaveTextContent('Lidl')
})

test('Escape while a save is on its way asks nothing, so no question outlives the form', async () => {
  const { user } = renderApp('/transactions')
  const dialog = await openEdit(user, 'Rent')
  const description = within(dialog).getByLabelText(/Description/)
  await user.type(description, '!{Enter}')
  await waitFor(() => {
    expect(description).toHaveAttribute('readonly')
  })

  await user.keyboard('{Escape}')

  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

test('the description counter counts characters, as the limit does, not an emoji as two', async () => {
  const { user } = renderApp('/transactions')
  const dialog = await openEdit(user, 'Rent')
  const description = within(dialog).getByLabelText(/Description/)
  await user.clear(description)

  await user.click(description)
  await user.paste('🎉'.repeat(150))
  expect(within(dialog).queryByText(/\/ 200/)).not.toBeInTheDocument()

  await user.paste('🎉'.repeat(51))
  expect(within(dialog).getByText('201 / 200')).toBeInTheDocument()
})
