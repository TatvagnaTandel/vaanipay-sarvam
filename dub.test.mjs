import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dubRecap } from './dub.mjs'

const key = 'test-key'
const storage = 'https://saas-prod-studio-app.s3.amazonaws.com'
const wav = Buffer.from('UklGRiYAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQIAAAAAAA==', 'base64')

function mockDub(t, getSubtitle, uploadUrl = `${storage}/source.wav?sig=example`) {
  return t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { hostname, pathname } = new URL(url)
    assert.equal(options.redirect, 'error')
    assert.ok(options.signal instanceof AbortSignal)
    if (hostname !== 'api.sarvam.ai') {
      assert.equal(hostname, new URL(storage).hostname)
      assert.equal(options.headers?.['api-subscription-key'], undefined)
      if (pathname === '/source.wav') {
        assert.equal(options.method, 'PUT')
        assert.deepEqual(options.body, wav)
        return new Response(null, { status: 200 })
      }
      return new Response(pathname === '/recap.wav' ? wav : getSubtitle())
    }
    assert.equal(options.headers['api-subscription-key'], key)
    if (pathname === '/text-to-speech') return Response.json({ audios: [wav.toString('base64')] })
    if (pathname === '/dubbing/jobs') return Response.json({ data: { job_id: 'dub_test', upload_url: uploadUrl } })
    if (pathname.endsWith('/start')) return Response.json({ data: { status: 'processing' } })
    if (pathname.endsWith('/live-status')) return Response.json({ data: { status: 'completed' } })
    assert.ok(pathname.endsWith('/export-status'))
    const exports = ['audio', 'srt'].map(export_type => ({
      export_type, target_language: 'hi-IN', status: 'completed',
      download_url: `${storage}/recap.${export_type === 'audio' ? 'wav' : 'srt'}?sig=example`,
    }))
    return Response.json({ data: { exports } })
  })
}

test('dubs the source and checks Hindi amounts written as digits or words before downloading audio', async (t) => {
  let subtitle
  const fetchMock = mockDub(t, () => `1\r\n00:00:00,000 --> 00:00:06,000\r\nयह डेमो खर्च है। ${subtitle}`)
  for (const [total, caption] of [
    [650, 'आपने ₹६५० खर्च किए।'],
    [650, 'इस हफ़्ते, आपने डेमो वॉलेट में छह सौ पचास रुपये ख़र्च किए हैं।'],
    [3500, 'खर्च तीन हज़ार पाँच सौ रुपये है।'],
    [0, 'खर्च शून्य रुपए है।'],
  ]) {
    subtitle = caption
    assert.deepEqual(await dubRecap(total, key), wav)
  }
  const [, source] = fetchMock.mock.calls[0].arguments
  assert.match(JSON.parse(source.body).text, /simulated spending.*650 rupees/)
  assert.equal(JSON.parse(source.body).language_code, 'en-IN')
  const [, create] = fetchMock.mock.calls[1].arguments
  assert.deepEqual(JSON.parse(create.body), {
    src_lang: 'en-IN', target_langs: ['hi-IN'], export_options: ['audio', 'srt'],
    num_speakers: 1, voice_cloning: false, voice_id: 'ishita', editor_flow: false,
  })
})

test('blocks a missing simulation label or an incorrect amount', async (t) => {
  let subtitle
  const fetchMock = mockDub(t, () => subtitle)
  for (const caption of [
    'आपने 650 रुपये खर्च किए।',
    'डेमो खर्च एक हज़ार छह सौ पचास रुपये है।',
    'डेमो खर्च ₹650.15 है।',
    'डेमो खर्च 650 रुपये और 651 रुपये है।',
  ]) {
    subtitle = caption
    await assert.rejects(dubRecap(650, key), { status: 422 })
  }
  assert.ok(fetchMock.mock.calls.every(call => !new URL(call.arguments[0]).pathname.endsWith('.wav') || call.arguments[1].method === 'PUT'))
})

test('blocks unapproved storage origins and hides upstream errors', async (t) => {
  const fetchMock = mockDub(t, null, 'https://example.invalid/?secret=sample')
  await assert.rejects(dubRecap(650, key), { status: 502, message: 'Sarvam could not prepare the Hindi recap. Try again shortly.' })
  assert.equal(fetchMock.mock.callCount(), 2)
  fetchMock.mock.mockImplementationOnce(async () => Response.json({ audios: [wav.toString('base64')] }), 2)
  fetchMock.mock.mockImplementationOnce(async () => Response.json({ message: key }, { status: 403 }), 3)
  await assert.rejects(dubRecap(650, key), { status: 403, message: 'Sarvam denied dubbing access. Check your API key and product access.' })
})

test('validates total and honors caller cancellation before starting a job', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch')
  for (const amount of [-1, 3501, 5.5, '650', null]) {
    await assert.rejects(dubRecap(amount, key), { status: 400 })
  }
  await assert.rejects(dubRecap(650, '', undefined), { status: 503 })
  await assert.rejects(dubRecap(650, key, AbortSignal.abort(key)), { status: 499 })
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('aborts while waiting for queued dubbing', async (t) => {
  const controller = new AbortController()
  const fetchMock = mockDub(t, null)
  fetchMock.mock.mockImplementationOnce(async (url) => {
    assert.ok(new URL(url).pathname.endsWith('/live-status'))
    setImmediate(() => controller.abort(key))
    return Response.json({ data: { status: 'queued' } })
  }, 4)
  await assert.rejects(dubRecap(650, key, controller.signal), { status: 499, message: 'The dubbing request was canceled.' })
  assert.equal(fetchMock.mock.callCount(), 5)
})
