import assert from 'node:assert/strict'
import {test} from 'node:test'
import {languages} from './language.mjs'
import {coworkTips, toolsCopy} from './tools-copy.mjs'

const labels = [
  'ask', 'scan', 'note', 'record', 'stop', 'question', 'example', 'cheaper', 'spending',
  'mostSpent', 'todayBudget', 'weekTrend', 'skipPurchase', 'shoesBudget', 'dailyPace',
  'currentWeek', 'previousWeek', 'weekChange', 'ifSkip', 'fitsBudget',
  'check', 'review', 'use', 'choose', 'unsure', 'merchant', 'date', 'sample', 'upload',
  'demoOnly', 'imageHint', 'working', 'listening', 'edit', 'unavailable', 'translate',
  'compare', 'recap', 'dub', 'dubHint', 'directReading', 'exportNote', 'copied', 'savedNote', 'explain',
  'cowork', 'coworkResult', 'coworkHint', 'coworkError', 'agree', 'disagree', 'draft', 'call', 'callHint', 'callError',
  'paidTotal', 'overcharges', 'addRequest',
  'enter', 'asked', 'requestedOnly', 'updated', 'onlyNotes', 'minutes',
].sort()

test('tool labels cover every checkout language', () => {
  assert.deepEqual(Object.keys(toolsCopy).sort(), Object.keys(languages).sort())
  for (const [lang, copy] of Object.entries(toolsCopy)) {
    assert.deepEqual(Object.keys(copy).sort(), labels, lang)
    for (const key of labels) {
      assert.equal(typeof copy[key], 'string', lang + '.' + key)
      assert.ok(copy[key].trim(), lang + '.' + key)
    }
    assert.match(copy.ask, /Vaani/u, lang)
    assert.match(copy.exportNote, /Cowork/u, lang)
    assert.match(copy.cowork, /Cowork/u, lang)
    assert.match(copy.coworkResult, /Cowork/u, lang)
    assert.match(copy.coworkHint, /Cowork/u, lang)
    assert.match(copy.coworkHint, /Sarvam/u, lang)
    assert.match(copy.coworkError, /Cowork/u, lang)
    assert.notEqual(copy.coworkError, copy.exportNote, lang)
    assert.match(copy.demoOnly, /Sarvam/u, lang)
    assert.match(copy.dubHint, /Sarvam/u, lang)
    assert.match(copy.callHint, /Sarvam/u, lang)
    assert.deepEqual(copy.example.match(/₹\d+,\d+/g), ['₹3,000', '₹3,300'], lang)
    assert.match(copy.cheaper, /₹2,500/u, lang)
  }
})

test('Cowork has three tips without amounts in every checkout language', () => {
  assert.deepEqual(Object.keys(coworkTips).sort(), Object.keys(languages).sort())
  for (const [lang, tips] of Object.entries(coworkTips)) {
    assert.equal(tips.length, 3, lang)
    assert.equal(new Set(tips).size, 3, lang)
    for (const tip of tips) {
      assert.match(tip, /\p{L}/u, lang)
      assert.doesNotMatch(tip, /[\p{N}\p{Sc}]/u, lang)
    }
  }
})
