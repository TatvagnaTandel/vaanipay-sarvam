import { languages } from './language.mjs'
import { contacts } from './budget.mjs'

// Supply only the fixed demo names, never a payment amount or an approval phrase.
const names = [...new Set(contacts.flatMap(({name}) => [name, name.split(' ')[0]]))]

export const maxAudioBytes = 10_000_000

const formats = {
  'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'mp4',
  'audio/wav': 'wav', 'audio/wave': 'wav', 'audio/x-wav': 'wav',
}

const errors = {
  400: 'Sarvam could not read the recording. Record a clip up to 30 seconds and try again.',
  401: 'Sarvam rejected the API key. Check your Sarvam API key.',
  402: 'Your Sarvam account is out of credits. Add credits and try again.',
  403: 'Sarvam denied access to transcription. Check your API key and product access.',
  408: 'Sarvam timed out. Try again or shorten the recording.',
  413: 'The recording is too large. Record a shorter clip.',
  415: 'Use a WebM, Ogg, MP4 or WAV recording.',
  422: 'Sarvam could not process the recording. Check product access or try another clip.',
  429: 'Sarvam is receiving too many requests. Wait a moment and try again.',
  503: 'Sarvam transcription is temporarily unavailable. Try again shortly.',
  504: 'Sarvam took too long to respond. Try again or shorten the recording.',
}

function fail(status, message = errors[status]) {
  return Object.assign(new Error(message), { status })
}

export async function transcribe(bytes, mime, lang, mode, apiKey) {
  if (typeof lang !== 'string' || !Object.hasOwn(languages, lang) || !['order','reply','purchase','note'].includes(mode)) {
    throw fail(400, 'Choose a supported language and recording type.')
  }
  if (!(bytes instanceof Uint8Array) || !bytes.byteLength) throw fail(400, 'Record some audio first.')
  if (bytes.byteLength > maxAudioBytes) throw fail(413)
  const type = typeof mime === 'string' ? mime.split(';', 1)[0].trim().toLowerCase() : ''
  if (!Object.hasOwn(formats, type)) throw fail(415)
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    throw fail(503, 'Add SARVAM_API_KEY to the local .env file, then try again.')
  }

  const note = mode === 'note'
  const path = note ? '/v2/dictate' : '/speech-to-text'
  const form = new FormData()
  form.set('file', new Blob([bytes], { type }), `recording.${formats[type]}`)
  form.set('language_code', note && lang === 'od' ? 'or-IN' : `${lang}-IN`)
  // Preserve spoken English currency. Normalization can transcribe “two fifty rupees” as “$250”.
  form.set('mode', !note && lang === 'en' ? 'verbatim' : 'codemix')
  if (!note) form.set('model', 'saaras:v4')
  if (mode === 'order') form.set('keyterms', JSON.stringify(names))

  const signal = AbortSignal.timeout(30_000)
  let response
  try {
    response = await fetch(`https://api.sarvam.ai${path}`, {
      method: 'POST',
      redirect: 'error',
      headers: { 'api-subscription-key': apiKey },
      body: form,
      signal,
    })
  } catch {
    if (signal.aborted) throw fail(504)
    throw fail(502, 'Could not reach Sarvam. Check your connection and try again.')
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => {})
    if (Object.hasOwn(errors, response.status)) throw fail(response.status)
    throw fail(502, 'Sarvam could not transcribe the recording. Try again shortly.')
  }

  const result = await response.json().catch(() => null)
  if (signal.aborted) throw fail(504)
  const text = note ? result?.text : result?.transcript
  if (typeof text !== 'string') throw fail(502, 'Sarvam returned an invalid transcript. Try recording again.')
  if (!text.trim()) throw fail(422, 'No speech was recognized. Try recording again.')
  return note ? { text: text.trim(), degraded: Boolean(result.degraded) } : { text: text.trim() }
}
