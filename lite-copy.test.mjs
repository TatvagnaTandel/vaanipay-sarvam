import assert from 'node:assert/strict'
import {test} from 'node:test'
import {languages} from './language.mjs'
import {cancelPhrases, confirmPhrases, liteCopy} from './lite-copy.mjs'

const labels = [
  'start', 'title', 'listening', 'working', 'speaking', 'stop', 'again', 'cancelled',
  'unclear', 'limit', 'invalid', 'failed', 'example', 'ready', 'transfer', 'prompt', 'received',
  'weekLimit', 'weekLeft', 'weekSpent', 'after', 'weekHint',
]

test('voice payment labels cover every checkout language', () => {
  assert.deepEqual(Object.keys(liteCopy).sort(), Object.keys(languages).sort())
  for (const [lang, copy] of Object.entries(liteCopy)) {
    assert.deepEqual(Object.keys(copy).sort(), [...labels, 'weekSpeech', 'overSpeech'].sort(), lang)
    for (const key of labels) {
      assert.equal(typeof copy[key], 'string', lang + '.' + key)
      assert.ok(copy[key].trim(), lang + '.' + key)
    }
  }
})

test('weekly budget speech includes the amounts for each checkout language', () => {
  for (const [lang, copy] of Object.entries(liteCopy)) {
    assert.deepEqual(copy.weekSpeech(501, 250).match(/\d+/gu), ['501', '250'], lang)
    assert.deepEqual(copy.weekSpeech(1, 0).match(/\d+/gu), ['1', '0'], lang)
    assert.deepEqual(copy.overSpeech(200, 251, 51).match(/\d+/gu), ['200', '251', '51'], lang)
  }
})

test('weekly budget speech matches the demo wording and handles a single rupee', () => {
  assert.match(liteCopy.gu.weekSpeech(500, 250), /^આ અઠવાડિયા માટે 500 રૂપિયા બાકી છે\. /u)
  assert.match(liteCopy.gu.weekSpeech(2, 1), /પેમેન્ટ પછી 1 રૂપિયો બાકી રહેશે\./u)
  assert.equal(liteCopy.en.weekSpeech(1, 0), 'You have 1 rupee left this week. After payment, 0 rupees will remain.')
  assert.equal(liteCopy.en.overSpeech(200, 250, 50), 'You have 200 rupees left this week. 250 rupees would put you 50 rupees over your weekly budget. Payment blocked.')
})

test('each prompt quotes the recognized confirmation and cancellation commands', () => {
  const codes = Object.keys(languages).sort()
  assert.deepEqual(Object.keys(confirmPhrases).sort(), codes)
  assert.deepEqual(Object.keys(cancelPhrases).sort(), codes)
  for (const lang of codes) {
    const [confirm, cancel] = [...liteCopy[lang].prompt.toLowerCase().matchAll(/“([^”]+)”/gu)]
      .map(match => match[1])
    assert.equal(confirmPhrases[lang][0], confirm, lang)
    assert.ok(confirm.split(/\s+/u).length >= 2, lang)
    assert.equal(cancelPhrases[lang][0], cancel, lang)
    assert.ok(!cancelPhrases[lang].includes(confirm), lang)
  }
})
