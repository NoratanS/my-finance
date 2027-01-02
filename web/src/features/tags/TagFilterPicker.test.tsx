import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { server } from '@/test/server'
import { renderApp } from '@/test/renderApp'
import { signedInAs } from '@/test/sessionHandlers'
import { insightAnswered } from '@/test/insightHandlers'
import { tag, tagsListed } from '@/test/tagHandlers'
import { transactionPage } from '@/test/transactionHandlers'

const eatingOut = tag(3, 'Eating out')
const streaming = tag(7, 'Streaming')
const rent = tag(9, 'Rent')

test('Filter by tag clears its query after a pick, and says so when no tag matches', async () => {
  server.use(
    signedInAs({ currency_locked: true }),
    http.get('/api/transaction_months', () =>
      HttpResponse.json<string[]>(['2026-10']),
    ),
    http.get('/api/transactions', () => HttpResponse.json(transactionPage([]))),
    tagsListed([eatingOut, streaming, rent]),
  )
  const { user } = renderApp('/transactions')

  await user.click(await screen.findByRole('button', { name: 'Filter by tag' }))
  const picker = screen.getByRole('dialog', { name: 'Filter by tag' })
  const find = within(picker).getByRole('textbox', { name: 'Find a tag' })
  // The tags may still be loading when the picker opens.
  await within(picker).findByRole('option', { name: 'Eating out' })
  await user.type(find, 'eat{Enter}')

  expect(find).toHaveValue('')
  // The pick goes through the address, so its chip shows a moment later.
  expect(
    await screen.findByRole('button', { name: 'Remove filter Eating out' }),
  ).toBeInTheDocument()
  await user.type(find, 'stream')
  await user.click(within(picker).getByRole('option', { name: 'Streaming' }))
  expect(find).toHaveValue('')

  await user.type(find, 'zzz')
  expect(within(picker).queryByRole('option')).not.toBeInTheDocument()
  expect(within(picker).getByRole('status')).toHaveTextContent(
    'No tag matches “zzz”.',
  )
})

test('Insights’ Tagged picker clears its query after a pick too', async () => {
  server.use(
    signedInAs(),
    tagsListed([eatingOut, streaming, rent]),
    insightAnswered().handler,
  )
  const { user } = renderApp('/insights')

  await user.click(
    await screen.findByRole('button', { name: 'Add a tag to the filter' }),
  )
  const picker = screen.getByRole('dialog', { name: 'Filter by tag' })
  const find = within(picker).getByRole('textbox', { name: 'Find a tag' })
  // The tags may still be loading when the picker opens.
  await within(picker).findByRole('option', { name: 'Eating out' })
  await user.type(find, 'eat{Enter}')

  expect(find).toHaveValue('')
  expect(
    await screen.findByRole('button', { name: 'Remove tag Eating out' }),
  ).toBeInTheDocument()
})
