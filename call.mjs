const pcmRate = 16_000
const pcmFrameSamples = 480
const languageNames = {
  en: 'English', hi: 'Hindi', gu: 'Gujarati', mr: 'Marathi', bn: 'Bengali', ta: 'Tamil',
  te: 'Telugu', kn: 'Kannada', ml: 'Malayalam', pa: 'Punjabi', od: 'Odia',
}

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

export async function startCall(session, context, onStatus, signal, lang) {
  const sessionReady = Promise.resolve(session)
  void sessionReady.catch(() => {})
  if (signal?.aborted) return
  if (!globalThis.AudioContext || !globalThis.AudioWorkletNode || !globalThis.navigator?.mediaDevices?.getUserMedia) {
    throw new Error('Voice calls require a supported browser on HTTPS or localhost.')
  }

  onStatus('connecting')
  // A native-rate context avoids microphone sample-rate mismatches on browser audio graphs.
  const audio = new AudioContext()
  const playing = new Set()
  let nextPlayTime = 0
  let stream, socket, capture, joined, timer, silenceTimer, finished, draining

  function stopInput() {
    capture?.port.close()
    stream?.getTracks().forEach(track => track.stop())
    capture = stream = undefined
  }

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

  function sendAudio(base64) {
    if (finished || draining || socket.bufferedAmount > 64_000) return
    send('client.media.audio_chunk', { audio_base64: base64, format: 'audio/wav', sample_rate: pcmRate })
  }

  function play(base64, rate, onDrained) {
    const raw = Uint8Array.from(atob(base64), character => character.charCodeAt(0))
    if (!raw.length || raw.length % 2 !== 0) return
    const pcm = new DataView(raw.buffer)
    const buffer = audio.createBuffer(1, raw.length / 2, rate)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = pcm.getInt16(i * 2, true) / 32768
    const source = audio.createBufferSource()
    source.buffer = buffer
    source.connect(audio.destination)
    source.onended = () => {
      playing.delete(source)
      if (!playing.size) onDrained()
    }
    playing.add(source)
    const startTime = Math.max(audio.currentTime + 0.04, nextPlayTime)
    source.start(startTime)
    nextPlayTime = startTime + buffer.duration
  }

  try {
    await new Promise((resolve, reject) => {
      function finish(error) {
        if (finished) return
        finished = true
        signal?.removeEventListener('abort', abort)
        clearTimeout(timer)
        clearInterval(silenceTimer)
        if (error) reject(typeof error === 'string' ? new Error(error) : error)
        else resolve()
      }
      function abort() { finish() }
      signal?.addEventListener('abort', abort, { once: true })

      function endNormally() {
        draining = true
        stopInput()
        if (!playing.size) finish()
        else timer = setTimeout(finish, 500 + Math.max(0, nextPlayTime - audio.currentTime) * 1000)
      }

      if (signal?.aborted) return abort()
      timer = setTimeout(() => finish('Sarvam Voice Agents took too long to connect.'), 15_000)
      const prepareSession = sessionReady.then(async ({url}) => {
        if (finished) return
        try {
          const input = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true } })
          if (finished) input.getTracks().forEach(track => track.stop())
          else stream = input
        } catch (error) {
          throw new Error(error.name === 'NotAllowedError' ?
            'Allow microphone access to use voice calls.' : 'Could not start microphone audio for the call.')
        }
        return url
      })
      Promise.all([
        prepareSession,
        Promise.all([audio.resume(), audio.audioWorklet.addModule(import.meta.url)]).catch(() => {
          throw new Error('Could not start browser audio for the call.')
        }),
      ]).then(([url]) => {
        if (finished) return
        socket = new WebSocket(url)
        socket.onopen = () => {
          send('client.action.interaction_start', {
            agent_variables: { checkout: context },
            initial_language_name: Object.hasOwn(languageNames, lang) ? languageNames[lang] : undefined,
          })
          // Sarvam waits for input before joining. Send silence until it acknowledges the session.
          const silence = btoa('\0'.repeat(pcmFrameSamples * 2))
          silenceTimer = setInterval(() => sendAudio(silence), 1000 * pcmFrameSamples / pcmRate)
        }
        socket.onerror = () => {
          if (!draining) finish('Could not connect to Sarvam Voice Agents.')
        }
        socket.onclose = ({ code }) => {
          if (finished || draining) return
          if (joined && code === 1000) endNormally()
          else finish(joined ? 'Sarvam Voice Agents disconnected.' : 'Sarvam Voice Agents ended the session before connecting.')
        }
        socket.onmessage = ({ data }) => {
          try {
            const message = JSON.parse(data)
            if (finished || (draining && message.type !== 'server.system.ping')) return
            switch (message.type) {
              case 'server.action.interaction_connected':
                if (joined) break
                clearTimeout(timer)
                clearInterval(silenceTimer)
                capture = new AudioWorkletNode(audio, 'vaanipay-mic')
                capture.port.onmessage = ({ data: frame }) => {
                  const bytes = String.fromCharCode(...new Uint8Array(frame))
                  sendAudio(btoa(bytes))
                }
                audio.createMediaStreamSource(stream).connect(capture)
                capture.connect(audio.destination)
                joined = true
                onStatus('connected')
                break
              case 'server.media.audio_chunk':
                // Sarvam sends waiting audio before acknowledging the actual call.
                if (joined && message.audio_base64) play(message.audio_base64, message.sample_rate === 22_050 ? 22_050 : pcmRate,
                  () => { if (draining) finish() })
                break
              case 'server.event.user_interrupt':
                interrupt()
                break
              case 'server.system.ping':
                send('client.system.pong', { event_id: message.event_id })
                break
              case 'server.action.interaction_end':
                if (joined) endNormally()
                else finish('Sarvam Voice Agents ended the session before connecting.')
                break
            }
          } catch {
            finish('Sarvam Voice Agents sent an invalid call message.')
          }
        }
      }).catch(finish)
    })
  } finally {
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null
      socket.close()
    }
    stopInput()
    interrupt()
    await audio.close().catch(() => {})
    onStatus('ended')
  }
}
