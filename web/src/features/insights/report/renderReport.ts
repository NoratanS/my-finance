import { jsPDF } from 'jspdf'
import type { components } from '@/api/schema'
import { monthSpan, rangeLabel } from '@/features/insights/insightWords'
import { drawing, type Drawing } from '@/features/insights/report/drawing'
import { detailBlocks } from '@/features/insights/report/detailBlocks'
import { placeBlock } from '@/features/insights/report/layout'
import type { Entry } from '@/features/insights/report/reportResults'
import regular from '@/features/insights/report/fonts/NotoSans_400Regular.ttf?inline'
import bold from '@/features/insights/report/fonts/NotoSans_700Bold.ttf?inline'
import { metricFormat } from '@/features/insights/resultShape'
import { formatCalendarDate } from '@/lib/dates'

type Named = { id: number; name: string }
export type Report = {
  entries: Entry[]
  today: string
  timeZone: string
  currency: components['schemas']['Currency']
  light: boolean
  accent: string
  tags: Named[]
  groups: Named[]
}

function index({ pdf, ink, page, text, lines, rule }: Drawing, report: Report) {
  const { entries, today, currency, timeZone } = report
  const first = entries
    .map(({ insight }) => insight.from)
    .sort()
    .at(0)
  const last = entries
    .map(({ insight }) => insight.to)
    .sort()
    .at(-1)
  const span = monthSpan(first ?? today, last ?? today)
  page()
  text('Insights report', 16, 28, 30, ink.text, true)
  text(span, 16, 40, 15, ink.accent, true)
  text(
    `Generated ${formatCalendarDate(today)} · ${timeZone}`,
    16,
    50,
    10,
    ink.muted,
  )
  text(currency, 194, 50, 10, ink.muted, true, 'right')
  function headings(y: number) {
    text('INSIGHT', 28, y, 8, ink.muted, true)
    text('RANGE', 102, y, 8, ink.muted, true)
    text('TOTAL', 194, y, 8, ink.muted, true, 'right')
    rule(y + 4, 16, 194)
    return y + 4
  }
  let cursor = headings(67)
  entries.forEach(({ name, insight }, i) => {
    const title = lines(name, 70, 10, true)
    const height = 14 + 5 * (title.length - 1)
    if (cursor + height > 270) {
      pdf.addPage()
      page()
      text('Insights report · continued', 16, 24, 16, ink.text, true)
      cursor = headings(36)
    }
    const y = cursor + height / 2 + 1.3
    text(String(i + 1).padStart(2, '0'), 16, y, 9, ink.accent, true)
    title.forEach((line, j) => {
      text(line, 28, cursor + 8.3 + 5 * j, 10, ink.text, true)
    })
    text(rangeLabel(insight.plan.range), 102, y, 9, ink.muted)
    text(
      metricFormat(insight.plan.metric, currency)(insight.total),
      194,
      y,
      10,
      ink.text,
      true,
      'right',
    )
    cursor += height
    rule(cursor, 16, 194)
  })
}

export function renderReport(report: Report) {
  const pdf = new jsPDF({ compress: true, putOnlyUsedFonts: true })
  for (const [style, data] of Object.entries({ normal: regular, bold })) {
    const file = style + '.ttf'
    pdf.addFileToVFS(file, data.slice(data.indexOf(',') + 1))
    pdf.addFont(file, 'Noto', style)
  }
  pdf.setProperties({ title: 'Insights report' })
  const pen = drawing(pdf, report.light, report.accent)
  index(pen, report)
  let cursor = 270
  report.entries.forEach((entry, i) => {
    for (const block of detailBlocks(pen, report, entry, i + 1)) {
      const { top, next, newPage } = placeBlock(cursor, block.height)
      if (newPage) {
        pdf.addPage()
        pen.page()
      }
      pen.card(top, block.height)
      block.draw(top)
      cursor = next
    }
  })
  return pdf.output('arraybuffer')
}
