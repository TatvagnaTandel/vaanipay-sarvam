import assert from 'node:assert/strict'
import {test} from 'node:test'
import {languages} from './language.mjs'
import {toolsCopy} from './tools-copy.mjs'

const labels = [
  'ask', 'scan', 'note', 'record', 'stop', 'question', 'example', 'cheaper', 'spending',
  'check', 'review', 'use', 'choose', 'unsure', 'merchant', 'date', 'sample', 'upload',
  'demoOnly', 'imageHint', 'working', 'listening', 'edit', 'unavailable', 'translate',
  'compare', 'recap', 'dub', 'dubHint', 'exportNote', 'copied', 'savedNote', 'explain',
  'agree', 'disagree', 'draft', 'call', 'paidTotal', 'overcharges', 'addRequest',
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
    assert.match(copy.demoOnly, /Sarvam/u, lang)
    assert.match(copy.dubHint, /Sarvam/u, lang)
    assert.deepEqual(copy.example.match(/₹\d+,\d+/g), ['₹3,000', '₹3,300'], lang)
    assert.match(copy.cheaper, /₹2,500/u, lang)
  }
})
