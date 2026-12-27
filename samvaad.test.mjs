import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startCall } from './call.mjs'
import { callSession } from './samvaad.mjs'

const config = {
  SARVAM_VOICE_ORG_ID: 'org-1',
  SARVAM_VOICE_WORKSPACE_ID: 'workspace-2',
  SARVAM_VOICE_APP_ID: 'app-3',
  SARVAM_VOICE_API_KEY: 'server-only-key',
}

function stub(t, name, value) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, name)
  Object.defineProperty(globalThis, name, { value, configurable: true })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else delete globalThis[name]
  })
}

test('returns signed call URL without the Voice Agents credentials', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    url: 'wss://apps.sarvam.ai/session?signature=one%2btwo', reference_id: 'ref-123',
  }))
  const result = await callSession(config)
  const [url, options] = fetchMock.mock.calls[0].arguments
  assert.equal(url, 'https://apps.sarvam.ai/api/app-runtime/orgs/org-1/workspaces/workspace-2/apps/app-3/url?interaction_type=call')
  assert.equal(options.headers['X-API-Key'], config.SARVAM_VOICE_API_KEY)
  assert.equal(options.redirect, 'error')
  assert.deepEqual(Object.keys(result), ['url'])
  assert.match(result.url, /signature=one%2btwo&user_identifier=[0-9a-f-]+&user_identifier_type=custom&input_sample_rate=16000&output_sample_rate=16000&interaction_type=call$/)
})

test('rejects missing configuration and unsafe or failed session responses', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({ url: 'wss://sarvam.ai.invalid/voice' }))
  await assert.rejects(callSession({ ...config, SARVAM_VOICE_WORKSPACE_ID: '../work' }), { status: 503 })
  assert.equal(fetchMock.mock.callCount(), 0)
  await assert.rejects(callSession(config), { status: 502 })
  fetchMock.mock.mockImplementationOnce(async () => Response.json({ message: config.SARVAM_VOICE_API_KEY }, { status: 403 }))
  await assert.rejects(callSession(config), error => error.status === 503 && !error.message.includes(config.SARVAM_VOICE_API_KEY))
})

test('sends only checkout context, streams PCM, responds to ping and cleans up on abort', async (t) => {
  const socketReady = Promise.withResolvers()
  const statuses = []
  const frames = []
  const controller = new AbortController()
  const track = { stop: t.mock.fn() }
  let audio, capture
  stub(t, 'AudioContext', class {
    audioWorklet = { addModule: t.mock.fn(async () => {}) }
    resume = t.mock.fn(async () => {})
    close = t.mock.fn(async () => {})
    createMediaStreamSource = t.mock.fn(() => ({ connect: t.mock.fn() }))
    constructor() { audio = this }
  })
  stub(t, 'AudioWorkletNode', class {
    port = { close: t.mock.fn() }
    connect = t.mock.fn()
    constructor() { capture = this }
  })
  stub(t, 'navigator', {
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) },
  })
  stub(t, 'WebSocket', class {
    static OPEN = 1
    readyState = 1
    send = data => frames.push(JSON.parse(data))
    close = t.mock.fn()
    receive = data => this.onmessage({ data: JSON.stringify(data) })
    constructor() { socketReady.resolve(this) }
  })

  const call = startCall({ url: 'wss://apps.sarvam.ai/voice' }, 'A simulated budget of ₹500.',
    state => statuses.push(state), controller.signal)
  const socket = await socketReady.promise
  socket.onopen()
  assert.equal(frames[0].type, 'client.action.interaction_start')
  assert.deepEqual(frames[0].agent_variables, { checkout: 'A simulated budget of ₹500.' })
  socket.receive({ type: 'server.action.interaction_connected' })
  capture.port.onmessage({ data: Uint8Array.of(0, 255).buffer })
  assert.equal(frames[1].type, 'client.media.audio_chunk')
  assert.equal(frames[1].audio_base64, 'AP8=')
  assert.equal(frames[1].sample_rate, 16_000)
  socket.receive({ type: 'server.system.ping', event_id: 'ping-1' })
  assert.equal(frames[2].type, 'client.system.pong')
  assert.equal(frames[2].event_id, 'ping-1')
  controller.abort()
  await call
  assert.deepEqual(statuses, ['connecting', 'connected', 'ended'])
  assert.equal(socket.close.mock.callCount(), 1)
  assert.equal(capture.port.close.mock.callCount(), 1)
  assert.equal(track.stop.mock.callCount(), 1)
  assert.equal(audio.close.mock.callCount(), 1)
})

test('audio worklet emits a 30 ms PCM frame across input blocks at native sample rate', async (t) => {
  const frames = []
  let Processor
  stub(t, 'sampleRate', 44_100)
  stub(t, 'AudioWorkletProcessor', class {
    port = { postMessage: frame => frames.push(new DataView(frame.slice(0))) }
  })
  stub(t, 'registerProcessor', (_name, implementation) => { Processor = implementation })
  await import('./call.mjs?worklet-test')
  const processor = new Processor()
  processor.process([[new Float32Array(1_000).fill(-1)]])
  assert.equal(frames.length, 0)
  processor.process([[new Float32Array(323).fill(-1)]])
  assert.equal(frames.length, 1)
  assert.equal(frames[0].byteLength, 960)
  assert.equal(frames[0].getInt16(958, true), -32768)
})
