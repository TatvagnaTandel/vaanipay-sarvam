import {initHome} from './home.mjs'
import {homeCopy} from './home-copy.mjs'
import {available, dailyPace, liteOrder, liteSpeech, liteLimit, balanceOf, checkRecipient, contacts, items, maxWeekLimit, paymentChecks, paymentReceipt, prices,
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
const blocksKey = 'vaanipay.blockedTransfers'
const idWarningsKey = 'vaanipay.idWarnings'
const personalityKey = 'vaanipay.personality'
const limitKey = 'vaanipay.weekLimit'
const trackerKey = 'vaanipay.tracker'
const android = location.hostname === 'appassets.androidplatform.net'
const tracker = android ? null : await import('./tracker.mjs')
const compare = $('compare')
const listen = $('listen')
const audio = new Audio()
let lang = 'en', category = 0, entries = [], balance = wallet
let personality = 'sarcastic'
let storedTracker, trackerPaise = null, trackerInvalid = false
let weekLimit = maxWeekLimit, storedLimit, currentWeek, rollover
let payee = 0, upi = contacts[0].id, note = '', receiptDate, reviewing
let requestEdited = false
let stored, corrupt, screen = android ? 'manual' : 'home', pending, clip, speaking = false
try {
  const saved = localStorage.getItem('vaanipay.lang')
  if (Object.hasOwn(languages, saved)) lang = saved
  const voice = localStorage.getItem(personalityKey)
  if (['friendly','calm','sarcastic'].includes(voice)) personality = voice
} catch {}
let t = languages[lang]
const languageCode = code => code === 'od' ? 'or' : code
const tag = () => languageCode(lang) + '-IN'

// A rejected transfer isn't a ledger entry. Keep only a count, never the name or audio.
function warningCount(key) {
  try {
    const count = Number(localStorage.getItem(key))
    if (Number.isSafeInteger(count) && count >= 0) return count
  } catch {}
  return 0
}
function countWarning(key) {
  try { localStorage.setItem(key, String(warningCount(key) + 1)) } catch {}
}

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
  if ((e.key === blocksKey || e.key === idWarningsKey) && screen === 'history') renderHistory()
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

const languagePicker = $('languagePicker'), options = $('languageOptions')
const english = new Intl.DisplayNames('en', {type:'language'})
for (const [code, labels] of Object.entries(languages)) {
  const button = document.createElement('button')
  button.dataset.lang = code
  button.lang = languageCode(code)
  button.textContent = labels.name
  if (code !== 'en') {
    const name = document.createElement('small')
    name.lang = 'en'
    name.textContent = english.of(button.lang)
    button.append(name)
  }
  button.setAttribute('aria-pressed', String(code === lang))
  button.onclick = () => {
    if (lang !== code) {
      options.querySelector('[aria-pressed=true]').setAttribute('aria-pressed','false')
      button.setAttribute('aria-pressed','true')
      lang = code
      t = labels
      try { localStorage.setItem('vaanipay.lang', lang) } catch {}
      render()
    }
    languagePicker.close()
  }
  options.append(button)
}
$('language').onclick = () => {
  languagePicker.showModal()
  options.querySelector('[aria-pressed=true]').focus()
}
options.onkeydown = event => {
  const target = {ArrowDown:event.target.nextElementSibling, ArrowUp:event.target.previousElementSibling,
    Home:options.firstElementChild, End:options.lastElementChild}[event.key]
  if (target) {
    event.preventDefault()
    target.focus()
  }
}
languagePicker.onclick = event => {
  if (event.target === languagePicker) languagePicker.close()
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
  return {price, cost, category, lang, ...budget(), payee, upi, personality}
}
function voiceSample() {
  return {lang, lite:true, personality, stage:'voiceSample'}
}
$('walletVoice').querySelector('input[value="' + personality + '"]').checked = true
$('walletVoice').onchange = event => {
  stopVoice()
  personality = event.target.value
  try { localStorage.setItem(personalityKey, personality) } catch {}
  $('sampleLine').textContent = liteSpeech(voiceSample())
}
$('previewVoice').onclick = () => play(voiceSample(), $('previewVoice'))
const limitInput = $('weekLimit')
function previewLimit() {
  const limit = amount(limitInput)
  const valid = limit > 0 && limit <= maxWeekLimit
  $('saveBudget').disabled = !valid
  limitInput.setAttribute('aria-invalid', String(!valid))
  $('limitRange').classList.toggle('invalid', !valid)
  const left = valid && available({...budget(), weekLimit:limit})
  $('nextAvailable').textContent = valid ? money(left) : '…'
  $('nextPace').textContent = valid ? money(dailyPace(left)) : '…'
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
  $('recipientFace').dataset.face = payee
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
  $('intervention').hidden = !(left < 0)
  $('skip').textContent = compare.checked || unsafe ? t.decline : t.skip
  $('transcript').textContent = result.speech || ''
  listen.disabled = !valid
  $('skip').disabled = !valid || corrupt
  $('pay').disabled = !valid || result.blocked || corrupt
}

$('changeAmount').onclick = () => {
  stopVoice()
  $('price').focus()
  $('price').select()
}
function render() {
  const showingHistory = screen === 'history'
  const home = screen === 'home'
  const copy = homeCopy[lang]
  document.body.dataset.screen = screen
  $('front').hidden = !home
  $('pages').hidden = home
  $('profile').hidden = screen !== 'profile'
  $('layout').hidden = screen === 'profile'
  $('walletActions').hidden = screen !== 'wallet'
  $('home').hidden = android
  $('tabs').hidden = $('myProfile').hidden = android
  $('liteSample').disabled = $('tryOver').disabled = corrupt
  const left = available(budget())
  $('trialPrice').textContent = money(left + 500)
  landing.refresh(lang, screen, money(left))
  $('sampleLine').textContent = liteSpeech(voiceSample())
  $('allowanceBar').max = weekLimit
  $('allowanceBar').value = left
  $('allowanceBar').hidden = showingHistory
  $('paceRow').hidden = screen !== 'wallet'
  $('pace').textContent = money(dailyPace(left))
  $('historyLeft').hidden = !showingHistory
  $('historyBalance').textContent = money(left)
  $('budgetTools').hidden = showingHistory && !trackerInvalid
  document.documentElement.lang = tag()
  document.querySelectorAll('[data-text]').forEach(el => { el.textContent = t[el.dataset.text] })
  document.querySelectorAll('[data-payee]').forEach(el => { el.textContent = payeeCopy[lang][el.dataset.payee] })
  document.querySelectorAll('[data-tool]').forEach(el => { el.textContent = toolsCopy[lang][el.dataset.tool] })
  document.querySelectorAll('[data-lite]').forEach(el => { el.textContent = liteCopy[lang][el.dataset.lite] })
  refreshTracker?.({lang, close:t.cancel, paise:trackerPaise, trackerInvalid, corrupt, entries})
  $('voicePay').disabled = corrupt
  $('storage').textContent = trackerInvalid ? $('openTracker').textContent.trim() + ' · ' + t.storageError : corrupt ? t.storageError : ''
  $('title').textContent = showingHistory ? t.history : copy[screen] ?? t.title
  $('home').setAttribute('aria-label', liteCopy[lang].home)
  $('balance').textContent = money(balance)
  $('rent').textContent = money(rent)
  $('metric').textContent = showingHistory ? t.spent : liteCopy[lang].weekLeft
  $('available').textContent = money(showingHistory ? wallet - balance : left)
  $('limitValue').textContent = money(weekLimit)
  $('history').hidden = !showingHistory
  $('clear').hidden = !showingHistory
  $('picker').hidden = $('checkout').hidden = screen !== 'manual'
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
  const blocks = warningCount(blocksKey), idWarnings = warningCount(idWarningsKey)
  $('clear').hidden = !blocks && !idWarnings && !entries.length && (!corrupt || trackerInvalid)
  $('impact').hidden = corrupt
  const checks = paymentChecks(entries, blocks)
  $('excess').textContent = money(checks.excess)
  $('budgetBlocks').textContent = checks.budgetBlocks
  $('idFlags').textContent = checks.idFlags + idWarnings
  const scale = Math.max(checks.current, checks.previous, 1)
  for (const period of ['current', 'previous']) {
    $(period + 'Paid').textContent = money(checks[period])
    $(period + 'Bar').style.width = checks[period] * 100 / scale + '%'
  }
  $('empty').hidden = entries.length > 0 || corrupt
  const fmt = new Intl.DateTimeFormat(tag(), {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
  $('list').replaceChildren()
  for (const entry of entries.slice().reverse()) {
    const row = document.createElement('li')
    const contact = contacts[entry.payee]
    const img = contact ? document.createElement('i') : new Image()
    if (contact) {
      img.className = 'portrait'
      img.dataset.face = entry.payee
      img.setAttribute('aria-hidden', 'true')
    } else {
      img.src = entry.category === null ? '/icon.svg' : image(entry.category)
      img.alt = ''
    }
    const info = document.createElement('div')
    const when = document.createElement('small')
    when.textContent = fmt.format(entry.at)
    const label = t.categories[entry.category] ?? liteCopy[lang].transfer
    info.append(contact?.name ?? label, when)
    for (const detail of [contact && (t.categories[entry.category] ?? liteCopy[lang].title), entry.note, entry.receiptDate]) {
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
function navigate(next) {
  screen = android && next === 'home' ? 'manual' : next
  render()
  window.scrollTo(0, 0)
  $(screen === 'home' ? 'voiceHeading' : 'title').focus({preventScroll:true})
}
$('manual').onclick = () => navigate('manual')
$('tryOver').onclick = () => {
  // Keep the saved recipient check intact even when trying an example.
  category = 0
  compare.checked = requestEdited = false
  note = ''
  receiptDate = undefined
  $('price').value = $('cost').value = (available(budget()) + 500).toLocaleString('en-IN')
  navigate('manual')
  $('intervention').scrollIntoView({block:'center'})
  warnIfOverBudget()
}
$('view').onclick = () => { $('receipt').close(); navigate('history') }
$('receiptBack').onclick = $('done').onclick = () => { $('receipt').close(); navigate('home') }
$('clear').onclick = () => $('confirm').showModal()
$('cancel').onclick = () => $('confirm').close()
$('reset').onclick = () => {
  $('confirm').close()
  if (!save([])) return
  try {
    localStorage.removeItem(blocksKey)
    localStorage.removeItem(idWarningsKey)
  } catch {}
  compare.checked = false
  screen = android ? 'manual' : 'home'
  payee = 0
  upi = contacts[0].id
  fillPreset(0)
  window.scrollTo(0, 0)
}
function finish(paid, spoken = false) {
  const data = paid ? reviewing?.data : purchase()
  if (corrupt || !data?.cost || !data.price) return
  if (paid && (!review.open || document.hidden || !preview(data).confirmation ||
    (review.classList.contains('spoken') && !spoken) || (spoken && data.cost > liteLimit))) return
  if (paid && (reviewing.snapshot !== JSON.stringify(purchase()) ||
      currentWeek !== weekStart() || performance.now() - reviewing.at > 300_000)) {
    review.close()
    $('storage').textContent = liteCopy[lang].unclear
    return
  }
  const matched = checkRecipient(data.payee, data.upi) === 'matched'
  const status = paid ? 'paid' : compare.checked || !matched ? 'declined' : 'skipped'
  const {price, cost, category, lite} = data
  const entry = {price, cost, category, status, at:Date.now()}
  if (!paid && preview(data).left < 0) entry.overBudget = true
  if (!matched) entry.idWarning = true
  if (lite) entry.lite = true
  const contact = contacts[data.payee]
  if (matched) Object.assign(entry, {payee:data.payee, upi:contact.id})
  if (note && (!lite || compare.checked)) Object.assign(entry, {note,receiptDate})
  review.close()
  if (!save([...entries, entry])) return
  $('result').textContent = paid ? liteCopy[lang].paidTitle : t[status]
  $('receipt').classList.toggle('success', paid)
  $('receiptRecipient').textContent = matched ? contact.name : payeeCopy[lang].stop
  $('receiptId').textContent = matched ? contact.id : ''
  $('receiptFace').dataset.face = data.payee
  $('receiptFace').hidden = !matched
  $('receiptImage').hidden = paid
  $('paidFrom').hidden = !paid
  if (!paid) $('receiptImage').src = image(category)
  $('receiptPrice').textContent = money(cost)
  $('remaining').textContent = money(available(budget()))
  if (!lite || compare.checked) {
    note = ''
    receiptDate = undefined
    compare.checked = false
  }
  render()
  $('receiptListen').hidden = !paid
  $('receipt').classList.toggle('spoken', spoken)
  $('receipt').showModal()
  $('receipt').scrollTop = 0
  if (spoken) return {...data, stage:'paid'}
  if (paid) {
    $('receiptListen').onclick = () => play({...data, stage:'paid'}, $('receiptListen'))
    $('receiptListen').click()
  }
}

function openReview(data, heard = '') {
  if (corrupt || !data.price || !data.cost || document.hidden) return
  const result = preview(data)
  if (!result.confirmation && !data.lite) return
  stopVoice()
  const copy = homeCopy[lang], blocked = result.blocked
  const spoken = Boolean(heard)
  reviewing = {data, snapshot:JSON.stringify(purchase()), at:performance.now()}
  review.classList.toggle('spoken', spoken)
  $('spokenAmount').textContent = money(data.cost)
  $('voiceInstruction').textContent = blocked ? '' : liteCopy[lang].prompt + (data.canRevise ? ' ' + liteCopy[lang].editHint : '')
  $('voiceProgress').textContent = t.loading
  $('sendAmount').textContent = money(data.cost)
  $('editAmount').setAttribute('aria-label', copy.edit + ' · ' + money(data.cost))
  $('sendTo').textContent = contacts[data.payee].name
  $('sendId').textContent = contacts[data.payee].id
  $('sendFace').dataset.face = data.payee
  $('sendBefore').textContent = money(result.before)
  $('leftLabel').textContent = result.left < 0 ? t.over : copy.after
  $('sendLeft').textContent = money(Math.abs(result.left))
  $('paymentState').textContent = blocked ? t.blocked : liteCopy[lang].pending
  $('confirmText').textContent = blocked ? liteSpeech(data) : ''
  $('heardOrder').textContent = heard ? '“' + heard + '”' : ''
  $('confirmPay').querySelector('span').textContent = blocked ? liteCopy[lang].changeAmount :
    copy.confirm.replace('{amount}',money(data.cost))
  $('confirmPay').onclick = blocked ? edit : () => finish(true)
  $('confirmVoice').hidden = android || blocked || data.cost > liteLimit
  review.classList.toggle('blocked', blocked)
  review.classList.toggle('overBudget', result.left < 0)
  $('editAmount').onclick = edit
  function edit() {
    review.close()
    stopVoice()
    if (data.lite) landing.openAmount(data.payee, data.cost, data.category)
    else $('changeAmount').click()
  }
  const readback = data.lite ? {...data, stage:blocked ? 'blocked' : 'sample'} : {...data, confirm:true}
  $('replay').onclick = () => play(readback, $('replay'))
  if (!review.open) review.showModal()
  review.scrollTop = 0
  if (!spoken) $('replay').click()
}

function startTransfer(payee, amount, category = null, heard = '') {
  const checkout = {...purchase(), comparing:compare.checked, corrupt}
  const data = liteOrder({intent:'pay', amount, payee, category}, checkout)
  if (!data.lite) {
    if (data.stage === 'conflict' && checkRecipient(checkout.payee, checkout.upi) !== 'matched') countWarning(idWarningsKey)
    if (heard) return {lang, lite:true, stage:data.stage}
    if (!corrupt) navigate('manual')
    $('storage').textContent = corrupt ? t.storageError : liteSpeech({lang, lite:true, stage:data.stage})
    return
  }
  openReview(data, heard)
  if (review.open && data.stage === 'blocked' && data.cost > available(data)) countWarning(blocksKey)
  return data
}

$('pay').onclick = () => openReview(purchase())
review.onclose = () => {
  if (review.open) return
  reviewing = undefined
  if (activeButton === $('replay')) stopVoice()
}
$('receipt').onclose = () => { if (activeButton === $('receiptListen')) stopVoice() }
$('skip').onclick = () => finish(false)
window.vaaniBack = () => {
  const dialog = document.querySelector('dialog[open]')
  if (dialog) {
    dialog.dispatchEvent(new Event('cancel'))
    dialog.close()
  }
  else if (screen !== 'home' && (!android || screen === 'history')) navigate('home')
  else return false
  return true
}

const playIcon = $('symbol').getAttribute('d')
let activeButton = listen
function voiceError(message) {
  const id = activeButton === listen ? 'error' : activeButton === $('replay') ? 'reviewError'
    : activeButton === $('previewVoice') ? 'sampleError'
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
    const read = activeButton.querySelector('[data-home="read"]')
    if (read) read.textContent = label === t.listen ? homeCopy[lang].read : label
    else activeButton.textContent = label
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
  $('sampleError').textContent = ''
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
      body:JSON.stringify({...data, personality}), signal})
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
      let response = await loadSpeech(data, controller.signal)
      if (!response.ok && personality === 'sarcastic' && button === listen && data.price === data.cost) {
        // The saved Sarvam line only covers a rent shortfall at a matching recipient.
        const {left, weekly, recipient} = preview(data)
        if (left < 0 && !weekly && recipient === 'matched')
          response = await fetch('/assets/rent-' + data.lang + '.mp3', {signal:controller.signal})
      }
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
  } catch {
    if (controller.signal.aborted) return
    if (android && window.VaaniAndroid) {
      speaking = true
      $('provider').textContent = t.device
      voiceState(t.pause, true)
      const result = preview(data)
      window.VaaniAndroid.speak(data.stage === 'paid' ? paymentReceipt(data) :
        data.confirm ? result.confirmation : result.speech, tag())
    } else {
      voiceError(t.error)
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
    screen = 'manual'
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
const landing = initHome({$, navigate, amount, startTransfer})
if (!android) initVoicePay({
  $, stopVoice, state:() => ({...purchase(), corrupt, review:reviewing?.data}),
  request:startTransfer, approve:() => finish(true, true), home:() => navigate('home')
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopVoice()
  else checkWeek()
})
checkWeek()
