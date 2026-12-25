import type { UseFormRegisterReturn } from 'react-hook-form'
import { Field } from '@/features/investments/InvestmentDialog'
import { assets } from '@/features/investments/investmentFields'
import { classes, type Holding } from '@/features/investments/investments'

// What belongs in each, since a broker lists the wrapper (ETF, ETC, fund) and the class is what's inside it.
const examples = {
  stocks: 'shares, stock ETFs',
  bonds: 'savings bonds, bond ETFs',
  commodities: 'gold ETCs, silver',
  real_estate: 'REITs, property funds',
  crypto: 'coins, crypto ETNs',
  cash: 'balances, deposits',
  mixed: 'stocks and bonds in one',
  other: undefined,
} satisfies Record<Holding['asset_class'], string | undefined>

export function AssetClassField({
  registration,
  error,
}: {
  registration: UseFormRegisterReturn
  error?: string
}) {
  return (
    <Field
      label="Asset class"
      registration={registration}
      error={error}
      hint="Go by what it holds: a world ETF is Stocks, a gold ETC is Gold & commodities."
      options={assets.map((asset) => (
        <option key={asset} value={asset}>
          {classes[asset]}
          {examples[asset] && ` (${examples[asset]})`}
        </option>
      ))}
    />
  )
}
