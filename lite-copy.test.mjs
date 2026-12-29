import assert from 'node:assert/strict'
import {test} from 'node:test'
import {languages} from './language.mjs'
import {cancelPhrases, confirmPhrases, liteCopy, shortCheck} from './lite-copy.mjs'

const labels = [
  'start', 'title', 'listening', 'working', 'speaking', 'stop', 'again', 'cancelled',
  'unclear', 'limit', 'invalid', 'failed', 'example', 'ready', 'transfer', 'prompt', 'handsFree', 'received',
  'pending', 'paidTitle', 'unpaid', 'headline', 'tryVoice', 'typePay', 'askBudget',
  'tryOver', 'overQuestion', 'changeAmount', 'retryAmount', 'editHint', 'editExample', 'keep', 'home',
  'weekLimit', 'weekLeft', 'weekSpent', 'after', 'weekHint', 'rentWarning',
]

test('voice payment labels cover every checkout language', () => {
  assert.deepEqual(Object.keys(liteCopy).sort(), Object.keys(languages).sort())
  for (const [lang, copy] of Object.entries(liteCopy)) {
    assert.deepEqual(Object.keys(copy).sort(), [...labels, 'weekSpeech', 'overSpeech', 'checkSpeech'].sort(), lang)
    for (const key of labels) {
      assert.equal(typeof copy[key], 'string', lang + '.' + key)
      assert.ok(copy[key].trim(), lang + '.' + key)
    }
  }
})

test('the voice demo asks a question and leaves the Wallet shortcut separate', () => {
  assert.equal(liteCopy.en.overQuestion, 'Want to check what happens when you’re about to go over budget?')
  assert.equal(liteCopy.en.tryOver, 'Try going over budget')
  for (const [lang, copy] of Object.entries(liteCopy)) {
    assert.match(copy.overQuestion, /\?$/u, lang)
    assert.notEqual(copy.overQuestion, copy.tryOver, lang)
  }
})

test('weekly budget speech includes the amounts for each checkout language', () => {
  for (const [lang, copy] of Object.entries(liteCopy)) {
    assert.deepEqual(copy.weekSpeech(501, 250).match(/\d+/gu), ['501', '250'], lang)
    assert.deepEqual(copy.weekSpeech(1, 0).match(/\d+/gu), ['1', '0'], lang)
    assert.deepEqual(copy.overSpeech(200, 251, 51).match(/\d+/gu), ['200', '251', '51'], lang)
  }
})

test('each rent warning ends with a localized “huh?” and omits amounts', () => {
  const ending = {
    en:'huh', hi:'हाँ', gu:'હેં', mr:'हं', bn:'হুঁ', ta:'ஹா',
    te:'హా', kn:'ಹಾಂ', ml:'ഹാ', pa:'ਹਾਂ', od:'ହଁ',
  }
  assert.equal(liteCopy.en.rentWarning, "Who's paying the rent, huh?")
  assert.equal(liteCopy.hi.rentWarning, 'किराया कौन देगा, हाँ?')
  assert.equal(liteCopy.gu.rentWarning, 'તો ભાડું કોણ ભરશે, હેં?')
  for (const [lang, copy] of Object.entries(liteCopy)) {
    assert.ok(copy.rentWarning.endsWith(', ' + ending[lang] + '?'), lang)
    assert.doesNotMatch(copy.rentWarning, /\p{Decimal_Number}/u, lang)
  }
})

test('weekly budget speech matches the demo wording and handles a single rupee', () => {
  assert.match(liteCopy.gu.weekSpeech(500, 250), /^આ અઠવાડિયા માટે 500 રૂપિયા બાકી છે\. /u)
  assert.match(liteCopy.gu.weekSpeech(2, 1), /પેમેન્ટ પછી 1 રૂપિયો બાકી રહેશે\./u)
  assert.equal(liteCopy.en.weekSpeech(1, 0), '1 rupee left this week. 0 rupees after payment.')
  assert.equal(liteCopy.en.overSpeech(200, 250, 50), 'You have 200 rupees left this week. 250 rupees would put you 50 rupees over your weekly budget. Payment blocked.')
})

test('each prompt quotes the recognized confirmation and cancellation commands', () => {
  assert.equal(liteCopy.en.prompt, 'After the tone, say “I confirm this payment” or “Cancel”.')
  assert.equal(liteCopy.en.handsFree, 'Listen to the details, then confirm or cancel by voice. No real money moves.')
  const codes = Object.keys(languages).sort()
  assert.deepEqual(Object.keys(confirmPhrases).sort(), codes)
  assert.deepEqual(Object.keys(cancelPhrases).sort(), codes)
  for (const lang of codes) {
    const [confirm, cancel] = [...liteCopy[lang].prompt.toLowerCase().matchAll(/“([^”]+)”/gu)]
      .map(match => match[1])
    assert.equal(confirmPhrases[lang][0], confirm, lang)
    for (const phrase of confirmPhrases[lang]) {
      assert.ok(phrase.split(/\s+/u).length >= 2, lang)
      assert.ok(!cancelPhrases[lang].includes(phrase), lang)
    }
    assert.equal(cancelPhrases[lang][0], cancel, lang)
  }
})

test('short payment checks include the amount, recipient, spelled ID, both balances, and tone cue', () => {
  const name = 'Riya Shah', address = 'R I Y A at demo'
  for (const lang of Object.keys(languages)) {
    const check = shortCheck(lang, 251, 250, name, address, 1)
    assert.deepEqual(check.match(/\d+/gu), ['1', '251', '250'], lang)
    assert.ok(check.includes(name), lang)
    assert.ok(check.includes(address), lang)
    assert.ok(check.endsWith(liteCopy[lang].prompt), lang)
    const retry = liteCopy[lang].retryAmount.toLowerCase()
    assert.equal(retry.match(/“([^”]+)”/u)?.[1], cancelPhrases[lang][0], lang)
  }
  assert.equal(shortCheck('en', 2, 1, name, address, 1),
    '1 rupee to Riya Shah, UPI ID R I Y A at demo. 2 rupees left this week, 1 after payment. After the tone, say “I confirm this payment” or “Cancel”.')
})
