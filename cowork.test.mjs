import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recap } from './budget.mjs'
import { coworkRecap, supportsCowork } from './cowork.mjs'
import { coworkTips } from './tools-copy.mjs'

const config = { SARVAM_API_KEY: 'test-cowork-key', SARVAM_COWORK_SESSION_ID: 'sess_demo' }
const base = 'https://chat.sarvamclaw.sarvam.ai'
const conversation = '/v1/conversations/sess_demo'
const turn = `${conversation}/responses/response_demo`
const data = { lang: 'en', ...recap([
  { at: 10, status: 'paid', cost: 650, category: 1 },
  { at: 11, status: 'paid', cost: 250, category: null },
  { at: 12, status: 'declined', cost: 11_000, price: 1_000 },
], 15) }

function mockAgent(t, { choose = input => input.tips.at(-1), shape = value => ({
  output: [{ role: 'assistant', parts: [{ type: 'text', text: JSON.stringify(value) }] }],
}), status = () => 'completed' } = {}) {
  let message
  return t.mock.method(globalThis, 'fetch', async (url, options) => {
    switch (url) {
      case `${base}/v1/responses`:
        message = JSON.parse(JSON.parse(options.body).message.parts[0].text.split('\n').at(-1))
        return Response.json({ conversationId:'sess_demo', responseId: 'response_demo' }, { status: 202 })
      case `${base}${turn}/status`: return Response.json({ status: status() })
      case `${base}${turn}`: return Response.json(shape({
        total: message.total, declined: message.declined, categories: message.categories, tip: choose(message),
      }))
      case `${base}${conversation}/stop`: return new Response(null, { status: 204 })
      default: assert.fail(`Unexpected URL ${url}`)
    }
  })
}

test('uses the configured private chat and submits only validated aggregates and localized choices', async t => {
  let polls = 0
  const fetch = mockAgent(t, {
    status: () => ++polls === 1 ? 'in_progress' : 'completed',
    shape: value => ({ output: [{ role: 'user', parts: [{type:'text',text:'recap'}] }, { role: 'assistant', parts: [
      { type: 'step-start' }, { type: 'reasoning', text: 'provider metadata' },
      { type: 'text', text: JSON.stringify(value) },
    ] }] }),
  })
  const extra = { note: 'private note', upi: 'private@demo', merchant: 'private store', id: 'private-id', sessionId:'other' }
  assert.deepEqual(await coworkRecap({ ...data, ...extra }, config), { tip: coworkTips.en[2] })
  const calls = fetch.mock.calls.map(call => call.arguments)
  assert.deepEqual(calls.map(([url, options]) => [url, options.method]), [
    [`${base}/v1/responses`, 'POST'],
    [`${base}${turn}/status`, 'GET'], [`${base}${turn}/status`, 'GET'], [`${base}${turn}`, 'GET'],
  ])
  for (const [, options] of calls) {
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.Authorization, 'Bearer test-cowork-key')
    assert.equal(options.headers['X-Panja-Origin'], 'managed_agents')
    assert.ok(options.signal instanceof AbortSignal)
  }
  const { id, stream, message } = JSON.parse(calls[0][1].body)
  assert.equal(id, 'sess_demo')
  assert.equal(stream, false)
  assert.match(message.id, /^[\da-f-]{36}$/)
  assert.equal(message.role, 'user')
  assert.equal(message.parts.length, 1)
  assert.equal(message.parts[0].type, 'text')
  assert.doesNotMatch(message.parts[0].text, /private|test-cowork-key|sess_demo/)
  assert.deepEqual(JSON.parse(message.parts[0].text.split('\n').at(-1)), {
    lang: 'en', total: 900, declined: 10_000, tips: coworkTips.en,
    categories: { shoes: 0, groceries: 650, dining: 0, travel: 0, electronics: 0, clothing: 0, transfer: 250 },
  })
})

test('accepts an empty week and excludes the declined-payment tip when no excess was declined', async t => {
  const fetch = mockAgent(t)
  const empty = { lang: 'gu', ...recap([], 15) }
  assert.deepEqual(await coworkRecap(empty, config), { tip: coworkTips.gu[1] })
  const request = JSON.parse(fetch.mock.calls[0].arguments[1].body)
  const sent = JSON.parse(request.message.parts[0].text.split('\n').at(-1))
  assert.equal(Object.keys(sent.categories).length, 6)
  assert.equal(Object.hasOwn(sent.categories, 'transfer'), false)
  assert.deepEqual(sent.tips, coworkTips.gu.slice(0, 2))
})

test('rejects invalid aggregate inputs and configuration before sending any request', async t => {
  const fetch = t.mock.method(globalThis, 'fetch')
  assert.equal(supportsCowork(config), true)
  for (const settings of [undefined, {}, { ...config, SARVAM_API_KEY: ' ' }, { ...config, SARVAM_COWORK_SESSION_ID: '../unsafe' }]) {
    assert.equal(supportsCowork(settings), false)
    await assert.rejects(coworkRecap(data, settings), { status: 503 })
  }
  for (const invalid of [null, { ...data, lang: 'constructor' }, { ...data, total: 899 }, { ...data, total: 3501, categories: [3501, 0, 0, 0, 0, 0] },
    { ...data, declined: -1 }, { ...data, declined: Number.MAX_SAFE_INTEGER + 1 }, { ...data, categories: [900] },
    { ...data, categories: [900, -1, 1, 0, 0, 0] }, { ...data, categories: Array(6) }, { ...data, categories: [900, 0, 0, 0, 0, 0.1] }]) {
    await assert.rejects(coworkRecap(invalid, config), { status: 400 })
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('rejects altered numbers, unknown categories, free-form tips, tool output and decorated JSON', async t => {
  let alter
  mockAgent(t, { shape: value => ({
    output: [{ role: 'assistant', parts: alter(value) }],
  }) })
  const text = value => [{ type: 'text', text: JSON.stringify(value) }]
  for (const change of [
    value => text({ ...value, total: value.total + 1 }),
    value => text({ ...value, declined: String(value.declined) }),
    value => text({ ...value, categories: { ...value.categories, shoes: 1 } }),
    ({ categories: { shoes, ...rest }, ...value }) => text({ ...value, categories: { ...rest, footwear: shoes } }),
    value => text({ ...value, tip: 'You saved a hundred rupees.' }),
    value => text({ ...value, tip: coworkTips.hi[2] }),
    value => text({ ...value, additional: 'unverified field' }),
    value => [...text(value), { type: 'dynamic-tool', toolName: 'test-tool' }],
    value => [{ type: 'text', text: '```json\n' + JSON.stringify(value) + '\n```' }],
  ]) {
    alter = change
    await assert.rejects(coworkRecap(data, config), { status: 502 })
  }
})

test('rejects required actions and best-effort stops that turn', async t => {
  const fetch = mockAgent(t, { status: () => 'requires_action' })
  await assert.rejects(coworkRecap(data, config), { status: 502 })
  assert.deepEqual(fetch.mock.calls.slice(1).map(call => call.arguments[0]), [
    `${base}${turn}/status`, `${base}${conversation}/stop`,
  ])
})

test('sanitizes errors and never stops an unrelated or rejected turn', async t => {
  let reply = () => Response.json({ error: 'private provider details' }, { status: 403 })
  const fetch = t.mock.method(globalThis, 'fetch', async () => reply())
  await assert.rejects(coworkRecap(data, config), { status: 403, message: 'Sarvam denied access to this Cowork agent.' })
  reply = () => Response.json({ conversationId:'other', responseId:'response_demo' })
  await assert.rejects(coworkRecap(data, config), { status: 502 })
  reply = () => Response.json({ conversationId:'sess_demo', responseId:'../../untrusted' })
  await assert.rejects(coworkRecap(data, config), { status: 502 })
  reply = () => Response.json({}, {status:409})
  await assert.rejects(coworkRecap(data, config), { status: 409 })
  assert.equal(fetch.mock.callCount(), 4)
})

test('a second tab cannot start or cancel a turn during a recap', async t => {
  const fetch = mockAgent(t)
  const first = coworkRecap(data, config)
  await assert.rejects(coworkRecap(data, config), {status:409})
  await first
  assert.equal(fetch.mock.callCount(), 3)
  await coworkRecap(data, config)
  assert.equal(fetch.mock.callCount(), 6)
})

test('accepts exactly one assistant response after an optional user echo', async t => {
  let roles
  mockAgent(t, {shape: value => ({output: roles.map(role => ({
    role, parts:[{type:'text', text:JSON.stringify(value)}],
  }))})})
  for (roles of [[], ['user'], ['assistant','assistant'], ['system','assistant'], ['user','assistant','assistant']]) {
    await assert.rejects(coworkRecap(data, config), {status:502})
  }
})

test('cancels locally and stops an unfinished turn with a fresh deadline', async t => {
  const controller = new AbortController()
  const fetch = mockAgent(t, { status: () => {
    controller.abort(new Error('private abort reason'))
    return 'in_progress'
  } })
  await assert.rejects(coworkRecap(data, config, controller.signal), { status: 499, message: 'The Cowork recap was canceled.' })
  const [url, options] = fetch.mock.calls.at(-1).arguments
  assert.equal(url, `${base}${conversation}/stop`)
  assert.equal(options.signal.aborted, false)
  await assert.rejects(coworkRecap(data, config, controller.signal), { status: 499 })
  assert.equal(fetch.mock.callCount(), 3)
})

test('reports a sanitized timeout and stops a turn that was still running', async t => {
  const timeout = new AbortController()
  const originalTimeout = AbortSignal.timeout
  t.mock.method(AbortSignal, 'timeout', milliseconds => milliseconds === 30_000 ? timeout.signal : originalTimeout(milliseconds))
  const fetch = mockAgent(t, { status: () => {
    timeout.abort(new Error('private timeout reason'))
    return 'in_progress'
  } })
  await assert.rejects(coworkRecap(data, config), { status: 504 })
  assert.equal(fetch.mock.calls.at(-1).arguments[0], `${base}${conversation}/stop`)
})
