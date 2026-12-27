import assert from 'node:assert/strict'
import { test } from 'node:test'
import { listenTurn } from './listen-turn.mjs'

function stub(t, name, value) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, name)
  Object.defineProperty(globalThis, name, { value, configurable: true })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else delete globalThis[name]
  })
}

function microphone(t, { data = 'recorded speech', request, format = 'audio/mp4' } = {}) {
  const ready = Promise.withResolvers()
  const controller = new AbortController()
  const track = { stop: t.mock.fn() }
  const stream = { getTracks: () => [track] }
  const close = t.mock.fn(async () => {})
  let monitor, now = 0, amplitude = 0
  stub(t, 'performance', { now: () => now })
  stub(t, 'setInterval', callback => { monitor = callback; return 1 })
  stub(t, 'clearInterval', () => { monitor = null })
  stub(t, 'navigator', { mediaDevices: { getUserMedia: request || (async () => stream) } })
  stub(t, 'AudioContext', class {
    resume = async () => {}
    close = close
    createMediaStreamSource() { return { connect() {} } }
    createAnalyser() {
      return { fftSize: 4, getFloatTimeDomainData: samples => samples.fill(amplitude) }
    }
  })
  stub(t, 'MediaRecorder', class {
    static isTypeSupported(type) { return type === format }
    state = 'inactive'
    constructor(input, { mimeType }) {
      assert.equal(input, stream)
      assert.equal(mimeType, format)
    }
    start() { this.state = 'recording' }
    stop() {
      this.state = 'inactive'
      queueMicrotask(() => {
        this.ondataavailable({ data: new Blob([data]) })
        this.onstop()
      })
    }
  })
  return {
    controller, ready: ready.promise, track, stream, close,
    start: () => listenTurn(controller.signal, ready.resolve),
    sample(level, duration) {
      amplitude = level
      for (let elapsed = 0; elapsed < duration && monitor; elapsed += 50) {
        now += 50
        monitor()
      }
    },
    checkCleanup() {
      assert.equal(track.stop.mock.callCount(), 1)
      assert.equal(close.mock.callCount(), 1)
      assert.equal(monitor, null)
    },
  }
}

test('waits across a short pause and releases the microphone after trailing silence', async t => {
  const mic = microphone(t)
  const recording = mic.start()
  await mic.ready
  mic.sample(0.009, 500)
  mic.sample(0.05, 300)
  mic.sample(0.009, 900)
  assert.equal(mic.track.stop.mock.callCount(), 0)
  mic.sample(0.04, 300)
  mic.sample(0.009, 1_050)
  assert.equal(mic.track.stop.mock.callCount(), 0)
  mic.sample(0.009, 50)
  assert.equal(mic.track.stop.mock.callCount(), 1)
  const clip = await recording
  assert.equal(clip.type, 'audio/mp4')
  assert.equal(await clip.text(), 'recorded speech')
  mic.checkCleanup()
})

test('rejects quiet background after eight seconds and ignores brief noise', async t => {
  const mic = microphone(t)
  const recording = mic.start()
  await mic.ready
  mic.sample(0.011, 500)
  mic.sample(0.1, 100)
  mic.sample(0.011, 7_400)
  await assert.rejects(recording, /No speech/)
  mic.checkCleanup()
})

test('hears a soft command above a quiet baseline and finishes after 700 ms of silence', async t => {
  const mic = microphone(t)
  const recording = mic.start()
  await mic.ready
  mic.sample(0.001, 500)
  mic.sample(0.012, 1_400)
  mic.sample(0.001, 650)
  assert.equal(mic.track.stop.mock.callCount(), 0)
  mic.sample(0.001, 50)
  await recording
  mic.checkCleanup()
})

test('rejects a continuous recording at 15 seconds', async t => {
  const mic = microphone(t, { format: 'audio/ogg' })
  const recording = mic.start()
  await mic.ready
  mic.sample(0.05, 15_000)
  await assert.rejects(recording, /too long/)
  mic.checkCleanup()
})

test('rejects an empty recording even when speech was detected', async t => {
  const mic = microphone(t, { data: '', format: 'audio/webm' })
  const recording = mic.start()
  await mic.ready
  mic.sample(0.05, 250)
  mic.sample(0.008, 1_100)
  await assert.rejects(recording, /no audio/)
  mic.checkCleanup()
})

test('stops the recorder and microphone on active cancellation', async t => {
  const mic = microphone(t)
  const recording = mic.start()
  await mic.ready
  mic.controller.abort()
  await assert.rejects(recording, { name: 'AbortError' })
  mic.checkCleanup()
})

test('aborts a pending permission request and releases a late stream', async t => {
  const permission = Promise.withResolvers()
  const mic = microphone(t, { request: () => permission.promise })
  const recording = mic.start()
  mic.controller.abort()
  await assert.rejects(recording, { name: 'AbortError' })
  permission.resolve(mic.stream)
  await permission.promise
  mic.checkCleanup()
})

test('propagates permission denial and closes the audio context', async t => {
  const denied = new DOMException('Permission denied', 'NotAllowedError')
  const mic = microphone(t, { request: async () => { throw denied } })
  await assert.rejects(mic.start(), { name: 'NotAllowedError' })
  assert.equal(mic.close.mock.callCount(), 1)
})
