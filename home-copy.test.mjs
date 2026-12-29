import assert from 'node:assert/strict'
import {test} from 'node:test'
import {homeCopy} from './home-copy.mjs'
import {languages} from './language.mjs'

test('home copy covers every language and preserves placeholders and numerals', () => {
  assert.deepEqual(Object.keys(homeCopy).sort(), Object.keys(languages).sort())
  const keys = [
    'search', 'speak', 'example', 'qr', 'contacts', 'upi', 'bill', 'saved', 'all', 'weekly',
    'left', 'wallet', 'profile', 'demo', 'review', 'available', 'after', 'read', 'byVoice',
    'confirm', 'from', 'account', 'receipt', 'view', 'edit', 'amount', 'empty', 'practice', 'profileSettings',
    'bigger', 'file', 'camera', 'qrError', 'qrHint', 'tryQr', 'trySample', 'whole',
    'voiceHint', 'local', 'payVoice', 'chooseLanguage',
    'walletVoice', 'friendly', 'sarcastic', 'calm', 'impact', 'excess', 'budgetBlocks',
    'idFlags', 'impactHint', 'friendlyAlert', 'calmAlert',
  ].sort()
  for (const [lang, copy] of Object.entries(homeCopy)) {
    assert.deepEqual(Object.keys(copy).sort(), keys, lang)
    for (const [key, label] of Object.entries(copy)) {
      const field = lang + '.' + key
      assert.equal(typeof label, 'string', field)
      assert.ok(label.trim(), field)
      assert.doesNotMatch(label, /\p{Cc}/u, field)
      const placeholders = key === 'left' || key === 'confirm' ? ['{amount}'] : []
      assert.deepEqual(label.match(/\{[^{}]*\}/g) ?? [], placeholders, field)
      assert.deepEqual(label.match(/\p{Nd}/gu) ?? [], label.match(/[0-9]/g) ?? [], field)
    }
    assert.match(copy.example, /₹250/u, lang)
    assert.match(copy.whole, /₹1\b.*₹1,000\b/u, lang)
  }
})
