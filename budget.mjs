import {languages, narration} from './language.mjs'

export const wallet = 8000
export const rent = 4500
export const items = ['shoes', 'groceries', 'dining', 'travel', 'electronics', 'clothing']
export const prices = [3000, 650, 320, 850, 2400, 1200]

function validAmount(n) {
  return Number.isInteger(n) && n >= 1 && n <= 99999
}

export function preview({price, cost, balance, category, lang}) {
  if (!validAmount(price) || !validAmount(cost)
    || !Number.isInteger(balance) || balance < rent || balance > wallet
    || !Number.isInteger(category) || !items[category]
    || typeof lang !== 'string' || !Object.hasOwn(languages, lang)) {
    throw new RangeError('Invalid purchase')
  }
  const left = balance - rent - cost
  const difference = cost - price
  const speech = narration(lang, {price, cost, difference, left, category})
  return {left, speech, difference, blocked: difference !== 0 || left < 0}
}

export function balanceOf(entries) {
  return entries.reduce((balance, entry) => {
    if (!Number.isSafeInteger(entry.at) || entry.at < 0 || entry.at > 8640000000000000
      || !['paid', 'skipped', 'declined'].includes(entry.status)) throw new RangeError('Invalid history')
    const result = preview({...entry, balance, lang: 'en'})
    if (entry.status !== 'paid') return balance
    if (result.blocked) throw new RangeError('Invalid payment')
    return balance - entry.cost
  }, wallet)
}
