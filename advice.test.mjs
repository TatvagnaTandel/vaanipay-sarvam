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
