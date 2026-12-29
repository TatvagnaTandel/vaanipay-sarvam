import assert from 'node:assert/strict'
import { test } from 'node:test'
import { translateBudget } from './translate.mjs'

const purchase = { price: 3000, cost: 3000, balance: 8000, category: 0, lang: 'en' }

function mockTranslation(t, translated_text) {
  return t.mock.method(globalThis, 'fetch', async () => Response.json({ translated_text }))
}

test('a tighter weekly cap is explained locally without calling the rent-only translator', async t => {
  const request = mockTranslation(t, 'Invalid')
  const data = {...purchase, lang:'hi', weekLimit:2500}
  const {text, lang} = await translateBudget(data, 'test-key')
  assert.equal(lang, 'en')
  assert.match(text, /2500 rupees left this week.*500 rupees over your weekly budget.*blocked/)
  assert.doesNotMatch(text, /rent/i)
  assert.match((await translateBudget({...data, weekLimit:3100}, 'test-key')).text, /3100 rupees left this week.*100 rupees after payment/)
  assert.equal(request.mock.callCount(), 0)
})

test('sends only a generated budget explanation to Sarvam Translate for Hindi output', async t => {
  const text = 'इसकी कीमत ₹3,000 है। किराये के बाद आपके पास 500 रुपये शेष रहेंगे।'
  const request = mockTranslation(t, text)
  for (const lang of ['en', 'gu']) {
    assert.deepEqual(await translateBudget({ ...purchase, lang, payee: 'private', text: 'free text' }, 'test-key'),
      { text, lang: 'hi' })
    const [url, init] = request.mock.calls.at(-1).arguments
    assert.equal(url, 'https://api.sarvam.ai/translate')
    assert.equal(init.headers['api-subscription-key'], 'test-key')
    assert.equal(init.redirect, 'error')
    assert.deepEqual(JSON.parse(init.body), {
      input: 'The price is ₹3000. After rent, you will have ₹500 left.',
      source_language_code: 'en-IN', target_language_code: 'hi-IN', model: 'sarvam-translate:v1', numerals_format: 'international',
    })
  }
})

test('verifies the price, request and outcome in formal Hindi translations', async t => {
  const cases = [
    [3500, 3500, 'कीमत ₹3500 है। किराए के बाद, आपके पास ₹0 बचेंगे।'],
    [4000, 4000, 'कीमत ₹4000 है। किराए के बाद, आपके पास ₹500 कम होंगे। भुगतान अवरुद्ध है।'],
    [250, 2500, 'सहमत मूल्य ₹250 है। भुगतान अनुरोध ₹2500 के लिए है। भुगतान अवरुद्ध है क्योंकि राशि मेल नहीं खाती है।'],
  ]
  for (const [price, cost, text] of cases) {
    const request = mockTranslation(t, text)
    assert.deepEqual(await translateBudget({ ...purchase, price, cost }, 'test-key'), { text, lang: 'hi' })
    request.mock.restore()
  }
})

test('accepts independently checked zero, shortfall, overcharge and undercharge explanations from Mayura', async t => {
  const cases = [
    [{ price: 3500, cost: 3500 }, 'The price is ₹3500. You will be left with ₹0 after paying the rent.'],
    [{ price: 4000, cost: 4000 }, "The price is ₹4000. You'll have ₹500 short after paying the rent. The payment has been stopped."],
    [{ cost: 3300 }, 'The fixed price is ₹3000. The payment request is for ₹3300. Both amounts are different, therefore, the payment is stopped.'],
    [{ price: 250, cost: 2500 }, 'The fixed price is ₹250. The payment request is for ₹2500. Since the two amounts are different, the payment is stopped.'],
    [{ cost: 2700 }, 'The fixed price is ₹3000. The payment request is for ₹2700. Payment is blocked because the amounts do not match.'],
  ]
  for (const [change, text] of cases) {
    const request = mockTranslation(t, text)
    assert.deepEqual(await translateBudget({ ...purchase, ...change, lang: 'hi' }, 'test-key'), { text, lang: 'en' })
    const body = JSON.parse(request.mock.calls[0].arguments[1].body)
    assert.equal(body.model, 'mayura:v1')
    assert.equal(body.source_language_code, 'hi-IN')
    assert.equal(body.target_language_code, 'en-IN')
    request.mock.restore()
  }
})

test('rejects wrong amounts, currency, direction, polarity and payment status', async t => {
  const cases = [
    [{}, 'इसकी कीमत ₹3000 है। किराये के बाद आपके पास ₹499 शेष रहेंगे।'],
    [{}, 'इसकी कीमत ₹3000 है। किराये के बाद आपके पास ₹-500 शेष रहेंगे।'],
    [{}, 'इसकी कीमत ₹3000 है। किराये के बाद आपके पास $500 शेष रहेंगे।'],
    [{}, 'The price is ₹3000. After rent, you will have ₹500 left.'],
    [{ price: 4000, cost: 4000 }, 'इसकी कीमत ₹4000 है। किराये के बाद आपके पास ₹500 शेष रहेंगे। भुगतान अवरुद्ध हो गया है।'],
    [{ price: 4000, cost: 4000, lang: 'hi' }, 'The price is ₹4000. After paying the rent, you will have a deficit of ₹500. Payment is waived.'],
    [{ price: 3500, cost: 3500 }, 'इसकी कीमत ₹3500 है। किराये के बाद आपके पास पैसे नहीं बचेंगे।'],
    [{ cost: 3300 }, '₹3300 स्वीकृत मूल्य है। भुगतान अनुरोध ₹3000 का है। भुगतान अवरुद्ध हो गया है क्योंकि राशियाँ मेल नहीं खाती हैं।'],
    [{ cost: 3300 }, '₹3000 स्वीकृत मूल्य है। भुगतान अनुरोध ₹3300 का है। भुगतान अवरुद्ध नहीं है क्योंकि राशियाँ मेल नहीं खाती हैं।'],
    [{ price: 250, cost: 2500 }, 'सहमत मूल्य ₹250 है। भुगतान अनुरोध ₹2500 के लिए है। भुगतान अवरुद्ध नहीं है क्योंकि राशि मेल नहीं खाती है।'],
    [{ price: 4000, cost: 4000 }, 'कीमत ₹4000 है। किराए के बाद, आपके पास ₹500 बचेंगे। भुगतान अवरुद्ध है।'],
  ]
  for (const [change, text] of cases) {
    const request = mockTranslation(t, text)
    await assert.rejects(translateBudget({ ...purchase, ...change }, 'test-key'), { status: 502 })
    request.mock.restore()
  }
})

test('validates locally before fetching and sanitizes provider errors', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => new Response('secret provider detail', { status: 401 }))
  await assert.rejects(translateBudget(null, 'test-key'), { status: 400 })
  await assert.rejects(translateBudget({ ...purchase, lang: 'unknown' }, 'test-key'), { status: 400 })
  await assert.rejects(translateBudget(purchase, ''), { status: 503 })
  assert.equal(request.mock.callCount(), 0)
  await assert.rejects(translateBudget(purchase, 'test-key'), { status: 502, message: 'Sarvam could not translate the budget.' })
})

test('translation retains imported spending in the weekly check', async () => {
  const result = await translateBudget({...purchase, lang:'hi', trackerSpent:600})
  assert.match(result.text, /2900 rupees left this week.*100 rupees over/)
})
