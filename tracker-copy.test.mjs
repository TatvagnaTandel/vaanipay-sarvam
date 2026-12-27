import assert from 'node:assert/strict'
import {test} from 'node:test'
import {languages} from './language.mjs'
import {trackerCopy} from './tracker-copy.mjs'

const labels = [
  'title', 'open', 'intro', 'choose', 'sample', 'date', 'amount', 'type',
  'mode', 'positive', 'negative', 'byType', 'dates', 'spent', 'included', 'ignored',
  'excluded', 'replace', 'apply', 'remove', 'export', 'exportHint', 'formatError',
  'sizeError', 'dateError', 'amountError', 'typeError', 'currencyError', 'row', 'stale', 'local',
].sort()

test('tracker labels cover every checkout language', () => {
  assert.deepEqual(Object.keys(trackerCopy).sort(), Object.keys(languages).sort())
  for (const [lang, copy] of Object.entries(trackerCopy)) {
    assert.deepEqual(Object.keys(copy).sort(), labels, lang)
    for (const label of labels) {
      assert.equal(typeof copy[label], 'string', `${lang}.${label}`)
      assert.ok(copy[label].trim(), `${lang}.${label}`)
    }
    assert.match(copy.intro, /INR/u, lang)
    assert.match(copy.sizeError, /2 MB.*20,000/u, lang)
    assert.match(copy.replace, /VaaniPay/u, lang)
  }
})
