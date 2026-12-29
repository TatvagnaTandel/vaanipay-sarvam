import assert from 'node:assert/strict'
import {test} from 'node:test'
import {available, balanceOf, contacts, liteOrder, liteReply, liteSpeech, paymentChecks, paymentReceipt,
  preview, recap, spentThisWeek, summaryText, weekStart} from './budget.mjs'
import {cancelPhrases, confirmPhrases, liteCopy} from './lite-copy.mjs'
import {spokenNames} from './payee-copy.mjs'
import {homeCopy} from './home-copy.mjs'

const purchase = {price:3000, cost:3000, balance:8000, lang:'hi', category:0}
const check = price => preview({...purchase, price, cost:price})

test('voice demo and retry prompts use the current budget and language, without a payment draft', () => {
  for (const [lang, copy] of Object.entries(liteCopy)) {
    const data = {lang, lite:true, balance:8000, weekLimit:600, trackerSpent:100}
    assert.equal(liteSpeech({...data, stage:'overspend'}), copy.overSpeech(500, 1000, 500) + ' ' + copy.rentWarning)
    assert.equal(liteSpeech({...data, stage:'retryConfirm'}), copy.prompt)
    assert.equal(liteSpeech({...data, stage:'retryAmount'}), copy.retryAmount)
    assert.throws(() => liteSpeech({...data, stage:'paid'}))
  }
})

test('only a rent shortfall triggers the localized rent question', () => {
  for (const [lang, {rentWarning}] of Object.entries(liteCopy)) {
    const draft = {...purchase, lang, price:4000, cost:4000}
    for (const price of [4000, 3000]) {
      const result = preview({...draft, price})
      assert.equal(result.confirmation, null)
      assert.equal(result.left, -500)
      assert.equal(result.speech.split(rentWarning).length, 2, lang)
      assert.ok(result.speech.endsWith(rentWarning), lang)
    }
    assert.ok(!preview({...draft, price:250, cost:250}).speech.includes(rentWarning), lang)
    assert.ok(!preview({...draft, price:250, cost:250, weekLimit:200}).speech.includes(rentWarning), lang)
  }
})

test('Hindi readback protects rent down to the last rupee', () => {
  assert.equal(check(3000).left, 500)
  assert.match(check(3000).speech, /3000 रुपये.*500 रुपये बचेंगे/)
  assert.match(check(3499).speech, /एक रुपया बचेगा/)
  assert.equal(check(3500).blocked, false)
  assert.match(check(3500).speech, / 0 रुपये बचेंगे/)
  assert.match(check(3501).speech, /एक रुपया कम पड़ेगा/)
  assert.equal(check(4000).left, -500)
  assert.equal(check(4000).blocked, true)
  assert.match(check(4000).speech, /500 रुपये कम पड़ेंगे/)
})

test('reject invalid amounts, unknown language, bad categories and invalid balances', () => {
  for (const n of [-1, 0, 1.5, '500', NaN, Infinity, 100000, null, true, {}]) {
    assert.throws(() => check(n), RangeError)
    assert.throws(() => preview({...purchase, cost:n}), RangeError)
  }
  for (const bad of [{lang:'constructor'}, {lang:['hi']}, {balance:0}, {balance:8001}, {category:6}, {category:'1'}]) {
    assert.throws(() => preview({...purchase, ...bad}), RangeError)
  }
})

test('an affordable UPI request still has to match the agreed price', () => {
  const mismatch = preview({...purchase, cost:3300})
  assert.equal(mismatch.difference, 300)
  assert.equal(mismatch.left, 200)
  assert.equal(mismatch.blocked, true)
  assert.match(mismatch.speech, /3000.*3300.*रोक/)
  assert.equal(preview({...purchase, cost:2800}).blocked, true)
})

test('only confirmed payments debit the demo wallet and cannot use rent', () => {
  const paid = {...purchase, at:20, status:'paid'}
  const entries = [{...paid, status:'declined', cost:3300}, {...paid, status:'skipped'}, paid]
  assert.equal(balanceOf(entries), 5000)
  assert.equal(balanceOf([...entries, {...paid, cost:500, price:500}]), 4500)
  assert.throws(() => balanceOf([...entries, paid]))
  assert.throws(() => balanceOf([{...paid, cost:3200}]))
  assert.throws(() => balanceOf([{...paid, status:'fake'}]))
})

test('only the intended demo ID can unlock the confirmation', () => {
  const data = {...purchase, lang:'en', payee:0, upi:'riya@demo'}
  assert.match(preview(data).confirmation, /Confirm 3000 rupees to Riya Shah, UPI ID R I Y A at demo\?/)
  assert.equal(preview({...data, upi:'RIYA@demo'}).blocked, false)
  assert.equal(preview({...data, cost:3300}).confirmation, null)
  assert.equal(preview({...data, balance:5000}).confirmation, null)
  assert.equal(preview(purchase).confirmation, null)
  for (const [upi, reason] of [
    ['r1ya@demo','lookalike'], ['riya@other','lookalike'], ['riiya@demo','lookalike'],
    ['riay@demo','lookalike'], ['rya@demo','lookalike'], ['neha@demo','mismatch'], ['papa@demo','mismatch'],
    ['unknown@demo','unknown'], ['rіya@demo','invalid'], ['riya@demo\u200b','invalid'],
    ['riya@demo@demo','invalid'], ['','invalid'],
  ]) {
    const blocked = preview({...data, upi})
    assert.equal(blocked.recipient, reason, upi)
    assert.ok(blocked.blocked)
    assert.match(blocked.speech, /Stop.*Riya Shah.*3000.*blocked/)
    assert.equal(blocked.confirmation, null)
    assert.throws(() => balanceOf([{...data, upi, at:0, status:'paid'}]))
  }
  for (const bad of [{upi:null}, {payee:'0'}, {payee:4}, {upi:'x'.repeat(101)}]) {
    assert.throws(() => preview({...data, ...bad}))
  }
})

test('only recent payments and positive declined differences count in their own totals', () => {
  const now = 9 * 86400000
  const paid = {...purchase, at:now, payee:0, upi:'riya@demo', status:'paid', note:'Market', receiptDate:'2026-12-26'}
  const data = [paid, {...paid, cost:3300, status:'declined'}, {...paid, cost:2700, status:'declined'},
    {...paid, status:'skipped'}, {...paid, price:200, cost:200, at:now - 7 * 86400000}]
  assert.equal(balanceOf(data), 4800)
  assert.deepEqual(recap(data, now), {total:3000, declined:300, categories:[3000,0,0,0,0,0]})
  assert.throws(() => balanceOf([{...paid, receiptDate:'2026-02-30'}]))
  assert.throws(() => balanceOf([{...paid, note:42}]))
})

test('spoken wallet answers use only available funds and known categories', () => {
  const data = {summary:'spent', total:650, category:1, lang:'en'}
  assert.equal(summaryText(data), 'Demo wallet. Groceries. Total spent. ₹650.')
  assert.equal(summaryText({...data, summary:'available', category:null, total:0}), 'Demo wallet. Available. ₹0.')
  const question = {summary:'affordability', total:2950, price:1000, category:2, lang:'en'}
  assert.match(summaryText(question), /Available ₹2,950.*Dining ₹1,000.*Within budget.*After payment ₹1,950/)
  assert.match(summaryText({...question, price:3000, category:null}), /Over budget ₹50/)
  for (const price of [0, 100000, '1000', 1.01, null]) assert.throws(() => summaryText({...question, price}), RangeError)
  const recap = {summary:'hindiRecap', total:550, category:null, lang:'hi'}
  assert.match(summaryText(recap), /सात दिनों.*डेमो.*550 रुपये/)
  assert.throws(() => summaryText({...recap, lang:'en'}), RangeError)
  assert.throws(() => summaryText({...recap, total:-550}), RangeError)
  for (const invalid of [{summary:'available'}, {summary:'pay'}, {category:6}, {total:3501}, {total:-1}, {total:'650'}])
    assert.throws(() => summaryText({...data, ...invalid}), RangeError)
})

const checkout = {...purchase, lang:'en', payee:0, upi:'riya@demo', comparing:false}
const order = {intent:'pay', amount:250, payee:0, category:null}

test('Monday in India resets weekly spending, without topping up the wallet or touching the rolling recap', () => {
  const monday = Date.parse('2026-12-28T00:00:00+05:30')
  const entry = {...purchase, status:'paid', price:100, cost:100, at:monday}
  const history = [{...entry, at:monday - 1}, entry, {...entry, status:'skipped'}, {...entry, status:'declined'},
    {...entry, lite:true, category:null, payee:1, upi:'aman@demo', at:monday + 1}]
  assert.equal(weekStart(monday - 1), monday - 7 * 86400000)
  assert.equal(weekStart(monday), monday)
  assert.equal(spentThisWeek(history, monday), 100)
  assert.equal(spentThisWeek(history, monday + 1), 200)
  assert.equal(recap(history, monday + 1).total, 300)
  const balance = balanceOf(history)
  assert.equal(available({balance, weekLimit:3500, weekSpent:200}), 3200)
  assert.equal(available({balance, weekLimit:300, weekSpent:200}), 100)
  assert.equal(available({balance, weekLimit:150, weekSpent:200}), 0)
})

test('a weekly cap is enforced before both tap and voice confirmations, including exact exhaustion', () => {
  const state = {...checkout, price:250, cost:250, balance:5000, weekSpent:3000, weekLimit:3200}
  const result = preview(state)
  assert.equal(result.before, 200)
  assert.equal(result.left, -50)
  assert.equal(result.confirmation, null)
  assert.match(result.speech, /200 rupees left this week.*250 rupees.*50 rupees over your weekly budget/)
  assert.doesNotMatch(result.speech, /rent/i)
  const lowered = preview({...state, weekLimit:2900})
  assert.equal(lowered.before, 0)
  assert.equal(lowered.left, -350)
  assert.match(lowered.speech, /350 rupees over your weekly budget/)
  const blocked = liteOrder(order, state)
  assert.equal(blocked.stage, 'blocked')
  assert.throws(() => liteSpeech({...blocked, stage:'paid'}))
  assert.throws(() => paymentReceipt(state))
  const exact = {...state, weekLimit:3250}
  assert.equal(preview(exact).left, 0)
  assert.equal(liteOrder(order, exact).stage, 'check')
  assert.match(paymentReceipt(exact), /0 rupees left this week/)
  assert.doesNotMatch(paymentReceipt(exact), /UPI Lite/)
  for (const bad of [{weekSpent:3001},{weekSpent:-1},{weekSpent:'1'},{weekLimit:0},{weekLimit:3501},{weekLimit:5.5},{weekLimit:null}])
    assert.throws(() => preview({...state,...bad}), RangeError)
})

test('each locale keeps a full manual review and a shorter voice check with both weekly amounts', () => {
  for (const [lang, copy] of Object.entries(liteCopy)) {
    for (const [payee, contact] of contacts.entries()) {
      const state = {...checkout, lang, price:250, cost:250, payee, upi:contact.id, balance:5000, weekSpent:3000}
      const data = liteOrder({...order, payee}, state)
      const name = spokenNames[lang]?.[payee] ?? contact.name
      const question = preview(state).confirmation
      assert.ok(question.startsWith(copy.pending + '. ' + copy.weekSpeech(500, 250)), lang)
      assert.ok(question.includes(name) && question.endsWith('?'), lang)
      assert.equal(liteSpeech({...data, stage:'sample'}), question)
      const check = liteSpeech({...data, canRevise:false})
      assert.ok(check.includes(name) && check.endsWith(copy.prompt), lang)
      assert.deepEqual(check.match(/\d+/g), ['250', '500', '250'], lang)
      assert.ok(check.length < question.length + copy.prompt.length, lang)
      const paid = liteSpeech({...data, stage:'paid'})
      assert.ok(paid.includes(name) && paid !== paymentReceipt(state), lang)
      assert.deepEqual(paid.match(/\d+/g), ['250', '250'])
      if (lang === 'gu' && payee === 0) {
        assert.match(question, /^હજુ પેમેન્ટ થયું નથી\. આ અઠવાડિયા માટે 500 રૂપિયા બાકી છે.*રિયા શાહને 250 રૂપિયા મોકલું\?$/u)
        assert.match(paid, /યુ પી આઈ લાઇટ દ્વારા 250 રૂપિયાનું ડેમો પેમેન્ટ થઈ ગયું/u)
      }
    }
  }
})

test('Papa keeps the fourth contact ID and its spoken spelling', () => {
  assert.deepEqual(contacts[3], {name:'Papa', id:'papa@demo'})
  const data = {...checkout, payee:3, upi:'papa@demo'}
  assert.match(preview(data).confirmation, /Papa, UPI ID P A P A at demo/)
  assert.match(preview({...data, lang:'gu'}).confirmation, /પી, એ, પી, એ, ઍટ ડેમો છે\. પાપાને/u)
  assert.equal(preview({...data, upi:'p4pa@demo'}).recipient, 'lookalike')
})

test('editable voice checks teach a smaller amount without changing the pending price', () => {
  for (const [lang, copy] of Object.entries(liteCopy)) {
    const state = {...checkout, lang}
    const data = liteOrder(order, state)
    assert.ok(liteSpeech(data).endsWith(copy.prompt + ' ' + copy.editExample), lang)
    assert.equal(data.cost, 250)
    assert.ok(!liteSpeech({...data, stage:'paid'}).includes(copy.editExample))
    const fixed = liteOrder(order, {...state, comparing:true, price:250, cost:250})
    assert.ok(liteSpeech(fixed).endsWith(copy.prompt))
    for (const amount of [50, 25]) {
      const smaller = liteOrder({...order, amount}, state)
      assert.ok(!liteSpeech(smaller).includes(copy.editExample))
      assert.ok(liteSpeech(smaller).includes(copy.prompt))
    }
  }
})

test('a spoken transfer uses only available funds and records one transfer in the recap', () => {
  const data = liteOrder(order, checkout)
  assert.equal(data.stage, 'check')
  assert.match(liteSpeech(data), /250 rupees to Riya Shah, UPI ID R I Y A at demo.*I confirm this payment/)
  assert.match(liteSpeech({...data, stage:'paid'}), /via UPI Lite.*3250 rupees left this week/)
  const paid = {...data, status:'paid', at:100}
  assert.equal(balanceOf([paid]), 7750)
  assert.deepEqual(recap([paid], 101), {total:250, declined:0, categories:[0,0,0,0,0,0,250]})
  assert.equal(liteOrder({...order, amount:1000}, {...checkout, balance:5500}).stage, 'check')
  for (const blocked of [
    liteOrder({...order, amount:1001}, checkout),
    liteOrder(order, {...checkout, balance:4749}),
  ]) {
    assert.equal(blocked.stage, 'blocked')
    assert.throws(() => liteSpeech({...blocked, stage:'check'}))
    assert.throws(() => liteSpeech({...blocked, stage:'paid'}))
  }
  for (const bad of [{price:1001,cost:1001}, {upi:'r1ya@demo'}, {lite:false}, {payee:undefined}])
    assert.throws(() => balanceOf([{...paid, ...bad}]))
})

test('a voice command cannot override a conflicting recipient or an open request', () => {
  const open = {...checkout, price:250, cost:250, comparing:true}
  assert.equal(liteOrder(order, open).stage, 'check')
  assert.equal(liteOrder(order, open).category, open.category)
  assert.equal(liteOrder(order, {...checkout, upi:'r1ya@demo'}).stage, 'conflict')
  assert.equal(liteOrder({...order, payee:1}, open).stage, 'conflict')
  for (const bad of [{cost:300}, {price:200}, {price:200,cost:200}, {price:0}])
    assert.equal(liteOrder(order, {...open, ...bad}).stage, 'amountConflict')
  for (const bad of [{amount:0}, {amount:1.5}, {payee:4}, {payee:'0'}, {intent:'cancel'}])
    assert.equal(liteOrder({...order, ...bad}, checkout).stage, 'invalid')
})

test('only a separate exact confirmation phrase can approve a voice payment', () => {
  for (const [lang, phrases] of Object.entries(confirmPhrases)) {
    for (const phrase of phrases) {
      assert.equal(liteReply(' ' + phrase + '.', lang), 'confirm')
      assert.equal(liteReply(phrase + '?', lang), 'unclear')
      assert.equal(liteReply(phrase + ' ' + cancelPhrases[lang][0], lang), 'unclear')
    }
    for (const phrase of cancelPhrases[lang]) assert.equal(liteReply(phrase + '।', lang), 'cancelled')
  }
  for (const reply of ['', 'yes', 'no', 'do not confirm payment', 'Pay Riya 250. I confirm this payment.',
    'I do not confirm this payment', 'I confirm this', 'I can firm this payment', 'I confirm this payment, but wait',
    'Make it 300 and confirm payment', 'Pay Riya instead', 'Pay Riya instead and confirm payment'])
    assert.equal(liteReply(reply, 'en'), 'unclear')
  assert.equal(liteReply('Payment confirm.', 'hi'), 'confirm')
  assert.equal(liteReply('Payment confirm.', 'gu'), 'confirm')
})

test('tracker expenses reduce both checkout allowances without debiting the wallet', () => {
  const state = {...checkout, price:250, cost:250, balance:7700, weekSpent:300, trackerSpent:2950}
  assert.equal(available(state), 250)
  assert.equal(preview(state).left, 0)
  assert.match(liteSpeech(liteOrder(order, state)), /250 rupees left this week.*0 after payment/)
  const blocked = {...state, trackerSpent:2951}
  assert.equal(preview(blocked).confirmation, null)
  assert.equal(liteOrder(order, blocked).stage, 'blocked')
  assert.throws(() => paymentReceipt(blocked))
  assert.equal(available({...state, trackerSpent:10000}), 0)
  assert.equal(available({...state, balance:4600}), 100)
  for (const trackerSpent of [-1, 0.1, '300', null, 100000001])
    assert.throws(() => available({...state, trackerSpent}), RangeError)
})

test('blocked voice orders can retry with a new amount, never approve a blocked draft or edit a request', () => {
  for (const [lang, copy] of Object.entries(liteCopy)) {
    const state = {...checkout, lang, weekLimit:500}
    for (const amount of [600, 1200]) {
      const data = liteOrder({...order, amount}, state)
      assert.equal(data.stage, 'blocked')
      assert.ok(liteSpeech(data).endsWith(copy.retryAmount))
      assert.throws(() => liteSpeech({...data, stage:'check'}))
      assert.throws(() => paymentReceipt(data))
      const comparing = liteOrder({...order, amount}, {...state, comparing:true, price:amount, cost:amount})
      assert.doesNotMatch(liteSpeech(comparing), /undefined/)
      assert.ok(!liteSpeech(comparing).includes(copy.retryAmount))
    }
    const updated = liteOrder({...order, amount:300}, state)
    assert.equal(updated.stage, 'check')
    assert.equal(preview(updated).left, 200)
    assert.ok(liteSpeech(updated).includes(copy.prompt))
    const empty = liteOrder(order, {...state, trackerSpent:500})
    assert.equal(empty.stage, 'blocked')
    assert.ok(!liteSpeech(empty).includes(copy.retryAmount))
  }
})

test('wallet voice changes the budget warning without weakening payment or ID checks', () => {
  for (const [lang, copy] of Object.entries(homeCopy)) {
    const state = {...checkout, lang, balance:5000}
    for (const [personality, line] of [['friendly',copy.friendlyAlert],['calm',copy.calmAlert],['sarcastic',liteCopy[lang].rentWarning]]) {
      const blocked = liteOrder({...order, amount:600}, {...state, personality})
      assert.equal(blocked.stage, 'blocked')
      assert.equal(blocked.personality, personality)
      assert.ok(liteSpeech(blocked).includes(line), lang + personality)
      assert.equal(liteSpeech({lang, lite:true, stage:'voiceSample', personality}), line)
      const warning = preview({...blocked, upi:'ria@demo'})
      assert.ok(warning.blocked && !warning.speech.includes(line))
      assert.throws(() => paymentReceipt(blocked))
    }
  }
})

test('payment checks separate excess requests, local warnings and comparable weeks from spending', () => {
  const now = weekStart() + 2000, week = 7 * 86400000
  const entries = [
    {status:'paid', cost:450, at:now - week},
    {status:'paid', cost:400, at:now - week + 1},
    {status:'paid', cost:250, at:now},
    {status:'paid', cost:900, at:now + 1},
    {status:'declined', cost:2500, price:250, at:now, overBudget:true, idWarning:true},
    {status:'skipped', cost:600, price:600, at:now, overBudget:true},
    {status:'declined', cost:100, price:150, at:now},
  ]
  assert.deepEqual(paymentChecks(entries, 1, now), {current:250, previous:450, excess:2250, budgetBlocks:3, idFlags:1})
  assert.deepEqual(paymentChecks([], 0, now), {current:0, previous:0, excess:0, budgetBlocks:0, idFlags:0})
})
