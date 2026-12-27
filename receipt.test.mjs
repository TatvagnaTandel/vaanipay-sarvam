import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {readReceipt, receiptMaxBytes} from './receipt.mjs'

const png = await readFile(new URL('./docs/sample-receipt.png', import.meta.url))
const mime = 'image/png'
const key = 'test-key'
const jobId = '20261226_test-job'
const draft = {merchant: 'Cedar Lane Market', date: '2026-12-26', total: 650}
const result = {
  status: 'completed',
  usage: {pages_total: 1, pages_succeeded: 1},
  result: draft,
}

test('submits one receipt, polls completion, and returns only the draft', async (t) => {
  const responses = [
    Response.json({job_id: jobId, status: 'pending'}, {status: 201, headers: {'Retry-After': '1'}}),
    Response.json({status: 'completed'}),
    Response.json({...result, results_url: 'https://ignored.invalid', annotations: {total: {confidence: 0.99}}}),
  ]
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => responses.shift())
  assert.deepEqual(await readReceipt(png, mime, key), draft)
  const calls = fetchMock.mock.calls.map(call => call.arguments)
  const base = 'https://api.sarvam.ai/doc-ai/v1/job/'
  assert.deepEqual(calls.map(([url, options]) => [url, options.method]), [
    [base + 'extract', 'POST'], [base + jobId + '/status', 'GET'], [base + jobId + '/results', 'GET'],
  ])
  for (const [, options] of calls) {
    assert.equal(options.headers['api-subscription-key'], key)
    assert.equal(options.redirect, 'error')
    assert.ok(options.signal)
  }
  const form = calls[0][1].body
  const file = form.get('file')
  assert.equal(file.name, 'receipt.png')
  assert.equal(file.type, mime)
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), png)
  assert.equal(form.get('mode'), 'basic')
  assert.deepEqual(Object.keys(JSON.parse(form.get('schema')).properties), Object.keys(draft))
})

test('rejects unsupported, mislabelled or oversized input before calling Sarvam', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch')
  await assert.rejects(readReceipt(png, 'application/pdf', key), {status: 415})
  await assert.rejects(readReceipt(png, 'image/jpeg', key), {status: 415})
  await assert.rejects(readReceipt(Buffer.from('garbage'), mime, key), {status: 415})
  const large = Buffer.alloc(receiptMaxBytes + 1)
  png.copy(large)
  await assert.rejects(readReceipt(large, mime, key), {status: 413})
  await assert.rejects(readReceipt(png, mime), {status: 503})
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('rejects partial jobs and unusable drafts', async (t) => {
  const queue = []
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json(queue.shift()))
  queue.push({job_id: jobId, status: 'partially_completed'})
  await assert.rejects(readReceipt(png, mime, key), {status: 422})
  assert.equal(fetchMock.mock.callCount(), 1)
  for (const fields of [{date: '2026-02-30'}, {total: 650.01}, {total: 0}, {merchant: null}]) {
    queue.push({job_id: jobId, status: 'completed'}, {...result, result: {...draft, ...fields}})
    await assert.rejects(readReceipt(png, mime, key), {status: 422})
  }
})

test('does not follow upstream URLs or expose Sarvam error bodies', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json(
    {job_id: 'https://private.invalid/job', status: 'completed'},
  ))
  await assert.rejects(readReceipt(png, mime, key), {status: 502})
  assert.equal(fetchMock.mock.callCount(), 1)
  fetchMock.mock.mockImplementation(async () => Response.json({message: key}, {status: 402}))
  await assert.rejects(readReceipt(png, mime, key), {
    status: 402,
    message: 'Your Sarvam account is out of credits.',
  })
})
