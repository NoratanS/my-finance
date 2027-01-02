import type { components } from '@/api/schema'

export type Overview = components['schemas']['Investments']
export type Account = components['schemas']['InvestmentAccountDetail']
export type Summary = components['schemas']['InvestmentAccountSummary']
export type Holding = components['schemas']['Holding']

export const kinds = {
  savings: 'Savings account',
  broker: 'Brokerage account',
  ike: 'IKE',
  ikze: 'IKZE',
  oki: 'OKI',
} satisfies Record<Account['kind'], string>

// GLOSSARY: Asset class. The order a form offers them in.
export const classes = {
  stocks: 'Stocks',
  bonds: 'Bonds',
  commodities: 'Gold & commodities',
  real_estate: 'Property',
  crypto: 'Crypto',
  cash: 'Cash',
  mixed: 'Mixed fund',
  other: 'Other',
} satisfies Record<Holding['asset_class'], string>

const percentage = (digits: number) => {
  const format = new Intl.NumberFormat('pl-PL', {
    style: 'percent',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  return (fraction: number) =>
    format.format(fraction).replace('%', ' %').replace('-', '−')
}
export const percent = percentage(1)
// Rates are quoted to two decimals, like 5,45 % on a bond.
export const returnPercent = percentage(2)

export function returnLabel({ rate, reason }: Holding['yearly_return']) {
  if (rate !== null) return returnPercent(rate)
  return reason === 'too early' ? 'Too early' : 'Not available'
}

export function plansFor(account: Account) {
  return account.plans.map((plan) => {
    const holdings = account.holdings.filter(
      (h) => h.investment_plan_id === plan.id,
    )
    const shares = holdings.map((h) => h.share ?? 0)
    const total = shares.reduce((a, b) => a + b, 0)
    const value = holdings.reduce((n, h) => n + h.value, 0)
    // An empty holding has nothing paid in yet, so it can't hide the others' gain.
    const known = holdings.every((h) => h.paid_in !== null || h.value === 0)
    const paidIn = holdings.reduce((sum, h) => sum + (h.paid_in ?? 0), 0)
    return {
      ...plan,
      holdings,
      shares,
      value,
      paidIn: known && paidIn > 0 ? paidIn : null,
      warning:
        total === 100
          ? null
          : `This plan adds up to ${String(total)}%. Check the shares in Edit plan.`,
    }
  })
}
export type Plan = ReturnType<typeof plansFor>[number]
export const individualHoldings = (account: Account) =>
  account.holdings.filter((h) => h.investment_plan_id === null)
