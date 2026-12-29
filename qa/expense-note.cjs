const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const url = process.env.VAANIPAY_URL || 'http://127.0.0.1:4397/'
const text = 'Tea for 120 rupees'
const warningText = /Check the category before continuing\./

async function checkExpenseNote() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 430, height: 932 } })
    page.setDefaultTimeout(5000)
    await page.route('**/ask', async route => {
      assert.deepEqual(route.request().postDataJSON(), { text, compare: false })
      await route.fulfill({
        json: { reading: { intent: 'purchase', price: 120, request: null, category: null }, category: null },
      })
    })

    await page.goto(url)
    await page.getByRole('button', { name: 'Wallet', exact: true }).click()
    await page.getByRole('button', { name: 'Expense note', exact: true }).click()
    const note = page.getByRole('dialog')
    await note.getByLabel('Describe the item and price.').fill(text)
    await note.getByRole('button', { name: 'Check', exact: true }).click()
    await note.getByRole('heading', { name: 'Review purchase' }).waitFor()

    const category = note.getByRole('combobox', { name: 'Choose a category' })
    const use = note.getByRole('button', { name: 'Use at checkout' })
    const warning = note.getByText(warningText)
    assert.equal(await warning.isVisible(), true, 'An unresolved category needs a prompt')
    assert.equal(await use.isDisabled(), true)
    await category.selectOption({ label: 'Dining' })
    assert.equal(await warning.isVisible(), false, 'Selecting Dining should clear the category prompt')
    assert.equal(await use.isEnabled(), true)
    await category.selectOption('')
    assert.equal(await warning.isVisible(), true, 'Clearing the category should restore the prompt')
    assert.equal(await use.isDisabled(), true)
    await category.selectOption({ label: 'Dining' })
    await use.click()
    await note.waitFor({ state: 'hidden' })
    const checkout = page.locator('#checkout')
    await checkout.getByText(text, { exact: true }).waitFor()
    await checkout.getByText(/^Dining\. The price is 120 rupees\./).waitFor()
  } finally {
    await browser.close()
  }
}

checkExpenseNote().catch(error => {
  console.error(error)
  process.exitCode = 1
})
