const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { readLocalOrder, readCorrection } = require('../spoken-order.mjs')
const { liteSpeech } = require('../budget.mjs')

const origin = new URL(process.env.VAANIPAY_URL || 'http://127.0.0.1:4397/').origin
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname))
const order = 'Pay Aman 250 rupees'
const confirm = 'I confirm this payment'
const unknown = 'Pay Armaan 200 rupees'
const edit = 'Make it 200'
// A null transcript models an empty recognition response (422).
const cases = [
  {name:'negative, question, partial', turns:[order, 'I do not confirm this payment', 'Confirm payment?', 'I confirm this'], end:'unclear'},
  {name:'misheard, qualified, mixed', turns:[order, 'I can firm this payment', 'I confirm this payment, but wait', 'Make it 300 and confirm payment'], end:'unclear'},
  {name:'fresh approval after revision', turns:[order, edit, confirm], checks:[250,200], end:'paid', paid:200},
  {name:'close before revised approval arrives', turns:[order, edit, confirm], checks:[250,200], exit:true},
  {name:'recipient change cannot authorize', turns:[order, 'Pay Riya instead', 'Pay Riya instead and confirm payment', 'Cancel'], end:'cancelled'},
  {name:'third attempt at each step', turns:[null, unknown, order, 'Maybe later', null, confirm], orders:3, end:'paid', paid:250},
  {name:'order exhausted', turns:[unknown, null, 'Pay 250 rupees'], orders:3, checks:[], end:'invalid'},
  {name:'reply exhausted', turns:[order, 'Make it 300 and confirm', null, 'Maybe later'], end:'unclear'},
  {name:'silence at both steps', turns:[order, 'Cancel'], silence:[1,3], end:'cancelled'},
  {name:'cancel during order retry', turns:[unknown, 'Cancel'], orders:2, checks:[], end:'cancelled'},
  {name:'cancel during reply retry', turns:[order, 'Maybe later', 'Cancel'], end:'cancelled'},
  {name:'close before retry approval arrives', turns:[order, 'Maybe later', confirm], exit:true},
]

// Give the real recorder a short signal on each turn. No device microphone is opened.
function virtualMic(silence) {
  const stats = window.micStats = {opens:0, turns:0, overlap:false}
  let stream, input, playing = false
  navigator.mediaDevices.getUserMedia = async () => {
    stats.opens++
    input = new AudioContext()
    stream = input.createMediaStreamDestination()
    return stream.stream
  }
  const record = MediaRecorder.prototype.start
  MediaRecorder.prototype.start = function (...args) {
    if (playing) stats.overlap = true
    if (!silence.includes(++stats.turns)) {
      const tone = input.createOscillator()
      tone.connect(stream)
      tone.start(input.currentTime + 0.3)
      tone.stop(input.currentTime + 0.8)
    }
    return record.apply(this, args)
  }
  const play = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (stream.stream.getAudioTracks().some(t => t.enabled && t.readyState === 'live')) stats.overlap = true
    playing = true
    this.addEventListener('ended', () => { playing = false }, {once:true})
    return play.apply(this, args)
  }
}

async function check(browser, {name, turns, checks = [250], end, paid, exit, silence = [], orders = 1}) {
  const page = await browser.newPage({serviceWorkers:'block'})
  const modes = [], voices = [], errors = []
  const ledger = () => page.evaluate(() => JSON.parse(localStorage.getItem('vaanipay.history') || '[]'))
  const approval = Promise.withResolvers()
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(virtualMic, silence)
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    if (req.method() === 'GET') return route.continue()
    if (url.pathname === '/hear') {
      const text = turns[modes.length]
      modes.push(req.headers()['x-mode'])
      if (text === confirm) await approval.promise
      if (!text) return route.fulfill({status:422, body:'No speech'})
      return route.fulfill({json:{text, correction:readCorrection(text)}})
    }
    if (url.pathname === '/order') return route.fulfill({json:readLocalOrder(req.postDataJSON().text)})
    if (url.pathname === '/voice') {
      const data = req.postDataJSON()
      assert.ok(liteSpeech(data))
      voices.push(data)
      const wav = Buffer.from('UklGRiYAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQIAAAAAAA==', 'base64')
      return route.fulfill({body:wav, contentType:'audio/wav'})
    }
    errors.push(url.pathname)
    return route.abort()
  })
  try {
    await page.goto(origin)
    const lastTurn = page.waitForRequest(r => r.url() === origin + '/hear' && modes.length === turns.length - 1, {timeout:45000})
    await page.getByRole('button', {name:'Tap to speak', exact:true}).click()
    await lastTurn
    assert.deepEqual(await ledger(), [])
    assert.deepEqual(voices.filter(v => v.stage === 'check').map(v => [v.payee,v.cost]), checks.map(n => [1,n]))
    if (exit) await page.keyboard.press('Escape')
    approval.resolve()
    await page.locator('dialog[open]').first().waitFor({state:'hidden', timeout:10000})
    await page.locator('#front').waitFor()
    assert.deepEqual(modes, turns.map((_,i) => i < orders ? 'order' : 'reply'))
    assert.deepEqual(await page.evaluate(() => window.micStats), {opens:1, turns:turns.length + silence.length, overlap:false})
    if (end) assert.equal(voices.at(-1).stage, end)
    assert.equal(voices.filter(v => v.stage === 'paid').length, Number(Boolean(paid)))
    const saved = (await ledger()).map(v => [v.status,v.cost,v.price,v.upi])
    assert.deepEqual(saved, paid ? [['paid', paid, paid, 'aman@demo']] : [])
    assert.deepEqual(errors, [])
    console.log('PASS', name)
  } finally {
    approval.resolve()
    await page.close()
  }
}

async function main() {
  const browser = await chromium.launch()
  try {
    for (let i = 0; i < cases.length; i += 3)
      await Promise.all(cases.slice(i, i + 3).map(scenario => check(browser, scenario)))
  } finally {
    await browser.close()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
