import assert from 'node:assert/strict'
import {test} from 'node:test'
import {contacts} from './budget.mjs'
import {parseQr} from './qr.mjs'

test('QR selects an exact demo contact and an optional whole-rupee amount', () => {
  assert.deepEqual(parseQr('upi://pay?pa=riya%40demo&am=250&cu=INR'), {payee:0, amount:250})
  for (const [payee, {id}] of contacts.entries()) {
    assert.deepEqual(parseQr('upi://pay?pa=' + id), {payee})
  }
  assert.deepEqual(parseQr('upi://pay?pa=aman@demo&am=250.00&pn=Other'), {payee:1, amount:250})
})

test('QR rejects unsupported destinations, repeated fields, currencies, and amounts', () => {
  for (const value of [
    'https://example.com/?pa=riya@demo', 'upi://mandate?pa=riya@demo',
    'upi://pay?pa=riya@bank', 'upi://pay?pa=r1ya@demo', 'upi://pay?pa=riya@demo&pa=neha@demo',
    'upi://pay?pa=riya@demo&cu=USD', 'upi://pay?pa=riya@demo&mode=recurring',
    'upi://pay?pa=riya@demo&am=250&am=500', 'upi://pay?pa=riya@demo&am=250#note',
    ...['', '0', '-1', '0.05', '250.12', '250%0a', '1e3', '100000'].map(amount => (
      'upi://pay?pa=riya@demo&am=' + amount
    ))
  ]) assert.equal(parseQr(value), null, value)
})
