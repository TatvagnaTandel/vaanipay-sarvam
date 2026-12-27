const pcmRate = 16_000
const pcmFrameSamples = 480

// Load this module in the audio rendering thread to capture signed little-endian PCM.
if (typeof AudioWorkletProcessor === 'function') {
  registerProcessor('vaanipay-mic', class extends AudioWorkletProcessor {
    frame = new DataView(new ArrayBuffer(pcmFrameSamples * 2))
    offset = 0
    phase = 0
    sum = 0
    count = 0

    process(inputs) {
      for (const value of inputs[0]?.[0] ?? []) {
        this.phase += pcmRate
        this.sum += value
        this.count++
        if (this.phase < globalThis.sampleRate) continue

        const sample = Math.max(-1, Math.min(1, this.sum / this.count))
        while (this.phase >= globalThis.sampleRate) {
          this.phase -= globalThis.sampleRate
          this.frame.setInt16(this.offset, sample * (sample < 0 ? 32768 : 32767), true)
          this.offset += 2
          if (this.offset === this.frame.byteLength) {
            this.port.postMessage(this.frame.buffer)
            this.offset = 0
          }
        }
        this.sum = 0
        this.count = 0
      }
      return true
    }
  })
}

export async function startCall(session, context, onStatus, signal) {
  if (signal?.aborted) return
  if (!globalThis.AudioContext || !globalThis.AudioWorkletNode || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Voice calls require a supported browser on HTTPS or localhost.')
  }

  onStatus('connecting')
  // A native-rate context avoids microphone sample-rate mismatches on browser audio graphs.
  const audio = new AudioContext()
  const playing = new Set()
  let nextPlayTime = 0
  let stream, socket, capture, joined, timer

  function interrupt() {
    for (const source of playing) source.stop()
    playing.clear()
    nextPlayTime = 0
  }

  function send(type, fields = {}) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type, origin: 'client', timestamp: Date.now() / 1000, ...fields }))
    }
  }

  function play(base64, rate) {
    const raw = Uint8Array.from(atob(base64), character => character.charCodeAt(0))
    if (!raw.length || raw.length % 2 !== 0) return
    const pcm = new DataView(raw.buffer)
    const buffer = audio.createBuffer(1, raw.length / 2, rate)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = pcm.getInt16(i * 2, true) / 32768
    const source = audio.createBufferSource()
    source.buffer = buffer
    source.connect(audio.destination)
    source.onended = () => playing.delete(source)
    playing.add(source)
    const startTime = Math.max(audio.currentTime + 0.04, nextPlayTime)
    source.start(startTime)
    nextPlayTime = startTime + buffer.duration
  }

  try {
    await new Promise((resolve, reject) => {
      function finish(message) {
        signal?.removeEventListener('abort', abort)
        clearTimeout(timer)
        if (message) reject(new Error(message))
        else resolve()
      }
      function abort() { finish() }
      signal?.addEventListener('abort', abort, { once: true })

      Promise.all([
        audio.resume(), audio.audioWorklet.addModule(import.meta.url),
        navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true } }).then(input => {
          if (signal?.aborted || audio.state === 'closed') input.getTracks().forEach(track => track.stop())
          else stream = input
        }),
      ]).then(() => {
        if (signal?.aborted || audio.state === 'closed') return
        socket = new WebSocket(session.url)
        timer = setTimeout(() => finish('Sarvam Voice Agents took too long to connect.'), 10_000)
        socket.onopen = () => send('client.action.interaction_start', { agent_variables: { checkout: context } })
        socket.onerror = () => finish('Could not connect to Sarvam Voice Agents.')
        socket.onclose = () => finish(joined ? undefined : 'Sarvam Voice Agents ended the session before connecting.')
        socket.onmessage = ({ data }) => {
          try {
            const message = JSON.parse(data)
            switch (message.type) {
              case 'server.action.interaction_connected':
                if (joined) break
                clearTimeout(timer)
                capture = new AudioWorkletNode(audio, 'vaanipay-mic')
                capture.port.onmessage = ({ data: frame }) => {
                  if (socket.bufferedAmount > 64_000) return
                  const bytes = String.fromCharCode(...new Uint8Array(frame))
                  send('client.media.audio_chunk', { audio_base64: btoa(bytes), format: 'audio/wav', sample_rate: pcmRate })
                }
                audio.createMediaStreamSource(stream).connect(capture)
                capture.connect(audio.destination)
                joined = true
                onStatus('connected')
                break
              case 'server.media.audio_chunk':
                if (message.audio_base64) play(message.audio_base64, message.sample_rate === 22_050 ? 22_050 : pcmRate)
                break
              case 'server.event.user_interrupt':
                interrupt()
                break
              case 'server.system.ping':
                send('client.system.pong', { event_id: message.event_id })
                break
              case 'server.action.interaction_end':
                finish()
                break
            }
          } catch {
            finish('Sarvam Voice Agents sent an invalid call message.')
          }
        }
      }).catch(error => finish(error.name === 'NotAllowedError' ?
        'Allow microphone access to use voice calls.' : 'Could not start microphone audio for the call.'))
    })
  } finally {
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null
      socket.close()
    }
    capture?.port.close()
    stream?.getTracks().forEach(track => track.stop())
    interrupt()
    await audio.close().catch(() => {})
    onStatus('ended')
  }
}
