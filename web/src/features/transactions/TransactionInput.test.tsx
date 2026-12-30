import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test } from 'vitest'
import type { RequestBody } from '@/api/client'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'
import { type Tag, tag, tagsListed } from '@/test/tagHandlers'
import {
  row,
  type Transaction,
  transactionPage,
} from '@/test/transactionHandlers'

type NewTransaction = RequestBody<'createTransaction'>

const rent = row(1, 'Rent', { amount: 210000 })
const blank = row(2, '', { amount: 4550, date: '2026-10-05' })

const groceries = tag(3, 'Groceries')
const biedronka = tag(7, 'Biedronka')
const food = tag(9, 'Food')

const listed = (data: Transaction[]) =>
  http.get('/api/transactions', () => HttpResponse.json(transactionPage(data)))

beforeEach(() => {
  server.use(
    signedInAs({ currency_locked: true }),
    http.get('/api/transaction_months', () =>
      HttpResponse.json<string[]>(['2026-10']),
    ),
    tagsListed([groceries, biedronka, food]),
  )
})

// Opens Add transaction over the given rows, recording what a save sends.
async function openAdd(data: Transaction[] = []) {
  const sent: NewTransaction[] = []
  server.use(
    listed(data),
    http.post('/api/transactions', async ({ request }) => {
      sent.push((await request.json()) as NewTransaction)
      return HttpResponse.json<Transaction>(rent, { status: 201 })
    }),
  )
  const { user } = renderApp('/transactions')
  await user.click(
    await screen.findByRole('button', { name: 'Add transaction' }),
  )
  const dialog = screen.getByRole('dialog', { name: 'Add transaction' })
  return { user, dialog, sent }
}

test('a row with no description reads “No description” in the table and in the phone list', async () => {
  server.use(listed([blank]))

  renderApp('/transactions')

  const table = await screen.findByRole('table')
  expect(within(table).getByText('No description')).toHaveClass(
    'text-text-muted',
  )
  const phoneList = screen.getByRole('list', { name: 'Transactions' })
  expect(
    within(phoneList).getByRole('button', { name: /^No description/ }),
  ).toHaveTextContent('No description · 5 Oct')
})

test('the amount takes Polish dot grouping, and too many decimals say so', async () => {
  const { user, dialog, sent } = await openAdd()
  const amount = within(dialog).getByLabelText('Amount')

  await user.type(amount, '0,001')
  await user.tab()
  expect(amount).toHaveAccessibleDescription('Use at most 2 decimals.')

  await user.clear(amount)
  await user.type(amount, '1.234,50')
  await user.tab()
  expect(amount).toHaveValue('1 234,50')
  await user.click(
    within(dialog).getByRole('button', { name: 'Save transaction' }),
  )
  await waitFor(() => {
    expect(sent.map((body) => body.amount)).toEqual([123450])
  })
})

test('with no tag used yet, the tag list is headed “All tags” and holds every tag', async () => {
  const more = ['A', 'B', 'C', 'D'].map((name, index) => tag(20 + index, name))
  server.use(tagsListed([groceries, biedronka, food, ...more]))
  const { user, dialog } = await openAdd()

  await user.click(within(dialog).getByRole('combobox', { name: 'Tags' }))

  const listbox = await within(dialog).findByRole('listbox', {
    name: 'All tags',
  })
  expect(within(listbox).getAllByRole('option')).toHaveLength(7)
})

test('once a tag has been used, the list is headed “Recently used”', async () => {
  const used: Tag = { ...food, last_used_at: '2026-10-09T10:00:00.000Z' }
  server.use(tagsListed([groceries, biedronka, used]))
  const { user, dialog } = await openAdd()

  await user.click(within(dialog).getByRole('combobox', { name: 'Tags' }))

  expect(
    await within(dialog).findByRole('listbox', { name: 'Recently used' }),
  ).toBeInTheDocument()
})

test('Enter in the tag field with the list closed and nothing typed saves the form', async () => {
  const { user, dialog, sent } = await openAdd()
  await user.type(within(dialog).getByLabelText('Amount'), '55')
  const field = within(dialog).getByRole('combobox', { name: 'Tags' })
  await user.click(field)
  await within(dialog).findByRole('listbox')
  await user.keyboard('{Enter}')
  expect(
    within(dialog).getByRole('button', { name: /^Remove tag/ }),
  ).toBeInTheDocument()

  await user.keyboard('{Escape}')
  expect(field).toHaveAttribute('aria-expanded', 'false')
  await user.keyboard('{Enter}')

  await waitFor(() => {
    expect(sent).toHaveLength(1)
  })
  expect(sent[0]?.tag_ids).toHaveLength(1)
})

test('Filter by tag picks by keyboard: typing narrows, Enter picks the highlighted tag, arrows move it', async () => {
  server.use(listed([rent]))
  const { user } = renderApp('/transactions')
  await user.click(await screen.findByRole('button', { name: 'Filter by tag' }))
  const find = screen.getByRole('textbox', { name: 'Find a tag' })

  await user.type(find, 'gro')
  await user.keyboard('{ArrowDown}{Enter}')
  expect(
    await screen.findByRole('button', { name: 'Remove filter Groceries' }),
  ).toBeInTheDocument()

  await user.clear(find)
  await user.keyboard('{ArrowDown}')
  expect(find).toHaveAttribute(
    'aria-activedescendant',
    screen.getByRole('option', { name: 'Food' }).id,
  )
  await user.keyboard('{Enter}')
  expect(
    await screen.findByRole('button', { name: 'Remove filter Food' }),
  ).toBeInTheDocument()
})

test('bulk Add tags picks by keyboard: arrows move the highlight, Enter picks it', async () => {
  server.use(listed([rent]))
  const { user } = renderApp('/transactions')
  await user.click(await screen.findByRole('checkbox', { name: 'Select Rent' }))
  await user.click(screen.getByRole('button', { name: 'Add tags' }))
  const picker = screen.getByRole('dialog', { name: /^Add tags/ })
  const find = within(picker).getByRole('textbox', { name: 'Find a tag' })

  await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}{Enter}')
  expect(within(picker).getByRole('option', { name: 'Food' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  expect(find).toHaveAttribute(
    'aria-activedescendant',
    within(picker).getByRole('option', { name: 'Food' }).id,
  )
  await user.type(find, 'gro')
  await user.keyboard('{Enter}')
  expect(
    within(picker).getByRole('button', { name: 'Add 2 tags' }),
  ).toBeInTheDocument()
})

// jsdom lays nothing out: the widths themselves are checked in the browser at 834 and 390.
test('large totals keep their digits together and may wrap only before the currency code', async () => {
  server.use(
    http.get('/api/transactions', () =>
      HttpResponse.json(
        transactionPage([rent], {
          totals: {
            expense: 168476,
            income: 100001609999,
            net: 100001441523,
          },
        }),
      ),
    ),
  )

  renderApp('/transactions')

  const totals = await screen.findByRole('region', {
    name: 'Totals for these filters',
  })
  expect(totals).toHaveTextContent(
    'Expenses1 684,76 PLNIncome1 000 016 099,99 PLNNet+1 000 014 415,23 PLN',
  )
  for (const digits of ['1 000 016 099,99', '+1 000 014 415,23'])
    expect(within(totals).getByText(digits)).toHaveClass('whitespace-nowrap')
})

test('Escape on an untouched form closes it at once', async () => {
  const { user } = await openAdd()

  await user.keyboard('{Escape}')

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})

test('Escape on a filled form asks first: Keep editing (or Escape) goes back with what was typed', async () => {
  const { user, dialog } = await openAdd()
  const amount = within(dialog).getByLabelText('Amount')
  await user.type(amount, '55')

  await user.keyboard('{Escape}')

  const confirm = screen.getByRole('alertdialog', {
    name: 'Discard this transaction?',
  })
  // jsdom's stand-in showModal skips autofocus; first focus on Keep editing is checked in the browser.
  await user.click(
    within(confirm).getByRole('button', { name: 'Keep editing' }),
  )
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(dialog).toBeVisible()
  expect(amount).toHaveValue('55,00')

  await user.click(amount)
  await user.keyboard('{Escape}')
  // As showModal would in the browser, focus goes into the question.
  act(() => {
    screen.getByRole('button', { name: 'Keep editing' }).focus()
  })
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(dialog).toBeVisible()
  expect(amount).toHaveValue('55,00')
})

test('Discard closes a filled form without saving', async () => {
  const { user, dialog, sent } = await openAdd()
  await user.type(within(dialog).getByLabelText(/Description/), 'Coffee')

  await user.keyboard('{Escape}')
  await user.click(screen.getByRole('button', { name: 'Discard' }))

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(sent).toEqual([])
})

test('editing asks before discarding only once something changed, a new type included', async () => {
  server.use(listed([rent]))
  const { user } = renderApp('/transactions')
  await user.click(
    await screen.findByRole('button', { name: 'Edit transaction Rent' }),
  )
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  await user.click(
    screen.getByRole('button', { name: 'Edit transaction Rent' }),
  )
  const dialog = screen.getByRole('dialog', { name: 'Edit transaction' })
  await user.click(within(dialog).getByRole('button', { name: 'Income' }))
  await user.keyboard('{Escape}')

  expect(
    screen.getByRole('alertdialog', { name: 'Discard this transaction?' }),
  ).toBeInTheDocument()
})
