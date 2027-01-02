import type { components } from '@/api/schema'

export type Transaction = components['schemas']['Transaction']
export type TransactionPage = components['schemas']['TransactionPage']

// A 10,00 expense on 3 October 2026, untagged, unless given.
export const row = (
  id: number,
  description: string,
  extra: Partial<Transaction> = {},
): Transaction => ({
  id,
  amount: 1000,
  kind: 'expense',
  date: '2026-10-03',
  description,
  tags: [],
  subscription: null,
  ...extra,
})

// Page 1 of 1 for October 2026, empty and with nothing untagged, unless given.
export const pageMeta = (
  meta: Partial<TransactionPage['meta']> = {},
): TransactionPage['meta'] => ({
  page: 1,
  total_pages: 1,
  total_count: 0,
  period: '2026-10',
  totals: { expense: 0, income: 0, net: 0 },
  untagged_count: 0,
  ...meta,
})

// The list's body: its rows are all there is unless the meta says otherwise.
export const transactionPage = (
  data: Transaction[],
  meta: Partial<TransactionPage['meta']> = {},
): TransactionPage => ({
  data,
  meta: pageMeta({ total_count: data.length, ...meta }),
})
