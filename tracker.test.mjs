import {test} from 'node:test'
import assert from 'node:assert/strict'
import {weekStart} from './budget.mjs'
import {currentTracker, paymentsCsv} from './tracker.mjs'
import {parseCsv, weeklyImport} from './tracker-csv.mjs'

const at = Date.parse('2026-12-28T00:01:00+05:30')
const week = weekStart(at)

test('the saved amount expires Monday in India and rejects broken storage', () => {
  assert.equal(currentTracker(null, at), null)
  const saved = JSON.stringify({week, paise:10001})
  assert.equal(currentTracker(saved, at), 10001)
  assert.equal(currentTracker(saved, at + 7 * 86400000), null)
  for (const raw of ['{}', 'bad', '{"week":0}', JSON.stringify({week,paise:-1}), JSON.stringify({week,paise:'100'})])
    assert.throws(() => currentTracker(raw, at))
})

test('only confirmed demo expenses leave the browser and their IDs prevent a second debit', () => {
  const payment = {at, status:'paid', category:1, cost:250, note:'=BAD()', upi:'some@demo'}
  const entries = [payment, {...payment, status:'declined'}, {...payment, status:'skipped'},
    {...payment, at:at+1, lite:true, category:null, cost:300}]
  const csv = paymentsCsv(entries)
  assert.equal(csv, 'Date,Amount,Type,Category,Currency,ID\r\n' +
    '2026-12-28,250,Expense,groceries,INR,VP-DEMO-' + at + '\r\n' +
    '2026-12-28,300,Expense,transfer,INR,VP-DEMO-' + (at+1) + '\r\n')
  const table = parseCsv(csv + '2026-12-28,250,Expense,groceries,INR,other\r\n')
  assert.deepEqual(weeklyImport(table, {date:0,amount:1,type:2,format:'dmy',mode:'type'}, at),
    {week, paise:25000, count:1, ignored:0, excluded:2})
})
