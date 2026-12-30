import type {
  Account as Detail,
  Holding,
  Overview,
} from '@/features/investments/investments'

export const cash: Holding = {
  id: 11,
  version: 'v1',
  investment_account_id: 1,
  investment_plan_id: null,
  share: null,
  name: 'Balance',
  value: 10000,
  valued_on: '2026-12-05',
  asset_class: 'cash',
  annual_rate_bps: 525,
  symbol: null,
  isin: null,
  paid_in: null,
  paid_in_since: null,
  paid_in_regularly: false,
  yearly_return: { rate: 0.0525, reason: null },
}
export const bank: Detail = {
  id: 1,
  name: 'Rainy day',
  currency: 'PLN',
  kind: 'savings',
  contributions: null,
  shared_contributions: null,
  contributions_year: null,
  self_employed: null,
  limit: null,
  remaining: null,
  plans: [],
  holdings: [cash],
}
export const noReturn = {
  rate: null,
  coverage: 0,
  reason: 'needs what you paid in',
}
export const empty: Overview = {
  total: 0,
  currency: 'PLN',
  incomplete: false,
  accounts: [],
  rates: [],
  by_kind: [],
  by_asset_class: [],
  yearly_return: noReturn,
}
export const savings: Overview = {
  ...empty,
  total: 10000,
  yearly_return: { ...cash.yearly_return, coverage: 1 },
  accounts: [
    {
      ...bank,
      holding_count: 1,
      native_value: 10000,
      converted_value: 10000,
      oldest_valued_on: cash.valued_on,
      yearly_return: { ...cash.yearly_return, coverage: 1 },
    },
  ],
  by_kind: [{ kind: 'savings', value: 10000, share: 1 }],
  by_asset_class: [{ asset_class: 'cash', value: 10000, share: 1 }],
}
