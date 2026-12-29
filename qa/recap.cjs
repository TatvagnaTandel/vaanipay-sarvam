const assert = require('node:assert/strict')
const {chromium} = require('playwright')

const origin = new URL(process.env.VAANIPAY_URL || 'http://127.0.0.1:4397/').origin

async function check() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    const calls = []
    const entries = [
      {status:'paid', cost:550, price:550, category:2, at:Date.now() - 1000},
      {status:'declined', cost:300, price:250, category:2, at:Date.now() - 500},
    ]
    await page.addInitScript(data => localStorage.setItem('vaanipay.history', JSON.stringify(data)), entries)
    await page.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      if (request.method() === 'GET') return route.continue()
      calls.push([url.pathname, request.postDataJSON()])
      if (url.pathname === '/dub') return route.fulfill({status:422, body:'Rejected caption'})
      // A short PCM clip lets the browser exercise the media element without a provider.
      const body = Buffer.from('UklGRiYAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQIAAAAAAA==','base64')
      return route.fulfill({contentType:'audio/wav', body})
    })
    await page.goto(origin)
    await page.click('#switch')
    assert.equal(await page.textContent('#weekPaid'), '₹550')
    assert.equal(await page.textContent('#declinedExtra'), '₹50')
    await page.click('#dub')
    await page.waitForSelector('#dubAudio:visible')
    assert.match(await page.textContent('#weekStatus'), /original total in Hindi/)
    await page.click('#home')
    await page.click('#switch')
    await page.click('#dub')
    assert.deepEqual(calls, [
      ['/dub', {total:550}],
      ['/voice', {summary:'hindiRecap',total:550,category:null,lang:'hi'}],
    ])
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('vaanipay.history'))), entries)
  } finally {
    await browser.close()
  }
}

check().catch(error => { console.error(error); process.exitCode = 1 })
