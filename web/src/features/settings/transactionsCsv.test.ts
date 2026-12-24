import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { transactionsCsv } from '@/features/settings/transactionsCsv'
import { emptyBackup } from '@/test/emptyBackup'

type Backup = components['schemas']['Backup']
type BackupTransaction = Backup['transactions'][number]

const ledger = (
  transactions: Partial<BackupTransaction>[],
  tags: Backup['tags'] = [],
): Backup => ({
  ...emptyBackup,
  tags,
  transactions: transactions.map((transaction, index) => ({
    id: index + 1,
    date: '2026-10-08',
    kind: 'expense',
    amount: 2399,
    description: 'Spotify Premium',
    tag_links: [],
    charge_due_on: null,
    advanced_next_charge_to: null,
    subscription_id: null,
    ...transaction,
  })),
})

const link = (tag_id: number) => ({
  tag_id,
  created_at: '2026-10-08T11:30:00Z',
})

const tag = (id: number, name: string) => ({
  id,
  name,
  colour: null,
  tag_group_id: null,
})

const header = 'Date,Type,Amount,Currency,Description,Tags'
const bom = '﻿'

test('an empty ledger gives the BOM and the header line only', () => {
  expect(transactionsCsv(ledger([]))).toBe(`${bom}${header}\r\n`)
})

test('each transaction is a CRLF row with a signed dot-decimal amount', () => {
  const csv = transactionsCsv(
    ledger([
      { kind: 'expense', amount: 2399 },
      { kind: 'income', amount: 120000, description: 'Salary' },
    ]),
  )

  expect(csv).toBe(
    `${bom}${header}\r\n` +
      '2026-10-08,Expense,-23.99,PLN,Spotify Premium,\r\n' +
      '2026-10-08,Income,1200.00,PLN,Salary,\r\n',
  )
})

test('a description with a comma, quotes, a newline and Polish letters round-trips quoted', () => {
  const csv = transactionsCsv(
    ledger([{ description: 'Obiad, "Żurek"\nz chlebem, łyżka' }]),
  )

  expect(csv).toContain(',PLN,"Obiad, ""Żurek""\nz chlebem, łyżka",\r\n')
})

test('a cell that a spreadsheet would read as a formula starts with an apostrophe', () => {
  const csv = transactionsCsv(
    ledger(
      [
        { description: '=SUM(A1)', tag_links: [link(1)] },
        { description: '=SUM(A1,B1)' },
        { description: '+48 600' },
        { description: '-5' },
        { description: '\tTab' },
        { description: '\rReturn' },
      ],
      [tag(1, '@home')],
    ),
  )

  expect(csv.split('\r\n').slice(1, -1)).toEqual([
    "2026-10-08,Expense,-23.99,PLN,'=SUM(A1),'@home",
    `2026-10-08,Expense,-23.99,PLN,"'=SUM(A1,B1)",`,
    "2026-10-08,Expense,-23.99,PLN,'+48 600,",
    "2026-10-08,Expense,-23.99,PLN,'-5,",
    "2026-10-08,Expense,-23.99,PLN,'\tTab,",
    `2026-10-08,Expense,-23.99,PLN,"'\rReturn",`,
  ])
})

test('a formula behind leading spaces of any kind, or written in full-width signs, starts with an apostrophe too', () => {
  const csv = transactionsCsv(
    ledger([
      { description: ' =SUM(A1)' },
      { description: '　 +48 600' },
      { description: '＝SUM(A1)' },
      { description: '＋48' },
      { description: '－5' },
      { description: '＠home' },
      { description: ' Lunch = 20' },
    ]),
  )

  expect(csv.split('\r\n').slice(1, -1)).toEqual([
    "2026-10-08,Expense,-23.99,PLN,' =SUM(A1),",
    "2026-10-08,Expense,-23.99,PLN,'　 +48 600,",
    "2026-10-08,Expense,-23.99,PLN,'＝SUM(A1),",
    "2026-10-08,Expense,-23.99,PLN,'＋48,",
    "2026-10-08,Expense,-23.99,PLN,'－5,",
    "2026-10-08,Expense,-23.99,PLN,'＠home,",
    '2026-10-08,Expense,-23.99,PLN, Lunch = 20,',
  ])
})

test('tags come out A–Z the Polish way, joined with a semicolon', () => {
  const csv = transactionsCsv(
    ledger(
      [{ tag_links: [link(1), link(2), link(3)] }],
      [tag(1, 'Zakupy'), tag(2, 'Łódź'), tag(3, 'Lidl')],
    ),
  )

  expect(csv).toContain(',Spotify Premium,Lidl; Łódź; Zakupy\r\n')
})

test('a blank description is an empty cell', () => {
  const csv = transactionsCsv(ledger([{ description: '' }]))

  expect(csv).toContain('2026-10-08,Expense,-23.99,PLN,,\r\n')
})

test('a formula after a semicolon is guarded too, as a spreadsheet splitting on ; would start a cell there', () => {
  const csv = transactionsCsv(
    ledger(
      [
        {
          description: 'lunch;=1+1; @SUM(A1);plain',
          tag_links: [link(1), link(2)],
        },
      ],
      [tag(1, '-B'), tag(2, '+A')],
    ),
  )

  expect(csv).toContain("lunch;'=1+1;' @SUM(A1);plain")
  expect(csv).toContain("'-B;' +A")
})
