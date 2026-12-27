import assert from 'node:assert/strict'
import {test} from 'node:test'
import {languages} from './language.mjs'
import {payeeCopy} from './payee-copy.mjs'

const labels = [
  'recipient', 'check', 'intended', 'address', 'matched', 'unknown', 'invalid', 'lookalike',
  'mismatch', 'stop', 'use', 'try', 'correct', 'demo', 'search', 'review', 'pay', 'to', 'expected',
]
const week = {
  en: 'this week', hi: 'इस हफ़्ते', gu: 'આ અઠવાડિયે', mr: 'या आठवड्यासाठी', bn: 'এই সপ্তাহে',
  ta: 'இந்த வாரத்துக்கு', te: 'ఈ వారానికి', kn: 'ಈ ವಾರಕ್ಕೆ', ml: 'ഈ ആഴ്ച', pa: 'ਇਸ ਹਫ਼ਤੇ', od: 'ଏହି ସପ୍ତାହ ପାଇଁ',
}

test('recipient labels and spoken prompts cover every checkout language', () => {
  assert.deepEqual(Object.keys(payeeCopy).sort(), Object.keys(languages).sort())
  for (const [lang, copy] of Object.entries(payeeCopy)) {
    assert.deepEqual(Object.keys(copy).sort(), [...labels, 'confirmSpeech', 'paidSpeech', 'blockedSpeech'].sort(), lang)
    for (const key of labels) {
      assert.equal(typeof copy[key], 'string', lang + '.' + key)
      assert.ok(copy[key].trim(), lang + '.' + key)
      assert.doesNotMatch(copy[key], /\p{Cc}/u, lang + '.' + key)
    }
    assert.match(copy.search, /I4C/u, lang)
    const amount = 1754
    const name = 'Cedar Lane'
    const address = 'C E D A R at demo'
    const left = 846
    const confirmation = copy.confirmSpeech(amount, name, address)
    const blocked = copy.blockedSpeech(amount, name)
    const paid = copy.paidSpeech(amount, name, left)
    for (const speech of [confirmation, blocked, paid]) {
      assert.ok(speech.includes(String(amount)), lang)
      assert.ok(speech.includes(name), lang)
      assert.doesNotMatch(speech, /\p{Cc}/u, lang)
    }
    assert.ok(confirmation.includes(address), lang)
    assert.ok(confirmation.endsWith('?'), lang)
    if (lang !== 'en') assert.ok(confirmation.indexOf(name) > confirmation.indexOf(address), lang)
    assert.ok(paid.includes(String(left)), lang)
    assert.ok(paid.includes(week[lang]), lang)
  }
})

test('spoken demo payment matches the Gujarati reel and the existing English question', () => {
  const address = 'R I Y A at demo'
  assert.equal(payeeCopy.gu.confirmSpeech(250, 'રિયા શાહ', address),
    'આ ડેમો પેમેન્ટ છે. યુ પી આઈ આઈડી R I Y A at demo છે. રિયા શાહને 250 રૂપિયા મોકલું?')
  assert.equal(payeeCopy.gu.paidSpeech(250, 'રિયા શાહ', 250),
    'રિયા શાહને યુ પી આઈ લાઇટ દ્વારા 250 રૂપિયાનું ડેમો પેમેન્ટ થઈ ગયું. આ અઠવાડિયે 250 રૂપિયા બાકી છે.')
  assert.equal(payeeCopy.en.confirmSpeech(250, 'Riya Shah', address),
    "You're about to pay 250 rupees to Riya Shah, UPI ID R I Y A at demo. Confirm this demo payment?")
  assert.equal(payeeCopy.en.paidSpeech(1, 'Riya Shah', 1),
    'Demo payment of 1 rupee to Riya Shah via UPI Lite complete. 1 rupee left this week.')
})
