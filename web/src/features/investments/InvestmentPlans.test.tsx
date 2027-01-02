import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test } from 'vitest'
import type { RequestBody } from '@/api/client'
import { bank, cash, savings } from '@/features/investments/investmentFixtures'
import type { Account } from '@/features/investments/investments'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'
import { type Problem, signedInAs } from '@/test/sessionHandlers'

const first = {
  ...cash,
  id: 21,
  name: 'Global',
  investment_plan_id: 5,
  share: 80,
  value: 6000,
  paid_in: 5000,
}
const second = {
  ...first,
  id: 22,
  name: 'Local',
  share: 20,
  value: 4000,
  paid_in: 3000,
}
const fund: Account = {
  ...bank,
  plans: [{ id: 5, name: 'Future' }],
  holdings: [cash, first, second],
}
const detail = (data: Account) =>
  http.get('/api/investment_accounts/1', () => HttpResponse.json(data))
const dialog = () => within(screen.getByRole('dialog'))
const button = (name: string) => dialog().getByRole('button', { name })
const open = (name: string) => screen.findByRole('button', { name })
const field = (name: string) => dialog().getByLabelText(name)
const deposits = '/api/investment_accounts/1/deposits'
const plan = '/api/investment_accounts/1/investment_plans'

beforeEach(() => {
  server.use(
    signedInAs(),
    detail(fund),
    http.get('/api/investments', () => HttpResponse.json(savings)),
  )
})

test('an empty account offers both choices and saves the two totals in the plan request', async () => {
  const requests: RequestBody<'createInvestmentPlan'>[] = []
  server.use(
    detail({ ...bank, holdings: [] }),
    http.post(plan, async ({ request }) => {
      requests.push(
        (await request.json()) as RequestBody<'createInvestmentPlan'>,
      )
      server.use(detail(fund))
      return HttpResponse.json(fund, { status: 201 })
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await open('Add plan'))
  expect(dialog().getAllByLabelText('Holding name')).toHaveLength(2)
  await user.type(field('Plan name'), 'Future')
  const rows = dialog().getAllByRole('group', { name: /Holding \d/ })
  for (const [i, row] of rows.entries()) {
    await user.type(
      within(row).getByLabelText('Holding name'),
      i ? 'Local' : 'Global',
    )
    await user.selectOptions(
      within(row).getByLabelText('Asset class'),
      i ? 'bonds' : 'stocks',
    )
    await user.type(within(row).getByLabelText('Share (%)'), i ? '20' : '80')
  }
  expect(dialog().getByRole('status')).toHaveTextContent('100%')
  await user.click(dialog().getByText('Already have money in it?'))
  await user.type(field('Worth now'), '100.01')
  await user.type(field('Paid in so far'), '99.99{Enter}')
  await screen.findByRole('heading', { name: 'Future' })
  expect(requests).toEqual([
    {
      name: 'Future',
      seen_currency: 'PLN',
      holdings: [
        {
          name: 'Global',
          asset_class: 'stocks',
          share: 80,
          value: 8001,
          paid_in: 7999,
        },
        {
          name: 'Local',
          asset_class: 'bonds',
          share: 20,
          value: 2000,
          paid_in: 2000,
        },
      ],
    },
  ])
})

test('plan gain and shares precede individual holdings, editing can pause and add a holding', async () => {
  let body: RequestBody<'updateInvestmentPlan'> | undefined
  server.use(
    http.patch('/api/investment_plans/5', async ({ request }) => {
      body = (await request.json()) as typeof body
      return HttpResponse.json(fund)
    }),
  )
  const { user } = renderApp('/investments/1')
  const group = within(await screen.findByRole('region', { name: 'Future' }))
  expect(group.getByText('+20,00 PLN (+25,0 %)')).toBeVisible()
  expect(group.getByRole('button', { name: /Edit Global/ })).toHaveTextContent(
    '80%',
  )
  await user.click(group.getByRole('button', { name: 'Edit plan' }))
  await user.type(field('Plan name'), ' 2')
  const share = within(
    dialog().getByRole('group', { name: 'Holding 1' }),
  ).getByLabelText('Share (%)')
  await user.clear(share)
  await user.type(share, '0')
  await user.click(button('Save'))
  expect(await dialog().findByText(/add up to 100%/)).toBeVisible()
  expect(body).toBeUndefined()
  await user.click(button('Add holding'))
  await user.type(field('Holding name'), 'New')
  await user.type(
    within(dialog().getByRole('group', { name: 'Holding 3' })).getByLabelText(
      'Share (%)',
    ),
    '80',
  )
  await user.click(button('Save'))
  await waitFor(() => {
    expect(body).toMatchObject({
      name: 'Future 2',
      holdings: [
        { id: 21, share: 0 },
        { id: 22, share: 20 },
        { name: 'New', share: 80 },
      ],
    })
  })
})

test('deleting a plan confirms that its holdings go too', async () => {
  let removed = false
  server.use(
    http.delete('/api/investment_plans/5', () => {
      removed = true
      server.use(detail(bank))
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await open('Edit plan'))
  await user.click(button('Delete plan'))
  const confirm = screen.getByRole('alertdialog')
  expect(confirm).toHaveTextContent(/holding/)
  expect(removed).toBe(false)
  await user.click(within(confirm).getByRole('button', { name: 'Delete' }))
  await waitFor(() => {
    expect(screen.queryByRole('heading', { name: 'Future' })).toBeNull()
  })
  expect(removed).toBe(true)
})

test('the overview offers plans first, checks the parts and saves only positive amounts on Enter', async () => {
  const sends: RequestBody<'createDeposit'>[] = []
  server.use(
    http.post(deposits, async ({ request }) => {
      sends.push((await request.json()) as RequestBody<'createDeposit'>)
      return HttpResponse.json(fund, { status: 201 })
    }),
  )
  const { user } = renderApp('/investments')
  await user.click(await open('Add money'))
  const amount = await dialog().findByLabelText('Amount')
  expect(amount).toHaveFocus()
  expect(
    dialog()
      .getAllByRole('option')
      .map((o) => o.textContent),
  ).toEqual(['Future', 'Balance'])
  await user.keyboard('10,03')
  expect(field('Global')).toHaveValue('8,02')
  expect(field('Local')).toHaveValue('2,01')
  await user.clear(field('Local'))
  await user.type(field('Local'), '0{Enter}')
  expect(await dialog().findByText(/add up to the amount/)).toBeVisible()
  expect(sends).toHaveLength(0)
  await user.clear(amount)
  await user.type(amount, '10')
  expect(field('Local')).toHaveValue('2,00')
  await user.clear(field('Local'))
  await user.type(field('Local'), '0')
  await user.clear(field('Global'))
  await user.type(field('Global'), '10')
  await user.click(amount)
  await user.keyboard('{Enter}')
  await waitFor(() => {
    expect(sends).toEqual([
      {
        seen_currency: 'PLN',
        parts: [{ id: 21, amount: 1000, seen_version: 'v1' }],
      },
    ])
  })
})

test('a short plan uses the remaining shares and warns about unknown capital and foreign contributions', async () => {
  server.use(
    detail({
      ...fund,
      kind: 'ikze',
      currency: 'EUR',
      holdings: [{ ...first, share: 40, paid_in: null }, second],
    }),
  )
  const { user } = renderApp('/investments/1')
  const group = within(await screen.findByRole('region', { name: 'Future' }))
  expect(group.getByText(/adds up to 60%/)).toBeVisible()
  expect(group.queryByText(/\+20,00/)).toBeNull()
  await user.click(group.getByRole('button', { name: 'Add money' }))
  await dialog().findByLabelText('Amount')
  expect(dialog().queryByLabelText('Where')).toBeNull()
  await user.keyboard('10')
  expect(field('Global')).toHaveValue('6,67')
  expect(field('Local')).toHaveValue('3,33')
  expect(dialog().getByText(/gain/i)).toBeVisible()
  expect(dialog().getByText(/Edit account/)).toBeVisible()
})

test('reload keeps the amount for an individual holding, requiring confirmation of a new currency', async () => {
  const sends: RequestBody<'createDeposit'>[] = []
  server.use(
    http.post(deposits, async ({ request }) => {
      sends.push((await request.json()) as RequestBody<'createDeposit'>)
      if (sends.length > 1) return HttpResponse.json(bank, { status: 201 })
      server.use(
        detail({
          ...bank,
          currency: 'EUR',
          holdings: [{ ...cash, version: 'v2' }],
        }),
      )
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
  const { user } = renderApp('/investments/1')
  await user.click(
    within(
      (await screen.findByRole('heading', { name: 'Savings account' }))
        .parentElement as HTMLElement,
    ).getByRole('button', { name: 'Add money' }),
  )
  await dialog().findByLabelText('Where')
  await user.selectOptions(field('Where'), 'Balance')
  await user.type(field('Amount'), '15{Enter}')
  await user.click(await dialog().findByRole('button', { name: /Reload/ }))
  const check = await dialog().findByRole('checkbox', { name: /EUR/ })
  expect(field('Amount')).toHaveValue('15,00')
  expect(button('Add money')).toBeDisabled()
  await user.click(check)
  await user.click(button('Add money'))
  await waitFor(() => {
    expect(sends[1]).toEqual({
      seen_currency: 'EUR',
      parts: [{ id: 11, amount: 1500, seen_version: 'v2' }],
    })
  })
})

test('values use current worth instead of shares, allow manual changes and date every holding', async () => {
  let body: RequestBody<'createHoldingChanges'> | undefined
  server.use(
    http.post(
      '/api/investment_accounts/1/holding_changes',
      async ({ request }) => {
        body = (await request.json()) as typeof body
        return HttpResponse.json(fund, { status: 201 })
      },
    ),
  )
  const { user } = renderApp('/investments')
  await user.click(await open('Update values'))
  const total = await dialog().findByLabelText('Future')
  expect(total).toHaveFocus()
  expect(total).toHaveValue('100,00')
  await user.keyboard('50,01')
  expect(dialog().getByText(/estimate/i)).toBeVisible()
  await user.click(dialog().getByText('Holdings'))
  expect(field('Global')).toHaveValue('30,01')
  expect(field('Local')).toHaveValue('20,00')
  await user.clear(field('Local'))
  await user.type(field('Local'), '25')
  expect(total).toHaveValue('55,01')
  await user.keyboard('{Enter}')
  await waitFor(() => {
    expect(body?.changes).toMatchObject([
      { id: 11, value: 10000 },
      { id: 21, value: 3001 },
      { id: 22, value: 2500 },
    ])
  })
  expect(body?.changes.every((c) => c.valued_on && !('paid_in' in c))).toBe(
    true,
  )
})

test('an empty plan balance falls back to shares and locks all fields through the save', async () => {
  let sends = 0
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  server.use(
    detail({
      ...fund,
      holdings: [
        { ...first, value: 0 },
        { ...second, value: 0 },
      ],
    }),
    http.post('/api/investment_accounts/1/holding_changes', async () => {
      sends++
      await pending
      return new HttpResponse(null, { status: 500 })
    }),
  )
  const { user } = renderApp('/investments/1')
  await user.click(await open('Update values'))
  const total = await dialog().findByLabelText('Future')
  await user.keyboard('100')
  await user.click(dialog().getByText('Holdings'))
  expect(field('Global')).toHaveValue('80,00')
  await user.click(total)
  await user.keyboard('{Enter}')
  await dialog().findByText('Saving…')
  expect(field('Global')).toBeDisabled()
  fireEvent.submit(total.closest('form') as HTMLFormElement)
  release()
  await dialog().findByRole('alert')
  expect(sends).toBe(1)
})

test('opening the second plan preselects it and changing targets recalculates the typed amount', async () => {
  const sends: RequestBody<'createDeposit'>[] = []
  server.use(
    detail({
      ...fund,
      plans: [...fund.plans, { id: 8, name: 'Reserve' }],
      holdings: [
        ...fund.holdings,
        { ...first, id: 23, name: 'Parked', investment_plan_id: 8, share: 0 },
        {
          ...second,
          id: 24,
          name: 'Income',
          investment_plan_id: 8,
          share: 100,
        },
      ],
    }),
    http.post(deposits, async ({ request }) => {
      sends.push((await request.json()) as RequestBody<'createDeposit'>)
      return HttpResponse.json(fund, { status: 201 })
    }),
  )
  const { user } = renderApp('/investments/1')
  const group = within(await screen.findByRole('region', { name: 'Reserve' }))
  await user.click(group.getByRole('button', { name: 'Add money' }))
  const where = await dialog().findByLabelText('Where')
  expect(where).toHaveDisplayValue('Reserve')
  await user.keyboard('12,50')
  expect(field('Parked')).toHaveValue('0,00')
  expect(field('Income')).toHaveValue('12,50')
  await user.selectOptions(where, 'Future')
  expect(field('Local')).toHaveValue('2,50')
  await user.selectOptions(where, 'Balance')
  expect(dialog().queryByLabelText('Local')).toBeNull()
  await user.click(button('Add money'))
  await waitFor(() => {
    expect(sends).toEqual([
      {
        seen_currency: 'PLN',
        parts: [{ id: 11, seen_version: 'v1', amount: 1250 }],
      },
    ])
  })
})

test('reloading a changed plan uses the new shares and versions and retains the amount', async () => {
  const sends: RequestBody<'createDeposit'>[] = []
  server.use(
    http.post(deposits, async ({ request }) => {
      sends.push((await request.json()) as RequestBody<'createDeposit'>)
      if (sends.length > 1) return HttpResponse.json(fund, { status: 201 })
      server.use(
        detail({
          ...fund,
          holdings: [
            { ...first, share: 40, version: 'v2' },
            { ...second, share: 60, version: 'v3' },
          ],
        }),
      )
      return HttpResponse.json<Problem>(
        {
          status: 409,
          type: 'holding-changed',
          title: 'Changed',
          errors: { 'parts.0.amount': ['has changed'] },
        },
        { status: 409 },
      )
    }),
  )
  const { user } = renderApp('/investments')
  await user.click(await open('Add money'))
  await dialog().findByLabelText('Amount')
  await user.keyboard('100{Enter}')
  await user.click(
    await dialog().findByRole('button', { name: 'Reload values' }),
  )
  await waitFor(() => {
    expect(field('Global')).toHaveValue('40,00')
  })
  expect(field('Amount')).toHaveValue('100,00')
  await user.dblClick(button('Add money'))
  await waitFor(() => {
    expect(sends).toHaveLength(2)
  })
  expect(sends[1]?.parts).toEqual([
    { id: 21, seen_version: 'v2', amount: 4000 },
    { id: 22, seen_version: 'v3', amount: 6000 },
  ])
})

test('an indexed refusal skips zero parts and focuses the right field after unlocking', async () => {
  let finish!: () => void
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  server.use(
    detail({
      ...fund,
      holdings: [
        { ...first, share: 0 },
        { ...second, share: 100 },
      ],
    }),
    http.post(deposits, async () => {
      await pending
      return HttpResponse.json<Problem>(
        {
          status: 422,
          type: 'about:blank',
          title: 'Invalid',
          errors: { 'parts.0.amount': ['Too much here.'] },
        },
        { status: 422 },
      )
    }),
  )
  const { user } = renderApp('/investments')
  await user.click(await open('Add money'))
  const amount = await dialog().findByLabelText('Amount')
  await user.keyboard('10{Enter}')
  await dialog().findByText('Saving…')
  expect(amount).toBeDisabled()
  expect(field('Local')).toBeDisabled()
  finish()
  await dialog().findByText('Too much here.')
  await waitFor(() => {
    expect(field('Local')).toHaveFocus()
  })
})

test('when deletions leave only zero shares the form explains how to allocate manually', async () => {
  server.use(detail({ ...fund, holdings: [{ ...first, share: 0 }] }))
  const { user } = renderApp('/investments')
  await user.click(await open('Add money'))
  await dialog().findByLabelText('Amount')
  await user.keyboard('10')
  expect(field('Global')).toHaveValue('0,00')
  expect(dialog().getByText(/enter each amount/i)).toBeVisible()
})

test('a holding still waiting for its first money leaves the plan’s gain showing', async () => {
  server.use(
    detail({
      ...fund,
      holdings: [first, second, { ...second, id: 23, value: 0, paid_in: null }],
    }),
  )
  renderApp('/investments/1')
  const group = within(await screen.findByRole('region', { name: 'Future' }))
  expect(group.getByText('+20,00 PLN (+25,0 %)')).toBeVisible()
})

test('the message about shares goes away once they add up', async () => {
  const { user } = renderApp('/investments/1')
  const group = within(await screen.findByRole('region', { name: 'Future' }))
  await user.click(group.getByRole('button', { name: 'Edit plan' }))
  const share = within(
    dialog().getByRole('group', { name: 'Holding 1' }),
  ).getByLabelText('Share (%)')
  await user.clear(share)
  await user.type(share, '70')
  await user.click(button('Save'))
  expect(await dialog().findByText('Shares must add up to 100%.')).toBeVisible()
  await user.clear(share)
  await user.type(share, '80')
  expect(dialog().queryByText('Shares must add up to 100%.')).toBeNull()
})
