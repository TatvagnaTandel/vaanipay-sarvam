import {available, balanceOf, checkRecipient, contacts, items, maxWeekLimit, paymentReceipt, prices,
  preview, rent, spentThisWeek, wallet, weekMs, weekStart} from './budget.mjs'
import {languages} from './language.mjs'
import {payeeCopy} from './payee-copy.mjs'
import {toolsCopy} from './tools-copy.mjs'
import {initAssistant} from './assistant.mjs'
import {liteCopy} from './lite-copy.mjs'
import {initVoicePay} from './voice-pay.mjs'

const $ = id => document.getElementById(id)
const money = n => '₹' + n.toLocaleString('en-IN')
const image = i => '/categories/' + items[i] + '.png'
const historyKey = 'vaanipay.history'
const limitKey = 'vaanipay.weekLimit'
const trackerKey = 'vaanipay.tracker'
const android = location.hostname === 'appassets.androidplatform.net'
const tracker = android ? null : await import('./tracker.mjs')
const compare = $('compare')
const listen = $('listen')
const audio = new Audio()
let lang = 'en', category = 0, entries = [], balance = wallet
let storedTracker, trackerPaise = null, trackerInvalid = false
let weekLimit = maxWeekLimit, storedLimit, currentWeek, rollover
let payee = 0, upi = contacts[0].id, note = '', receiptDate, reviewing
let requestEdited = false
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
    storedLimit = localStorage.getItem(limitKey)
    storedTracker = localStorage.getItem(trackerKey)
    trackerPaise = null
    trackerInvalid = false
    try {
      if (tracker && storedTracker !== null) {
        trackerPaise = tracker.currentTracker(storedTracker)
        if (trackerPaise === null && localStorage.getItem(trackerKey) === storedTracker) {
          localStorage.removeItem(trackerKey)
          storedTracker = null
        }
      }
    } catch {
      trackerInvalid = true
    }
    const data = stored === null ? [] : JSON.parse(stored)
    balance = balanceOf(data)
    entries = data
    const limit = storedLimit === null ? maxWeekLimit : Number(storedLimit)
    available({balance, weekLimit:limit})
    weekLimit = limit
    corrupt = trackerInvalid
  } catch {
    corrupt = true
  }
}
function save(data) {
  try {
    const next = JSON.stringify(data)
    const nextBalance = balanceOf(data)
    if (storageChanged()) {
      readHistory()
      render()
      throw new Error('Changed in another tab')
    }
    const last = data.at(-1)
    if (last?.status === 'paid' && last.cost > available(budget())) return false
    localStorage.setItem(historyKey, next)
    stored = next
    entries = data
    balance = nextBalance
    corrupt = trackerInvalid
    return true
  } catch {
    $('storage').textContent = t.storageError
    return false
  }
}
function storageChanged() {
  return localStorage.getItem(historyKey) !== stored || localStorage.getItem(limitKey) !== storedLimit
    || localStorage.getItem(trackerKey) !== storedTracker
}
function budget() {
  return {balance, weekLimit, weekSpent:spentThisWeek(entries), trackerSpent:Math.ceil(trackerPaise / 100)}
}
function reloadWallet() {
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close())
  readHistory()
  render()
}
window.addEventListener('storage', e => {
  if (e.key === historyKey || e.key === limitKey || e.key === trackerKey || e.key === null) reloadWallet()
})
function checkWeek() {
  const start = weekStart()
  if (currentWeek !== start) {
    currentWeek = start
    reloadWallet()
  }
  clearTimeout(rollover)
  rollover = setTimeout(checkWeek, start + weekMs - Date.now())
}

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
  note = ''
  receiptDate = undefined
  requestEdited = false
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
  button.onclick = () => {
    if (category === i) return
    fillPreset(i)
    warnIfOverBudget()
  }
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
  return {price, cost, category, lang, ...budget(), payee, upi}
}
const limitInput = $('weekLimit')
function previewLimit() {
  const limit = amount(limitInput)
  const valid = limit > 0 && limit <= maxWeekLimit
  $('saveBudget').disabled = !valid
  limitInput.setAttribute('aria-invalid', String(!valid))
  $('limitRange').classList.toggle('invalid', !valid)
  $('nextAvailable').textContent = valid ? money(available({...budget(), weekLimit:limit})) : '…'
}
$('editWeek').onclick = () => {
  stopVoice()
  limitInput.value = weekLimit
  $('limitRange').textContent = money(1) + ' – ' + money(maxWeekLimit)
  $('weekSpent').textContent = money(spentThisWeek(entries))
  $('cashLeft').textContent = money(balance - rent)
  previewLimit()
  $('budget').showModal()
  limitInput.select()
}
limitInput.oninput = previewLimit
$('cancelBudget').onclick = () => $('budget').close()
$('budgetForm').onsubmit = e => {
  e.preventDefault()
  previewLimit()
  if ($('saveBudget').disabled) return
  try {
    if (localStorage.getItem(limitKey) === storedLimit)
      localStorage.setItem(limitKey, String(amount(limitInput)))
    reloadWallet()
  } catch {
    $('budget').close()
    $('storage').textContent = t.storageError
  }
}
for (const input of [$('price'), $('cost')]) {
  input.onfocus = () => {
    if (amount(input)) input.value = String(amount(input))
    input.select()
  }
  input.oninput = () => {
    if (input === $('cost')) requestEdited = true
    update()
  }
  input.onchange = () => {
    const value = amount(input)
    if (input === $('price') && !compare.checked && !requestEdited && value) {
      $('cost').value = value.toLocaleString('en-IN')
    }
    warnIfOverBudget()
  }
  input.onblur = () => {
    if (amount(input)) input.value = amount(input).toLocaleString('en-IN')
  }
  input.onkeydown = event => { if (event.key === 'Enter') input.blur() }
}
compare.onchange = () => {
  update()
  warnIfOverBudget()
}

function warnIfOverBudget() {
  if (!android && !corrupt && !document.hidden && $('left').classList.contains('over')) listen.click()
}

const recipient = $('recipient')
const review = $('review')
contacts.forEach(({name}, i) => $('contact').add(new Option(name, i)))
function inspect() {
  const selected = Number($('contact').value)
  const status = checkRecipient(selected, $('upi').value)
  $('expectedId').textContent = contacts[selected].id
  $('idStatus').textContent = payeeCopy[lang][status]
  $('idStatus').classList.toggle('risk', status !== 'matched')
  $('upi').setAttribute('aria-invalid', String(status !== 'matched'))
  $('correct').disabled = status === 'matched'
}
$('contact').onchange = $('upi').oninput = inspect
$('similar').onclick = () => {
  $('upi').value = contacts[$('contact').value].id.replace(/[ia]/, c => c === 'i' ? '1' : '4')
  inspect()
}
$('correct').onclick = () => {
  $('upi').value = contacts[$('contact').value].id
  inspect()
}
$('editRecipient').onclick = () => {
  stopVoice()
  $('contact').value = payee
  $('upi').value = upi
  inspect()
  recipient.showModal()
}
$('cancelRecipient').onclick = () => recipient.close()
$('applyRecipient').onclick = () => {
  payee = Number($('contact').value)
  upi = $('upi').value
  recipient.close()
  update()
  if (checkRecipient(payee, upi) !== 'matched' && !listen.disabled) listen.click()
}

function update() {
  stopVoice()
  if (review.open) review.close()
  const data = purchase()
  const valid = data.price && data.cost
  const result = valid ? preview(data) : {}
  const {left, difference} = result
  const reason = checkRecipient(payee, upi)
  const unsafe = reason !== 'matched'
  const name = contacts[payee].name
  $('recipientName').textContent = name
  $('initials').textContent = name.split(' ').map(word => word[0]).join('')
  $('recipientId').textContent = contacts[payee].id
  $('editRecipient').classList.toggle('risk', unsafe)
  $('recipientMessage').textContent = unsafe ? payeeCopy[lang].stop + ' ' + payeeCopy[lang][reason] : payeeCopy[lang].matched
  $('requestId').hidden = !unsafe || reason === 'invalid'
  $('requestId').querySelector('bdi').textContent = $('requestId').hidden ? '' : upi
  $('recipientStatus').classList.toggle('risk', unsafe)
  $('draftNote').hidden = !note
  $('draftNote').textContent = [note,receiptDate].filter(Boolean).join(' · ')
  $('requestField').hidden = !compare.checked
  $('price').setAttribute('aria-invalid', String(!data.price))
  $('cost').setAttribute('aria-invalid', String(!amount($('cost'))))
  $('invalid').textContent = valid ? '' : t.invalid
  $('outcome').textContent = left < 0 ? t.over : liteCopy[lang].after
  $('outcome').classList.toggle('angry', !android && left < 0)
  $('left').textContent = valid ? money(Math.abs(left)) : '…'
  $('left').classList.toggle('over', left < 0)
  $('warning').textContent = difference
    ? t.blocked + ' · ' + money(Math.abs(difference)) + ' ' + (difference > 0 ? t.more : t.less)
    : ''
  $('skip').textContent = compare.checked || unsafe ? t.decline : t.skip
  $('transcript').textContent = result.speech || ''
  listen.disabled = !valid
  $('skip').disabled = !valid || corrupt
  $('pay').disabled = !valid || result.blocked || corrupt
}

function render() {
  document.documentElement.lang = tag()
  document.querySelectorAll('[data-text]').forEach(el => { el.textContent = t[el.dataset.text] })
  document.querySelectorAll('[data-payee]').forEach(el => { el.textContent = payeeCopy[lang][el.dataset.payee] })
  document.querySelectorAll('[data-tool]').forEach(el => { el.textContent = toolsCopy[lang][el.dataset.tool] })
  document.querySelectorAll('[data-lite]').forEach(el => { el.textContent = liteCopy[lang][el.dataset.lite] })
  refreshTracker?.({lang, close:t.cancel, paise:trackerPaise, trackerInvalid, corrupt, entries})
  $('voicePay').disabled = corrupt
  $('storage').textContent = trackerInvalid ? $('openTracker').textContent.trim() + ' · ' + t.storageError : corrupt ? t.storageError : ''
  $('title').textContent = showingHistory ? t.history : t.title
  $('switch').querySelector('span').textContent = showingHistory ? t.newPayment : t.history
  $('switch').querySelector('path').setAttribute('d', showingHistory
    ? 'M12 4v16M4 12h16' : 'M3 5v5h5M3.5 10a9 9 0 1 1 2 8M12 7v5l3 2')
  $('balance').textContent = money(balance)
  $('rent').textContent = money(rent)
  $('metric').textContent = showingHistory ? t.spent : liteCopy[lang].weekLeft
  $('available').textContent = money(showingHistory ? wallet - balance : available(budget()))
  $('limitValue').textContent = money(weekLimit)
  $('history').hidden = !showingHistory
  $('picker').hidden = $('checkout').hidden = showingHistory
  $('provider').hidden = showingHistory
  Array.from($('choices').children).forEach((button, i) => {
    button.lastChild.textContent = t.categories[i]
    button.setAttribute('aria-pressed', String(category === i))
  })
  update()
  assistant?.refresh(showingHistory && !corrupt)
  if (showingHistory) renderHistory()
}
function renderHistory() {
  $('empty').hidden = entries.length > 0 || corrupt
  $('clear').hidden = !entries.length && (!corrupt || trackerInvalid)
  const fmt = new Intl.DateTimeFormat(tag(), {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
  $('list').replaceChildren()
  for (const entry of entries.slice().reverse()) {
    const row = document.createElement('li')
    const img = new Image()
    img.src = entry.category === null ? '/icon.svg' : image(entry.category)
    img.alt = ''
    const info = document.createElement('div')
    const when = document.createElement('small')
    when.textContent = fmt.format(entry.at)
    info.append(t.categories[entry.category] ?? liteCopy[lang].transfer, when)
    if (entry.lite) when.append(' · ', liteCopy[lang].title)
    for (const detail of [contacts[entry.payee]?.name, entry.note, entry.receiptDate]) {
      if (!detail) continue
      const line = document.createElement('small')
      line.textContent = detail
      info.append(line)
    }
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
  payee = 0
  upi = contacts[0].id
  fillPreset(0)
}
function finish(paid) {
  const data = purchase()
  if (corrupt || !data.cost || !data.price) return
  const matched = checkRecipient(payee, upi) === 'matched'
  if (paid && (!review.open || reviewing !== JSON.stringify(data) || !preview(data).confirmation)) return
  const status = paid ? 'paid' : compare.checked || !matched ? 'declined' : 'skipped'
  const {price, cost} = data
  const entry = {price,cost,category,status,at:Date.now()}
  if (matched) Object.assign(entry, {payee, upi:contacts[payee].id})
  if (note) Object.assign(entry, {note,receiptDate})
  review.close()
  if (!save([...entries, entry])) return
  $('result').textContent = t[status]
  $('receiptRecipient').textContent = matched ? contacts[payee].name + ' · ' + contacts[payee].id : payeeCopy[lang].stop
  $('receiptImage').src = image(category)
  $('item').textContent = t.categories[category]
  $('receiptPrice').textContent = money(cost)
  $('after').textContent = money(balance)
  $('remaining').textContent = money(available(budget()))
  note = ''
  receiptDate = undefined
  compare.checked = false
  render()
  $('receiptListen').hidden = !paid
  $('receipt').showModal()
  if (paid) {
    const receipt = {...data, stage:'paid'}
    $('receiptListen').onclick = () => play(receipt, $('receiptListen'))
    $('receiptListen').click()
  }
}
$('pay').onclick = () => {
  const data = purchase()
  if (corrupt || !data.price || !data.cost) return
  const result = preview(data)
  if (!result.confirmation) return
  stopVoice()
  reviewing = JSON.stringify(data)
  $('sendAmount').textContent = money(data.cost)
  $('sendTo').textContent = payeeCopy[lang].to + ' ' + contacts[payee].name
  $('sendId').textContent = contacts[payee].id
  $('sendBefore').textContent = money(result.before)
  $('sendLeft').textContent = money(result.left)
  $('confirmText').textContent = result.confirmation
  review.showModal()
  $('replay').click()
}
$('cancelReview').onclick = () => review.close()
$('confirmPay').onclick = () => finish(true)
review.onclose = () => {
  reviewing = undefined
  if (activeButton === $('replay')) stopVoice()
}
$('receipt').onclose = () => { if (activeButton === $('receiptListen')) stopVoice() }
$('skip').onclick = () => finish(false)
window.vaaniBack = () => {
  const dialog = document.querySelector('dialog[open]')
  if (dialog) dialog.close()
  else if (showingHistory) toggleHistory()
  else return false
  return true
}

const playIcon = $('symbol').getAttribute('d')
let activeButton = listen
function voiceError(message) {
  const id = activeButton === listen ? 'error' : activeButton === $('replay') ? 'reviewError'
    : activeButton === $('receiptListen') ? 'receiptError' : 'toolStatus'
  $(id).textContent = message
}
for (const height of [6,14,9,22,28,12,6,17,23,14,7,13,22,11,16,26,12,8,16,21,10,5]) {
  const tick = document.createElement('i')
  tick.style.height = height + 'px'
  $('wave').append(tick)
}
function voiceState(label, playing = false) {
  activeButton.setAttribute('aria-busy', String(Boolean(pending)))
  if (activeButton !== listen) {
    activeButton.textContent = label
    return
  }
  $('voiceLabel').textContent = label
  $('symbol').setAttribute('d', playing ? 'M11 10h3v12h-3zm7 0h3v12h-3z' : playIcon)
  listen.classList.toggle('playing', playing)
}
function stopVoice() {
  pending?.abort()
  pending = undefined
  audio.pause()
  if (clip) URL.revokeObjectURL(clip)
  clip = undefined
  if (speaking) window.VaaniAndroid.stop()
  speaking = false
  voiceState(t.listen)
  activeButton = listen
  $('provider').textContent = 'Sarvam AI'
  $('error').textContent = ''
  $('reviewError').textContent = ''
  $('receiptError').textContent = ''
  voiceState(t.listen + ' · ' + t.name)
}
function sample(data) {
  if (data.price === 3000 && data.cost === 3300) return 'block'
  if (data.price === data.cost && data.balance === wallet && data.price === prices[category]) return category
}
async function loadSpeech(data, signal) {
  if (data.upi !== undefined && checkRecipient(data.payee, data.upi) !== 'matched') data = {...data, upi:''}
  if (!android) {
    return fetch('/voice', {method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data), signal})
  }
  if (data.confirm || data.stage === 'paid' || data.upi === '' || preview(data).weekly) throw new Error(t.device)
  const key = sample(data)
  if (key !== undefined) return fetch('/samples/' + lang + '-' + key + '.wav', {signal})
  return fetch('/voice-local?' + new URLSearchParams(data), {signal})
}
window.deviceSpeechDone = failed => {
  if (!speaking) return
  speaking = false
  if (failed) voiceError(t.error)
  voiceState(failed ? t.listen : t.replay)
}
audio.onended = () => voiceState(t.replay)
async function play(data, button) {
  if (activeButton !== button) {
    stopVoice()
    activeButton = button
  }
  if (pending) return
  if (speaking) return stopVoice()
  if (!audio.paused) {
    audio.pause()
    voiceState(t.resume)
    return
  }
  const controller = new AbortController()
  pending = controller
  voiceError('')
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
      const result = preview(data)
      window.VaaniAndroid.speak(data.stage === 'paid' ? paymentReceipt(data) :
        data.confirm ? result.confirmation : result.speech, tag())
    } else {
      voiceError(lang === 'en' && error.message ? error.message : t.error)
      voiceState(t.listen)
    }
  } finally {
    if (pending === controller) {
      pending = undefined
      activeButton.setAttribute('aria-busy','false')
    }
  }
}
listen.onclick = () => play(purchase(), listen)
$('replay').onclick = () => play({...purchase(), confirm:true}, $('replay'))

const refreshTracker = tracker?.initTracker({
  $, money, stopVoice,
  state: () => ({entries, budget:budget()}),
  save(value) {
    try {
      if (!storageChanged()) {
        if (value === null) localStorage.removeItem(trackerKey)
        else localStorage.setItem(trackerKey, value)
      }
      reloadWallet()
    } catch {
      $('tracker').close()
      $('storage').textContent = t.storageError
    }
  }
})
const assistant = !android ? initAssistant({
  $, money, amount, stopVoice, play,
  state: () => ({data:purchase(), entries, corrupt}),
  apply(draft) {
    category = draft.category
    note = draft.note
    receiptDate = draft.receiptDate
    $('price').value = draft.price.toLocaleString('en-IN')
    requestEdited = draft.request !== null
    compare.checked = requestEdited
    $('cost').value = (draft.request ?? draft.price).toLocaleString('en-IN')
    render()
    $('editRecipient').focus()
    $('assistant').addEventListener('close', warnIfOverBudget, {once:true})
  }
}) : null
$('i4c').hidden = android
if (!android) initVoicePay({
  $, money, stopVoice,
  state: () => ({...purchase(), comparing:compare.checked, corrupt}),
  record({price, cost, payee, upi, category}) {
    const entry = {lite:true, price, cost, payee, upi, category, status:'paid', at:Date.now()}
    if (compare.checked && note) Object.assign(entry, {note, receiptDate})
    if (corrupt || !save([...entries, entry])) return false
    if (compare.checked) {
      compare.checked = false
      note = ''
      receiptDate = undefined
    }
    render()
    return true
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopVoice()
  else checkWeek()
})
checkWeek()
