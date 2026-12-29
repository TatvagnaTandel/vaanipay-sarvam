import { setTimeout as sleep } from 'node:timers/promises'
import { defaultModel, synthesize } from './voice.mjs'

const formats = ['audio', 'srt']
// Content Studio signs uploads and exports for this bucket.
const storageHost = 'saas-prod-studio-app.s3.amazonaws.com'
const hindiNumbers = `शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस
  बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस
  चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ
  साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्नासी
  अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे`

function normalizeHindi(text) {
  return text.normalize('NFD').replaceAll('़', '').normalize('NFC').replaceAll('ँ', 'ं')
}

const numberWords = normalizeHindi(hindiNumbers).split(/\s+/)
const numbers = new Map(numberWords.map((word, index) => [word, index]))
numbers.set('छः', 6)
numbers.set('छे', 6)
numbers.set('जीरो', 0)
numbers.set('सौ', 100)
numbers.set('हजार', 1000)
numbers.set(normalizeHindi('डेढ़'), 1.5)
numbers.set('ढाई', 2.5)
// The demo amount is a whole number up to ₹3,500.
const unsupportedUnits = new Set(['साढे', 'सवा', 'पौने', 'लाख', 'करोड', 'पैसा', 'पैसे', 'दशमलव'])

function spokenAmount(words) {
  let amount = 0
  let part
  let previousScale = Infinity
  for (const word of words) {
    const number = numbers.get(word)
    if (number === 100 || number === 1000) {
      if (number >= previousScale) return NaN
      amount += (part ?? 1) * number
      previousScale = number
      part = undefined
    } else {
      if (part !== undefined) return NaN
      part = number
    }
  }
  return words.length ? amount + (part ?? 0) : NaN
}

function verifiedSubtitle(subtitle, total) {
  const caption = normalizeHindi(subtitle.replace(/^\s*\d+\r?\n\d\d:[^\n]* --> [^\n]*$/gm, ' '))
    .replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x0966))
    // Content Studio can join number words as पाँच-सौ-पचास. Preserve signs on digits.
    .replace(/([\p{L}\p{M}])[-‐‑](?=[\p{L}\p{M}])/gu, '$1 ')
  const words = caption.match(/\d+(?:,\d+)*(?:\.\d+)?|[\p{L}\p{M}]+|[^\s]/gu) ?? []
  if (!words.some(word => /^(?:डेमो|काल्पनिक|नकली|सिम(?:्य)?[ुू]ले(?:टेड|शन)|अनुकरण|अनुकृत|आभासी)$/.test(word))) return false

  if (words.some(word => unsupportedUnits.has(word) ||
    /^(?:[+−‐‑–—-]|माइनस|मायनस|ऋण|ऋणात्मक|नकारात्मक|नेगेटिव|प्लस|minus|negative|plus)$/iu.test(word))) return false
  const rupees = /^(?:रुप(?:या|ये|ए|यें|यों|ओं)|र[ुू]पीज)$/
  const amounts = []
  for (const [index, word] of words.entries()) {
    // Apart from the period and the article in “एक दिखावटी ख़र्च”, every number must be a price.
    const next = words[index + 1]
    if (!numbers.has(words[index - 1])) {
      if ((word === '7' || word === 'सात') && /^(?:दिन|दिनों)$/.test(next)) continue
      if (word === 'एक' && /^(?:दिखावटी|डेमो|काल्पनिक|अभ्यास)$/.test(next)) continue
    }
    if (/^\d/.test(word) && words[index - 1] !== '₹' && !rupees.test(next)) return false
    if (numbers.has(word) && !numbers.has(next) && !rupees.test(next)) return false
    if (word === '₹') {
      amounts.push(digitAmount(words[index + 1]))
    } else if (rupees.test(word) && words[index - 2] !== '₹') {
      const previous = words[index - 1]
      let first = index
      while (numbers.has(words[first - 1])) first--
      if (first < index && /^\d/.test(words[first - 1])) return false
      amounts.push(first < index ? spokenAmount(words.slice(first, index)) : digitAmount(previous))
    }
  }
  return amounts.length > 0 && amounts.every(amount => amount === total)
}

function digitAmount(word) {
  return /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(word ?? '')
    ? Number(word.replaceAll(',', ''))
    : NaN
}

const messages = {
  401: 'Sarvam rejected the API key. Check your Sarvam API key.',
  402: 'Your Sarvam account is out of credits. Add credits and try again.',
  403: 'Sarvam denied dubbing access. Check your API key and product access.',
  429: 'Sarvam is receiving too many requests. Wait a moment and try again.',
  499: 'The dubbing request was canceled.',
  502: 'Sarvam could not prepare the Hindi recap. Try again shortly.',
  503: 'Sarvam dubbing is temporarily unavailable. Try again shortly.',
  504: 'Sarvam took too long to dub the recap. Try again shortly.',
}

function fail(status, message = messages[status]) {
  return Object.assign(new Error(message), { status })
}

function storageUrl(value) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash ||
      url.hostname !== storageHost) throw fail(502)
  return url
}

export async function dubRecap(total, apiKey, callerSignal) {
  if (!Number.isInteger(total) || total < 0 || total > 3500) throw fail(400, 'Enter a whole demo amount from ₹0 to ₹3,500.')
  if (typeof apiKey !== 'string' || !apiKey.trim()) throw fail(503, 'Add SARVAM_API_KEY to the local .env file, then try again.')
  const timeout = AbortSignal.timeout(180_000)
  const signal = callerSignal ? AbortSignal.any([timeout, callerSignal]) : timeout

  async function request(url, options) {
    const response = await fetch(url, { ...options, signal, redirect: 'error' })
    if (!response.ok) {
      void response.body?.cancel().catch(() => {})
      const isApi = new URL(url).origin === 'https://api.sarvam.ai'
      throw fail(isApi && Object.hasOwn(messages, response.status) ? response.status : 502)
    }
    return response
  }

  async function api(path, method = 'GET', body) {
    const response = await request(`https://api.sarvam.ai/dubbing/jobs${path}`, {
      method,
      headers: { 'api-subscription-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return (await response.json()).data
  }

  try {
    signal.throwIfAborted()
    const { audio } = await synthesize(`This is simulated spending. In the last seven days, you spent ${total} rupees in the demo wallet.`, apiKey, defaultModel, 'en', {signal})
    signal.throwIfAborted()
    const job = await api('', 'POST', {
      src_lang: 'en-IN', target_langs: ['hi-IN'], export_options: formats,
      num_speakers: 1, voice_cloning: false, voice_id: 'ishita', editor_flow: false,
    })
    if (typeof job?.job_id !== 'string' || !/^[\w-]{1,100}$/.test(job.job_id)) throw fail(502)
    const path = '/' + job.job_id
    const uploaded = await request(storageUrl(job.upload_url), {
      method: 'PUT', body: audio, headers: { 'Content-Type': 'audio/wav' },
    })
    void uploaded.body?.cancel().catch(() => {})
    await api(`${path}/start`, 'POST')

    let completed = false
    for (;;) {
      if (!completed) {
        const { status } = await api(`${path}/live-status`)
        if (status === 'failed' || status === 'deleted') throw fail(502)
        completed = status === 'completed' || status === 'partial_failure'
      }
      if (completed) {
        const { exports } = await api(`${path}/export-status`)
        const entries = formats.map(format => exports.find(entry => entry?.target_language === 'hi-IN' && entry.export_type === format && !entry.is_stale))
        if (entries.some(entry => entry?.status === 'failed')) throw fail(502)
        if (entries.every(entry => entry?.status === 'completed')) {
          const [audioUrl, subtitleUrl] = entries.map(entry => storageUrl(entry.download_url))
          const subtitle = await (await request(subtitleUrl)).text()
          if (!verifiedSubtitle(subtitle, total)) throw fail(422, 'The Hindi recap did not preserve the demo amount and simulation label.')
          const wav = Buffer.from(await (await request(audioUrl)).arrayBuffer())
          if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') throw fail(502)
          return wav
        }
      }
      await sleep(3_000, undefined, { signal })
    }
  } catch (error) {
    if (callerSignal?.aborted) throw fail(499)
    if (timeout.aborted) throw fail(504)
    if (error?.status === 422 && error.message === 'The Hindi recap did not preserve the demo amount and simulation label.') throw error
    throw fail(Object.hasOwn(messages, error?.status) ? error.status : 502)
  }
}
