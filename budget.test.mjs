import assert from 'node:assert/strict'
import {test} from 'node:test'
import {balanceOf, preview} from './budget.mjs'

const purchase = {price:3000, cost:3000, balance:8000, lang:'hi', category:0}
const check = price => preview({...purchase, price, cost:price})

test('Hindi readback protects rent down to the last rupee', () => {
  assert.equal(check(3000).left, 500)
  assert.match(check(3000).speech, /3000 रुपये.*500 रुपये बचेंगे/)
  assert.match(check(3499).speech, /एक रुपया बचेगा/)
  assert.equal(check(3500).blocked, false)
  assert.match(check(3500).speech, / 0 रुपये बचेंगे/)
  assert.match(check(3501).speech, /एक रुपया कम पड़ेगा/)
  assert.equal(check(4000).left, -500)
  assert.equal(check(4000).blocked, true)
  assert.match(check(4000).speech, /500 रुपये कम पड़ेंगे/)
})

test('reject invalid amounts, unknown language, bad categories and invalid balances', () => {
  for (const n of [-1, 0, 1.5, '500', NaN, Infinity, 100000, null, true, {}]) {
    assert.throws(() => check(n), RangeError)
    assert.throws(() => preview({...purchase, cost:n}), RangeError)
  }
  for (const bad of [{lang:'constructor'}, {lang:['hi']}, {balance:0}, {balance:8001}, {category:6}, {category:'1'}]) {
    assert.throws(() => preview({...purchase, ...bad}), RangeError)
  }
})

test('an affordable UPI request still has to match the agreed price', () => {
  const mismatch = preview({...purchase, cost:3300})
  assert.equal(mismatch.difference, 300)
  assert.equal(mismatch.left, 200)
  assert.equal(mismatch.blocked, true)
  assert.match(mismatch.speech, /3000.*3300.*रोक/)
  assert.equal(preview({...purchase, cost:2800}).blocked, true)
})

test('only confirmed payments debit the demo wallet and cannot use rent', () => {
  const paid = {...purchase, at:20, status:'paid'}
  const entries = [{...paid, status:'declined', cost:3300}, {...paid, status:'skipped'}, paid]
  assert.equal(balanceOf(entries), 5000)
  assert.equal(balanceOf([...entries, {...paid, cost:500, price:500}]), 4500)
  assert.throws(() => balanceOf([...entries, paid]))
  assert.throws(() => balanceOf([{...paid, cost:3200}]))
  assert.throws(() => balanceOf([{...paid, status:'fake'}]))
})
