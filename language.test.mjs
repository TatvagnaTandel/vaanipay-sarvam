import assert from 'node:assert/strict'
import test from 'node:test'
import { languages, narration } from './language.mjs'

const codes = ['hi', 'en', 'gu', 'mr', 'bn', 'ta', 'te', 'kn', 'ml', 'pa', 'od']
const labels = [
  'name', 'checkout', 'history', 'title', 'demo', 'balance', 'rent', 'available',
  'choose', 'price', 'compare', 'request', 'left', 'over', 'blocked', 'more', 'less',
  'listen', 'pause', 'resume', 'replay', 'loading', 'error', 'invalid', 'skip',
  'decline', 'pay', 'paid', 'skipped', 'declined', 'done', 'noMoney', 'empty',
  'spent', 'newPayment', 'reset', 'confirmReset', 'cancel', 'storageError', 'device',
]

test('checkout and history have complete translations', () => {
  assert.deepEqual(Object.keys(languages).sort(), codes.slice().sort())
  assert.deepEqual(languages.en.categories, ['Shoes', 'Groceries', 'Dining', 'Travel', 'Electronics', 'Clothing'])
  for (const [lang, copy] of Object.entries(languages)) {
    assert.deepEqual(Object.keys(copy).sort(), [...labels, 'categories'].sort(), lang)
    assert.equal(copy.categories.length, 6, lang)
    assert.equal(new Set(copy.categories).size, 6, lang)
    for (const label of [...labels.map(key => copy[key]), ...copy.categories]) {
      assert.ok(typeof label === 'string' && label.trim(), lang)
    }
  }
})

for (const lang of codes) {
  const { categories, blocked } = languages[lang]
  test(`${lang} speaks the category, price and balance or shortfall after rent`, () => {
    const price = 3000
    for (const left of [500, 0, -500]) {
      categories.forEach((item, category) => {
        const speech = narration(lang, { price, cost: price, difference: 0, left, category })
        assert.ok(speech.includes(item))
        assert.deepEqual(speech.match(/\d+/g), ['3000', String(Math.abs(left))])
        assert.doesNotMatch(speech, /[-₹]\d|\d,\d/)
      })
    }
  })

  test(`${lang} blocks either price mismatch without mentioning the category or balance`, () => {
    const price = 3000
    for (const cost of [2700, 3300]) {
      const request = { price, cost, difference: cost - price, left: -500 }
      const speech = narration(lang, { ...request, category: 0 })
      assert.deepEqual(speech.match(/\d+/g), ['3000', String(cost)])
      assert.ok(speech.includes(blocked))
      categories.forEach((item, category) => {
        assert.equal(narration(lang, { ...request, category }), speech)
        assert.ok(!speech.includes(item))
      })
    }
  })
}

test('a shortfall is spoken differently from money left over', () => {
  const payment = { price: 3000, cost: 3000, difference: 0, category: 0 }
  assert.match(narration('en', { ...payment, left: 500 }), /500 rupees left/)
  assert.match(narration('en', { ...payment, left: -500 }), /short by 500 rupees/)
})
