import assert from 'node:assert/strict'
import {test} from 'node:test'
import {weekStart} from './budget.mjs'
import {parseCsv, weeklyImport} from './tracker-csv.mjs'

const now = Date.parse('2026-12-29T00:15:00+05:30')
const week = weekStart(now)
const base = {date:0, amount:1, type:-1, format:'dmy', mode:'positive'}
const importCsv = (text, mapping = {}) => weeklyImport(parseCsv(text), {...base, ...mapping}, now)

test('reads BOM, CRLF, quoted commas, escaped quotes and multiline cells', () => {
  const text = '\uFEFF"Date",Amount,Note\r\n2026-12-28,"₹1,234.56","Groceries, ""market""\r\nvegetables"\r\n'
  assert.deepEqual(parseCsv(text), {
    headers:['Date', 'Amount', 'Note'],
    rows:[['2026-12-28', '₹1,234.56', 'Groceries, "market"\r\nvegetables']],
  })
  assert.deepEqual(parseCsv('\nDate\tAmount\n2026-12-28\t12\n').rows, [['2026-12-28', '12']])
  assert.deepEqual(parseCsv('Date;Amount\r2026-12-28;12').rows, [['2026-12-28', '12']])
  assert.deepEqual(parseCsv('\tAmount\n2026-12-28\t12').headers, ['', 'Amount'])
})

test('rejects incomplete files, malformed quotes, inconsistent widths and excessive input', () => {
  for (const text of ['', 'Date,Amount', 'Date\n2026-12-28', 'Date,Amount\n2026-12-28',
    'Date,Amount\n2026-12-28,12,Note', 'Date,Amount\n2026-12-28,"12', 'Date,Amount\n2026-12-28,"12"x',
    'Date,Amount\n2026-12-28,1"2', ',\n1,2', 'A,'.repeat(128) + 'B\n1,2']) {
    assert.throws(() => parseCsv(text), {message:'format'}, text)
  }
  assert.throws(() => parseCsv('Date,Amount\n2026-12-28'), {message:'format', row:2})
  assert.throws(() => parseCsv('₹'.repeat(700000)), {message:'size'})
  const text = 'Date,Amount\n' + '2026-12-28,12\n'.repeat(20000)
  assert.equal(parseCsv(text).rows.length, 20000)
  assert.throws(() => parseCsv(text + '2026-12-28,12\n'), {message:'size', row:20002})
})

test('uses Indian calendar dates from Monday through today and keeps equal-valued rows', () => {
  const csv = `Date,Amount,Reference
2026-12-27,500,
28/12/2026,12.34,
2026-12-29T23:59:59.123+05:30,12.34,
29.12.2026 9:04 PM,1.2,
30-12-2026,500,
2026-12-28,600,VP-DEMO-1798500000000
2026-12-28,2,"VP-DEMO-1798500000000 "
2026-12-28,3,VP-DEMO-12345678901234567`
  assert.deepEqual(importCsv(csv), {week, paise:3088, count:5, ignored:2, excluded:1})
  assert.equal(importCsv('Date,Amount\n12/28/2026,1', {format:'mdy'}).count, 1)
  for (const day of ['31/11/2026', '2026-02-29', '2026-12-29T24:01', '29/12/2026 tail']) {
    assert.throws(() => importCsv(`Date,Amount\n${day},7`), {message:'date', row:2})
  }
})

test('separate debit and credit columns allow an empty debit on income rows', () => {
  const split = 'Date,Debit,Credit\n2026-12-28,125,\n2026-12-28,,1500'
  assert.deepEqual(importCsv(split), {week, paise:12500, count:1, ignored:1, excluded:0})
})

test('selects signed expenses and adds INR amounts in exact paise', () => {
  const csv = `Date;Amount;Currency
2026-12-28;₹1,23,456.78; INR
2026-12-28;₹ -10.3;₹
2026-12-29;-₹0.02;inr
2026-12-29;0.00;INR`
  assert.deepEqual(importCsv(csv), {week, paise:12345678, count:1, ignored:3, excluded:0})
  assert.deepEqual(importCsv(csv, {mode:'negative'}), {week, paise:1032, count:2, ignored:2, excluded:0})
  assert.throws(() => importCsv('Date,Amount,Currency\n2026-12-28,7,USD'), {message:'currency', row:2})
  for (const amount of ['12.345', '12e2', '$12', '12,34', 'Infinity', '99999999.999', '']) {
    assert.throws(() => importCsv(`Date;Amount\n2026-12-28;${amount}`), {message:'amount', row:2}, amount)
  }
  assert.equal(importCsv('Date,Amount\n2026-12-28,99999999.99').paise, 9999999999)
  assert.throws(() => importCsv('Date,Amount\n2026-12-28,99999999.99\n2026-12-29,0.01'), {message:'amount', row:3})
})

test('type mode imports debits and expenses, and rejects current-week unknown types', () => {
  const csv = `Date,Amount,Type
2026-12-28,4, Expense
2026-12-28,-2,Debit
2026-12-28,,Credit
2026-12-28,,Transfer-Out
2026-12-28,,
2026-12-27,,Mystery`
  const mode = {mode:'type', type:2}
  assert.deepEqual(importCsv(csv, mode), {week, paise:600, count:2, ignored:4, excluded:0})
  assert.throws(() => importCsv(csv + '\n2026-12-28,7,Mystery', mode), {message:'type', row:8})
  assert.throws(() => importCsv(csv, {...mode, type:-1}), {message:'format'})
  assert.throws(() => importCsv(csv, {...mode, amount:2}), {message:'format'})
})
