import type { components } from '@/api/schema'
import { formatAmount, formatNet } from '@/lib/money'

type Insight = components['schemas']['Insight']
type Metric = components['schemas']['InsightMetric']
type Currency = components['schemas']['Currency']

// More periods × series than this would draw columns too thin to read at 390 (about 5 px), so the table shows them (grilling 80).
const chartCap = 60

// What an answer draws, read by the Result card and the dashboard's tiles alike: over time (columns, or the table over the
// cap) or as one total (the figure, with split rows when split).
export function resultShape({
  plan,
  periods,
  series,
  transaction_count,
}: Insight) {
  const matched = transaction_count > 0
  // A forecast with something in it: nothing in range and nothing ahead is the empty state, not a bare "Forecast".
  const forecasting = periods.some(
    (period, at) =>
      period.forecast && series.some((each) => (each.amounts[at] ?? 0) !== 0),
  )
  // As one total keeps the figure, and its split rows; nothing matching draws nothing but a forecast from earlier months.
  const overTime = plan.interval !== 'total' && (matched || forecasting)
  // The forecast's three months don't count, so turning it on never takes the chart away.
  const overCap =
    periods.filter((period) => !period.forecast).length * series.length >
    chartCap
  return {
    matched,
    overTime,
    split: plan.split !== 'none' && matched,
    overCap,
  }
}

// Net carries its sign; spend and income are amounts.
export const metricFormat =
  (metric: Metric, currency: Currency) => (minor: number) =>
    metric === 'net'
      ? formatNet(minor, currency)
      : formatAmount(minor, currency)
