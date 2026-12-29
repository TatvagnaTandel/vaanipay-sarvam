import assert from 'node:assert/strict'
import { test } from 'node:test'
import { maxAudioBytes, transcribe } from './hearing.mjs'

const audio = Buffer.from('audio fixture')
const key = 'test-key'

test('only a spoken order gets the fictional contact names, never the approval turn or dictation', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({transcript:'Aman', text:'note'}))
  for (const mode of ['order','reply','purchase','note']) {
    await transcribe(audio, 'audio/webm', 'en', mode, key)
    const form = fetchMock.mock.calls.at(-1).arguments[1].body
    if (mode === 'order') {
      const names = JSON.parse(form.get('keyterms'))
      for (const name of ['Aman','Riya','Neha','Papa','Aman Patel','Riya Shah','Neha Rao']) assert.ok(names.includes(name))
      assert.equal(names.length, 7)
    } else assert.ok(!form.has('keyterms'))
    if (mode !== 'note') assert.equal(form.get('mode'), 'verbatim')
  }
})

test('uses the right endpoint and text field for each recording', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    transcript: '  3000 रुपये के shoes  ', text: '  ₹3000 के shoes।  ', degraded: null,
  }))
  const formats = [
    ['audio/webm;codecs=opus', 'audio/webm', 'webm'],
    ['audio/ogg;codecs=opus', 'audio/ogg', 'ogg'],
    ['audio/mp4', 'audio/mp4', 'mp4'],
    ['audio/wav', 'audio/wav', 'wav'],
  ]

  for (const [mime, type, extension] of formats) {
    for (const mode of ['purchase', 'note']) {
      const note = mode === 'note'
      const result = await transcribe(audio, mime, 'hi', mode, key)
      const [url, options] = fetchMock.mock.calls.at(-1).arguments
      assert.equal(url, note ? 'https://api.sarvam.ai/v2/dictate' : 'https://api.sarvam.ai/speech-to-text')
      assert.equal(options.method, 'POST')
      assert.equal(options.redirect, 'error')
      assert.equal(options.headers['api-subscription-key'], key)
      assert.equal(options.body.get('language_code'), 'hi-IN')
      assert.equal(options.body.get('mode'), 'codemix')
      assert.equal(options.body.get('model'), note ? null : 'saaras:v4')
      const file = options.body.get('file')
      assert.equal(file.name, `recording.${extension}`)
      assert.equal(file.type, type)
      assert.deepEqual(Buffer.from(await file.arrayBuffer()), audio)
      assert.deepEqual(result, note ? { text: '₹3000 के shoes।', degraded: false } : { text: '3000 रुपये के shoes' })
    }
  }
})

test('keeps English payment amounts and currencies verbatim while Dictate retains its own format', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    transcript:'Pay Riya two fifty rupees', text:'Paid ₹250',
  }))
  assert.deepEqual(await transcribe(audio, 'audio/webm', 'en', 'purchase', key), {text:'Pay Riya two fifty rupees'})
  await transcribe(audio, 'audio/webm', 'en', 'note', key)
  assert.deepEqual(fetchMock.mock.calls.map(({ arguments: [, options] }) => options.body.get('mode')),
    ['verbatim', 'codemix'])
})

test('validates the local request before contacting Sarvam', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch')
  await assert.rejects(transcribe(audio, 'audio/wav', 'constructor', 'purchase', key), { status: 400 })
  await assert.rejects(transcribe(audio, 'audio/wav', 'hi', 'invalid', key), { status: 400 })
  await assert.rejects(transcribe(Buffer.alloc(0), 'audio/wav', 'hi', 'purchase', key), { status: 400 })
  await assert.rejects(transcribe(Buffer.alloc(maxAudioBytes + 1), 'audio/wav', 'hi', 'purchase', key), { status: 413 })
  await assert.rejects(transcribe(audio, 'text/plain', 'hi', 'purchase', key), { status: 415 })
  await assert.rejects(transcribe(audio, 'audio/wav', 'hi', 'purchase', ''), { status: 503 })
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('marks a degraded Dictate response for review', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ text: 'raw words', degraded: 'timeout' }))
  assert.deepEqual(await transcribe(audio, 'audio/wav', 'hi', 'note', key), { text: 'raw words', degraded: true })
})

test('uses the Odia language code for each API', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    text: 'ଓଡ଼ିଆ', transcript: 'ଓଡ଼ିଆ',
  }))
  await transcribe(audio, 'audio/wav', 'od', 'purchase', key)
  await transcribe(audio, 'audio/wav', 'od', 'note', key)
  assert.deepEqual(fetchMock.mock.calls.map(({ arguments: [, options] }) => options.body.get('language_code')),
    ['od-IN', 'or-IN'])
})

test('distinguishes empty speech, invalid responses and sanitized provider errors', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({ transcript: ' ' }))
  fetchMock.mock.mockImplementationOnce(async () => Response.json({ mistake: true }), 1)
  fetchMock.mock.mockImplementationOnce(async () => Response.json({ message: key }, { status: 403 }), 2)
  const request = () => transcribe(audio, 'audio/wav', 'hi', 'purchase', key)
  await assert.rejects(request(), { status: 422 })
  await assert.rejects(request(), { status: 502 })
  await assert.rejects(request(), (error) => {
    assert.equal(error.status, 403)
    assert.doesNotMatch(error.message, /test-key/)
    return true
  })
})
