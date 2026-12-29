import {toolsCopy} from './tools-copy.mjs'
import {languages, narration} from './language.mjs'
import {payeeCopy, spokenNames} from './payee-copy.mjs'
import {liteCopy, cancelPhrases, confirmPhrases, shortCheck} from './lite-copy.mjs'
import {homeCopy} from './home-copy.mjs'

export const wallet = 8000
export const rent = 4500
export const maxWeekLimit = wallet - rent
export const weekMs = 7 * 86400000
export const liteLimit = 1000
export const items = ['shoes', 'groceries', 'dining', 'travel', 'electronics', 'clothing']
export const prices = [3000, 650, 320, 850, 2400, 1200]
export const contacts = [
  {name:'Riya Shah', id:'riya@demo'},
  {name:'Aman Patel', id:'aman@demo'},
  {name:'Neha Rao', id:'neha@demo'},
  {name:'Papa', id:'papa@demo'}
]
// A final Latin A can merge with "at" in Gujarati speech.
const guLetters = {r:'આર', i:'આઈ', y:'વાય', a:'એ', m:'એમ', n:'એન', e:'ઈ', h:'એચ', p:'પી'}

// Only exact demo contact matches can pass. Similarity is a warning, never proof of fraud.
export function checkRecipient(payee, upi) {
  if (!Number.isInteger(payee) || !contacts[payee] || typeof upi !== 'string' || upi.length > 100)
    throw new RangeError('Invalid recipient')
  const expected = contacts[payee].id
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*@[a-zA-Z0-9]+$/.test(upi)) return 'invalid'
  const id = upi.toLowerCase()
  if (id === expected) return 'matched'
  if (contacts.some(contact => contact.id === id)) return 'mismatch'
  const prefix = expected.split('@')[0]
  if (id.startsWith(prefix + '@')) return 'lookalike'
  let i = 0
  while (expected[i] === id[i]) i++
  const a = expected.slice(i), b = id.slice(i)
  if (a.slice(1) === b || b.slice(1) === a || a.slice(1) === b.slice(1) ||
      (a[0] === b[1] && a[1] === b[0] && a.slice(2) === b.slice(2))) return 'lookalike'
  return 'unknown'
}

function validAmount(n) {
  return Number.isInteger(n) && n >= 1 && n <= 99999
}

// Monday midnight in India, independent of the browser's time zone.
const monday = Date.parse('1970-01-05T00:00:00+05:30')
export function weekStart(now = Date.now()) {
  return monday + Math.floor((now - monday) / weekMs) * weekMs
}

export function spentThisWeek(entries, now = Date.now()) {
  const start = weekStart(now)
  return entries.reduce((sum, e) => e.status === 'paid' && e.at >= start && e.at <= now ? sum + e.cost : sum, 0)
}

function remainingBudget({balance, weekLimit = maxWeekLimit, weekSpent = 0, trackerSpent = 0}) {
  if (!Number.isInteger(balance) || balance < rent || balance > wallet
    || !Number.isInteger(weekLimit) || weekLimit < 1 || weekLimit > maxWeekLimit
    || !Number.isInteger(weekSpent) || weekSpent < 0 || weekSpent > wallet - balance
    || !Number.isInteger(trackerSpent) || trackerSpent < 0 || trackerSpent > 100_000_000)
    throw new RangeError('Invalid budget')
  return Math.min(balance - rent, weekLimit - weekSpent - trackerSpent)
}

export function available(data) {
  return Math.max(0, remainingBudget(data))
}

export function dailyPace(left, now = Date.now()) {
  const days = Math.ceil((weekStart(now) + weekMs - now) / (weekMs / 7))
  return Math.floor(left / days)
}

function warningLine({lang, personality}) {
  if (personality === 'friendly') return homeCopy[lang].friendlyAlert
  if (personality === 'calm') return homeCopy[lang].calmAlert
  return liteCopy[lang].rentWarning
}

function spokenAddress(lang, payee) {
  // Spelling avoids reading "riya" and "ria" the same way.
  const [user, handle] = contacts[payee].id.split('@')
  return lang === 'gu'
    ? [...user].map(c => guLetters[c] ?? c.toUpperCase()).join(', ') + ', ઍટ ડેમો'
    : user.toUpperCase().split('').join(' ') + ' at ' + handle
}

export function preview(data) {
  const {price, cost, balance, category, lang, payee, upi, lite = false} = data
  if (!validAmount(price) || !validAmount(cost)
    || typeof lite !== 'boolean' || (lite && payee === undefined)
    || (!(lite && category === null) && (!Number.isInteger(category) || !items[category]))
    || typeof lang !== 'string' || !Object.hasOwn(languages, lang)) {
    throw new RangeError('Invalid purchase')
  }
  const remaining = remainingBudget(data)
  const before = Math.max(0, remaining)
  const weekly = remaining < balance - rent
  const left = remaining - cost
  const difference = cost - price
  const recipient = payee === undefined && upi === undefined ? null : checkRecipient(payee, upi)
  const mismatch = recipient !== null && recipient !== 'matched'
  const overLimit = lite && cost > liteLimit
  const blocked = difference !== 0 || left < 0 || mismatch || overLimit
  let speech = overLimit ? liteCopy[lang].limit : narration(lang, {price, cost, difference, left, category})
  if (weekly && !overLimit) {
    const copy = liteCopy[lang]
    if (left < 0) speech = copy.overSpeech(before, cost, -left) + (difference ? ' ' + speech : '')
    else if (!difference) speech = languages[lang].price + ' ₹' + price + '. ' + copy.weekSpeech(before, left)
  } else if (left < 0 && !mismatch && !overLimit) {
    if (difference) {
      const short = -left
      let warning = `${languages[lang].over} ${short}!`
      if (lang === 'hi') warning = `${short === 1 ? 'एक रुपया' : short + ' रुपये'} बजट से ऊपर!`
      if (lang === 'en') warning = `That's ${short} ${short === 1 ? 'rupee' : 'rupees'} over budget!`
      speech = warning + ' ' + speech
    }
    speech += ' ' + warningLine(data)
  }
  if (mismatch) speech = payeeCopy[lang].blockedSpeech(cost, contacts[payee].name) + (difference ? ' ' + speech : '')
  let confirmation = null
  if (!blocked && recipient === 'matched') {
    const address = spokenAddress(lang, payee)
    const copy = liteCopy[lang]
    confirmation = copy.pending + '. ' + copy.weekSpeech(before, left) + ' ' +
      payeeCopy[lang].confirmSpeech(cost, spokenNames[lang]?.[payee] ?? contacts[payee].name, address)
  }
  return {before, left, weekly, speech, difference, blocked, recipient, confirmation}
}

export function paymentReceipt(data) {
  const {confirmation, left} = preview(data)
  if (!confirmation) throw new RangeError('Blocked payment')
  const {lang, cost, payee, lite} = data
  const name = spokenNames[lang]?.[payee] ?? contacts[payee].name
  return payeeCopy[lang].paidSpeech(cost, name, left, lite === true)
}

export function balanceOf(entries) {
  return entries.reduce((balance, entry) => {
    if (!Number.isSafeInteger(entry.at) || entry.at < 0 || entry.at > 8640000000000000
      || (entry.note !== undefined && (typeof entry.note !== 'string' || entry.note.length > 600))
      || (entry.receiptDate !== undefined && (typeof entry.receiptDate !== 'string'
        || !/^\d{4}-\d{2}-\d{2}$/.test(entry.receiptDate) || new Date(entry.receiptDate).toJSON() !== entry.receiptDate + 'T00:00:00.000Z'))
      || !['paid', 'skipped', 'declined'].includes(entry.status)) throw new RangeError('Invalid history')
    const result = preview({...entry, balance, lang: 'en'})
    if (entry.status !== 'paid') return balance
    if (result.blocked) throw new RangeError('Invalid payment')
    return balance - entry.cost
  }, wallet)
}

export function liteOrder({intent, amount, category, payee}, checkout) {
  const {balance, weekLimit, weekSpent, trackerSpent, lang, comparing, price, cost} = checkout
  if (intent !== 'pay' || checkout.corrupt || !Number.isInteger(payee) || !contacts[payee] || !validAmount(amount)) return {stage:'invalid'}
  if (checkRecipient(checkout.payee, checkout.upi) !== 'matched' || (comparing && payee !== checkout.payee))
    return {stage:'conflict'}
  if (comparing && (!price || !cost || amount !== price || amount !== cost)) return {stage:'amountConflict'}
  const data = {lite:true, price:amount, cost:amount, payee, upi:contacts[payee].id, personality:checkout.personality,
    category:comparing ? checkout.category : category, balance, weekLimit, weekSpent, trackerSpent, lang}
  const {blocked, before} = preview(data)
  return {...data, canRevise:!comparing && before > 0, stage:blocked ? 'blocked' : 'check'}
}

export function liteReply(text, lang) {
  const reply = text.toLowerCase().normalize().trim().replace(/[.!।॥。]+$/u, '').trimEnd().replace(/\s+/gu, ' ')
  if (confirmPhrases[lang].some(phrase => phrase.normalize() === reply)) return 'confirm'
  return cancelPhrases[lang].some(phrase => phrase.normalize() === reply) ? 'cancelled' : 'unclear'
}

export function liteSpeech(data) {
  const {lang, stage} = data
  if (typeof lang !== 'string' || !Object.hasOwn(liteCopy, lang) || data.lite !== true)
    throw new RangeError('Invalid voice session')
  const copy = liteCopy[lang]
  if (stage === 'voiceSample') return warningLine(data)
  if (stage === 'overspend') {
    const left = available(data)
    return copy.overSpeech(left, left + 500, 500) + ' ' + warningLine(data)
  }
  if (stage === 'retryConfirm') return copy.prompt
  if (stage === 'retryAmount') return copy.retryAmount
  if (['ready','invalid','cancelled','unclear','failed'].includes(stage)) return copy[stage]
  if (stage === 'conflict') return payeeCopy[lang].stop
  if (stage === 'amountConflict') return languages[lang].blocked + '. ' + languages[lang].compare + '.'
  if (stage === 'paid') return paymentReceipt(data)
  const result = preview(data)
  if (stage === 'blocked' && result.blocked) {
    const warning = result.weekly && data.cost <= liteLimit ? result.speech : languages[lang].blocked + '. ' + result.speech
    if (data.canRevise !== true || result.recipient !== 'matched' || result.difference || !result.before) return warning
    return warning + ' ' + copy.retryAmount
  }
  if (!result.confirmation) throw new RangeError('Blocked payment')
  if (stage === 'sample') return result.confirmation
  if (stage === 'check') {
    const name = spokenNames[lang]?.[data.payee] ?? contacts[data.payee].name
    const check = shortCheck(lang, result.before, result.left, name, spokenAddress(lang, data.payee), data.cost)
    if (data.canRevise !== true) return check
    return check + ' ' + (data.cost > 50 ? copy.editExample : copy.editHint)
  }
  throw new RangeError('Unknown voice prompt')
}

export function paymentChecks(entries, blockedTransfers, now = Date.now()) {
  let excess = 0, budgetBlocks = blockedTransfers, idFlags = 0
  for (const entry of entries) {
    if (entry.at > now || entry.status === 'paid') continue
    if (entry.status === 'declined') {
      excess += Math.max(0, entry.cost - entry.price)
      if (entry.idWarning === true) idFlags++
    }
    if (entry.overBudget === true) budgetBlocks++
  }
  return {excess, budgetBlocks, idFlags, current:spentThisWeek(entries, now), previous:spentThisWeek(entries, now - weekMs)}
}

export function recap(entries, now = Date.now()) {
  const categories = items.map(() => 0)
  let total = 0, declined = 0
  for (const {at, status, cost, price, category} of entries) {
    if (at > now || at <= now - weekMs) continue
    if (status === 'paid') {
      const index = category ?? items.length
      categories[index] = (categories[index] ?? 0) + cost
      total += cost
    } else if (status === 'declined' && cost > price) declined += cost - price
  }
  return {total, categories, declined}
}

export function summaryText({summary, total, category, lang, price}) {
  if (!['spent', 'available', 'affordability', 'hindiRecap'].includes(summary) || !Number.isInteger(total) || total < 0 || total > wallet - rent ||
      typeof lang !== 'string' || !Object.hasOwn(languages, lang) ||
      (category !== null && (!['spent', 'affordability'].includes(summary) || !Number.isInteger(category) || !items[category])))
    throw new RangeError('Invalid summary')
  const t = languages[lang]
  if (summary === 'hindiRecap') {
    if (lang !== 'hi') throw new RangeError('Invalid recap language')
    return `पिछले सात दिनों में आपने डेमो वॉलेट से ${total} रुपये खर्च किए। यह सिर्फ़ एक अभ्यास है।`
  }
  if (summary === 'affordability') {
    if (!validAmount(price)) throw new RangeError('Invalid price')
    const money = n => '₹' + n.toLocaleString('en-IN')
    const left = total - price
    const outcome = left < 0 ? t.over + ' ' + money(-left) :
      toolsCopy[lang].fitsBudget + '. ' + liteCopy[lang].after + ' ' + money(left)
    const purchase = [t.categories[category] || t.price, money(price)].join(' ')
    return `${t.demo}. ${t.available} ${money(total)}. ${purchase}. ${outcome}.`
  }
  return [t.demo, t.categories[category], t[summary], '₹' + total].filter(Boolean).join('. ') + '.'
}
