import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test } from 'vitest'
import type { RequestBody } from '@/api/client'
import type { components } from '@/api/schema'
import { bank, cash, savings } from '@/features/investments/investmentFixtures'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { type Problem, signedInAs } from '@/test/sessionHandlers'

type Draft = components['schemas']['ImportDraft']
type Changes = RequestBody<'createHoldingChanges'>
const path = '/api/investment_accounts/1/import_draft'
const savePath = '/api/investment_accounts/1/holding_changes'
const accountPath = '/api/investment_accounts/1'
const statement = new File(['name,value\nBalance,125'], 'statement.csv', {
  type: 'text/csv',
})
const fund: Draft['rows'][number] = {
  status: 'new',
  reason: null,
  name: 'World',
  asset_class: 'stocks',
  symbol: 'IWDA',
  isin: 'IE00B4L5Y983',
  currency: 'PLN',
  value: 15000,
  valued_on: '2026-01-01',
  paid_in: 12000,
  paid_in_since: null,
  paid_in_regularly: false,
  annual_rate_bps: null,
}
const update: Draft['rows'][number] = {
  ...fund,
  status: 'update',
  id: cash.id,
  previous_value: cash.value,
  seen_version: cash.version,
  file_name: 'Statement cash',
  name: 'Balance',
  asset_class: 'cash',
  symbol: null,
  isin: null,
  value: 12500,
  paid_in: null,
}
const draft: Draft = {
  currency: 'PLN',
  rows: [fund, update],
  untouched: [{ id: 12, name: 'Reserve', value: 1000 }],
  warnings: ['Check the statement date.'],
}
const read = (answer: Draft) =>
  http.post(path, () => HttpResponse.json(answer, { status: 201 }))
const overview = (import_available: boolean) =>
  http.get('/api/investments', () =>
    HttpResponse.json({ ...savings, import_available }),
  )
const dialog = () => within(screen.getByRole('dialog'))
const button = (name: string) => dialog().getByRole('button', { name })
const open = async () => {
  const { user } = renderApp('/investments/1')
  const action = await screen.findByRole('button', {
    name: 'Import from a file',
  })
  action.focus()
  await user.keyboard('{Enter}')
  return user
}
const pick = async () => {
  const user = await open()
  await user.upload(dialog().getByLabelText('Choose file'), statement)
  return user
}
beforeEach(() => {
  server.use(
    signedInAs(),
    overview(true),
    http.get(accountPath, () =>
      HttpResponse.json({
        ...bank,
        holdings: [cash, { ...cash, ...draft.untouched[0] }],
      }),
    ),
    read(draft),
  )
})

test('pick a statement, review totals, edit a holding and save only checked rows', async () => {
  let saved: Changes | undefined
  server.use(
    http.post(savePath, async ({ request }) => {
      saved = (await request.json()) as Changes
      return HttpResponse.json(bank, { status: 201 })
    }),
  )
  const user = await pick()
  await screen.findByText('Review holdings')
  expect(dialog().getByText('Check the statement date.')).toBeVisible()
  expect(dialog().getByText('New')).toBeVisible()
  expect(dialog().getByText('Update')).toBeVisible()
  expect(dialog().getByText('100,00 PLN → 125,00 PLN')).toBeVisible()
  expect(dialog().getByText(/staying as they are/i)).toBeVisible()
  expect(dialog().getByText(/Reserve/)).toBeVisible()
  expect(dialog().getByText('110,00 PLN')).toBeVisible()
  expect(dialog().getByText('285,00 PLN')).toBeVisible()
  expect(button('Save 2 holdings')).toBeEnabled()
  const check = dialog().getByRole('checkbox', { name: 'Include Balance' })
  check.focus()
  await user.keyboard(' ')
  expect(check).not.toBeChecked()
  expect(dialog().getByText('260,00 PLN')).toBeVisible()
  await user.click(button('Edit World'))
  const value = dialog().getByLabelText('Value')
  await user.clear(value)
  await user.type(value, '142,05')
  await user.type(dialog().getByLabelText('Holding name'), ' fund')
  expect(dialog().getByText('252,05 PLN')).toBeVisible()
  expect(saved).toBeUndefined()
  await user.click(button('Save 1 holding'))
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  expect(saved).toEqual({
    seen_currency: 'PLN',
    changes: [
      {
        name: 'World fund',
        value: 14205,
        asset_class: 'stocks',
        isin: fund.isin,
        symbol: fund.symbol,
        valued_on: fund.valued_on,
        paid_in: 12000,
        paid_in_since: null,
        paid_in_regularly: false,
        annual_rate_bps: null,
      },
    ],
  })
})

test('pasting a screenshot sends base64 with the session header, after the privacy notice', async () => {
  let upload: RequestBody<'createImportDraft'> | undefined
  let header: string | null = null
  server.use(
    http.post(path, async ({ request }) => {
      upload = (await request.json()) as typeof upload
      header = request.headers.get('X-Account-Id')
      return HttpResponse.json(draft, { status: 201 })
    }),
  )
  await open()
  expect(
    dialog().getByText(/OpenAI.*keep.*crop.*your name and account numbers/i),
  ).toBeVisible()
  fireEvent.paste(screen.getByRole('dialog'), {
    clipboardData: {
      files: [new File(['pixels'], 'image.png', { type: 'image/png' })],
    },
  })
  await screen.findByText('Review holdings')
  expect(upload).toEqual({ filename: 'statement.png', file: btoa('pixels') })
  expect(header).toBe('1')
})

test('drop shows reasons, leaves uncertain rows unchecked and validates only included holdings', async () => {
  server.use(
    read({
      ...draft,
      rows: [
        { ...fund, status: 'needs_review', reason: 'no_value', value: null },
        {
          ...update,
          status: 'needs_review',
          reason: 'currency_differs',
          currency: 'EUR',
        },
      ],
    }),
  )
  const user = await open()
  fireEvent.drop(dialog().getByText(/Drop a file/), {
    dataTransfer: { files: [statement] },
  })
  await screen.findByText('Review holdings')
  expect(dialog().getAllByText('Needs a look')).toHaveLength(2)
  expect(dialog().getByText(/No value/)).toBeVisible()
  expect(dialog().getByText(/EUR.*PLN/)).toBeVisible()
  expect(
    dialog().getByRole('checkbox', { name: 'Include Balance' }),
  ).not.toBeChecked()
  const check = dialog().getByRole('checkbox', { name: 'Include World' })
  expect(check).not.toBeChecked()
  expect(button('Save 0 holdings')).toBeDisabled()
  await user.click(check)
  await user.click(button('Save 1 holding'))
  expect(await dialog().findByLabelText('Value')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  expect(dialog().getByText('Enter a value.')).toBeVisible()
})

test('nothing found leaves the picker available and nothing to save', async () => {
  server.use(read({ ...draft, rows: [] }))
  await pick()
  await screen.findByText(/No holdings found/)
  expect(dialog().getByLabelText('Choose file')).toBeInTheDocument()
  expect(dialog().queryByRole('button', { name: /Save/ })).toBeNull()
})

test.each([
  [422, 'import-unreadable', /couldn’t read/i],
  [422, 'invalid-import-file', /PNG.*CSV/],
  [504, 'import-timeout', /timed out/i],
  [429, 'import-limit', /20.*day/i],
  [503, 'import-unavailable', /isn’t set up yet/i],
] as const)('explains %s %s without saving', async (status, type, message) => {
  server.use(
    http.post(path, () =>
      HttpResponse.json<Problem>(
        { type, title: 'Refused', status },
        { status },
      ),
    ),
  )
  await pick()
  expect(await dialog().findByRole('alert')).toHaveTextContent(message)
  expect(dialog().queryByRole('button', { name: /Save/ })).toBeNull()
})

test('an oversized PDF is refused before upload', async () => {
  let reads = 0
  server.use(
    http.post(path, () => {
      reads++
      return HttpResponse.json(draft)
    }),
  )
  const user = await open()
  await user.upload(
    dialog().getByLabelText('Choose file'),
    new File([new Uint8Array(3 * 1024 * 1024 + 1)], 'large.pdf', {
      type: 'application/pdf',
    }),
  )
  expect(await dialog().findByRole('alert')).toHaveTextContent(/3 MB/)
  expect(reads).toBe(0)
})

test('without a key the explanation leads straight to adding by hand', async () => {
  server.use(overview(false))
  const user = await open()
  expect(dialog().getByText(/isn’t set up yet/)).toBeVisible()
  expect(dialog().queryByLabelText('Choose file')).toBeNull()
  await user.click(button('Add holding'))
  expect(dialog().getByLabelText('Holding name')).toBeVisible()
})

test('cancel aborts an in-flight read', async () => {
  let started = false
  let aborted = false
  server.use(
    http.post(path, async ({ request }) => {
      started = true
      await new Promise<void>((resolve) => {
        request.signal.addEventListener('abort', () => {
          aborted = true
          resolve()
        })
      })
      return HttpResponse.json(draft)
    }),
  )
  const user = await pick()
  await waitFor(() => {
    expect(started).toBe(true)
  })
  expect(dialog().getByText(/45 seconds/)).toBeVisible()
  await user.click(button('Cancel'))
  await waitFor(() => {
    expect(aborted).toBe(true)
  })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test.each([false, true])(
  'stale update reloads current details and waits for another save (different printed currency: %s)',
  async (converted) => {
    const writes: Changes[] = []
    server.use(
      read({
        ...draft,
        rows: [
          fund,
          converted
            ? {
                ...update,
                currency: 'EUR',
                reason: 'currency_differs',
                status: 'needs_review',
              }
            : update,
        ],
      }),
      http.post(savePath, async ({ request }) => {
        writes.push((await request.json()) as Changes)
        if (writes.length > 1) return HttpResponse.json(bank, { status: 201 })
        server.use(
          http.get(accountPath, () =>
            HttpResponse.json({
              ...bank,
              holdings: [
                {
                  ...cash,
                  value: 11500,
                  version: 'v2',
                  name: 'Reserve fund',
                  paid_in: 10500,
                },
              ],
            }),
          ),
        )
        return HttpResponse.json<Problem>(
          {
            status: 409,
            type: 'holding-changed',
            title: 'Changed',
            errors: { 'changes.0.value': ['has changed'] },
          },
          { status: 409 },
        )
      }),
    )
    const user = await pick()
    await screen.findByText('Review holdings')
    await user.click(dialog().getByRole('checkbox', { name: 'Include World' }))
    if (converted) {
      await user.click(
        dialog().getByRole('checkbox', { name: 'Include Balance' }),
      )
      await user.click(button('Edit Balance'))
      await user.type(dialog().getByLabelText('Value'), '125')
    }
    await user.click(button('Save 1 holding'))
    await screen.findByText(/changed elsewhere/)
    expect(writes[0]?.changes).toMatchObject([
      { id: 11, seen_version: 'v1', value: 12500 },
    ])
    expect(dialog().queryByRole('button', { name: /Save/ })).toBeNull()
    await user.click(button('Reload values'))
    expect(await dialog().findByText('115,00 PLN → 125,00 PLN')).toBeVisible()
    expect(dialog().getByText('Reserve fund')).toBeVisible()
    expect(writes).toHaveLength(1)
    await user.click(button('Save 1 holding'))
    await waitFor(() => {
      expect(writes).toHaveLength(2)
    })
    expect(writes[1]?.changes).toMatchObject([
      {
        id: 11,
        seen_version: 'v2',
        name: 'Reserve fund',
        paid_in: 10500,
        value: 12500,
      },
    ])
  },
)

test('correcting a flagged row keeps its editor open and waits for an explicit save', async () => {
  let saved: Changes | undefined
  server.use(
    read({
      ...draft,
      rows: [
        { ...fund, status: 'needs_review', reason: 'no_value', value: null },
      ],
    }),
    http.post(savePath, async ({ request }) => {
      saved = (await request.json()) as Changes
      return HttpResponse.json(bank, { status: 201 })
    }),
  )
  const user = await pick()
  await screen.findByText('Review holdings')
  await user.click(dialog().getByRole('checkbox', { name: 'Include World' }))
  await user.click(button('Save 1 holding'))
  await user.type(await dialog().findByLabelText('Value'), '31,20{Enter}')
  expect(saved).toBeUndefined()
  expect(dialog().getByLabelText('Value')).toHaveValue('31,20')
  await user.selectOptions(dialog().getByLabelText('Asset class'), 'stocks')
  await user.clear(dialog().getByLabelText('Valued on'))
  await user.type(dialog().getByLabelText('Valued on'), '2025-01-03')
  await user.type(
    dialog().getByLabelText('Since when (optional)'),
    '2025-01-02',
  )
  await user.click(dialog().getByLabelText('I paid in regularly'))
  await user.type(dialog().getByLabelText(/Interest rate/), '1,05')
  await user.click(button('Save 1 holding'))
  await waitFor(() => {
    expect(saved?.changes).toMatchObject([
      {
        asset_class: 'stocks',
        value: 3120,
        valued_on: '2025-01-03',
        paid_in_regularly: true,
        paid_in_since: '2025-01-02',
        annual_rate_bps: 105,
      },
    ])
  })
})

test('a refused ISIN opens and focuses the right editor after skipping the first row', async () => {
  server.use(
    http.post(savePath, () =>
      HttpResponse.json<Problem>(
        {
          status: 422,
          type: 'about:blank',
          title: 'Check fields',
          errors: { 'changes.0.isin': ['Check the ISIN.'] },
        },
        { status: 422 },
      ),
    ),
  )
  const user = await pick()
  await screen.findByText('Review holdings')
  await user.click(dialog().getByRole('checkbox', { name: 'Include World' }))
  await user.click(button('Save 1 holding'))
  await dialog().findByText('Check the ISIN.')
  expect(dialog().getByLabelText('Holding name')).toHaveValue('Balance')
  expect(dialog().getByLabelText('ISIN (optional)')).toHaveFocus()
})

test('duplicates cannot count or update the same holding twice', async () => {
  const duplicate: Draft['rows'][number] = {
    ...update,
    status: 'needs_review',
    reason: 'duplicate_row',
  }
  server.use(
    read({ ...draft, rows: [duplicate, { ...duplicate, value: 13000 }] }),
  )
  const user = await pick()
  await screen.findByText('Review holdings')
  const boxes = dialog().getAllByRole('checkbox', { name: 'Include Balance' })
  for (const box of boxes) await user.click(box)
  expect(dialog().getByText('110,00 PLN')).toBeVisible()
  expect(dialog().getByRole('alert')).toHaveTextContent(/only one row/i)
  expect(button('Save 2 holdings')).toBeDisabled()
})

test('a duplicate in another currency still requires an amount in the account currency', async () => {
  server.use(
    read({
      ...draft,
      rows: [
        {
          ...fund,
          status: 'needs_review',
          reason: 'duplicate_row',
          currency: 'EUR',
        },
      ],
    }),
  )
  const user = await pick()
  await screen.findByText('Review holdings')
  expect(dialog().getByText(/Listed twice/)).toBeVisible()
  expect(dialog().getByText(/150,00 EUR.*PLN/)).toBeVisible()
  await user.click(button('Edit World'))
  expect(dialog().getByLabelText('Value')).toHaveValue('')
  expect(dialog().getByLabelText('What you paid in')).toHaveValue('')
})

test('out-of-range amounts and rates explain how to correct them', async () => {
  server.use(
    read({
      ...draft,
      rows: [
        {
          ...fund,
          status: 'needs_review',
          reason: 'paid_in',
          paid_in: -100,
          annual_rate_bps: 10100,
        },
      ],
    }),
  )
  const user = await pick()
  await screen.findByText('Review holdings')
  await user.click(dialog().getByRole('checkbox', { name: 'Include World' }))
  await user.click(button('Save 1 holding'))
  await dialog().findByLabelText('What you paid in')
  expect(dialog().getByText('Enter an amount above 0.')).toBeVisible()
  expect(
    dialog().getByText('Enter a rate from 0 to 100 with up to 2 decimals.'),
  ).toBeVisible()
})

test('only a different statement name is hinted and the owner can still rename the match', async () => {
  let saved: Changes | undefined
  server.use(
    http.post(savePath, async ({ request }) => {
      saved = (await request.json()) as Changes
      return HttpResponse.json(bank, { status: 201 })
    }),
  )
  const user = await pick()
  await screen.findByText('Review holdings')
  expect(dialog().getAllByText(/In file/)).toHaveLength(1)
  expect(dialog().getByText(/In file.*Statement cash/)).toBeVisible()
  await user.click(button('Edit Balance'))
  const name = dialog().getByLabelText('Holding name')
  expect(name).toHaveValue('Balance')
  await user.type(name, ' for travel')
  await user.click(button('Save 2 holdings'))
  await waitFor(() => {
    expect(saved?.changes[1]).toMatchObject({
      id: 11,
      name: 'Balance for travel',
      seen_version: 'v1',
    })
  })
})

test('a currency refusal keeps edited import amounts in the original currency and explains how to restart', async () => {
  let saved: Changes | undefined
  server.use(
    read({ ...draft, rows: [fund], untouched: [] }),
    http.post(savePath, async ({ request }) => {
      saved = (await request.json()) as Changes
      return HttpResponse.json<Problem>(
        {
          status: 409,
          type: 'currency-changed',
          currency: 'EUR',
          title: 'Changed',
        },
        { status: 409 },
      )
    }),
  )
  const user = await pick()
  await screen.findByText('Review holdings')
  await user.click(button('Edit World'))
  const value = dialog().getByLabelText('Value')
  await user.clear(value)
  await user.type(value, '123')
  await user.click(button('Save 1 holding'))
  expect(await dialog().findByRole('alert')).toHaveTextContent(
    /EUR.*Nothing was saved.*import again/i,
  )
  expect(saved?.seen_currency).toBe('PLN')
  expect(value).toHaveValue('123,00')
  expect(dialog().getByText('123,00 PLN', { selector: 'strong' })).toBeVisible()
  expect(dialog().queryByRole('button', { name: /Save/ })).toBeNull()
})
