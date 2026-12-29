const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const origin = new URL(process.env.VAANIPAY_URL || 'http://127.0.0.1:4397/').origin

function testClip() {
  const dataSize = 320000
  const wav = Buffer.alloc(44 + dataSize)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(16000, 24)
  wav.writeUInt32LE(32000, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(dataSize, 40)
  for (let at = 44; at < wav.length; at += 2) wav.writeInt16LE(1000 * Math.sin(at * 0.05), at)
  return wav
}

async function check(browser, pending, dismiss) {
  const context = await browser.newContext()
  const page = await context.newPage()
  const heldResponse = Promise.withResolvers()
  const checkout = dismiss === 'Checkout Home'
  const storage = dismiss === 'Storage'
  try {
    await page.addInitScript(() => {
      const events = window.noteAudioEvents = []
      let media, signal
      function record(name) {
        events.push({
          name, at:performance.now(), open:document.getElementById('assistant')?.open,
          aborted:signal?.aborted, playing:media && !media.paused && !media.ended,
          currentTime:media?.currentTime, screen:document.body?.dataset.screen,
        })
      }
      const originalFetch = window.fetch
      window.fetch = function (input, options) {
        if (input === '/voice') {
          signal = options.signal
          signal.addEventListener('abort', () => record('abort'), {once:true})
          record('request')
        }
        return originalFetch.call(this, input, options)
      }
      const originalPlay = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        media = this
        media.addEventListener('playing', () => record('playing'), {once:true})
        return originalPlay.call(this)
      }
      const originalPause = HTMLMediaElement.prototype.pause
      HTMLMediaElement.prototype.pause = function () {
        const result = originalPause.call(this)
        if (this === media) record('pause-call')
        return result
      }
      const originalClose = HTMLDialogElement.prototype.close
      HTMLDialogElement.prototype.close = function (...args) {
        const result = originalClose.apply(this, args)
        if (this.id === 'assistant') record('after-close')
        return result
      }
      document.addEventListener('close', e => {
        if (e.target.id === 'assistant') record('close-event')
      }, true)
      window.noteAudioSnapshot = record
    })
    await page.route('**/*', async route => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.origin !== origin) return route.abort()
      if (req.method() !== 'POST') return route.continue()
      if (url.pathname === '/ask') return route.fulfill({json:{
        reading:{intent:'purchase', price:120, request:null, category:1}, category:1,
      }})
      assert.equal(url.pathname, '/voice')
      if (pending) await heldResponse.promise
      await route.fulfill({contentType:'audio/wav', body:testClip()}).catch(error => {
        if (!pending) throw error
      })
    })
    const otherTab = storage ? await context.newPage() : null
    if (otherTab) {
      await otherTab.route('**/qa-storage-source', route => route.fulfill({
        contentType:'text/html', body:'<title>QA storage source</title>',
      }))
      await otherTab.goto(origin + '/qa-storage-source')
      await page.bringToFront()
    }
    page.setDefaultTimeout(8000)
    await page.goto(origin)
    await page.getByRole('button', {name:'Wallet', exact:true}).click()
    const note = page.getByRole('dialog')
    if (checkout) {
      await page.locator('#tryOver').click()
      await page.locator('#intervention').waitFor()
    } else {
      await page.getByRole('button', {name:'Expense note', exact:true}).click()
      await note.getByLabel('Describe the item and price.').fill('Tea for 120 rupees')
      await note.getByRole('button', {name:'Check', exact:true}).click()
      await note.getByRole('heading', {name:'Review purchase'}).waitFor()
      await note.locator('#sayAnswer').click()
    }
    await page.waitForFunction(event => window.noteAudioEvents.some(e => e.name === event),
      pending ? 'request' : 'playing')
    let completion = 'after-close'
    if (checkout) {
      completion = 'after-home'
      await page.locator('#home').evaluate(button => {
        button.addEventListener('click', () => window.noteAudioSnapshot('after-home'), {once:true})
      })
      await page.locator('#home').click()
    } else if (otherTab) {
      completion = 'after-storage'
      await page.evaluate(() => window.addEventListener('storage', event => {
        if (event.key === 'vaanipay.weekLimit') window.noteAudioSnapshot('after-storage')
      }))
      await otherTab.evaluate(() => localStorage.setItem('vaanipay.weekLimit', '1000'))
    } else if (dismiss === 'Escape') {
      completion = 'after-cancel'
      await note.evaluate(dialog => {
        dialog.addEventListener('cancel', () => window.noteAudioSnapshot('after-cancel'), {once:true})
      })
      await page.keyboard.press('Escape')
    } else {
      await note.locator('#closeAssistant').click()
    }
    if (!checkout) await note.waitFor({state:'hidden'})
    heldResponse.resolve()
    if (!checkout) await page.waitForFunction(() => window.noteAudioEvents.some(e => e.name === 'close-event'))
    if (!checkout) await page.locator('#tabs [data-page=home]').click()
    const events = await page.evaluate(() => window.noteAudioEvents)
    console.log(JSON.stringify({pending, dismiss, events}))
    const immediate = events.find(e => e.name === completion)
    if (checkout) assert.equal(immediate?.screen, 'home')
    return pending ? immediate?.aborted && !events.some(e => e.name === 'playing') : immediate?.playing === false
  } finally {
    heldResponse.resolve()
    await context.close()
  }
}

async function main() {
  const browser = await chromium.launch()
  try {
    const results = []
    for (const pending of [true, false]) {
      for (const dismiss of ['Close', 'Escape', 'Storage', 'Checkout Home'])
        results.push(await check(browser, pending, dismiss))
    }
    assert.ok(results.every(Boolean), 'Leaving the expense note or checkout must immediately stop its audio.')
  } finally {
    await browser.close()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
