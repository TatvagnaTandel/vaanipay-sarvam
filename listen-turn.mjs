const formats = ['audio/webm', 'audio/ogg', 'audio/mp4']
const sampleMs = 50
const startTimeoutMs = 8_000
const maxTurnMs = 15_000
const endSilenceMs = 1_100

export async function listenTurn(signal, onListening, {channel, onLevel} = {}) {
  signal.throwIfAborted()
  const media = globalThis.navigator?.mediaDevices
  const type = formats.find(format => globalThis.MediaRecorder?.isTypeSupported?.(format))
  if (!media?.getUserMedia || !globalThis.AudioContext || !type) {
    throw new Error('Voice recording is unavailable in this browser.')
  }

  const audio = channel?.audio ?? new AudioContext()
  let stream, source, recorder, monitor, abort, done = false
  const stopTracks = input => input.getTracks().forEach(track => track.stop())
  function release() {
    if (!stream) return
    // Reuse permission for the reply, with no live input during playback.
    if (channel) stream.getTracks().forEach(track => { track.enabled = false })
    else stopTracks(stream)
    stream = null
  }
  try {
    return await new Promise((resolve, reject) => {
      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      void audio.resume().catch(reject)
      const inputStream = channel?.stream ? Promise.resolve(channel.stream)
        : media.getUserMedia({ audio: {
          echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1,
        } })
      void inputStream.then(input => {
        if (done || signal.aborted) return stopTracks(input)
        stream = input
        if (channel) {
          channel.stream = input
          input.getTracks().forEach(track => { track.enabled = true })
        }
        const analyser = audio.createAnalyser()
        source = audio.createMediaStreamSource(stream)
        source.connect(analyser)
        const samples = new Float32Array(analyser.fftSize)
        const chunks = []
        let completing = false
        recorder = new MediaRecorder(stream, { mimeType: type })
        recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data) }
        recorder.onerror = () => reject(new Error('Microphone recording failed.'))
        recorder.onstop = () => {
          if (!completing || !chunks.length) return reject(Object.assign(new Error('The microphone returned no audio.'), {code:'NO_SPEECH'}))
          resolve(new Blob(chunks, { type }))
        }

        // Buffer immediately so speech while the room is being measured reaches the recognizer.
        recorder.start()
        const recordingStarted = performance.now()
        const baseline = []
        let started, noise, voiceSamples = 0, lastVoice = null
        // shortcut: RMS can mistake loud background for speech, use a VAD if that becomes common.
        monitor = setInterval(() => {
          const now = performance.now()
          analyser.getFloatTimeDomainData(samples)
          const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length)
          if (started === undefined) {
            // Measure the room before the cue. The median ignores one click or empty buffer.
            baseline.push(rms)
            if (baseline.length < 3) return
            // A loud first syllable can fill all three samples. Limit its effect on the gate.
            noise = Math.min(0.045, Math.max(0.006, baseline.sort((a,b) => a - b)[1]))
            started = now
            try { onListening?.(audio) } catch (error) { reject(error) }
            return
          }
          const floor = noise + Math.max(0.007, noise * 0.65)
          const voiced = rms > floor
          if (voiced) {
            if (++voiceSamples >= (lastVoice === null ? 3 : 2)) lastVoice = now
          } else {
            voiceSamples = 0
            // Recover quickly if the user was already speaking during calibration.
            noise += (Math.max(0.003, rms) - noise) * (rms < noise ? 0.5 : 0.08)
          }
          // Compress the range so even a quiet word lifts the ring above its resting size.
          onLevel?.(voiced && voiceSamples >= 2 ? Math.min(1, Math.sqrt((rms - floor) * 10)) : 0)

          if (lastVoice !== null && now - lastVoice >= endSilenceMs) {
            completing = true
            clearInterval(monitor)
            recorder.stop()
            release()
          } else if (now - recordingStarted >= maxTurnMs) {
            reject(Object.assign(new Error('That recording was too long. Try a shorter reply.'), {code:'NO_SPEECH'}))
          } else if (lastVoice === null && now - started >= startTimeoutMs) {
            reject(Object.assign(new Error('No speech was detected. Try again.'), { code: 'NO_SPEECH' }))
          }
        }, sampleMs)
      }).catch(reject)
    })
  } finally {
    done = true
    signal.removeEventListener('abort', abort)
    clearInterval(monitor)
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    source?.disconnect?.()
    release()
    onLevel?.(0)
    if (!channel) await audio.close().catch(() => {})
  }
}
