import assert from 'node:assert/strict'
import {test} from 'node:test'
import {insightText} from './assistant.mjs'
import {languages} from './language.mjs'

const monday = Date.parse('2026-12-28T00:00:00+05:30')
const day = 86400000
const money = amount => '₹' + amount.toLocaleString('en-IN')
const data = {lang:'en', balance:8000, weekLimit:3500, price:3000, cost:3000, category:0}
const paid = (cost, category, at) => ({status:'paid', cost, category, at})

test('top spending includes uncategorized transfers and ties within the last seven days', () => {
  const entries = [
    paid(500, null, monday - 1), paid(500, 2, monday - day),
    paid(1000, 0, monday - 7 * day), paid(1000, 1, monday + 1),
    {...paid(1000, 1, monday), status:'declined'}, {...paid(1000, 0, monday), status:'skipped'},
  ]
  assert.equal(insightText('mostSpent', data, entries, money, monday), 'Demo wallet · Last 7 days · Dining, Transfer · ₹500')
  assert.match(insightText('mostSpent', data, [], money, monday), /₹0$/u)
})

test('daily pace floors the available amount across today and remaining IST calendar days', () => {
  const budget = {...data, balance:7600, weekSpent:400, trackerSpent:157}
  assert.equal(insightText('todayBudget', budget, [], money, monday + 1),
    'Left this week ₹2,943 · Daily pace through Sunday (IST) ₹420')
  assert.match(insightText('todayBudget', budget, [], money, monday + 6 * day - 1), /₹1,471$/u)
  assert.match(insightText('todayBudget', budget, [], money, monday + 6 * day), /₹2,943$/u)
})

test('weekly spending compares paid entries at the same IST cutoff last week', () => {
  const now = monday + 2 * day + 3
  const entries = [
    paid(125, 0, monday), paid(250, null, now), paid(1000, 1, now + 1),
    paid(250, 2, monday - 7 * day), paid(200, 3, now - 7 * day),
    paid(300, 4, now - 7 * day + 1), {...paid(450, 5, now), status:'skipped'},
  ]
  assert.match(insightText('weekTrend', data, entries, money, now), /This week so far ₹375 · Last week at this point ₹450 · Change −₹75$/u)
})

test('skipping preserves the available amount even when checkout is blocked', () => {
  assert.match(insightText('skipPurchase', data, [], money), /Agreed price ₹3,000 · Available if you skip ₹3,500$/u)
  assert.match(insightText('skipPurchase', {...data, cost:3300}, [], money),
    /Agreed price ₹3,000 · Available if you skip ₹3,500 · Payment blocked$/u)
  assert.equal(insightText('skipPurchase', {...data, price:0}, [], money), languages.en.invalid)
})

test('the shoes example respects both budget limits and reports exact exhaustion', () => {
  assert.equal(insightText('shoesBudget', data, [], money), 'Demo wallet. Available ₹3,500. Shoes ₹3,000. Within budget. After payment ₹500.')
  assert.match(insightText('shoesBudget', {...data, weekLimit:3000}, [], money), /Within budget\. After payment ₹0\.$/u)
  assert.match(insightText('shoesBudget', {...data, balance:7499}, [], money), /Over budget ₹1\.$/u)
  assert.match(insightText('shoesBudget', {...data, trackerSpent:600}, [], money), /Over budget ₹100\.$/u)
})

test('every checkout language has a result for all five quick answers', () => {
  for (const lang of Object.keys(languages)) {
    for (const key of ['mostSpent', 'todayBudget', 'weekTrend', 'skipPurchase', 'shoesBudget']) {
      const args = [key, {...data, lang}, [paid(500, null, monday)], money, monday]
      assert.match(insightText(...args), /^\S.*₹/u, lang + '.' + key)
    }
  }
})
