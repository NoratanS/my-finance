import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { RequestBody } from '@/api/client'
import type { components } from '@/api/schema'
import {
  bank,
  cash,
  empty,
  noReturn,
  savings,
} from '@/features/investments/investmentFixtures'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { type Problem, signedInAs } from '@/test/sessionHandlers'

type Overview = components['schemas']['Investments']
type Detail = components['schemas']['InvestmentAccountDetail']
const pension: Detail = {
  ...bank,
  id: 2,
  name: 'Future',
  kind: 'ike',
  currency: 'EUR',
  contributions: 120000,
  contributions_year: 2026,
  limit: 2826000,
  remaining: 2706000,
  holdings: [],
}
const mixed: Overview = {
  ...savings,
  total: 50000,
  yearly_return: { ...cash.yearly_return, coverage: 0.2 },
  accounts: [
    ...savings.accounts,
    {
      ...pension,
      holding_count: 1,
      native_value: 10000,
      converted_value: 40000,
      oldest_valued_on: '2026-10-21',
      yearly_return: noReturn,
    },
  ],
  rates: [
    {
      currency: 'EUR',
      effective_on: '2026-12-04',
      pln_per_unit: 4,
      stale: true,
    },
  ],
  by_kind: [
    { kind: 'ike', value: 40000, share: 0.8 },
    { kind: 'savings', value: 10000, share: 0.2 },
  ],
  by_asset_class: [
    { asset_class: 'commodities', value: 40000, share: 0.8 },
    { asset_class: 'cash', value: 10000, share: 0.2 },
  ],
}
const listed = (data: Overview) =>
  http.get('/api/investments', () => HttpResponse.json(data))
const detail = (data: Detail) =>
  http.get('/api/investment_accounts/:id', () => HttpResponse.json(data))
const button = (name: string) => screen.getByRole('button', { name })
const dialog = () => within(screen.getByRole('dialog'))
const refused = (
  status: number,
  errors: Problem['errors'],
  type = 'about:blank',
) =>
  HttpResponse.json<Problem>(
    { status, type, title: 'Check the fields', errors },
    { status },
  )

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-04T23:30:00Z'))
  server.use(signedInAs(), listed(savings), detail(bank))
})
afterEach(() => vi.useRealTimers())

test('an empty portfolio opens a savings account with its balance and rate in one save', async () => {
  let body: RequestBody<'createInvestmentAccount'> | undefined
  server.use(
    listed(empty),
    http.post('/api/investment_accounts', async ({ request }) => {
      body = (await request.json()) as typeof body
      server.use(listed(savings))
      return HttpResponse.json(bank, { status: 201 })
    }),
  )
  const { user } = renderApp('/investments')
  await screen.findByText('No accounts yet')
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
    'Investments & savings',
  )
  await user.click(button('Add account'))
  expect(dialog().getByRole('radio', { name: /IKE.*gains.*60/ })).toBeVisible()
  expect(
    dialog().getByRole('radio', { name: /IKZE.*taxable income/ }),
  ).toBeVisible()
  expect(
    dialog().getByRole('radio', {
      name: /OKI.*gains.*allowance.*1 January 2027/,
    }),
  ).toBeVisible()
  await user.type(dialog().getByLabelText('Account name'), 'Rainy day')
  await user.type(dialog().getByLabelText('Balance'), '100')
  await user.type(dialog().getByLabelText(/Interest rate/), '5,25')
  await user.keyboard('{Enter}')
  expect(await screen.findByRole('link', { name: bank.name })).toHaveAttribute(
    'href',
    '/investments/1',
  )
  await waitFor(() => {
    expect(screen.getByRole('link', { name: bank.name })).toHaveFocus()
  })
  expect(body).toEqual({
    kind: 'savings',
    name: bank.name,
    currency: 'PLN',
    holding: {
      name: 'Balance',
      asset_class: 'cash',
      value: 10000,
      annual_rate_bps: 525,
      valued_on: '2026-12-05',
    },
  })
  expect(screen.getByText('Updated today')).toBeInTheDocument()
  expect(screen.getByText(/Covers 100,0 %/)).toBeInTheDocument()
})

test('mixed portfolio shows stale rates, native balances, contributions and both splits by keyboard', async () => {
  server.use(listed(mixed))
  const { user } = renderApp('/investments')
  await screen.findByText('500,00 PLN')
  expect(screen.getByText('5,25 %')).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Allocation' })).toBeVisible()
  expect(screen.getByText(/Covers 20,0 % of your assets/)).toBeInTheDocument()
  await user.click(screen.getByText('How is this worked out?'))
  expect(screen.getByText(/before tax.*currency moves/i)).toBeVisible()
  expect(screen.getByText(/EUR.*4 Dec 2026.*stale/i)).toBeInTheDocument()
  expect(screen.getByText('100,00 EUR')).toBeInTheDocument()
  expect(screen.getByText('Updated 45 days ago')).toHaveClass('text-over')
  expect(screen.getByText(/1 200,00 PLN.*28 260,00 PLN/)).toBeInTheDocument()
  expect(
    screen.getByText('Gold & commodities').closest('li'),
  ).toHaveTextContent(/400,00 PLN.*80,0 %/)
  button('Account type').focus()
  await user.keyboard('{Enter}')
  expect(button('Account type')).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByText('Gold & commodities')).toBeNull()
  expect(screen.getByRole('region', { name: 'Allocation' })).toHaveTextContent(
    /IKE.*80,0 %/,
  )
})

test('an unavailable conversion and a missing return are explained without inventing a rate', async () => {
  server.use(
    listed({
      ...empty,
      incomplete: true,
      accounts: mixed.accounts
        .slice(1)
        .map((a) => ({ ...a, converted_value: null })),
    }),
  )
  renderApp('/investments')
  await screen.findByText(/Incomplete total/)
  expect(screen.getByText('Conversion unavailable')).toBeInTheDocument()
  expect(screen.getByText('No return yet')).toBeInTheDocument()
  expect(screen.queryByText('0 %')).toBeNull()
})

test('a failed read offers retry and keeps the loaded page on a subsequent failure', async () => {
  const failure = http.get(
    '/api/investments',
    () => new HttpResponse(null, { status: 503 }),
  )
  server.use(failure)
  const { user, queryClient } = renderApp('/investments')
  await screen.findByRole('alert')
  server.use(listed(savings))
  await user.click(button('Try again'))
  await screen.findByText(bank.name)
  server.use(failure)
  await queryClient.refetchQueries()
  expect(screen.getByText(bank.name)).toBeInTheDocument()
})

test('a new pension leads to its own address and a holding with optional cost information', async () => {
  let saved: RequestBody<'createHolding'> | undefined
  server.use(
    detail(pension),
    http.post('/api/investment_accounts', () =>
      HttpResponse.json(pension, { status: 201 }),
    ),
    http.post('/api/investment_accounts/2/holdings', async ({ request }) => {
      saved = (await request.json()) as typeof saved
      const holding = { ...cash, ...saved, id: 12, investment_account_id: 2 }
      server.use(detail({ ...pension, holdings: [holding] }))
      return HttpResponse.json(holding, { status: 201 })
    }),
  )
  const { user, router } = renderApp('/investments')
  await screen.findByText(bank.name)
  await user.click(button('Add account'))
  await user.click(dialog().getByRole('radio', { name: /^IKE/ }))
  await user.type(dialog().getByLabelText('Account name'), 'Future')
  await user.selectOptions(dialog().getByLabelText('Currency'), 'EUR')
  await user.click(dialog().getByRole('button', { name: 'Add account' }))
  await screen.findByRole('button', { name: 'Add holding' })
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  await user.click(button('Add holding'))
  expect(router.state.location.pathname).toBe('/investments/2')
  await user.type(dialog().getByLabelText('Holding name'), 'Index fund')
  await user.selectOptions(
    dialog().getByLabelText('Asset class'),
    'commodities',
  )
  await user.type(dialog().getByLabelText('Value'), '20')
  await user.click(dialog().getByText('Symbol and return (optional)'))
  await user.type(dialog().getByLabelText('Symbol'), ' VWCE ')
  await user.type(dialog().getByLabelText('What you paid in'), '15')
  await user.type(dialog().getByLabelText('Since when'), '2025-01-01')
  await user.click(dialog().getByRole('button', { name: 'Add holding' }))
  await screen.findByText('Index fund')
  expect(saved).toMatchObject({
    name: 'Index fund',
    seen_currency: 'EUR',
    symbol: 'VWCE',
    asset_class: 'commodities',
    value: 2000,
    paid_in: 1500,
    paid_in_since: '2025-01-01',
    valued_on: '2026-12-05',
  })
})

test('edit keeps the entered name on validation errors and deletes only after confirmation', async () => {
  let deleted = false
  let readsAfterDeletion = 0
  server.use(
    http.patch('/api/investment_accounts/1', () =>
      refused(422, { name: ['Choose another name.'] }),
    ),
    http.delete('/api/investment_accounts/1', () => {
      deleted = true
      server.use(
        listed(empty),
        http.get('/api/investment_accounts/1', () => {
          readsAfterDeletion++
          return refused(404, undefined)
        }),
      )
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Edit account' }))
  const input = dialog().getByLabelText('Account name')
  await user.type(input, ' fund')
  await user.click(dialog().getByRole('button', { name: 'Save' }))
  await screen.findByText('Choose another name.')
  expect(input).toHaveValue('Rainy day fund')
  server.use(
    http.patch('/api/investment_accounts/1', () => {
      const changed = { ...bank, name: 'Rainy day fund' }
      server.use(detail(changed))
      return HttpResponse.json(changed)
    }),
  )
  await user.click(dialog().getByRole('button', { name: 'Save' }))
  await screen.findByRole('heading', { name: 'Rainy day fund' })
  await user.click(button('Delete account'))
  expect(deleted).toBe(false)
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Delete',
    }),
  )
  await screen.findByText('No accounts yet')
  expect(deleted).toBe(true)
  expect(readsAfterDeletion).toBe(0)
})

test('update values saves all rows, even zero and unchanged, with the original values and today', async () => {
  const account = {
    ...bank,
    holdings: [
      cash,
      {
        ...cash,
        id: 12,
        name: 'Reserve',
        symbol: 'ABC',
        value: 2500,
        version: 'v2',
      },
    ],
  }
  let saved: RequestBody<'createHoldingChanges'> | undefined
  server.use(
    detail(account),
    http.post(
      '/api/investment_accounts/1/holding_changes',
      async ({ request }) => {
        saved = (await request.json()) as typeof saved
        return HttpResponse.json(account, { status: 201 })
      },
    ),
  )
  const { user } = renderApp('/investments')
  await user.click(await screen.findByRole('button', { name: 'Update values' }))
  const field = await screen.findByLabelText('Reserve · ABC')
  await user.clear(field)
  await user.type(field, '0')
  expect(dialog().getByText(/Previous.*25,00 PLN/)).toBeVisible()
  await user.keyboard('{Enter}')
  await waitFor(() => {
    expect(saved).toEqual({
      seen_currency: 'PLN',
      changes: [
        { id: 11, value: 10000, seen_version: 'v1', valued_on: '2026-12-05' },
        { id: 12, value: 0, seen_version: 'v2', valued_on: '2026-12-05' },
      ],
    })
  })
})

test('a conflict identifies the row and offers a reload without overwriting the edit', async () => {
  server.use(
    http.post('/api/investment_accounts/1/holding_changes', () => {
      server.use(detail({ ...bank, holdings: [{ ...cash, value: 300 }] }))
      return refused(
        409,
        { 'changes.0.value': ['has changed'] },
        'holding-changed',
      )
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Update values' }))
  const field = await dialog().findByLabelText('Balance')
  await user.clear(field)
  await user.type(field, '75')
  await user.keyboard('{Enter}')
  await screen.findByText('has changed')
  expect(field).toHaveValue('75')
  await user.click(button('Reload values'))
  await waitFor(() =>
    expect(dialog().getByLabelText('Balance')).toHaveValue('3,00'),
  )
})

test('editing a holding by keyboard leaves the value and valuation date alone until updated, and deletion requires confirmation', async () => {
  let patch: RequestBody<'updateHolding'> | undefined
  let deleted = false
  server.use(
    http.patch('/api/holdings/11', async ({ request }) => {
      patch = (await request.json()) as typeof patch
      const saved = { ...cash, name: 'Savings' }
      server.use(detail({ ...bank, holdings: [saved] }))
      return HttpResponse.json(saved)
    }),
    http.delete('/api/holdings/11', () => {
      deleted = true
      server.use(detail({ ...bank, holdings: [] }))
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp('/investments/1')
  const row = await screen.findByRole('button', {
    name: /Edit Balance.*Cash.*100,00 PLN/,
  })
  row.focus()
  await user.keyboard('{Enter}')
  const name = dialog().getByLabelText('Holding name')
  await user.clear(name)
  await user.type(name, 'Savings{Enter}')
  await screen.findByText('Savings')
  expect(patch).toEqual({ name: 'Savings' })
  expect(patch).not.toHaveProperty('value')
  expect(patch).not.toHaveProperty('valued_on')
  expect(screen.queryByRole('button', { name: /Delete Savings/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: /Edit Savings/ }))
  await user.type(dialog().getByLabelText('Holding name'), ' fund')
  await user.click(dialog().getByRole('button', { name: 'Delete holding' }))
  await user.keyboard('{Escape}')
  expect(dialog().getByLabelText('Holding name')).toHaveValue('Savings fund')
  await user.click(dialog().getByRole('button', { name: 'Delete holding' }))
  expect(screen.getByRole('alertdialog')).toHaveAccessibleName(
    'Delete Savings?',
  )
  expect(deleted).toBe(false)
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Delete',
    }),
  )
  await screen.findByText(/No holdings yet/)
  expect(deleted).toBe(true)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('heading', { name: 'Holdings' })).toHaveFocus()
})

test('an early return and an update exactly 30 days ago are distinct from a stale valuation', async () => {
  server.use(
    listed({
      ...savings,
      yearly_return: { ...noReturn, reason: 'too early' },
      accounts: savings.accounts.map((a) => ({
        ...a,
        oldest_valued_on: '2026-11-05',
      })),
    }),
  )
  renderApp('/investments')
  await screen.findByText('Too early to estimate a return.')
  expect(screen.getByText('Updated 30 days ago')).not.toHaveClass('text-over')
})

test('Escape closes an untouched account sheet and asks before discarding changes', async () => {
  const { user } = renderApp('/investments')
  await screen.findByText(bank.name)
  await user.click(button('Add account'))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(button('Add account'))
  await user.type(dialog().getByLabelText('Account name'), 'Rain')
  await user.keyboard('{Escape}')
  await user.click(button('Keep editing'))
  expect(dialog().getByLabelText('Account name')).toHaveValue('Rain')
})

const missingEuro: Overview = {
  ...savings,
  incomplete: true,
  accounts: mixed.accounts.map((account) =>
    account.currency === 'EUR'
      ? { ...account, converted_value: null }
      : account,
  ),
}

test('coverage refers only to the partial total until the missing rate arrives, then polling ends', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  let reads = 0
  server.use(
    http.get('/api/investments', () =>
      HttpResponse.json(++reads === 1 ? missingEuro : mixed),
    ),
  )
  renderApp('/investments')
  await screen.findByText('Conversion unavailable')
  expect(
    screen.getByText(/Covers 100,0 % of the total shown.*missing rates/i),
  ).toBeVisible()
  await act(() => vi.advanceTimersByTime(2999))
  expect(reads).toBe(1)
  await act(() => vi.advanceTimersByTime(1))
  await screen.findByText('500,00 PLN')
  expect(screen.queryByText('Conversion unavailable')).toBeNull()
  expect(screen.getByText('Covers 20,0 % of your assets')).toBeVisible()
  await act(() => vi.advanceTimersByTime(15000))
  expect(reads).toBe(2)
})

test('an account with a missing conversion gives up after four automatic retries', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  let reads = 0
  server.use(
    detail(pension),
    http.get('/api/investments', () => {
      reads++
      return HttpResponse.json(missingEuro)
    }),
  )
  const { queryClient } = renderApp('/investments/2')
  await screen.findByText('Conversion unavailable')
  for (let i = 1; i <= 5; i++) {
    await act(async () => vi.advanceTimersByTimeAsync(3000))
    await waitFor(() => {
      expect(queryClient.isFetching()).toBe(0)
    })
    expect(reads).toBe(Math.min(i + 1, 5))
  }
  expect(screen.getByText('Conversion unavailable')).toBeVisible()
})

test('account title, parent link and signed gains distinguish gains from yearly returns', async () => {
  server.use(
    detail({
      ...bank,
      holdings: [
        { ...cash, symbol: 'ABC', paid_in: 8000, paid_in_since: '2025-01-01' },
        {
          ...cash,
          id: 12,
          name: 'Loss',
          symbol: 'XYZ',
          paid_in: 12500,
          paid_in_since: '2025-01-01',
        },
        { ...cash, id: 13, name: 'Unknown' },
      ],
    }),
  )
  renderApp('/investments/1')
  await screen.findByRole('heading', { level: 1, name: bank.name })
  expect(
    within(screen.getByRole('main')).getByRole('link', { name: 'Investments' }),
  ).toHaveAttribute('href', '/investments')
  const gain = screen.getByRole('button', { name: /Edit Balance.*Cash · ABC/ })
  expect(within(gain).getByText('+20,00 PLN (+25,0 %)')).toHaveClass(
    'text-income',
  )
  const loss = screen.getByRole('button', { name: /Edit Loss.*Cash · XYZ/ })
  expect(within(loss).getByText('−25,00 PLN (−20,0 %)')).toHaveClass(
    'text-over',
  )
  expect(
    screen.getByRole('button', { name: /Edit Unknown/ }),
  ).not.toHaveTextContent(/\(.*%\)/)
})

test('a payment alone shows the gain, but a start date still requires a payment', async () => {
  let saved: RequestBody<'createHolding'> | undefined
  server.use(
    http.post('/api/investment_accounts/1/holdings', async ({ request }) => {
      saved = (await request.json()) as typeof saved
      const holding = {
        ...cash,
        ...saved,
        id: 12,
        annual_rate_bps: null,
        yearly_return: noReturn,
      }
      server.use(detail({ ...bank, holdings: [cash, holding] }))
      return HttpResponse.json(holding, { status: 201 })
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Add holding' }))
  await user.type(dialog().getByLabelText('Holding name'), 'Fund')
  await user.type(dialog().getByLabelText('Value'), '150')
  await user.click(dialog().getByText('Symbol and return (optional)'))
  expect(dialog().getByText(/start date.*yearly return/i)).toBeVisible()
  const date = dialog().getByLabelText('Since when')
  await user.type(date, '2025-01-01')
  await user.click(dialog().getByRole('button', { name: 'Add holding' }))
  expect(await dialog().findByText('Enter what you paid in.')).toBeVisible()
  expect(saved).toBeUndefined()
  await user.clear(date)
  await user.type(dialog().getByLabelText('What you paid in'), '100')
  expect(dialog().getByLabelText('What you paid in')).toBeVisible()
  await user.click(dialog().getByRole('button', { name: 'Add holding' }))
  await screen.findByText('+50,00 PLN (+50,0 %)')
  expect(saved).toMatchObject({ paid_in: 10000, paid_in_since: null })
})

test('opening a lower account starts at the top and the back link returns focus to that account', async () => {
  const scroll = vi.spyOn(window, 'scrollTo')
  try {
    const { user } = renderApp('/investments')
    await user.click(await screen.findByRole('link', { name: bank.name }))
    await screen.findByRole('heading', { name: bank.name })
    expect(scroll).toHaveBeenLastCalledWith(0, 0)
    await user.click(
      within(screen.getByRole('main')).getByRole('link', {
        name: 'Investments',
      }),
    )
    expect(await screen.findByRole('link', { name: bank.name })).toHaveFocus()
  } finally {
    scroll.mockRestore()
  }
})

test('quick update distinguishes a regular deposit from growth and skips untouched capital', async () => {
  const funded = {
    ...cash,
    annual_rate_bps: null,
    paid_in: 10000,
    paid_in_since: '2025-12-05',
    paid_in_regularly: true,
  }
  const account = {
    ...bank,
    holdings: [funded, { ...funded, id: 12, name: 'Reserve' }],
  }
  let saved: RequestBody<'createHoldingChanges'> | undefined
  server.use(
    detail(account),
    http.post(
      '/api/investment_accounts/1/holding_changes',
      async ({ request }) => {
        saved = (await request.json()) as typeof saved
        return HttpResponse.json(account, { status: 201 })
      },
    ),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Update values' }))
  const value = await dialog().findByLabelText('Balance')
  const capital = within(
    dialog().getByRole('group', { name: 'Balance values' }),
  ).getByLabelText('Paid in so far')
  expect(capital).toHaveValue('100,00')
  await user.clear(value)
  await user.type(value, '200')
  await user.clear(capital)
  await user.type(capital, '200{Enter}')
  await waitFor(() => {
    expect(saved?.changes).toEqual([
      {
        id: 11,
        value: 20000,
        seen_version: 'v1',
        paid_in: 20000,
        valued_on: '2026-12-05',
      },
      { id: 12, value: 10000, seen_version: 'v1', valued_on: '2026-12-05' },
    ])
  })
})

const failedOverview = http.get(
  '/api/investments',
  () => new HttpResponse(null, { status: 503 }),
)
test('deleting an account cannot leave the old total and allocation after a failed reload', async () => {
  server.use(
    listed(mixed),
    http.delete('/api/investment_accounts/1', () => {
      server.use(failedOverview)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(
    await screen.findByRole('button', { name: 'Delete account' }),
  )
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Delete',
    }),
  )
  await screen.findByRole('heading', { name: 'Investments & savings' })
  await screen.findByRole('alert')
  expect(screen.queryByText('500,00 PLN')).toBeNull()
  expect(screen.queryByText('Cash')).toBeNull()
  server.use(
    listed({
      ...mixed,
      total: 40000,
      accounts: mixed.accounts.slice(1),
      by_asset_class: [],
    }),
  )
  await user.click(button('Try again'))
  await screen.findByText('400,00 PLN', { selector: 'p' })
  expect(screen.queryByText(bank.name)).toBeNull()
})

test('a holding update with a failed reload offers retry in place of the old account return', async () => {
  server.use(
    http.post('/api/investment_accounts/1/holding_changes', () => {
      server.use(failedOverview)
      return HttpResponse.json(bank, { status: 201 })
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Update values' }))
  await user.click(await dialog().findByRole('button', { name: 'Save values' }))
  await screen.findByText('Couldn’t load the summary.')
  expect(
    screen.queryByText('Yearly return · 5,25 %', { selector: 'div' }),
  ).toBeNull()
  server.use(listed(savings))
  await user.click(button('Try again'))
  await screen.findByText('Yearly return · 5,25 %', { selector: 'div' })
})

test('both views label shared progress and explain partial account coverage', async () => {
  const shared = { ...pension, shared_contributions: 3000000, remaining: 0 }
  const listedPension = mixed.accounts.slice(1).map((a) => ({
    ...a,
    ...shared,
    yearly_return: { rate: 0.08, reason: null, coverage: 0.0001 },
  }))
  server.use(listed({ ...mixed, accounts: listedPension }), detail(shared))
  const { user } = renderApp('/investments')
  await screen.findByText('Future')
  expect(screen.getByText(/across all IKE accounts/i)).toBeVisible()
  expect(screen.getByText(/30 000,00 PLN of 28 260,00 PLN/)).toBeVisible()
  expect(screen.getByText(/Covers .* of this account/)).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Future' }))
  await screen.findByRole('heading', { name: 'Future' })
  expect(screen.getByText(/across all IKE accounts/i)).toBeVisible()
  expect(screen.getByText(/Covers .* of this account/)).toBeVisible()
})

test('an account return distinguishes tiny coverage from zero', async () => {
  server.use(
    listed({
      ...savings,
      accounts: savings.accounts.map((a) => ({
        ...a,
        yearly_return: { ...cash.yearly_return, coverage: 0.0001 },
      })),
    }),
  )
  renderApp('/investments/1')
  await screen.findByRole('heading', { name: bank.name })
  expect(screen.getByText(/Covers <0,1 % of this account/)).toBeVisible()
})

test.each([true, false])(
  'an open edit keeps the reviewed year over midnight, payment changed = %s',
  async (changePayment) => {
    let patch: RequestBody<'updateInvestmentAccount'> | undefined
    server.use(
      detail(pension),
      http.patch('/api/investment_accounts/2', async ({ request }) => {
        patch = (await request.json()) as typeof patch
        return HttpResponse.json(pension)
      }),
    )
    const { user } = renderApp('/investments/2')
    await user.click(
      await screen.findByRole('button', { name: 'Edit account' }),
    )
    const payment = dialog().getByLabelText('Paid in during 2026')
    expect(payment).toHaveValue('1 200,00')
    if (changePayment) {
      await user.clear(payment)
      await user.type(payment, '1500')
    } else await user.type(dialog().getByLabelText('Account name'), ' fund')
    server.use(
      detail({ ...pension, contributions: 0, contributions_year: 2027 }),
    )
    vi.setSystemTime(new Date('2026-12-31T23:30:00Z'))
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await screen.findByText('Paid in during 2027', { selector: 'span' })
    expect(dialog().getByLabelText('Paid in during 2026')).toBe(payment)
    await user.click(button('Save'))
    await waitFor(() => {
      expect(patch).toEqual(
        changePayment
          ? { contributions: 150000, contributions_year: 2026 }
          : { name: 'Future fund' },
      )
    })
  },
)

test('a savings rate can be unknown and invalid numbers have readable messages', async () => {
  let body: RequestBody<'createInvestmentAccount'> | undefined
  server.use(
    http.post('/api/investment_accounts', async ({ request }) => {
      body = (await request.json()) as typeof body
      return HttpResponse.json(bank, { status: 201 })
    }),
  )
  const { user } = renderApp('/investments')
  await screen.findByText(bank.name)
  await user.click(button('Add account'))
  await user.type(dialog().getByLabelText('Account name'), 'Cash')
  const value = dialog().getByLabelText('Balance')
  const rate = dialog().getByLabelText(/Interest rate/)
  await user.type(value, '-1')
  await user.type(rate, 'oops{Enter}')
  expect(await dialog().findByText('Enter zero or more.')).toBeVisible()
  expect(dialog().getByText(/Enter a rate/)).toBeVisible()
  await user.clear(rate)
  await user.clear(value)
  await user.type(value, '10{Enter}')
  await waitFor(() => {
    expect(body?.holding).toMatchObject({ value: 1000, annual_rate_bps: null })
  })
})

test('an empty interest rate saves as unknown', async () => {
  let body: RequestBody<'createInvestmentAccount'> | undefined
  server.use(
    http.post('/api/investment_accounts', async ({ request }) => {
      body = (await request.json()) as typeof body
      return HttpResponse.json(bank, { status: 201 })
    }),
  )
  const { user } = renderApp('/investments')
  await screen.findByText(bank.name)
  await user.click(button('Add account'))
  await user.type(dialog().getByLabelText('Account name'), 'Cash')
  await user.type(dialog().getByLabelText('Balance'), '100{Enter}')
  await waitFor(() => {
    expect(body?.holding?.annual_rate_bps).toBeNull()
  })
})

test('invalid holding values, capital and rates give field guidance', async () => {
  const { user } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Add holding' }))
  await user.type(dialog().getByLabelText('Holding name'), 'Fund')
  await user.type(dialog().getByLabelText('Value'), '3.456')
  await user.click(dialog().getByText('Symbol and return (optional)'))
  await user.type(dialog().getByLabelText('What you paid in'), '-1')
  await user.type(dialog().getByLabelText(/Interest rate/), '101{Enter}')
  expect(await dialog().findByText('Use at most 2 decimals.')).toBeVisible()
  expect(dialog().getByText('Enter an amount above 0.')).toBeVisible()
  expect(dialog().getByText(/Enter a rate/)).toBeVisible()
})

test('quick update explains invalid value and paid-in amounts', async () => {
  server.use(detail({ ...bank, holdings: [{ ...cash, paid_in: 10000 }] }))
  const { user } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Update values' }))
  const value = await dialog().findByLabelText('Balance')
  const paid = dialog().getByLabelText(/Paid in so far/)
  await user.clear(value)
  await user.type(value, 'bad')
  await user.clear(paid)
  await user.type(paid, '0{Enter}')
  expect(await dialog().findByText('Enter an amount like 84,20.')).toBeVisible()
  expect(dialog().getByText('Enter an amount above 0.')).toBeVisible()
})

test('pension contributions explain the limit in PLN', async () => {
  server.use(detail(pension))
  const { user } = renderApp('/investments/2')
  await user.click(await screen.findByRole('button', { name: 'Edit account' }))
  const paid = dialog().getByLabelText(/Paid in during/)
  await user.clear(paid)
  await user.type(paid, '1000000000{Enter}')
  expect(
    await dialog().findByText('Amounts go up to 999 999 999,99 PLN.'),
  ).toBeVisible()
})

test('a background reload cannot relabel a draft and the currency refusal keeps the amount for confirmation', async () => {
  const writes: RequestBody<'createHolding'>[] = []
  server.use(
    detail({ ...bank, holdings: [] }),
    http.post('/api/investment_accounts/1/holdings', async ({ request }) => {
      writes.push((await request.json()) as RequestBody<'createHolding'>)
      if (writes.length > 1) return HttpResponse.json(cash, { status: 201 })
      return HttpResponse.json<Problem>(
        {
          status: 409,
          type: 'currency-changed',
          title: 'Changed',
          currency: 'EUR',
        },
        { status: 409 },
      )
    }),
  )
  const { user, queryClient } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Add holding' }))
  await user.type(dialog().getByLabelText('Holding name'), 'Fund')
  await user.type(dialog().getByLabelText('Value'), '150')
  server.use(detail({ ...bank, holdings: [], currency: 'EUR' }))
  await act(() => queryClient.refetchQueries())
  expect(dialog().getAllByText('PLN')[0]).toBeVisible()
  const another = button('Save and add another')
  await user.click(another)
  expect(await dialog().findByRole('alert')).toHaveTextContent(
    /EUR.*Nothing was saved.*save again/i,
  )
  expect(dialog().getByLabelText('Value')).toHaveValue('150,00')
  expect(dialog().getByLabelText('Holding name')).toHaveValue('Fund')
  expect(dialog().getAllByText('EUR')[0]).toBeVisible()
  fireEvent.click(another, { detail: 2 })
  expect(another).toBeDisabled()
  expect(dialog().getByRole('button', { name: 'Add holding' })).toBeDisabled()
  expect(writes).toHaveLength(1)
  await user.click(dialog().getByRole('checkbox', { name: /EUR/ }))
  await user.click(another)
  await dialog().findByText(/Fund added/)
  expect(dialog().getByLabelText('Holding name')).toHaveFocus()
  await waitFor(() => {
    expect(writes.map((row) => row.seen_currency)).toEqual(['PLN', 'EUR'])
  })
})

test('editing capital alone sends only the amount and its currency despite a concurrent rename', async () => {
  let patch: RequestBody<'updateHolding'> | undefined
  server.use(
    http.patch('/api/holdings/11', async ({ request }) => {
      patch = (await request.json()) as typeof patch
      return HttpResponse.json(cash)
    }),
  )
  const { user, queryClient } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: /Edit Balance/ }))
  await user.type(dialog().getByLabelText('Holding name'), ' ')
  await user.type(dialog().getByLabelText('What you paid in'), '50')
  server.use(detail({ ...bank, holdings: [{ ...cash, name: 'New name' }] }))
  await act(() => queryClient.refetchQueries())
  await user.click(dialog().getByRole('button', { name: 'Save' }))
  await waitFor(() => {
    expect(patch).toEqual({ paid_in: 5000, seen_currency: 'PLN' })
  })
})

test('reloading after a rename replaces edits even when the previous amount is unchanged', async () => {
  server.use(
    http.post('/api/investment_accounts/1/holding_changes', () => {
      server.use(
        detail({
          ...bank,
          holdings: [{ ...cash, name: 'Renamed', version: 'v2' }],
        }),
      )
      return refused(
        409,
        { 'changes.0.value': ['has changed'] },
        'holding-changed',
      )
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Update values' }))
  const field = await dialog().findByLabelText('Balance')
  await user.clear(field)
  await user.type(field, '75{Enter}')
  await user.click(await screen.findByRole('button', { name: 'Reload values' }))
  expect(await dialog().findByLabelText('Renamed')).toHaveValue('100,00')
})

test('several holdings go in from one form, keeping the asset class', async () => {
  const saved: RequestBody<'createHolding'>[] = []
  server.use(
    detail(pension),
    http.post('/api/investment_accounts/2/holdings', async ({ request }) => {
      const body = (await request.json()) as RequestBody<'createHolding'>
      saved.push(body)
      return HttpResponse.json(
        { ...cash, ...body, id: 20 + saved.length },
        { status: 201 },
      )
    }),
  )
  const { user } = renderApp('/investments/2')
  await user.click(await screen.findByRole('button', { name: 'Add holding' }))
  await user.type(dialog().getByLabelText('Holding name'), 'World ETF')
  await user.type(dialog().getByLabelText('Value'), '20')
  await user.selectOptions(dialog().getByLabelText('Asset class'), 'bonds')
  await user.click(
    dialog().getByRole('button', { name: 'Save and add another' }),
  )
  await dialog().findByText(/World ETF added/)
  expect(dialog().getByRole('status')).toHaveTextContent('World ETF added.')
  expect(dialog().getByLabelText('Holding name')).toHaveFocus()
  expect(dialog().getByLabelText('Holding name')).toHaveValue('')
  expect(dialog().getByLabelText('Value')).toHaveValue('')
  await user.keyboard('Gold{Tab}30{Enter}')
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  expect(saved).toMatchObject([
    { name: 'World ETF', value: 2000, asset_class: 'bonds' },
    { name: 'Gold', value: 3000, asset_class: 'bonds' },
  ])
})

test('a new holding starts with the asset class of the last one', async () => {
  server.use(
    detail({
      ...bank,
      holdings: [
        { ...cash, asset_class: 'stocks' },
        { ...cash, id: 12, name: 'Bonds', asset_class: 'bonds' },
      ],
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Add holding' }))
  expect(dialog().getByLabelText('Asset class')).toHaveValue('bonds')
})

function delayedResponse() {
  let finish!: () => void
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  return { pending, finish }
}

function walk() {
  const third = { ...bank, id: 3, name: 'Broker' }
  const accounts = [bank, { ...pension, holdings: [cash] }, third]
  server.use(
    listed({
      ...mixed,
      accounts: [
        ...mixed.accounts,
        ...savings.accounts.map((row) => ({ ...row, id: 3, name: 'Broker' })),
      ],
    }),
    http.get('/api/investment_accounts/:id', ({ params }) =>
      HttpResponse.json(accounts.find(({ id }) => id === Number(params.id))),
    ),
  )
}

test('update all values walks the accounts, typing over each figure, and can skip one', async () => {
  walk()
  const saved: string[] = []
  server.use(
    http.post(
      '/api/investment_accounts/:id/holding_changes',
      async ({ params, request }) => {
        const body =
          (await request.json()) as RequestBody<'createHoldingChanges'>
        saved.push(`${String(params.id)}: ${String(body.changes[0]?.value)}`)
        return HttpResponse.json(bank, { status: 201 })
      },
    ),
  )
  const { user } = renderApp('/investments')
  await user.click(
    await screen.findByRole('button', { name: 'Update all values' }),
  )
  expect(await dialog().findByText(/1 of 3 · Rainy day/)).toBeVisible()
  expect(await dialog().findByLabelText('Balance')).toHaveFocus()
  await user.keyboard('250')
  expect(dialog().getByRole('button', { name: 'Skip' })).toBeEnabled()
  await user.keyboard('{Enter}')
  expect(await dialog().findByText(/2 of 3 · Future/)).toBeVisible()
  await user.click(dialog().getByRole('button', { name: 'Skip' }))
  expect(await dialog().findByText(/3 of 3 · Broker/)).toBeVisible()
  expect(dialog().queryByRole('button', { name: 'Skip' })).toBeNull()
  expect(await dialog().findByLabelText('Balance')).toHaveFocus()
  await user.keyboard('300')
  await user.click(dialog().getByRole('button', { name: 'Save values' }))
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  expect(saved).toEqual(['1: 25000', '3: 30000'])
})

test('the second click of a double-click cannot submit the next account, but Enter can', async () => {
  walk()
  const saved: number[] = []
  server.use(
    http.post(
      '/api/investment_accounts/:id/holding_changes',
      async ({ request }) => {
        const body =
          (await request.json()) as RequestBody<'createHoldingChanges'>
        saved.push(body.changes[0]?.value ?? 0)
        return HttpResponse.json(bank, { status: 201 })
      },
    ),
  )
  const { user } = renderApp('/investments')
  await user.click(
    await screen.findByRole('button', { name: 'Update all values' }),
  )
  await user.click(
    await dialog().findByRole('button', { name: 'Save and continue' }),
  )
  await screen.findByText(/2 of 3 · Future/)
  const next = await dialog().findByLabelText('Balance')
  expect(next).toHaveFocus()
  // The next dialog has a new button under the pointer.
  const save = button('Save and continue')
  expect(fireEvent.mouseDown(save, { detail: 2 })).toBe(false)
  fireEvent.click(save, { detail: 2 })
  await user.keyboard('175{Enter}')
  await screen.findByText(/3 of 3 · Broker/)
  expect(saved).toEqual([10000, 17500])
})

test('opening values takes the refreshed figures and later refreshes keep the draft', async () => {
  const { user, queryClient } = renderApp('/investments/1')
  const open = await screen.findByRole('button', { name: 'Update values' })
  const { pending, finish } = delayedResponse()
  server.use(
    http.get('/api/investment_accounts/1', async () => {
      await pending
      return HttpResponse.json<Detail>({
        ...bank,
        holdings: [{ ...cash, value: 30000 }],
      })
    }),
  )
  await user.click(open)
  expect(dialog().queryByLabelText('Balance')).toBeNull()
  expect(dialog().getByText('Loading holdings…')).toBeVisible()
  finish()
  const field = await dialog().findByLabelText('Balance')
  expect(field).toHaveValue('300,00')
  await user.keyboard('75')
  server.use(detail(bank))
  await act(() => queryClient.refetchQueries())
  expect(field).toHaveValue('75')
  expect(dialog().getByText(/Previous.*300,00 PLN/)).toBeVisible()
  server.use(http.get('/api/investment_accounts/1', () => HttpResponse.error()))
  await act(() => queryClient.refetchQueries())
  await dialog().findByText(/figures may be out of date/)
  expect(field).toHaveValue('75')
})

test('a failed opening fetch offers retry and Skip instead of cached amounts', async () => {
  walk()
  const { user } = renderApp('/investments')
  const open = await screen.findByRole('button', { name: 'Update all values' })
  await user.click(open)
  await dialog().findByLabelText('Balance')
  await user.click(button('Close'))
  server.use(http.get('/api/investment_accounts/1', () => HttpResponse.error()))
  await user.click(open)
  await dialog().findByText(/Couldn’t load holdings/)
  expect(dialog().queryByLabelText('Balance')).toBeNull()
  expect(button('Skip')).toBeEnabled()
  server.use(detail(bank))
  await user.click(button('Try again'))
  expect(await dialog().findByLabelText('Balance')).toHaveFocus()
})

test.each(['missing', 'empty'])(
  'the %s middle account keeps its name and position before skipping',
  async (state) => {
    walk()
    server.use(
      http.get('/api/investment_accounts/2', () =>
        state === 'missing' ? refused(404, {}) : HttpResponse.json(pension),
      ),
    )
    const { user } = renderApp('/investments')
    await user.click(
      await screen.findByRole('button', { name: 'Update all values' }),
    )
    await user.click(button('Skip'))
    await dialog().findByText(
      state === 'empty'
        ? 'No holdings yet.'
        : /account is no longer available/i,
    )
    expect(dialog().getByText(/2 of 3 · Future/)).toBeVisible()
    await user.click(button('Skip'))
    await dialog().findByText(/3 of 3 · Broker/)
  },
)

test.each([404, 409])(
  'a middle save refused with %i lets the user keep edits or discard and skip',
  async (status) => {
    walk()
    server.use(
      http.post('/api/investment_accounts/2/holding_changes', () => {
        server.use(
          http.get('/api/investment_accounts/2', () => HttpResponse.error()),
        )
        return status === 404
          ? refused(404, {})
          : refused(
              409,
              { 'changes.0.value': ['has changed'] },
              'holding-changed',
            )
      }),
    )
    const { user } = renderApp('/investments')
    await user.click(
      await screen.findByRole('button', { name: 'Update all values' }),
    )
    await user.click(button('Skip'))
    const field = await dialog().findByLabelText('Balance')
    await user.keyboard('77{Enter}')
    if (status === 404) {
      await dialog().findByText(/holding.*no longer available/i)
    } else {
      await user.click(
        await dialog().findByRole('button', { name: 'Reload values' }),
      )
      await dialog().findByText(/Couldn’t reload/)
    }
    await user.click(button('Skip'))
    await user.click(button('Keep editing'))
    expect(field).toHaveValue('77,00')
    await user.click(button('Skip'))
    await user.click(button('Discard'))
    await dialog().findByText(/3 of 3 · Broker/)
    expect(await dialog().findByLabelText('Balance')).toHaveFocus()
  },
)

test('when the walk opener disappears, closing returns focus to Accounts', async () => {
  walk()
  const { user, queryClient } = renderApp('/investments')
  await user.click(
    await screen.findByRole('button', { name: 'Update all values' }),
  )
  await dialog().findByLabelText('Balance')
  server.use(listed(savings))
  await act(() => queryClient.refetchQueries())
  await waitFor(() => {
    expect(
      screen.queryByRole('button', { name: 'Update all values' }),
    ).toBeNull()
  })
  await user.click(button('Skip'))
  await dialog().findByText(/2 of 3 · Future/)
  await user.click(button('Close'))
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: 'Accounts' })).toHaveFocus(),
  )
})

test('a refusal clears the previous addition from the live region', async () => {
  server.use(
    http.post('/api/investment_accounts/1/holdings', () => {
      server.use(
        http.post('/api/investment_accounts/1/holdings', () =>
          refused(422, { base: ['limit'] }),
        ),
      )
      return HttpResponse.json(cash, { status: 201 })
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Add holding' }))
  const status = dialog().getByRole('status')
  await user.type(dialog().getByLabelText('Holding name'), 'Fund{Tab}20')
  await user.click(button('Save and add another'))
  await dialog().findByText(/Fund added/)
  await user.keyboard('Gold{Tab}30{Enter}')
  await dialog().findByText(/up to 200 holdings/)
  expect(status).toBeInTheDocument()
  expect(status).toBeEmptyDOMElement()
})

test('adding a holding protects the submitted fields through refresh and then focuses the name', async () => {
  const { pending, finish } = delayedResponse()
  const reload = delayedResponse()
  server.use(
    http.post('/api/investment_accounts/1/holdings', async () => {
      await pending
      server.use(
        http.get('/api/investment_accounts/1', async () => {
          await reload.pending
          return HttpResponse.json(bank)
        }),
      )
      return HttpResponse.json(cash, { status: 201 })
    }),
  )
  const { user, queryClient } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Add holding' }))
  const name = dialog().getByLabelText('Holding name')
  await user.type(name, 'Fund{Tab}20')
  await user.click(button('Save and add another'))
  await dialog().findByText('Saving…')
  await user.type(name, 'Another')
  expect(name).toHaveValue('Fund')
  finish()
  await waitFor(() => {
    expect(queryClient.isFetching()).toBeGreaterThan(0)
  })
  await user.type(name, 'More')
  expect(name).toHaveValue('Fund')
  expect(dialog().getByLabelText('Asset class')).toBeDisabled()
  reload.finish()
  await dialog().findByText(/Fund added/)
  expect(name).toBeEnabled()
  expect(name).toHaveFocus()
})

test('values cannot be edited mid-save and Enter advances with the next figure selected', async () => {
  walk()
  const { pending, finish } = delayedResponse()
  server.use(
    http.post('/api/investment_accounts/1/holding_changes', async () => {
      await pending
      return HttpResponse.json(bank, { status: 201 })
    }),
  )
  const { user } = renderApp('/investments')
  await user.click(
    await screen.findByRole('button', { name: 'Update all values' }),
  )
  const field = await dialog().findByLabelText('Balance')
  await user.keyboard('80{Enter}')
  await dialog().findByText('Saving…')
  await user.type(field, '12')
  await waitFor(() => {
    expect(field).toHaveValue('80,00')
  })
  finish()
  await screen.findByText(/2 of 3 · Future/)
  const next = await dialog().findByLabelText('Balance')
  expect(next).toHaveFocus()
  await user.keyboard('50')
  expect(next).toHaveValue('50')
})

test('a failed save returns to the figure, so Enter tries again', async () => {
  const { pending, finish } = delayedResponse()
  let tries = 0
  server.use(
    http.post('/api/investment_accounts/1/holding_changes', async () => {
      tries++
      if (tries > 1) return HttpResponse.json(bank, { status: 201 })
      await pending
      return new HttpResponse(null, { status: 500 })
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await screen.findByRole('button', { name: 'Update values' }))
  const field = await dialog().findByLabelText('Balance')
  await user.keyboard('80{Enter}')
  await dialog().findByText('Saving…')
  // A browser blurs a field as it's disabled. jsdom leaves it focused.
  act(() => {
    field.blur()
  })
  finish()
  await waitFor(() => {
    expect(field).toHaveFocus()
  })
  await user.keyboard('{Enter}')
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  expect(tries).toBe(2)
})
