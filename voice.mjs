const errorMessages = {
  400: 'Sarvam rejected the speech request. Check the text and try again.',
  401: 'Sarvam rejected the API key. Check your Sarvam API key.',
  402: 'Your Sarvam account is out of credits. Add credits and try again.',
  403: 'Sarvam rejected the API key. Check your Sarvam API key.',
  422: 'This speech model is unavailable for your Sarvam account. Try the other model or check your access.',
  429: 'Sarvam is receiving too many requests. Wait a moment and try again.',
  503: 'Sarvam is temporarily unavailable. Try again shortly.',
  504: 'Sarvam took too long to respond. Try again or shorten the text.',
}

const speakers = {
  en: 'aparna_en_companion', hi: 'simran_hi_narration', mr: 'mrunal_mr_narration',
  pa: 'harpreet_pa_narration', ta: 'gokul_ta_narration', te: 'kavitha_te_narration',
  kn: 'suchitra_kn_narration'
}

export const defaultModel = 'bulbul:v4-flash'

export function speechBody(text, model, lang, {overBudget, personality = 'sarcastic', check} = {}) {
  // Keep the hard K in the spoken command without changing the displayed prompt.
  if (lang === 'en') text = text.replace('“Cancel”', '“Can-sel”')
  const angry = overBudget && personality === 'sarcastic'
  const speaker = angry ? 'aditya_hi_conversational' : personality === 'friendly' ? 'mohit_hi_conversational'
    : personality === 'calm' ? speakers.hi : speakers[lang] ?? speakers.hi
  return JSON.stringify({
    text: angry && model !== defaultModel ? '<angry>' + text : text,
    model,
    language_code: lang + '-IN',
    speaker,
    pace: personality === 'calm' ? 0.9 : check ? 1.14 : undefined,
    output_audio_codec: 'wav',
  })
}

export async function synthesize(text, apiKey, model = defaultModel, lang = 'hi', {signal: abortSignal, ...delivery} = {}) {
  const timeout = AbortSignal.timeout(90_000)
  const signal = abortSignal ? AbortSignal.any([timeout, abortSignal]) : timeout
  let response
  try {
    response = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: speechBody(text, model, lang, delivery),
      signal,
    })
  } catch {
    if (signal.aborted) throw Object.assign(new Error(errorMessages[504]), { status: 504 })
    throw Object.assign(new Error('Could not reach Sarvam. Check your connection and try again.'), { status: 502 })
  }

  if (!response.ok) {
    void response.body?.cancel().catch(() => {})
    const { status } = response
    const message = errorMessages[status] ?? 'Sarvam could not generate speech. Try again shortly.'
    throw Object.assign(new Error(message), { status })
  }

  const result = await response.json().catch(() => null)
  if (signal.aborted) throw Object.assign(new Error(errorMessages[504]), { status: 504 })
  const encodedAudio = result?.audios?.[0]
  const audio = Buffer.from(typeof encodedAudio === 'string' ? encodedAudio : '', 'base64')
  if (audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE') {
    throw Object.assign(new Error('Sarvam returned invalid audio. Try generating it again.'), { status: 502 })
  }

  const warnings = Array.isArray(result.warnings)
    ? result.warnings.filter((warning) => typeof warning === 'string')
      .map((warning) => apiKey ? warning.replaceAll(apiKey, '[redacted]') : warning)
    : []
  return { audio, warnings }
}
