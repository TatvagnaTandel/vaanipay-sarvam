import { preview } from './budget.mjs'

// Accept only clauses whose amount, role and outcome can be checked independently.
const checks = {
  en: {
    price: /^(?:the |its )?(?:agreed |fixed |agreed-upon )?price is #$/,
    request: /^(?:the )?payment request is for #$/,
    left: /^(?:after (?:paying )?(?:the )?rent,? (?:you will|you'll) have # (?:left|remaining)|(?:you will|you'll) (?:have # (?:left|remaining)|be left with #) after (?:paying )?(?:the )?rent)$/,
    short: /^(?:after (?:paying )?(?:the )?rent,? (?:you will|you'll) (?:be short by|have a shortage of|have a deficit of) #|(?:you will|you'll) (?:be short (?:by|on) #|have # short) after (?:paying )?(?:the )?rent)$/,
    blocked: /^(?:the )?payment (?:is|has been) (?:blocked|stopped)$/,
    mismatch: /^(?:(?:the )?payment (?:is|has been) (?:blocked|stopped) because (?:the )?amounts (?:do not match|are different)|(?:both amounts are different,? (?:therefore,?|so)|since the two amounts are different,) (?:the )?payment (?:is|has been) (?:blocked|stopped))$/,
  },
  hi: {
    price: /^(?:(?:इसकी )?(?:तय |सहमत |स्वीकृत )?(?:कीमत|मूल्य) # है|# (?:तय |सहमत |स्वीकृत )?(?:कीमत|मूल्य) है)$/u,
    request: /^(?:भुगतान (?:का )?अनुरोध # (?:का|के लिए) है|# का भुगतान (?:का )?अनुरोध है)$/u,
    left: /^(?:किराया देने|किरा(?:ये|ए)(?: का भुगतान करने)?) के बाद,? आपके पास # (?:बचेंगे|बचेगा|बचे रहेंगे|बचा रहेगा|शेष रहेंगे|शेष रहेगा)$/u,
    short: /^(?:किराया देने|किरा(?:ये|ए)(?: का भुगतान करने)?) के बाद,? (?:आपके पास |आपको )?# (?:की कमी (?:होगी|रहेगी|रह जाएगी)|कम होंगे|कम पड़ेंगे|कम रह जाएँगे|कम रह जाएंगे)$/u,
    blocked: /^भुगतान (?:अवरुद्ध|अवरुद्ध हो गया|रोक दिया गया|अवरुद्ध कर दिया गया) है$/u,
    mismatch: /^(?:भुगतान अवरुद्ध है क्योंकि राशि मेल नहीं खाती है|भुगतान (?:अवरुद्ध हो गया|रोक दिया गया|अवरुद्ध कर दिया गया) है क्योंकि (?:दोनों )?(?:राशियाँ|राशियां|रकम) मेल नहीं खाती हैं|दोनों रकम अलग हैं,? इसलिए भुगतान रोक दिया गया है)$/u,
  },
}

function fail(status, message) {
  return Object.assign(new Error(message), { status })
}

function validCopy(text, lang, facts) {
  const amounts = []
  const clauses = text.normalize('NFC').toLowerCase().replace(/\s+/gu, ' ')
    .replace(/(?:₹\s*|\b(?:inr|rs\.?)\s+)(\d+(?:,\d{3})?)|\b(\d+(?:,\d{3})?)\s+(?:rupees?\b|रुपये|रुपए|रुपया)/gu,
      (_match, currency, name) => {
        amounts.push(Number((currency ?? name).replace(',', '')))
        return '#'
      })
    .split(/[.।]/u)
  if (!clauses.at(-1).trim()) clauses.pop()
  const expectedAmounts = facts.flatMap(([, amount]) => amount === undefined ? [] : [amount])
  return clauses.length === facts.length && amounts.length === expectedAmounts.length &&
    amounts.every((amount, index) => amount === expectedAmounts[index]) &&
    facts.every(([role], index) => checks[lang][role].test(clauses[index].trim()))
}

export async function translateBudget(data, apiKey) {
  const { price, cost, balance, weekLimit, weekSpent, trackerSpent, category, lang: uiLang } = data ?? {}
  const purchase = { price, cost, balance, weekLimit, weekSpent, trackerSpent, category }
  let result
  try {
    result = preview({ ...purchase, lang: uiLang })
  } catch {
    throw fail(400, 'Enter valid amounts and a supported language to translate the budget.')
  }
  const { left, difference } = result
  const fromHindi = uiLang === 'hi'
  const lang = fromHindi ? 'en' : 'hi'
  // The rent-only translation templates would misstate a tighter weekly cap.
  if (result.weekly) return {text: preview({...purchase, lang}).speech, lang}
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    throw fail(503, 'Add SARVAM_API_KEY to the local .env file, then try again.')
  }
  const leftAmount = Math.abs(left)
  const facts = [['price', price]]
  let input
  if (difference) {
    input = fromHindi ? `तय कीमत ₹${price} है। भुगतान का अनुरोध ₹${cost} का है। दोनों रकम अलग हैं, इसलिए भुगतान रोक दिया गया है।`
      : `The agreed price is ₹${price}. The payment request is for ₹${cost}. Payment is blocked because the amounts do not match.`
    facts.push(['request', cost], ['mismatch'])
  } else if (left < 0) {
    input = fromHindi ? `कीमत ₹${price} है। किराया देने के बाद आपके पास ₹${leftAmount} की कमी होगी। भुगतान रोक दिया गया है।`
      : `The price is ₹${price}. After rent, you will be short by ₹${leftAmount}. Payment is blocked.`
    facts.push(['short', leftAmount], ['blocked'])
  } else {
    input = fromHindi ? `कीमत ₹${price} है। किराया देने के बाद आपके पास ₹${left} बचेंगे।`
      : `The price is ₹${price}. After rent, you will have ₹${left} left.`
    facts.push(['left', left])
  }

  const signal = AbortSignal.timeout(10_000)
  let response
  try {
    response = await fetch('https://api.sarvam.ai/translate', {
      method: 'POST', redirect: 'error', signal,
      headers: { 'api-subscription-key': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        input, source_language_code: fromHindi ? 'hi-IN' : 'en-IN', target_language_code: `${lang}-IN`,
        model: fromHindi ? 'mayura:v1' : 'sarvam-translate:v1', numerals_format: 'international',
      }),
    })
  } catch {
    if (signal.aborted) throw fail(504, 'Sarvam took too long to translate the budget.')
    throw fail(502, 'Could not reach Sarvam to translate the budget.')
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => {})
    if (response.status === 429) throw fail(429, 'Sarvam is busy. Try translating again shortly.')
    throw fail(502, 'Sarvam could not translate the budget.')
  }
  const payload = await response.json().catch(() => null)
  if (signal.aborted) throw fail(504, 'Sarvam took too long to translate the budget.')
  const text = typeof payload?.translated_text === 'string' ? payload.translated_text.trim() : ''
  if (!text || text.length > 1000 || !validCopy(text, lang, facts)) {
    throw fail(502, 'The translation could not be verified against the budget. Use the original explanation.')
  }
  return { text, lang }
}
