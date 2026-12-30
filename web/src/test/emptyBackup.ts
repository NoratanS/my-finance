import type { components } from '@/api/schema'

export const emptyBackup: components['schemas']['Backup'] = {
  format: 'my-finance-backup',
  version: 2,
  exported_at: '2026-12-06T00:30:00+01:00',
  amounts:
    'integer minor units (1/100 of the currency); a transaction’s kind gives its sign',
  account: {
    email: 'marta@example.com',
    currency: 'PLN',
    time_zone: 'Europe/Warsaw',
    accent: '#7fb0ff',
  },
  tag_groups: [],
  tags: [],
  transactions: [],
  budgets: [],
  subscriptions: [],
  saved_insights: [],
  investment_accounts: [],
  investment_plans: [],
  holdings: [],
}
