import assert from 'node:assert/strict'
import { test } from 'node:test'
import { synthesize } from './voice.mjs'

test('requests Hindi WAV for both models and sanitizes warnings', async (t) => {
  const hindi = 'नमस्ते, आप कैसे हैं?'
  const wav = Buffer.from('UklGRiQAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQAAAAA=', 'base64')
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    audios: [wav.toString('base64')],
    warnings: ['Tag adjusted', 'Key test-key', null],
  }))

  for (const model of [undefined, 'custom-voice-model']) {
    const { audio, warnings } = await synthesize(hindi, 'test-key', model)
    const [url, options] = fetchMock.mock.calls.at(-1).arguments
    assert.equal(url, 'https://api.sarvam.ai/text-to-speech')
    assert.equal(options.method, 'POST')
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers['api-subscription-key'], 'test-key')
    assert.deepEqual(JSON.parse(options.body), {
      text: hindi,
      model: model ?? 'bulbul:v4-flash',
      language_code: 'hi-IN',
      speaker: 'simran_hi_narration',
      output_audio_codec: 'wav',
    })
    assert.deepEqual(audio, wav)
    assert.deepEqual(warnings, ['Tag adjusted', 'Key [redacted]'])
  }
})

test('preserves access status and hides the vendor error body', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(
    { error: { message: 'test-key' } },
    { status: 422 },
  ))
  await assert.rejects(synthesize('नमस्ते', 'test-key'), (error) => {
    assert.equal(error.status, 422)
    assert.match(error.message, /check your access/)
    assert.doesNotMatch(error.message, /test-key/)
    return true
  })
})

test('rejects a successful response with invalid audio', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ audios: ['garbage'] }))
  await assert.rejects(synthesize('नमस्ते', 'test-key'), { status: 502 })
})
