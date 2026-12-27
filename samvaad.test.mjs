import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startCall } from './call.mjs'
import { callSession, supportsCall } from './samvaad.mjs'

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
  const result = await callSession({ ...config, SARVAM_API_KEY: 'workspace-key' })
  const [url, options] = fetchMock.mock.calls[0].arguments
  assert.equal(url, 'https://apps.sarvam.ai/api/app-runtime/orgs/org-1/workspaces/workspace-2/apps/app-3/url?interaction_type=call')
  assert.equal(options.headers['X-API-Key'], config.SARVAM_VOICE_API_KEY)
  assert.equal(options.redirect, 'error')
  assert.deepEqual(Object.keys(result), ['url'])
  assert.match(result.url, /signature=one%2btwo&user_identifier=[0-9a-f-]+&user_identifier_type=custom&input_sample_rate=16000&output_sample_rate=16000&interaction_type=call$/)
})

test('keeps the standard key out of the voice signer and preserves a trailing query delimiter', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    url: 'wss://apps.sarvam.ai/session?', reference_id: 'ref-123',
  }))
  const standardKey = { SARVAM_API_KEY: 'workspace-key' }
  const missingVoiceKey = { ...config, SARVAM_VOICE_API_KEY: ' ', ...standardKey }
  assert.equal(supportsCall(standardKey), false)
  assert.equal(supportsCall(missingVoiceKey), false)
  await assert.rejects(callSession(standardKey), { status: 503 })
  await assert.rejects(callSession(missingVoiceKey), { status: 503 })
  const result = await callSession(config)
  assert.equal(fetchMock.mock.callCount(), 1)
  assert.equal(fetchMock.mock.calls[0].arguments[1].headers['X-API-Key'], config.SARVAM_VOICE_API_KEY)
  assert.match(new URL(result.url).searchParams.get('user_identifier'), /^[0-9a-f-]+$/)
})

test('rejects missing configuration and unsafe or failed session responses', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({ url: 'wss://sarvam.ai.invalid/voice' }))
  await assert.rejects(callSession({ ...config, SARVAM_VOICE_WORKSPACE_ID: '../work' }), { status: 503 })
  assert.equal(fetchMock.mock.callCount(), 0)
  await assert.rejects(callSession(config), { status: 502 })
  fetchMock.mock.mockImplementationOnce(async () => Response.json({ message: config.SARVAM_VOICE_API_KEY }, { status: 403 }))
  await assert.rejects(callSession(config), error => error.status === 503 && !error.message.includes(config.SARVAM_VOICE_API_KEY))
})

function mockCall(t) {
  const socketReady = Promise.withResolvers()
  const frames = []
  const playback = []
  const track = { stop: t.mock.fn() }
  const microphone = t.mock.fn(async () => ({ getTracks: () => [track] }))
  const browser = { socketReady, frames, playback, track, microphone }
  stub(t, 'AudioContext', class {
    audioWorklet = { addModule: t.mock.fn(async () => {}) }
    resume = t.mock.fn(async () => {})
    close = t.mock.fn(async () => {})
    createMediaStreamSource = t.mock.fn(() => ({ connect: t.mock.fn() }))
    currentTime = 0
    createBuffer(_channels, samples, rate) {
      return { duration: samples / rate, getChannelData: () => new Float32Array(samples) }
    }
    createBufferSource() {
      const source = { connect: t.mock.fn(), start: t.mock.fn(), stop: t.mock.fn() }
      playback.push(source)
      return source
    }
    constructor() { browser.audio = this }
  })
  stub(t, 'AudioWorkletNode', class {
    port = { close: t.mock.fn() }
    connect = t.mock.fn()
    constructor() { browser.capture = this }
  })
  stub(t, 'navigator', { mediaDevices: { getUserMedia: microphone } })
  stub(t, 'WebSocket', class {
    static OPEN = 1
    readyState = 1
    send = data => frames.push(JSON.parse(data))
    close = t.mock.fn()
    receive = data => this.onmessage({ data: JSON.stringify(data) })
    constructor() { socketReady.resolve(this) }
  })
  return browser
}

const session = { url: 'wss://apps.sarvam.ai/voice' }

test('resumes on click, sends checkout and language, streams PCM and cleans up on abort', async (t) => {
  const browser = mockCall(t)
  const { frames, microphone, socketReady, track } = browser
  const signed = Promise.withResolvers()
  const statuses = []
  const controller = new AbortController()
  const call = startCall(signed.promise, 'A simulated budget of ₹500.',
    state => statuses.push(state), controller.signal, 'gu')
  assert.equal(browser.audio.resume.mock.callCount(), 1)
  assert.equal(microphone.mock.callCount(), 0)
  signed.resolve(session)
  const socket = await socketReady.promise
  socket.onopen()
  assert.equal(frames[0].type, 'client.action.interaction_start')
  assert.deepEqual(frames[0].agent_variables, { checkout: 'A simulated budget of ₹500.' })
  assert.equal(frames[0].initial_language_name, 'Gujarati')
  socket.receive({ type: 'server.action.interaction_connected' })
  const { audio, capture } = browser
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

test('sends only silent frames until Sarvam connects, then stops the timer', async t => {
  t.mock.timers.enable({apis:['setInterval']})
  const browser = mockCall(t)
  const controller = new AbortController()
  const call = startCall(session, '{}', () => {}, controller.signal, 'od')
  const socket = await browser.socketReady.promise
  socket.onopen()
  t.mock.timers.tick(60)
  const {frames} = browser
  assert.equal(frames[0].initial_language_name, 'Odia')
  assert.equal(frames.length, 3)
  assert.equal(browser.capture, undefined)
  for (const frame of frames.slice(1)) {
    assert.equal(frame.type, 'client.media.audio_chunk')
    assert.equal(frame.sample_rate, 16000)
    assert.deepEqual(Buffer.from(frame.audio_base64,'base64'), Buffer.alloc(960))
  }
  socket.receive({type:'server.action.interaction_connected'})
  t.mock.timers.tick(90)
  assert.equal(frames.length, 3)
  controller.abort()
  await call
})

test('ignores waiting audio, plays the greeting, and drains queued speech before closing', async (t) => {
  const browser = mockCall(t)
  const { frames, playback, socketReady, track } = browser
  const call = startCall(session, '{}', () => {})
  const socket = await socketReady.promise
  socket.onopen()
  assert.equal(Object.hasOwn(frames[0], 'initial_language_name'), false)
  socket.receive({ type: 'server.media.audio_chunk', status: 'pending', sample_rate: 8_000, audio_base64: 'AP8=' })
  assert.equal(playback.length, 0)
  assert.equal(browser.capture, undefined)
  socket.receive({ type: 'server.action.interaction_connected' })
  socket.receive({ type: 'server.media.audio_chunk', sample_rate: 16_000, audio_base64: 'AP8=' })
  assert.equal(playback[0].start.mock.callCount(), 1)
  socket.receive({ type: 'server.event.user_interrupt' })
  assert.equal(playback[0].stop.mock.callCount(), 1)
  socket.receive({ type: 'server.media.audio_chunk', audio_base64: 'AP8=' })
  socket.receive({ type: 'server.action.interaction_end' })
  socket.onclose({ code: 1000 })
  assert.equal(track.stop.mock.callCount(), 1)
  assert.equal(browser.audio.close.mock.callCount(), 0)
  playback[1].onended()
  await call
  assert.equal(playback[1].stop.mock.callCount(), 0)
  assert.equal(browser.audio.close.mock.callCount(), 1)
})

test('bounds setup and stops a microphone returned after timeout', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const browser = mockCall(t)
  const permission = Promise.withResolvers()
  browser.microphone.mock.mockImplementation(() => permission.promise)
  const call = startCall(session, '{}', () => {})
  const timeout = assert.rejects(call, /too long to connect/)
  await Promise.resolve()
  assert.equal(browser.microphone.mock.callCount(), 1)
  t.mock.timers.tick(14_999)
  assert.equal(browser.audio.close.mock.callCount(), 0)
  t.mock.timers.tick(1)
  await timeout
  permission.resolve({ getTracks: () => [browser.track] })
  await Promise.resolve()
  assert.equal(browser.track.stop.mock.callCount(), 1)
  assert.equal(browser.audio.close.mock.callCount(), 1)
})

test('surfaces signer errors and closes audio before asking for microphone access', async (t) => {
  const browser = mockCall(t)
  const error = new Error('The agent needs a committed version.')
  await assert.rejects(startCall(Promise.reject(error), '{}', () => {}), error)
  assert.equal(browser.microphone.mock.callCount(), 0)
  assert.equal(browser.audio.close.mock.callCount(), 1)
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
