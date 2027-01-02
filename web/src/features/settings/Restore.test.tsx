/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { screen, within, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { transactionQueries } from '@/features/transactions/transactionQueries'
import { budgetsListed } from '@/test/budgetHandlers'
import { emptyBackup } from '@/test/emptyBackup'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { type Problem, signedInAs } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'
import { row } from '@/test/transactionHandlers'

const legacy = readFileSync('../api/spec/fixtures/files/backup_v1.json', 'utf8')

type Backup = components['schemas']['Backup']

const backup: Backup = {
  ...emptyBackup,
  account: {
    email: 'old@example.com',
    currency: 'EUR',
    time_zone: 'Europe/Paris',
    accent: '#7fb0ff',
  },
  investment_accounts: [
    {
      id: 1,
      name: 'Broker',
      kind: 'broker',
      currency: 'USD',
      contributions: null,
      contributions_year: null,
      self_employed: null,
    },
  ],
  investment_plans: [{ id: 4, name: 'Fund', investment_account_id: 1 }],
  holdings: [1, 2].map((id) => ({
    id,
    investment_account_id: 1,
    investment_plan_id: 4,
    share: 50,
    name: 'Cash',
    asset_class: 'cash' as const,
    value: 500,
    valued_on: '2026-10-03',
    symbol: null,
    isin: null,
    paid_in: null,
    paid_in_since: null,
    paid_in_regularly: false,
    annual_rate_bps: null,
  })),
  transactions: [
    {
      id: 1,
      date: '2026-10-03',
      kind: 'expense',
      amount: 1000,
      description: 'Lunch',
      tag_links: [],
      subscription_id: null,
    },
  ],
}

const exported = (data = backup) =>
  new File([JSON.stringify(data)], 'backup.json')
const ledger = (data = emptyBackup) =>
  http.get('/api/backup', () => HttpResponse.json<Backup>(data))

const restored = () =>
  HttpResponse.json<components['schemas']['Restore']>(
    {
      counts: {
        transactions: 1,
        tags: 0,
        tag_groups: 0,
        budgets: 0,
        subscriptions: 0,
        saved_insights: 0,
        investment_accounts: 1,
        investment_plans: 1,
        holdings: 2,
      },
      warnings: [],
    },
    { status: 201 },
  )

const title = 'Restore from a backup'
async function open(path = '/settings') {
  server.use(tagsListed([]))
  const app = renderApp(path)
  const region = await screen.findByRole('region', {
    name: path === '/' ? 'Start with your first transaction' : 'Your data',
  })
  await app.user.click(within(region).getByRole('button', { name: title }))
  const dialog = within(screen.getByRole('dialog', { name: title }))
  return { ...app, dialog }
}

test('first run previews locally, sends one raw gzip on confirmation and refreshes the ledger and session', async () => {
  const uploads: Request[] = []
  let finish: (response: Response) => void = () => undefined
  const pending = new Promise<Response>((resolve) => {
    finish = resolve
  })
  server.use(
    signedInAs(),
    ledger(),
    budgetsListed({}),
    http.get('/api/dashboard', () =>
      HttpResponse.json<components['schemas']['Dashboard']>({
        totals: { expense: 1000, income: 0, net: -1000 },
        transaction_count: 1,
        untagged: { count: 1, amount: 1000 },
        recent: [row(1, 'Lunch')],
      }),
    ),
    http.post('/api/restore', ({ request }) => {
      uploads.push(request)
      return pending
    }),
  )
  const { user, dialog, queryClient } = await open('/')
  const key = transactionQueries.lists()
  queryClient.setQueryData(key, { data: [] })
  await user.upload(await dialog.findByLabelText('Backup file'), exported())
  const restore = await dialog.findByRole('button', { name: 'Restore' })
  expect(dialog.getByText(/Version 2/)).toHaveTextContent('5 Dec 2026')
  expect(dialog.getByText(/Europe\/Paris/)).toHaveTextContent('EUR')
  expect(dialog.getByText('1 transaction')).toBeVisible()
  expect(dialog.getByText('1 investment account')).toBeVisible()
  expect(dialog.getByText('1 investment plan')).toBeVisible()
  expect(dialog.getByText('2 holdings')).toBeVisible()
  expect(uploads).toHaveLength(0)
  await user.dblClick(restore)
  expect(
    await dialog.findByRole('button', { name: 'Restoring…' }),
  ).toHaveAttribute('aria-busy', 'true')
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog')).toBeVisible()
  expect(uploads).toHaveLength(1)
  const [request] = uploads
  expect(request?.headers.get('Content-Type')).toBe('application/gzip')
  expect(request?.headers.get('X-Account-Id')).toBe('1')
  const json = await new Response(
    request?.body?.pipeThrough(new DecompressionStream('gzip')),
  ).text()
  expect(json).toEqual(JSON.stringify(backup))
  server.use(
    signedInAs({
      currency_locked: true,
      currency: 'EUR',
      time_zone: 'Europe/Paris',
      accent: '#7fb0ff',
    }),
  )
  finish(restored())
  expect(await screen.findByText('Backup restored.')).toBeVisible()
  expect(
    await screen.findByRole('region', { name: 'This month' }),
  ).toHaveTextContent('EUR')
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('Settings reads an older gzip, showing all eight counts and losses before Restore', async () => {
  server.use(signedInAs(), ledger())
  const { user, dialog } = await open()
  const gzip = gzipSync(legacy)
  await user.upload(
    await dialog.findByLabelText('Backup file'),
    new File([gzip], 'old.json.gz'),
  )
  expect(await dialog.findByText(/Version 1/)).toBeVisible()
  for (const noun of [
    'tag group',
    'tag',
    'transaction',
    'budget',
    'subscription',
    'saved insight',
  ])
    expect(dialog.getByText('1 ' + noun)).toBeVisible()
  expect(dialog.getByText('0 investment accounts')).toBeVisible()
  expect(dialog.getByText('0 holdings')).toBeVisible()
  expect(dialog.getByText(/billing days/i)).toBeVisible()
  expect(dialog.getByText(/timestamps/i)).toHaveTextContent(/order/i)
  expect(dialog.getByRole('button', { name: 'Restore' })).toBeEnabled()
})

test('an incomplete version 2 file explains the missing investment lists', async () => {
  server.use(signedInAs(), ledger())
  const { user, dialog } = await open()
  const file = {
    ...backup,
    investment_accounts: undefined,
    holdings: undefined,
  }
  await user.upload(
    await dialog.findByLabelText('Backup file'),
    new File([JSON.stringify(file)], 'old.json'),
  )
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    /version 2.*investment accounts and holdings/i,
  )
  expect(
    dialog.queryByRole('button', { name: 'Restore' }),
  ).not.toBeInTheDocument()
})

test('an investment account alone blocks restore', async () => {
  server.use(
    signedInAs(),
    ledger({ ...emptyBackup, investment_accounts: backup.investment_accounts }),
  )
  const { dialog } = await open()
  expect(await dialog.findByText(/empty account/i)).toBeVisible()
  expect(dialog.queryByLabelText('Backup file')).not.toBeInTheDocument()
})

test('a wrong file or unknown version replaces the previous preview and cannot be sent', async () => {
  server.use(signedInAs(), ledger())
  const { user, dialog } = await open()
  const input = await dialog.findByLabelText('Backup file')
  await user.upload(input, exported())
  expect(await dialog.findByRole('button', { name: 'Restore' })).toBeVisible()
  for (const text of [
    'oops',
    '{}',
    JSON.stringify({ ...backup, version: 3 }),
  ]) {
    await user.upload(input, new File([text], 'other.json'))
    expect(await dialog.findByRole('alert')).toHaveTextContent(/backup/i)
    expect(
      dialog.queryByRole('button', { name: 'Restore' }),
    ).not.toBeInTheDocument()
  }
})

test('too large by compressed size or transaction count is explained before submission', async () => {
  server.use(signedInAs(), ledger())
  const { user, dialog } = await open()
  const input = await dialog.findByLabelText('Backup file')
  await user.upload(
    input,
    new File([new ArrayBuffer(4_000_001)], 'big.json.gz'),
  )
  expect(await dialog.findByRole('alert')).toHaveTextContent('4 MB')
  await user.upload(
    input,
    new File(
      [
        JSON.stringify({
          ...backup,
          transactions: Array.from({ length: 50_001 }, () => ({})),
        }),
      ],
      'many.json',
    ),
  )
  expect(await dialog.findByRole('alert')).toHaveTextContent('50,000')
  expect(
    dialog.queryByRole('button', { name: 'Restore' }),
  ).not.toBeInTheDocument()
})

test('a small gzip that expands beyond 32 MiB is stopped before preview', async () => {
  server.use(signedInAs(), ledger())
  const { user, dialog } = await open()
  const gzip = gzipSync(new Uint8Array(32 * 1024 * 1024 + 1))
  await user.upload(
    await dialog.findByLabelText('Backup file'),
    new File([gzip], 'big.json.gz'),
  )
  expect(await dialog.findByRole('alert')).toHaveTextContent('32 MiB')
  expect(
    dialog.queryByRole('button', { name: 'Restore' }),
  ).not.toBeInTheDocument()
})

test('a failed account check offers a retry before file selection', async () => {
  server.use(
    signedInAs(),
    http.get('/api/backup', () => HttpResponse.error()),
  )
  const { user, dialog } = await open()
  expect(await dialog.findByRole('alert')).toHaveTextContent(/couldn’t check/i)
  expect(dialog.queryByLabelText('Backup file')).not.toBeInTheDocument()
  server.use(ledger())
  await user.click(dialog.getByRole('button', { name: 'Try again' }))
  expect(await dialog.findByLabelText('Backup file')).toBeEnabled()
})

test('a tag alone rules out restore, even on first run', async () => {
  server.use(
    signedInAs(),
    ledger({
      ...emptyBackup,
      tags: [{ id: 1, name: 'Bills', colour: null, tag_group_id: null }],
    }),
  )
  const { dialog } = await open('/')
  expect(await dialog.findByText(/empty account/i)).toHaveTextContent(/tags/i)
  expect(dialog.queryByLabelText('Backup file')).not.toBeInTheDocument()
})

test('Settings explains a ledger with transactions without downloading it', async () => {
  server.use(signedInAs({ currency_locked: true }))
  const { dialog } = await open()
  expect(dialog.getByText(/empty account/i)).toBeVisible()
  expect(dialog.queryByLabelText('Backup file')).not.toBeInTheDocument()
})

test.each([
  [409, 'ledger-not-empty', /empty account/i],
  [409, 'try-again', /another change/i],
  [409, 'ledger-changed', /reload/i],
  [400, 'malformed-backup', /read this backup/i],
  [413, 'backup-too-large', /too large/i],
  [415, 'about:blank', /gzip/i],
  [422, 'invalid-backup', /transaction 1/i],
  [429, 'about:blank', /too many attempts/i],
] as const)(
  'restore refusal %s %s explains what happened',
  async (status, type, message) => {
    server.use(
      signedInAs(),
      ledger(),
      http.post('/api/restore', () =>
        HttpResponse.json<Problem>(
          {
            status,
            type,
            title: 'Refused',
            ...(status === 422
              ? { errors: { 'transactions[0].amount': ['Invalid value'] } }
              : {}),
          },
          { status },
        ),
      ),
    )
    const { user, dialog } = await open()
    await user.upload(await dialog.findByLabelText('Backup file'), exported())
    await user.click(await dialog.findByRole('button', { name: 'Restore' }))
    expect(await dialog.findByText(message)).toBeVisible()
  },
)

test('a network failure keeps the preview for keyboard retry and takes Settings to Dashboard', async () => {
  let attempts = 0
  server.use(
    signedInAs(),
    ledger(),
    http.post('/api/restore', () =>
      ++attempts === 1 ? HttpResponse.error() : restored(),
    ),
  )
  const { user, dialog, router } = await open()
  await user.upload(await dialog.findByLabelText('Backup file'), exported())
  await user.click(await dialog.findByRole('button', { name: 'Restore' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(/connection/i)
  const retry = dialog.getByRole('button', { name: 'Try again' })
  expect(retry).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(await screen.findByText('Backup restored.')).toBeVisible()
  expect(router.state.location.pathname).toBe('/')
  expect(attempts).toBe(2)
})

test('an expired session during restore goes to sign in', async () => {
  server.use(
    signedInAs(),
    ledger(),
    http.post('/api/restore', () =>
      HttpResponse.json<Problem>(
        { status: 401, type: 'about:blank', title: 'Sign in to continue' },
        { status: 401 },
      ),
    ),
  )
  const { user, dialog } = await open()
  await user.upload(await dialog.findByLabelText('Backup file'), exported())
  await user.click(await dialog.findByRole('button', { name: 'Restore' }))
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('a restore that finishes after the account changed leaves the next one’s settings alone', async () => {
  let answer: () => void = () => undefined
  const until = new Promise<void>((resolve) => {
    answer = resolve
  })
  server.use(
    signedInAs(),
    ledger(),
    http.post('/api/restore', async () => {
      await until
      return restored()
    }),
  )
  const { user, dialog, queryClient, router } = await open()
  await user.upload(await dialog.findByLabelText('Backup file'), exported())
  await user.click(await dialog.findByRole('button', { name: 'Restore' }))
  const restore = queryClient.getMutationCache().getAll().at(-1)
  server.use(signedInAs({ id: 2, email: 'piotr@example.com' }))
  await queryClient.refetchQueries(sessionQueries.current())
  await screen.findByRole('button', { name: /piotr@example\.com/ })

  answer()

  await waitFor(() => {
    expect(restore?.state.status).toBe('success')
  })
  expect(
    queryClient.getQueryData(sessionQueries.current().queryKey),
  ).toMatchObject({ id: 2, currency: 'PLN', time_zone: 'Europe/Warsaw' })
  expect(router.state.location.pathname).toBe('/settings')
})

test('a failed session reload keeps restored settings and leaves first run', async () => {
  server.use(
    signedInAs(),
    ledger(),
    budgetsListed({}),
    http.get('/api/dashboard', () =>
      HttpResponse.json<components['schemas']['Dashboard']>({
        totals: { expense: 1000, income: 0, net: -1000 },
        transaction_count: 1,
        untagged: { count: 1, amount: 1000 },
        recent: [row(1, 'Lunch')],
      }),
    ),
    http.post('/api/restore', restored),
  )
  const { user, dialog, queryClient } = await open('/')
  await user.upload(await dialog.findByLabelText('Backup file'), exported())
  server.use(
    http.get('/api/session', () => new HttpResponse(null, { status: 404 })),
  )
  await user.click(await dialog.findByRole('button', { name: 'Restore' }))
  expect(await screen.findByText('Backup restored.')).toBeVisible()
  expect(
    queryClient.getQueryData(sessionQueries.current().queryKey),
  ).toMatchObject({
    email: 'marta@example.com',
    currency: 'EUR',
    currency_locked: true,
    time_zone: 'Europe/Paris',
    accent: '#7fb0ff',
  })
  expect(
    await screen.findByRole('region', { name: 'This month' }),
  ).toHaveTextContent('EUR')
})

test('the download is compact JSON and can be selected for restore unchanged', async () => {
  const save = vi.spyOn(URL, 'createObjectURL')
  server.use(signedInAs(), ledger(backup))
  const { user } = renderApp('/settings')
  await user.click(
    await screen.findByRole('button', { name: 'Download backup' }),
  )
  await screen.findByText(/Download started/)
  const blob = save.mock.calls[0]?.[0] as Blob
  save.mockRestore()
  expect(await blob.text()).toEqual(JSON.stringify(backup))
  server.use(ledger())
  await user.click(screen.getByRole('button', { name: title }))
  await user.upload(
    await screen.findByLabelText('Backup file'),
    new File([blob], 'download.json'),
  )
  expect(await screen.findByRole('button', { name: 'Restore' })).toBeVisible()
})

test('a download beyond the restore limit still saves the file with a warning', async () => {
  const [entry] = backup.transactions
  if (!entry) throw new Error('Missing transaction fixture')
  const oversized = {
    ...backup,
    transactions: Array.from({ length: 50_001 }, (_, id) => ({
      ...entry,
      id: id + 1,
    })),
  }
  server.use(signedInAs(), ledger(oversized))
  const { user } = renderApp('/settings')
  await user.click(
    await screen.findByRole('button', { name: 'Download backup' }),
  )
  expect(await screen.findByText(/Download started/)).toBeVisible()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    /too large.*restore/i,
  )
})
