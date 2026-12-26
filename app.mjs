import {balanceOf, items, prices, preview, rent, wallet} from './budget.mjs'
import {languages} from './language.mjs'

const $ = id => document.getElementById(id)
const money = n => '₹' + n.toLocaleString('en-IN')
const image = i => '/categories/' + items[i] + '.png'
const historyKey = 'vaanipay.history'
const android = location.hostname === 'appassets.androidplatform.net'
const compare = $('compare')
const listen = $('listen')
const audio = new Audio()
let lang = 'en', category = 0, entries = [], balance = wallet
let stored, corrupt, showingHistory = false, pending, clip, speaking = false
try {
  const saved = localStorage.getItem('vaanipay.lang')
  if (Object.hasOwn(languages, saved)) lang = saved
} catch {}
let t = languages[lang]
const tag = () => (lang === 'od' ? 'or' : lang) + '-IN'

function readHistory() {
  try {
    stored = localStorage.getItem(historyKey)
    const data = stored === null ? [] : JSON.parse(stored)
    balance = balanceOf(data)
    entries = data
    corrupt = false
  } catch {
    corrupt = true
  }
}
function save(data) {
  try {
    const next = JSON.stringify(data)
    const nextBalance = balanceOf(data)
    if (localStorage.getItem(historyKey) !== stored) {
      readHistory()
      render()
      throw new Error('Changed in another tab')
    }
    localStorage.setItem(historyKey, next)
    stored = next
    entries = data
    balance = nextBalance
    corrupt = false
    return true
  } catch {
    $('storage').textContent = t.storageError
    return false
  }
}
window.addEventListener('storage', e => {
  if (e.key === historyKey || e.key === null) {
    readHistory()
    render()
  }
})

for (const [code, labels] of Object.entries(languages)) {
  $('language').add(new Option(labels.name, code))
}
$('language').value = lang
$('language').onchange = e => {
  lang = e.target.value
  t = languages[lang]
  try { localStorage.setItem('vaanipay.lang', lang) } catch {}
  render()
}
function fillPreset(i) {
  category = i
  $('price').value = prices[i].toLocaleString('en-IN')
  $('cost').value = (prices[i] + 300).toLocaleString('en-IN')
  render()
}
items.forEach((item, i) => {
  const button = document.createElement('button')
  const img = new Image()
  img.src = image(i)
  img.alt = ''
  button.append(img, document.createElement('span'))
  button.onclick = () => { if (category !== i) fillPreset(i) }
  $('choices').append(button)
})

function amount(input) {
  const raw = input.value.trim().replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/g,
    digit => String((digit.charCodeAt(0) - 0x966) % 128))
  return /^(?:[1-9]\d{0,4}|[1-9]\d?,\d{3})$/.test(raw) ? Number(raw.replace(',', '')) : 0
}
function purchase() {
  const price = amount($('price'))
  const cost = compare.checked ? amount($('cost')) : price
  return {price, cost, category, lang, balance}
}
for (const input of [$('price'), $('cost')]) {
  input.onfocus = () => {
    if (amount(input)) input.value = String(amount(input))
    input.select()
  }
  input.oninput = update
  input.onblur = () => {
    if (amount(input)) input.value = amount(input).toLocaleString('en-IN')
  }
  input.onkeydown = event => { if (event.key === 'Enter') input.blur() }
}
compare.onchange = update

function update() {
  stopVoice()
  const data = purchase()
  const valid = data.price && data.cost
  const result = valid ? preview(data) : {}
  const {left, difference} = result
  $('requestField').hidden = !compare.checked
  $('price').setAttribute('aria-invalid', String(!data.price))
  $('cost').setAttribute('aria-invalid', String(!amount($('cost'))))
  $('invalid').textContent = valid ? '' : t.invalid
  $('outcome').textContent = left < 0 ? t.over : t.left
  $('left').textContent = valid ? money(Math.abs(left)) : '…'
  $('left').classList.toggle('over', left < 0)
  $('warning').textContent = difference
    ? t.blocked + ' · ' + money(Math.abs(difference)) + ' ' + (difference > 0 ? t.more : t.less)
    : ''
  $('skip').textContent = compare.checked ? t.decline : t.skip
  $('transcript').textContent = result.speech || ''
  listen.disabled = !valid
  $('skip').disabled = !valid || corrupt
  $('pay').disabled = !valid || result.blocked || corrupt
}

function render() {
  document.documentElement.lang = tag()
  document.querySelectorAll('[data-text]').forEach(el => { el.textContent = t[el.dataset.text] })
  $('storage').textContent = corrupt ? t.storageError : ''
  $('title').textContent = showingHistory ? t.history : t.title
  $('switch').querySelector('span').textContent = showingHistory ? t.newPayment : t.history
  $('switch').querySelector('path').setAttribute('d', showingHistory
    ? 'M12 4v16M4 12h16' : 'M3 5v5h5M3.5 10a9 9 0 1 1 2 8M12 7v5l3 2')
  $('balance').textContent = money(balance)
  $('rent').textContent = money(rent)
  $('metric').textContent = showingHistory ? t.spent : t.available
  $('available').textContent = money(showingHistory ? wallet - balance : balance - rent)
  $('history').hidden = !showingHistory
  $('picker').hidden = $('checkout').hidden = showingHistory
  $('provider').hidden = showingHistory
  Array.from($('choices').children).forEach((button, i) => {
    button.lastChild.textContent = t.categories[i]
    button.setAttribute('aria-pressed', String(category === i))
  })
  update()
  if (showingHistory) renderHistory()
}
function renderHistory() {
  $('empty').hidden = entries.length > 0 || corrupt
  $('clear').hidden = !entries.length && !corrupt
  const fmt = new Intl.DateTimeFormat(tag(), {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
  $('list').replaceChildren()
  for (const entry of entries.slice().reverse()) {
    const row = document.createElement('li')
    const img = new Image()
    img.src = image(entry.category)
    img.alt = ''
    const info = document.createElement('div')
    const when = document.createElement('small')
    when.textContent = fmt.format(entry.at)
    info.append(t.categories[entry.category], when)
    const price = document.createElement('div')
    const status = document.createElement('small')
    status.className = entry.status
    status.textContent = t[entry.status]
    price.append((entry.status === 'paid' ? '−' : '') + money(entry.cost), status)
    row.append(img, info, price)
    $('list').append(row)
  }
}
function toggleHistory() {
  showingHistory = !showingHistory
  render()
  window.scrollTo(0, 0)
}
$('switch').onclick = toggleHistory
$('view').onclick = () => { $('receipt').close(); toggleHistory() }
$('done').onclick = () => $('receipt').close()
$('clear').onclick = () => $('confirm').showModal()
$('cancel').onclick = () => $('confirm').close()
$('reset').onclick = () => {
  $('confirm').close()
  if (!save([])) return
  compare.checked = false
  showingHistory = false
  fillPreset(0)
}
function finish(paid) {
  const data = purchase()
  if (corrupt || !data.cost || !data.price || (paid && preview(data).blocked)) return
  const status = paid ? 'paid' : compare.checked ? 'declined' : 'skipped'
  const {price, cost} = data
  if (!save([...entries, {price,cost,category,status,at:Date.now()}])) return
  $('result').textContent = t[status]
  $('receiptImage').src = image(category)
  $('item').textContent = t.categories[category]
  $('receiptPrice').textContent = money(cost)
  $('after').textContent = money(balance)
  $('remaining').textContent = money(balance - rent)
  compare.checked = false
  render()
  $('receipt').showModal()
}
$('pay').onclick = () => finish(true)
$('skip').onclick = () => finish(false)
window.vaaniBack = () => {
  const dialog = document.querySelector('dialog[open]')
  if (dialog) dialog.close()
  else if (showingHistory) toggleHistory()
  else return false
  return true
}

const playIcon = $('symbol').getAttribute('d')
for (const height of [6,14,9,22,28,12,6,17,23,14,7,13,22,11,16,26,12,8,16,21,10,5]) {
  const tick = document.createElement('i')
  tick.style.height = height + 'px'
  $('wave').append(tick)
}
function voiceState(label, playing = false) {
  $('voiceLabel').textContent = label
  $('symbol').setAttribute('d', playing ? 'M11 10h3v12h-3zm7 0h3v12h-3z' : playIcon)
  listen.classList.toggle('playing', playing)
  listen.setAttribute('aria-busy', String(Boolean(pending)))
}
function stopVoice() {
  pending?.abort()
  pending = undefined
  audio.pause()
  if (clip) URL.revokeObjectURL(clip)
  clip = undefined
  if (speaking) window.VaaniAndroid.stop()
  speaking = false
  $('provider').textContent = 'Sarvam AI'
  $('error').textContent = ''
  voiceState(t.listen + ' · ' + t.name)
}
function sample(data) {
  if (data.price === 3000 && data.cost === 3300) return 'block'
  if (data.price === data.cost && data.balance === wallet && data.price === prices[category]) return category
}
async function loadSpeech(data, signal) {
  if (!android) {
    return fetch('/voice', {method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data), signal})
  }
  const key = sample(data)
  if (key !== undefined) return fetch('/samples/' + lang + '-' + key + '.wav', {signal})
  return fetch('/voice-local?' + new URLSearchParams(data), {signal})
}
window.deviceSpeechDone = failed => {
  if (!speaking) return
  speaking = false
  if (failed) $('error').textContent = t.error
  voiceState(failed ? t.listen : t.replay)
}
audio.onended = () => voiceState(t.replay)
listen.onclick = async () => {
  if (pending) return
  if (speaking) return stopVoice()
  if (!audio.paused) {
    audio.pause()
    voiceState(t.resume)
    return
  }
  const controller = new AbortController()
  pending = controller
  const data = purchase()
  $('error').textContent = ''
  try {
    if (!clip) {
      voiceState(t.loading)
      const response = await loadSpeech(data, controller.signal)
      if (!response.ok) throw new Error(await response.text())
      const blob = await response.blob()
      if (controller.signal.aborted) return
      clip = URL.createObjectURL(blob)
      audio.src = clip
      $('provider').textContent = android && sample(data) !== undefined ? 'Sarvam AI · Offline'
        : response.headers.get('X-Voice-Model') === 'bulbul:v4-flash' ? 'Sarvam Flash' : 'Sarvam AI'
    }
    await audio.play()
    if (!controller.signal.aborted) voiceState(t.pause, true)
  } catch (error) {
    if (controller.signal.aborted) return
    if (android && window.VaaniAndroid) {
      speaking = true
      $('provider').textContent = t.device
      voiceState(t.pause, true)
      window.VaaniAndroid.speak(preview(data).speech, tag())
    } else {
      $('error').textContent = lang === 'en' && error.message ? error.message : t.error
      voiceState(t.listen)
    }
  } finally {
    if (pending === controller) {
      pending = undefined
      listen.setAttribute('aria-busy','false')
    }
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stopVoice() })
readHistory()
render()
