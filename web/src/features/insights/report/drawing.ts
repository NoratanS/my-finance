import type { jsPDF } from 'jspdf'
import { accentOnPaper, accentShades } from '@/lib/accent'

// Graphite from index.css, with opaque dividers for PDF viewers and a white paper variant.
const palette = {
  graphite: {
    page: '#0c0c0e',
    card: '#1a1a1d',
    line: '#35353b',
    text: '#f4f4f6',
    muted: '#a4a4ad',
  },
  paper: {
    page: '#ffffff',
    card: '#f6f7fa',
    line: '#d9dee7',
    text: '#1a1a1d',
    muted: '#555761',
  },
}

// Normalize decomposed Polish letters. An unsupported glyph can truncate the rest of a jsPDF text run.
const printable = (s: string) =>
  s
    .normalize()
    .replace(/\s+/gu, ' ')
    .replace(/[^\u0020-\u017Fẞ\u2010-\u2027‰€№™−]/gu, '�')

export function drawing(pdf: jsPDF, light: boolean, accent: string) {
  const ink = light
    ? { ...palette.paper, accent: accentOnPaper(accent) }
    : { ...palette.graphite, accent: accentShades(accent).text }
  const font = (size: number, bold: boolean) =>
    pdf.setFont('Noto', bold ? 'bold' : 'normal').setFontSize(size)
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    colour = ink.text,
    bold = false,
    align: 'left' | 'right' | 'center' = 'left',
  ) => {
    font(size, bold)
      .setTextColor(colour)
      .text(printable(value), x, y, { align })
  }
  function lines(
    value: string,
    width: number,
    size: number,
    bold = false,
  ): string[] {
    return font(size, bold).splitTextToSize(printable(value), width) as string[]
  }
  const rule = (y: number, x = 24, end = 186) =>
    pdf.setDrawColor(ink.line).setLineWidth(0.25).line(x, y, end, y)
  const card = (y: number, height: number) =>
    pdf.setFillColor(ink.card).roundedRect(16, y, 178, height, 5, 5, 'F')
  const page = () => {
    pdf.setFillColor(ink.page).rect(0, 0, 210, 297, 'F')
    rule(275, 16, 194)
    text('My Finance', 16, 281, 8, ink.muted, true)
    text(String(pdf.getNumberOfPages()), 194, 281, 8, ink.muted, true, 'right')
  }
  return { pdf, ink, text, lines, rule, card, page }
}
export type Drawing = ReturnType<typeof drawing>
