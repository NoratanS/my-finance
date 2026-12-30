import {
  forecastNote,
  insightSummary,
  periodLabel,
  restName,
  seriesName,
  splitNote,
} from '@/features/insights/insightWords'
import type { Drawing } from '@/features/insights/report/drawing'
import {
  chartGeometry,
  columns,
  panels,
  pageCapacity,
} from '@/features/insights/report/layout'
import type { Report } from '@/features/insights/report/renderReport'
import type { Entry } from '@/features/insights/report/reportResults'
import { metricFormat, resultShape } from '@/features/insights/resultShape'
import { seriesColours } from '@/features/insights/seriesColours'
import { countOf } from '@/lib/countOf'
import { formatDateRange } from '@/lib/dates'

type Insight = Entry['insight']
type Row = Insight['series'][number] & { name: string; colour: string }
type Block = { height: number; draw: (top: number) => void }
type Format = (minor: number) => string

// Each panel is self-contained, including the dates, legend, exact values and any notes.
export function* detailBlocks(
  pen: Drawing,
  report: Report,
  { name, insight }: Entry,
  number: number,
) {
  const { ink, lines, text } = pen
  const { plan, series, transaction_count, periods } = insight
  const { tags, groups, currency } = report
  const { overTime, split, matched } = resultShape(insight)
  const format = metricFormat(plan.metric, currency)
  const rest = restName(plan, groups)
  const colours = seriesColours(series)
  const rows = series.map((row, i) => ({
    ...row,
    name: row.kind === 'all' ? 'Amount' : seriesName(row, rest),
    colour: row.kind === 'all' ? ink.accent : (colours[i] ?? ink.accent),
  }))
  const summary = lines(insightSummary(plan, tags, groups), 162, 9)
  const dates = `${formatDateRange(insight.from, insight.to)} · ${countOf(transaction_count, 'transaction')}`
  const notes = [
    !matched && 'No transactions match this plan.',
    forecastNote(insight.forecast_months),
    split &&
      splitNote(plan, tags, groups, {
        overlaps: insight.overlap_count,
        rest: series.some((row) => row.kind === 'rest'),
      }),
  ].flatMap((note) => (note ? lines(note, 162, 8.5) : []))
  let continued = false
  function wrap(body?: Block): Block {
    const title = lines(name + (continued ? ' · continued' : ''), 93, 13, true)
    const captionY = 12 + title.length * 6.2
    const bodyY = captionY + summary.length * 4.5 + 10
    const noteY = bodyY + (body?.height ?? 0)
    return {
      height: noteY + notes.length * 4.3 + 5,
      draw(top) {
        text(
          String(number).padStart(2, '0'),
          24,
          top + 12,
          10,
          ink.accent,
          true,
        )
        title.forEach((line, i) => {
          text(line, 34, top + 12 + i * 6.2, 13, ink.text, true)
        })
        const total = format(insight.total)
        text(
          total,
          186,
          top + 12,
          total.length > 18 ? 10 : 14,
          ink.text,
          true,
          'right',
        )
        summary.forEach((line, i) => {
          text(line, 24, top + captionY + i * 4.5, 9, ink.accent)
        })
        text(dates, 24, top + bodyY - 5, 9, ink.muted)
        body?.draw(top + bodyY)
        notes.forEach((line, i) => {
          text(line, 24, top + noteY + i * 4.3 + 1, 8.5, ink.muted)
        })
      },
    }
  }
  // Long names can consume several extra lines. Measure before committing a panel to the page.
  function* fit(
    start: number,
    end: number,
    body: (start: number, end: number) => Block,
  ): Generator<Block> {
    const block = wrap(body(start, end))
    if (block.height > pageCapacity && end - start > 1) {
      const middle = Math.floor((start + end) / 2)
      yield* fit(start, middle, body)
      yield* fit(middle, end, body)
    } else {
      yield block
      continued = true
    }
  }
  if (overTime) {
    const extent: [number, number] = [0, 0]
    for (const row of rows) {
      extent[0] = Math.min(extent[0], ...row.amounts)
      extent[1] = Math.max(extent[1], ...row.amounts)
    }
    for (const { column, start, end } of panels(rows.length, periods.length)) {
      const group = rows.slice(column, column + columns)
      yield* fit(start, end, (a, b) =>
        chartTable(pen, insight, group, a, b, format, extent),
      )
    }
  } else if (split) {
    for (let i = 0; i < rows.length; i += 20) {
      yield* fit(i, Math.min(rows.length, i + 20), (a, b) =>
        splitTotals(pen, rows.slice(a, b), format),
      )
    }
  } else yield wrap()
}

function splitTotals(
  { ink, pdf, rule, text }: Drawing,
  rows: Row[],
  format: Format,
): Block {
  return {
    height: rows.length * 9 + 4,
    draw(top) {
      rows.forEach((row, i) => {
        const y = top + 9 * i
        rule(y)
        pdf.setFillColor(row.colour).circle(25, y + 4.5, 1.1, 'F')
        text(row.name, 29, y + 5.7, 9, ink.text)
        text(format(row.total), 186, y + 5.7, 9, ink.text, true, 'right')
      })
    },
  }
}

function chartTable(
  pen: Drawing,
  insight: Insight,
  rows: Row[],
  start: number,
  end: number,
  format: Format,
  extent: number[],
): Block {
  const { ink, pdf, lines, text, rule } = pen
  const { periods, plan } = insight
  const part = periods.slice(start, end)
  const values = rows.map((row) => row.amounts.slice(start, end))
  const { baseline, bars } = chartGeometry(values, 162, 32, extent)
  const step = 120 / rows.length
  const labels = rows.map((row) => lines(row.name, step - 6, 8.5, true))
  const headHeight = 4 * Math.max(...labels.map((label) => label.length)) + 5
  const last = end === periods.length
  const rowHeight = 7
  const hasForecast = periods.some((period) => period.forecast)
  return {
    height: 43 + headHeight + rowHeight * (part.length + Number(last)) + 5,
    draw(top) {
      const axis = top + 34
      pdf
        .setDrawColor(ink.muted)
        .setLineWidth(0.2)
        .line(24, top + 2 + baseline, 186, top + 2 + baseline)
      for (const bar of bars) {
        if (!bar.height) continue
        const colour = rows[bar.series]?.colour ?? ink.accent
        const forecast = part[bar.period]?.forecast
        pdf.setFillColor(colour).setDrawColor(colour).setLineWidth(0.45)
        if (forecast) pdf.setLineDashPattern([1, 0.8], 0)
        pdf.rect(
          24 + bar.x,
          top + 2 + bar.y,
          bar.width,
          bar.height,
          forecast ? 'S' : 'F',
        )
        if (forecast) pdf.setLineDashPattern([], 0)
      }
      const slot = 162 / part.length
      const axisLabels = part.map((period) =>
        periodLabel(period, plan.interval, 'axis'),
      )
      const every = Math.ceil(
        (Math.max(...axisLabels.map((label) => label.length)) * 1.6 + 2) / slot,
      )
      axisLabels.forEach((label, i) => {
        if (i % every === 0)
          text(
            label,
            24 + (i + 0.5) * slot,
            axis + 5,
            7.5,
            ink.muted,
            false,
            'center',
          )
      })
      const head = top + 43 + headHeight
      const right = (i: number) => 186 - step * (rows.length - i - 1)
      text('Period', 24, head - 3, 8.5, ink.muted, true)
      labels.forEach((label, i) => {
        const x = right(i)
        const y = head - 3 - (label.length - 1) * 4
        label.forEach((line, j) => {
          text(line, x, y + j * 4, 8.5, ink.muted, true, 'right')
        })
        pdf
          .setFillColor(rows[i]?.colour ?? ink.accent)
          .circle(x - pdf.getTextWidth(label[0] ?? '') - 2.5, y - 1, 1, 'F')
      })
      part.forEach((period, i) => {
        const y = head + i * rowHeight
        if (period.forecast) pdf.setLineDashPattern([1, 0.8], 0)
        rule(y)
        pdf.setLineDashPattern([], 0)
        const label =
          periodLabel(period, plan.interval, 'table') +
          (period.forecast ? ' (forecast)' : '')
        text(label, 24, y + 4.7, 8.5, period.forecast ? ink.muted : ink.text)
        rows.forEach((row, j) => {
          text(
            format(row.amounts[start + i] ?? 0),
            right(j),
            y + 4.7,
            8.5,
            ink.text,
            false,
            'right',
          )
        })
      })
      if (last) {
        const y = head + part.length * rowHeight
        rule(y)
        text(
          hasForecast ? 'Total (actual)' : 'Total',
          24,
          y + 5,
          9,
          ink.text,
          true,
        )
        rows.forEach((row, i) => {
          text(format(row.total), right(i), y + 5, 8.5, ink.text, true, 'right')
        })
      }
    },
  }
}
