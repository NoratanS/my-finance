import type { components } from '@/api/schema'
import { aToZ } from '@/lib/tagOrder'
import { formatDecimalAmount } from '@/lib/money'

type Backup = components['schemas']['Backup']

const header = ['Date', 'Type', 'Amount', 'Currency', 'Description', 'Tags']
const types = { expense: 'Expense', income: 'Income' } as const

// The BOM makes Excel read UTF-8, so Polish letters survive; the others ignore it (grilling 18).
const bom = '﻿'

// Typed text a spreadsheet would run as a formula gets a leading ' (OWASP CSV injection, grilling 20); a spreadsheet
// may trim leading spaces (no-break and ideographic too) or read full-width signs as their ASCII twins.
const formulaStart = /^[\t\r]|^\s*[=+\-@＝＋－＠]/
// Excel in Polish splits on ; whatever the quoting, so what follows one starts a cell too.
const formulaAfterSemicolon = /;(?=\s*[=+\-@＝＋－＠])/g
const guarded = (text: string) =>
  (formulaStart.test(text) ? `'${text}` : text).replace(
    formulaAfterSemicolon,
    ";'",
  )

// RFC 4180: a cell holding a comma, quote or line break is quoted, its quotes doubled.
const cell = (text: string) =>
  /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text

// The ledger as a spreadsheet file: one CRLF row per transaction, in the backup's order (oldest first).
export function transactionsCsv(backup: Backup) {
  const tagsById = new Map(backup.tags.map((tag) => [tag.id, tag]))
  const rows = backup.transactions.map((transaction) => {
    const tags = aToZ(
      transaction.tag_links.flatMap(({ tag_id }) => tagsById.get(tag_id) ?? []),
    )
    return [
      transaction.date,
      types[transaction.kind],
      formatDecimalAmount(transaction.amount, transaction.kind),
      backup.account.currency,
      guarded(transaction.description),
      guarded(tags.map((tag) => tag.name).join('; ')),
    ]
  })
  return (
    bom +
    [header, ...rows].map((row) => row.map(cell).join(',') + '\r\n').join('')
  )
}
