import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, onTestFinished, expect, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import { defaultPlan } from '@/features/insights/insightAddress'
import { insightQueries } from '@/features/insights/insightQueries'
import {
  askedPlan,
  insightAnswered,
  insightOf,
  insightPending,
} from '@/test/insightHandlers'
import { renderApp } from '@/test/renderApp'
import { savedInsight, savedInsightsListed } from '@/test/savedInsightHandlers'
import { server } from '@/test/server'
import { signedInAs } from '@/test/sessionHandlers'
import { tagsListed } from '@/test/tagHandlers'

const spend = savedInsight(1, 'Spending', { pinned: true })
const income = savedInsight(2, 'Pay', {
  query: { ...defaultPlan, metric: 'income' },
})
const daily = savedInsight(3, 'Daily', {
  query: { ...defaultPlan, interval: 'day' },
})

async function openReport(...rows: components['schemas']['SavedInsight'][]) {
  server.use(
    signedInAs(),
    tagsListed([]),
    savedInsightsListed(rows),
    insightAnswered().handler,
  )
  const { user, queryClient } = renderApp('/insights')
  await screen.findByRole('form', { name: 'Save this insight' })
  await user.click(screen.getByRole('button', { name: 'Download report' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Download report' }))
  const button = (name: string) => dialog.getByRole('button', { name })
  return { user, dialog, button, queryClient }
}

afterEach(() => {
  vi.useRealTimers()
})

test('an empty ledger explains how to start and Escape dismisses the dialog', async () => {
  const { user, dialog } = await openReport()
  expect(await dialog.findByText(/Save an insight first/)).toBeVisible()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('select all respects broken plans, shows the reason and prevents All time with daily insights', async () => {
  const broken = savedInsight(4, 'Old shops', { broken: { tags: ['Food'] } })
  const { user, dialog, button } = await openReport(spend, daily, broken)
  expect(button('Download PDF')).toBeDisabled()
  expect(dialog.getByRole('radio', { name: 'As in the app' })).toBeChecked()
  expect(dialog.getByRole('combobox', { name: 'Range' })).toHaveDisplayValue(
    'Each saved range',
  )
  await user.click(button('Select all'))
  expect(dialog.getByText('2 selected')).toBeVisible()
  expect(dialog.getByRole('checkbox', { name: /Spending/ })).toBeChecked()
  const old = dialog.getByRole('checkbox', { name: 'Old shops' })
  expect(old).toBeDisabled()
  expect(old).not.toBeChecked()
  expect(old).toHaveAccessibleDescription(/the tag Food was deleted/)
  expect(dialog.getByRole('link', { name: /Fix Old shops/ })).toHaveAttribute(
    'href',
    '/insights?saved=4',
  )
  expect(dialog.getByRole('option', { name: 'All time' })).toBeDisabled()
  await user.click(button('Clear all'))
  expect(button('Download PDF')).toBeDisabled()
  await user.selectOptions(
    dialog.getByRole('combobox', { name: 'Range' }),
    'all_time',
  )
  expect(dialog.getByRole('checkbox', { name: 'Daily' })).toBeDisabled()
  await user.click(button('Select all'))
  expect(dialog.getByText('1 selected')).toBeVisible()
})

function downloads() {
  const files: string[] = []
  const capture = (event: MouseEvent) => {
    if (event.target instanceof HTMLAnchorElement && event.target.download) {
      event.preventDefault()
      files.push(event.target.download)
    }
  }
  document.addEventListener('click', capture)
  onTestFinished(() => {
    document.removeEventListener('click', capture)
  })
  return files
}

test('a double click downloads once, in ledger time, fetching duplicate overrides once', async () => {
  vi.setSystemTime(new Date('2026-10-10T23:30:00Z'))
  const { user, dialog, button } = await openReport(
    spend,
    savedInsight(5, 'Shopping', {
      query: { ...defaultPlan, range: 'this_month' },
    }),
  )
  const files = downloads()
  const runs = insightAnswered(() => ({ total: 123456, transaction_count: 2 }))
  server.use(runs.handler)
  await user.click(button('Select all'))
  await user.selectOptions(
    dialog.getByRole('combobox', { name: 'Range' }),
    'last_6_months',
  )
  await user.click(dialog.getByRole('radio', { name: 'Light, for printing' }))
  await user.dblClick(button('Download PDF'))
  await waitFor(() => {
    expect(files).toEqual(['my-finance-report-2026-10-11.pdf'])
  })
  expect(runs.asked).toEqual([{ ...defaultPlan, range: 'last_6_months' }])
  expect(screen.queryByRole('dialog')).toBeNull()
})

test.each(['Retry', 'Leave out'])(
  'a fresh result fails and waits for %s before saving',
  async (choice) => {
    const { user, dialog, button } = await openReport(spend, income)
    const files = downloads()
    server.use(
      http.get('/api/insight', ({ request }) => {
        const plan = askedPlan(request.url)
        return plan.metric === 'spend'
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json(insightOf(plan))
      }),
    )
    await user.click(button('Select all'))
    await user.click(button('Download PDF'))
    expect(await dialog.findByRole('alert')).toHaveTextContent(/Spending/)
    expect(files).toHaveLength(0)
    const runs = insightAnswered()
    server.use(runs.handler)
    await user.click(button(choice))
    await waitFor(() => {
      expect(files).toHaveLength(1)
    })
    expect(runs.asked).toEqual(choice === 'Retry' ? [defaultPlan] : [])
  },
)

test('Cancel stops a pending report before it can save', async () => {
  const { user, dialog, button } = await openReport(spend)
  server.use(insightPending())
  const files = downloads()
  await user.click(dialog.getByRole('checkbox', { name: /Spending/ }))
  await user.click(button('Download PDF'))
  expect(dialog.getByRole('status')).toHaveTextContent('0 of 1')
  await user.click(button('Cancel'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(files).toHaveLength(0)
})

test('Cancel stops a four-plan queue after at most three simultaneous requests', async () => {
  const net = savedInsight(4, 'Balance', {
    query: { ...defaultPlan, metric: 'net' },
  })
  const { user, button } = await openReport(spend, income, daily, net)
  const files = downloads()
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const asked: string[] = []
  const finished: string[] = []
  server.use(
    http.get('/api/insight', async ({ request }) => {
      asked.push(request.url)
      await gate
      finished.push(request.url)
      return HttpResponse.json(insightOf(askedPlan(request.url)))
    }),
  )
  await user.click(button('Select all'))
  await user.click(button('Download PDF'))
  await waitFor(() => {
    expect(asked).toHaveLength(3)
  })
  await user.click(button('Cancel'))
  release()
  await waitFor(() => {
    expect(finished).toHaveLength(3)
  })
  expect(asked).toHaveLength(3)
  expect(files).toHaveLength(0)
})

test.each(['refresh', 'midnight'])(
  'retry reloads earlier successes after a ledger %s',
  async (change) => {
    vi.setSystemTime(new Date('2026-10-10T21:59:00Z'))
    const { user, dialog, button, queryClient } = await openReport(
      spend,
      income,
    )
    const files = downloads()
    server.use(
      http.get('/api/insight', ({ request }) => {
        const plan = askedPlan(request.url)
        return plan.metric === 'income'
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json(
              insightOf(plan, { total: 1000, transaction_count: 1 }),
            )
      }),
    )
    await user.click(button('Select all'))
    await user.click(button('Download PDF'))
    expect(await dialog.findByRole('alert')).toHaveTextContent('Pay')

    if (change === 'refresh') {
      server.use(
        insightAnswered(() => ({ total: 2000, transaction_count: 1 })).handler,
      )
      await queryClient.refetchQueries(insightQueries.result(defaultPlan))
      await screen.findByText('20,00')
    } else vi.setSystemTime(new Date('2026-10-10T22:01:00Z'))

    const runs = insightAnswered(() => ({ total: 2000, transaction_count: 1 }))
    server.use(runs.handler)
    await user.click(button('Retry'))
    await waitFor(() => {
      expect(files).toHaveLength(1)
    })
    expect(runs.asked).toHaveLength(2)
    expect(runs.asked).toEqual(
      expect.arrayContaining([spend.query, income.query]),
    )
  },
)
