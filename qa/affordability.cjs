const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { summaryText } = require('../budget.mjs')

const origin = new URL(process.env.VAANIPAY_URL || 'http://127.0.0.1:4397/').origin

async function check() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.addInitScript(() => localStorage.setItem('vaanipay.weekLimit', '2950'))
    const calls = []
    await page.route('**/*', route => {
      const request = route.request(), url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      if (request.method() === 'GET') return route.continue()
      calls.push(url.pathname)
      if (url.pathname === '/ask') {
        const price = Number(request.postDataJSON().text.match(/\d+/)[0])
        return route.fulfill({json:{
          reading:{intent:'affordability', price, request:null, category:2}, category:2,
        }})
      }
      if (url.pathname === '/voice') {
        const body = Buffer.from('UklGRiYAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQIAAAAAAA==', 'base64')
        return route.fulfill({contentType:'audio/wav', body})
      }
      return route.abort()
    })
    await page.goto(origin)
    await page.click('#tabs [data-page=wallet]')
    for (const [price, expected] of [
      [1000, /Available ₹2,950.*Dining ₹1,000.*Within budget.*After payment ₹1,950/],
      [3000, /Available ₹2,950.*Dining ₹3,000.*Over budget ₹50/],
    ]) {
      await page.click('#ask')
      await page.fill('#prompt', 'Can I afford a ' + price + ' rupee dinner?')
      await page.click('#sendQuestion')
      await page.locator('#explanation').waitFor()
      const text = await page.textContent('#explanation')
      assert.match(text, expected)
      assert.equal(await page.isVisible('#use'), false)
      const voice = page.waitForRequest('**/voice')
      await page.click('#sayAnswer')
      assert.equal(summaryText((await voice).postDataJSON()), text)
      await page.click('#closeAssistant')
    }
    assert.deepEqual(calls, ['/ask', '/voice', '/ask', '/voice'])
    assert.equal(await page.evaluate(() => localStorage.getItem('vaanipay.history')), null)
  } finally {
    await browser.close()
  }
}

check().catch(error => { console.error(error); process.exitCode = 1 })
