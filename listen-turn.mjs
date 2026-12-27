const formats = ['audio/webm', 'audio/ogg', 'audio/mp4']
const sampleMs = 50
const startTimeoutMs = 8_000
const maxTurnMs = 15_000

export async function listenTurn(signal, onListening) {
  signal.throwIfAborted()
  const media = globalThis.navigator?.mediaDevices
  const type = formats.find(format => globalThis.MediaRecorder?.isTypeSupported?.(format))
  if (!media?.getUserMedia || !globalThis.AudioContext || !type) {
    throw new Error('Voice recording is unavailable in this browser.')
  }

  const audio = new AudioContext()
  let stream, recorder, monitor, abort, done = false
  const stopTracks = input => input.getTracks().forEach(track => track.stop())
  try {
    return await new Promise((resolve, reject) => {
      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      void audio.resume().catch(reject)
      void media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(input => {
        if (done || signal.aborted) return stopTracks(input)
        stream = input
        const analyser = audio.createAnalyser()
        audio.createMediaStreamSource(stream).connect(analyser)
        const samples = new Float32Array(analyser.fftSize)
        const chunks = []
        let completing = false
        recorder = new MediaRecorder(stream, { mimeType: type })
        recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data) }
        recorder.onerror = () => reject(new Error('Microphone recording failed.'))
        recorder.onstop = () => {
          if (!completing || !chunks.length) return reject(new Error('The microphone returned no audio.'))
          resolve(new Blob(chunks, { type }))
        }

        recorder.start()
        const started = performance.now()
        let noise = 0.006, voiceSamples = 0, voicedMs = 0, lastVoice = null
        // shortcut: RMS can mistake loud background for speech, use a VAD if that becomes common.
        monitor = setInterval(() => {
          const now = performance.now()
          analyser.getFloatTimeDomainData(samples)
          const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length)
          const voiced = rms > Math.max(0.008, noise * 2.5)
          if (voiced) {
            if (++voiceSamples >= 3 || lastVoice !== null) {
              voicedMs += sampleMs
              lastVoice = now
            }
          } else {
            voiceSamples = 0
            noise += (rms - noise) * 0.1
          }

          // Allow a longer pause after a short opening like “Pay Aman”.
          const endSilenceMs = voicedMs >= 700 ? 700 : 1_100
          if (lastVoice !== null && now - lastVoice >= endSilenceMs) {
            completing = true
            clearInterval(monitor)
            recorder.stop()
            stopTracks(stream)
            stream = null
          } else if (now - started >= maxTurnMs) {
            reject(new Error('That recording was too long. Try a shorter reply.'))
          } else if (lastVoice === null && now - started >= startTimeoutMs) {
            reject(new Error('No speech was detected. Try again.'))
          }
        }, sampleMs)
        onListening?.()
      }).catch(reject)
    })
  } finally {
    done = true
    signal.removeEventListener('abort', abort)
    clearInterval(monitor)
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    if (stream) stopTracks(stream)
    await audio.close().catch(() => {})
  }
}
