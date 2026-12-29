import assert from 'node:assert/strict'
import { test } from 'node:test'
import { interpret, suggestCategory } from './advice.mjs'

const key = 'test-key'
const unsupported = { intent: 'unsupported', price: null, request: null, category: null }
const noSources = { priceSource: null, requestSource: null }

function completion(value) {
  return Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] })
}

test('uses 105B and Token Factory for separate readings of the same submitted text', async (t) => {
  const text = 'जूते तीन हजार के हैं पर 3300 मांग रहे हैं।'
  const expected = { intent: 'purchase', price: 3000, request: 3300, category: 0 }
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => completion({
    ...expected, category: 'shoes', priceSource: 'तीन हजार', requestSource: '3300',
  }))
  for (const second of [false, true]) {
    assert.deepEqual(await interpret(text, key, second), expected)
    const [url, options] = fetchMock.mock.calls.at(-1).arguments
    assert.equal(url, 'https://api.sarvam.ai/v2/chat/completions')
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers['api-subscription-key'], key)
    const body = JSON.parse(options.body)
    assert.equal(body.model, second ? 'gemma4' : 'sarvam-105b')
    assert.equal(body.reasoning_effort, second ? undefined : 'none')
    assert.deepEqual(body.messages.slice(1), [{ role: 'user', content: text }])
  }
})

test('distinguishes requested-only purchases and supports native digits and amount formatting', async (t) => {
  let value
  t.mock.method(globalThis, 'fetch', async () => completion(value))
  for (const [text, source, amount] of [
    ['મને ૧૨૦૦ રૂપિયાની ચુકવણી વિનંતી મળી છે.', '૧૨૦૦ રૂપિયાની', 1200],
    ['மளிகைக்காக ௬௫௦ ரூபாய் செலுத்துமாறு கேட்டுள்ளனர்.', '௬௫௦ ரூபாய்', 650],
    ['Request is ₹1,400.', '1,400', 1400],
    ['Request is ₹2,300.00.', '2,300.00', 2300],
  ]) {
    value = { ...unsupported, ...noSources, intent: 'purchase', request: amount, requestSource: source }
    assert.deepEqual(await interpret(text, key), { ...unsupported, intent: 'purchase', request: amount })
  }
})

test('refuses changed, rounded, invented, duplicate and out-of-range amounts', async (t) => {
  let value
  t.mock.method(globalThis, 'fetch', async () => completion(value))
  for (const [text, priceSource, price] of [
    ['What if I spend 31000?', '1000', 1000],
    ['कितना बचता है अगर मैं ३१००० खर्च करूँ?', '१०००', 1000],
    ['What if I spend 1,000?', '1,000', 2000],
    ['What if I spend 650.50?', '650', 650],
    ['What if I spend 2500k?', '2500', 2500],
    ['What if I spend 1e3?', '1', 1],
    ['I was quoted -2000', '2000', 2000],
    ['I was quoted -₹2000', '2000', 2000],
    ['I was quoted $2000', '2000', 2000],
    ['What if I spend 2500?', '1000', 1000],
    ['What if I spend 100000?', '100000', 100000],
  ]) {
    value = { ...unsupported, ...noSources, intent: 'purchase', price, priceSource }
    assert.deepEqual(await interpret(text, key), unsupported)
  }
  value = { ...unsupported, intent: 'purchase', price: 2500, request: 2500, priceSource: '2500', requestSource: '2500' }
  assert.deepEqual(await interpret('What if I spend 2500?', key), unsupported)
  assert.deepEqual(await interpret('The quote was 2500 and the request was 2500.', key), {
    ...unsupported, intent: 'purchase', price: 2500, request: 2500,
  })
})

test('keeps checkout, available and history answers structured', async (t) => {
  let value
  t.mock.method(globalThis, 'fetch', async () => completion(value))
  for (const [text, intent, category, index] of [
    ['Why is the current payment blocked?', 'checkout', null, null],
    ['How much can I spend after rent?', 'available', null, null],
    ['अब तक मैंने किराने पर कितना खर्च किया है?', 'spent', 'groceries', 1],
    ['Will it rain tomorrow?', 'unsupported', null, null],
  ]) {
    value = { ...unsupported, ...noSources, intent, category }
    assert.deepEqual(await interpret(text, key), { ...unsupported, intent, category: index })
  }
  value = { ...unsupported, ...noSources, intent: 'available', price: 4500 }
  assert.deepEqual(await interpret('How much can I spend after rent?', key), unsupported)
})

test('requires one evidenced price for an affordability reading', async (t) => {
  let value
  t.mock.method(globalThis, 'fetch', async () => completion(value))
  for (const [text, price, priceSource, category, index] of [
    ['Can I afford a 1000 rupee dinner?', 1000, '1000', 'dining', 2],
    ['Can I afford a 1000-rupee dinner?', 1000, '1000', 'dining', 2],
    ['Can I afford a 1,000-rupee dinner?', 1000, '1,000-rupee', 'dining', 2],
    ['क्या मैं १२०० रुपये के कपड़े खरीद सकता हूँ?', 1200, '१२०० रुपये', 'clothing', 5],
    ['क्या मैं इस वॉलेट से ₹500 खर्च कर सकता हूँ?', 500, '500', null, null],
    ['શું હું ૧,૦૦૦ રૂપિયાનું ભોજન લઈ શકું?', 1000, '૧,૦૦૦', 'dining', 2],
    ['আমি কি ১০০০ রুপি দিয়ে রাতের খাবার কিনতে পারি?', 1000, '১০০০ রুপি', 'dining', 2],
    ['Can I afford to spend ₹1000 on dinner?', 1000, '1000', 'dining', 2],
    ['Can I afford a ₹1,000 dinner?', 1000, '₹1,000', null, null],
  ]) {
    const expected = { ...unsupported, intent: 'affordability', price }
    value = { ...expected, ...noSources, category, priceSource }
    assert.deepEqual(await interpret(text, key), { ...expected, category:index })
    value = { ...value, request: price, requestSource: priceSource }
    assert.deepEqual(await interpret(text, key), unsupported)
  }
  value = { ...unsupported, ...noSources, intent:'affordability', price:1000, priceSource:'1000' }
  assert.deepEqual(await interpret('Can I afford a 11000 rupee dinner?', key), unsupported)
})

test('rejects a model affordability reading with foreign currency or conflicting evidence', async (t) => {
  let value
  t.mock.method(globalThis, 'fetch', async () => completion(value))
  for (const [text, priceSource, price] of [
    ['Can I afford − 1000 rupees?', '1000', 1000],
    ['Can I afford - INR 1000?', '1000', 1000],
    ['क्या मैं माइनस 1000 रुपये का जूता खरीद सकता हूँ?', '1000', 1000],
    ['क्या मैं ऋणात्मक १००० रुपये खर्च कर सकता हूँ?', '१०००', 1000],
    ['Can I afford dinner for ₹1000 to two thousand rupees?', '1000', 1000],
    ['Can I afford ₹1000 to two thousand?', '1000', 1000],
    ['Can I afford a ₹1 lakh laptop?', '1', 1],
    ['Can I afford a ₹1.5k dinner?', '1', 1],
    ['Can I afford INR 1 thousand for dinner?', '1', 1],
    ['क्या मैं ₹1 लाख का लैपटॉप खरीद सकता हूँ?', '1', 1],
    ['क्या मैं ₹550 से छह सौ तक का खाना ले सकता हूँ?', '550', 550],
    ['क्या मैं ₹550 से आठ तक खर्च कर सकता हूँ?', '550', 550],
    ['Can I afford a 1000 dollar dinner?', '1000', 1000],
    ['Can I afford a 1000 GBP dinner?', '1000', 1000],
    ['Can I afford a ₩1000 dinner?', '1000', 1000],
    ['Can I afford USD ₹1000 for dinner?', '1000', 1000],
    ['Can I afford ₹1000 or ₹2000 for dinner?', '1000', 1000],
    ['Can I afford ₹1000 for dinner and ₹1000 for shoes?', '1000', 1000],
    ['Can I afford between ₹1000 and two thousand rupees?', '1000', 1000],
    ['Can I afford a dinner for around ₹1000?', '1000', 1000],
    ['क्या मैं ₹1000 या दो हजार रुपये के जूते ले सकता हूँ?', '1000', 1000],
    ['Can I afford 2 dinners for ₹1000 each?', '1000', 1000],
    ['Can I afford a thousand rupee dinner?', 'a thousand', 1000],
    ['Can I afford a thousand rupee dinner?', 'a thousand', 900],
    ['Can I afford that dinner?', 'dinner', 1000],
  ]) {
    value = { ...unsupported, ...noSources, intent:'affordability', price, priceSource }
    assert.deepEqual(await interpret(text, key), unsupported, text)
  }
})

test('recovers simple affordability questions misread as available and abstains on ambiguous wording', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => completion({ ...unsupported, ...noSources, intent:'available' }))
  for (const text of ['Can I afford a 1000 rupee dinner?', 'Can I afford a 1000-rupee dinner?', 'Could I afford ₹1,000?', 'Can I afford Rs. 1000 shoes?']) {
    assert.deepEqual(await interpret(text, key), { ...unsupported, intent:'affordability', price:1000 })
  }
  for (const text of [
    'Can I afford a 1000 dollar dinner?', 'Can I afford ₹1,000 or ₹2,000?', 'Can I afford 1,00 rupees?',
    'Can I afford a 1000.50 rupee dinner?', 'Can I afford a 100000 rupee dinner?',
    'Can I afford a thousand rupee dinner?', 'Can I afford ₹0?', 'Can I afford ₹-1000?',
  ]) {
    assert.deepEqual(await interpret(text, key), unsupported, text)
  }
})

test('uses Prism probability and abstains on a low-confidence or unknown merchant', async (t) => {
  let category
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({ answers: { category } }))
  for (const [choice, probability, expected] of [['groceries', 0.99, 1], ['groceries', 0.80, 1], ['groceries', 0.79, null], ['unknown', 0.99, null], ['unlisted', 0.99, null]]) {
    category = { type: 'choice', choice, probabilities: { [choice]: probability } }
    assert.equal(await suggestCategory('Cedar Lane Market', key), expected)
  }
  const [url, options] = fetchMock.mock.calls[0].arguments
  const { model, state, questions } = JSON.parse(options.body)
  assert.equal(url, 'https://api.sarvam.ai/v2/systemone')
  assert.equal(model, 'sarvam-prism')
  assert.equal(state, 'Cedar Lane Market')
  assert.deepEqual(Object.keys(questions.category.criteria), ['shoes', 'groceries', 'dining', 'travel', 'electronics', 'clothing', 'unknown'])
})

test('rejects invalid input and hides untrusted upstream data', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => completion({ ...unsupported, ...noSources, extra: key }))
  for (const input of ['', 'x'.repeat(601), { text: key }]) {
    await assert.rejects(interpret(input, key), { status: 400 })
    await assert.rejects(suggestCategory(input, key), { status: 400 })
  }
  await assert.rejects(interpret('demo', ''), { status: 503 })
  assert.equal(fetchMock.mock.callCount(), 0)
  await assert.rejects(interpret('demo', key), { status: 502, message: 'Sarvam could not read the wallet request. Try again shortly.' })
  fetchMock.mock.mockImplementationOnce(async () => Response.json({ message: key }, { status: 403 }), 1)
  await assert.rejects(suggestCategory('demo', key), { status: 403, message: 'Sarvam denied access. Check your API key and product access.' })
})
