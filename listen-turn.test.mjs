import assert from 'node:assert/strict'
import { test } from 'node:test'
import { listenTurn } from './listen-turn.mjs'
import { initVoicePay } from './voice-pay.mjs'

function stub(t, name, value) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, name)
  Object.defineProperty(globalThis, name, { value, configurable: true })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else delete globalThis[name]
  })
}

function microphone(t, { data = 'recorded speech', request, format = 'audio/mp4', background = 0 } = {}) {
  const ready = Promise.withResolvers()
  const controller = new AbortController()
  const track = { enabled: true, stop: t.mock.fn() }
  const stream = { getTracks: () => [track] }
  const close = t.mock.fn(async () => {})
  let monitor, now = 0, amplitude = 0, captureStart
  stub(t, 'performance', { now: () => now })
  stub(t, 'setInterval', callback => {
    monitor = callback
    queueMicrotask(() => sample(background, 150))
    return 1
  })
  stub(t, 'clearInterval', () => { monitor = null })
  stub(t, 'navigator', { mediaDevices: { getUserMedia: request || (async () => stream) } })
  stub(t, 'AudioContext', class {
    resume = async () => {}
    close = close
    createOscillator() { return { frequency: {}, connect: node => node, start() {}, stop() {} } }
    createGain() { return { gain: { exponentialRampToValueAtTime() {} }, connect() {} } }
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
    start() { this.state = 'recording'; captureStart = now }
    stop() {
      this.state = 'inactive'
      queueMicrotask(() => {
        this.ondataavailable({ data: new Blob([data]) })
        this.onstop()
      })
    }
  })
  function sample(level, duration) {
    amplitude = level
    for (let elapsed = 0; elapsed < duration && monitor; elapsed += 50) {
      now += 50
      monitor()
    }
  }
  return {
    controller, ready: ready.promise, track, stream, close,
    get captureStart() { return captureStart },
    start: options => listenTurn(controller.signal, ready.resolve, options),
    sample,
    checkCleanup() {
      assert.equal(track.stop.mock.callCount(), 1)
      assert.equal(close.mock.callCount(), 1)
      assert.equal(monitor, null)
    },
  }
}

test('switching to voice from a tap review waits for a checked readback before opening the mic', async t => {
  const request = t.mock.fn()
  microphone(t, {request})
  stub(t, 'document', new EventTarget())
  stub(t, 'window', new EventTarget())
  const controls = {}
  const $ = id => controls[id] ??= Object.assign(new EventTarget(), {
    style:{}, classList:{add() {}}, close() { this.open = false },
  })
  const sent = []
  stub(t, 'fetch', async (path, options) => {
    sent.push([path, JSON.parse(options.body)])
    return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason)))
  })
  const review = {price:250, cost:250, lang:'en', payee:0, upi:'riya@demo', category:1, balance:8000}
  $('review').open = true
  initVoicePay({$, stopVoice() {}, state:() => ({lang:'en', review})})
  const session = $('confirmVoice').onclick()
  await new Promise(setImmediate)
  $('review').dispatchEvent(new Event('cancel'))
  await session
  assert.equal(request.mock.callCount(), 0)
  assert.deepEqual(sent, [['/voice', {...review, lite:true, stage:'check'}]])
})

function voiceSession(t) {
  const mic = microphone(t)
  t.mock.timers.enable({apis:['setTimeout']})
  stub(t, 'document', new EventTarget())
  stub(t, 'window', new EventTarget())
  const played = t.mock.fn()
  Object.assign(AudioContext.prototype, {
    state:'running', decodeAudioData:async () => ({length:1}),
    createBufferSource() {
      return {connect() {}, start() { played(); queueMicrotask(() => this.onended()) }}
    }
  })
  const controls = {}
  const $ = id => controls[id] ??= Object.assign(new EventTarget(), {
    hidden:true, style:{}, dataset:{}, open:false, classList:{add() {}},
    showModal() { this.open = true }, close() { this.open = false },
  })
  return {mic, $, played}
}

test('an unclear confirmation and a missed reply require a fresh third approval', async t => {
  const {mic, $} = voiceSession(t)
  const approve = t.mock.fn(() => ({stage:'paid'}))
  const review = {lang:'en', lite:true, stage:'check', price:250, cost:250}
  const stages = [], replies = ['maybe', '', 'I confirm this payment']
  stub(t, 'fetch', async (path, options) => {
    if (path === '/hear') return Response.json({text:replies.shift()})
    stages.push(JSON.parse(options.body).stage)
    return new Response('spoken prompt')
  })
  $('review').open = true
  initVoicePay({$, stopVoice() {}, state:() => ({lang:'en', review}), approve, home() {}})
  const turn = $('confirmVoice').onclick()
  await new Promise(setImmediate)
  for (let attempt = 0; attempt < 3; attempt++) {
    assert.equal(approve.mock.callCount(), 0)
    t.mock.timers.tick(250)
    await new Promise(setImmediate)
    assert.equal($('lite').dataset.phase, 'listening')
    mic.sample(0.2, 400)
    mic.sample(0, 1100)
    await new Promise(setImmediate)
  }
  assert.deepEqual(stages, ['check', 'retryConfirm', 'retryConfirm', 'paid'])
  assert.equal(approve.mock.callCount(), 1)
  t.mock.timers.tick(3000)
  await turn
  mic.checkCleanup()
})

test('the two-second demo stops a quick command and plays the warning inside the voice dialog', async t => {
  const {mic, $, played} = voiceSession(t)
  const paths = []
  stub(t, 'fetch', async (path, options) => {
    paths.push(path)
    if (path === '/voice') {
      assert.equal(JSON.parse(options.body).stage, 'overspend')
      return new Response('spoken warning')
    }
    return Response.json({text:'Pay Riya 250 rupees'})
  })
  $('tryOver').click = t.mock.fn()
  initVoicePay({$, stopVoice() {}, state:() => ({lang:'en', balance:8000}), home() {}})
  const turn = $('voicePay').onclick()
  await new Promise(setImmediate)
  mic.sample(0.2, 400)
  mic.sample(0, 1100)
  await new Promise(setImmediate)
  assert.equal($('lite').dataset.phase, 'working')
  t.mock.timers.tick(1999)
  await new Promise(setImmediate)
  assert.equal($('voiceDemo').hidden, true)
  t.mock.timers.tick(1)
  await new Promise(setImmediate)
  assert.equal($('voiceDemo').hidden, false)
  const demo = $('voiceDemo').onclick()
  await new Promise(setImmediate)
  assert.equal($('tryOver').click.mock.callCount(), 0)
  assert.equal($('lite').open, true)
  assert.equal($('voiceDemo').hidden, true)
  assert.equal(mic.track.stop.mock.callCount(), 1)
  assert.equal(played.mock.callCount(), 1)
  t.mock.timers.tick(3000)
  await turn
  await demo
  assert.deepEqual(paths, ['/hear', '/voice'])
  assert.equal($('lite').open, false)
})

test('voice level reacts to sustained speech, then settles without another analyser', async t => {
  const mic = microphone(t), levels = []
  const recording = mic.start({onLevel: level => levels.push(level)})
  await mic.ready
  mic.sample(0.001, 400)
  mic.sample(0.06, 50)
  mic.sample(0.001, 100)
  assert.ok(levels.every(level => level === 0))
  mic.sample(0.018, 300)
  const soft = levels.at(-1)
  assert.ok(soft > 0 && soft < 1)
  mic.sample(0.5, 400)
  assert.equal(levels.at(-1), 1)
  mic.sample(0, 1100)
  await recording
  assert.equal(levels.at(-1), 0)
  mic.checkCleanup()
})

test('starts buffering immediately and recovers from a loud calibration', async t => {
  const mic = microphone(t, {background:0.08})
  const recording = mic.start()
  await mic.ready
  assert.equal(mic.captureStart, 0)
  mic.sample(0.002, 200)
  mic.sample(0.017, 400)
  mic.sample(0.002, 7400)
  await recording
  mic.checkCleanup()
})

test('an immediate short command is still detected when it fills the calibration window', async t => {
  const mic = microphone(t, {background:0.17}), levels = []
  const recording = mic.start({onLevel:level => levels.push(level)})
  await mic.ready
  mic.sample(0.17, 250)
  const reacted = levels.some(level => level > 0)
  mic.sample(0, 8000)
  await recording
  assert.ok(reacted)
  mic.checkCleanup()
})

test('steady room noise neither lights the ring nor keeps a finished command open', async t => {
  const mic = microphone(t, {background:0.02}), levels = []
  const recording = mic.start({onLevel:level => levels.push(level)})
  await mic.ready
  mic.sample(0.02, 850)
  assert.ok(levels.every(level => level === 0))
  mic.sample(0.2, 950)
  assert.ok(levels.at(-1) > 0)
  mic.sample(0.02, 1100)
  assert.equal(mic.track.stop.mock.callCount(), 1)
  await recording
  mic.checkCleanup()
})

test('hands-free capture mutes one stream across readback and reuses it for the reply', async t => {
  const mic = microphone(t)
  const channel = {audio:new AudioContext()}
  const recording = mic.start({channel})
  await mic.ready
  mic.sample(0.1, 950)
  mic.sample(0, 1100)
  await recording
  assert.equal(channel.stream, mic.stream)
  assert.equal(mic.track.enabled, false)
  assert.equal(mic.track.stop.mock.callCount(), 0)
  navigator.mediaDevices.getUserMedia = () => { throw new Error('Asked twice') }
  const listening = Promise.withResolvers()
  const reply = listenTurn(mic.controller.signal, listening.resolve, {channel})
  await listening.promise
  assert.equal(mic.track.enabled, true)
  mic.sample(0.1, 950)
  mic.sample(0, 1100)
  await reply
  assert.equal(mic.track.enabled, false)
})

test('waits across a short pause and releases the microphone after trailing silence', async t => {
  const mic = microphone(t)
  const recording = mic.start()
  await mic.ready
  mic.sample(0.009, 500)
  mic.sample(0.05, 800)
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
  await assert.rejects(recording, {code:'NO_SPEECH'})
  mic.checkCleanup()
})

test('hears a soft command above a quiet baseline and finishes after 1100 ms of silence', async t => {
  const mic = microphone(t)
  const recording = mic.start()
  await mic.ready
  mic.sample(0.001, 500)
  mic.sample(0.012, 1_400)
  mic.sample(0.001, 1050)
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
