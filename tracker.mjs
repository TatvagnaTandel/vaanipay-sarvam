import {available, items, weekStart} from './budget.mjs'
import {parseCsv, weeklyImport} from './tracker-csv.mjs'
import {trackerCopy} from './tracker-copy.mjs'

const indiaDate = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Kolkata'})

export function paymentsCsv(entries) {
  // Only fixed labels and validated numbers leave the ledger, never notes or UPI IDs.
  const lines = ['Date,Amount,Type,Category,Currency,ID']
  for (const entry of entries) {
    if (entry.status !== 'paid') continue
    const {at, cost, category} = entry
    lines.push([indiaDate.format(at), cost, 'Expense', items[category] ?? 'transfer', 'INR', 'VP-DEMO-' + at].join(','))
  }
  return lines.join('\r\n') + '\r\n'
}

export function currentTracker(raw, now = Date.now()) {
  if (raw === null) return null
  const {week, paise} = JSON.parse(raw)
  if (!Number.isInteger(week) || week !== weekStart(week) || week > weekStart(now)
    || !Number.isInteger(paise) || paise < 0 || paise > 9_999_999_999) throw new RangeError('Invalid tracker total')
  return week === weekStart(now) ? paise : null
}

export function initTracker({$, money, stopVoice, state, save}) {
  const dialog = $('tracker'), file = $('csvFile')
  let copy, table, pending, selected
  $('openTracker').hidden = false
  $('openTracker').onclick = () => {
    stopVoice()
    dialog.showModal()
  }
  $('closeTracker').onclick = () => dialog.close()
  $('chooseCsv').onclick = () => file.click()
  $('removeTracker').onclick = () => save(null)
  function reset() {
    selected = table = pending = null
    file.value = ''
    $('csvReview').hidden = $('csvFields').hidden = true
    $('csvError').textContent = ''
    for (const id of ['csvDate','csvAmount','csvType']) $(id).replaceChildren()
  }
  dialog.onclose = reset
  function report(error) {
    const detail = copy[error.message + 'Error'] || copy.formatError
    $('csvError').textContent = (error.row ? copy.row + ' ' + error.row + ' · ' : '') + detail
  }
  function review() {
    const mode = $('csvMode').value
    const date = $('csvDate').selectedIndex
    $('csvFormat').parentElement.hidden = date >= 0 && table.rows.every(row => /^\d{4}-\d{2}-\d{2}/.test(row[date].trim()))
    $('csvType').parentElement.hidden = mode !== 'type'
    $('csvReview').hidden = true
    $('csvError').textContent = ''
    pending = null
    try {
      pending = weeklyImport(table, {mode, format:$('csvFormat').value,
        date, amount:$('csvAmount').selectedIndex, type:$('csvType').selectedIndex})
      $('applyCsv').disabled = pending.count === 0
      $('csvCount').textContent = pending.count
      $('csvIgnored').textContent = pending.ignored
      $('csvExcluded').parentElement.hidden = !pending.excluded
      $('csvExcluded').textContent = pending.excluded
      $('csvSpent').textContent = money(pending.paise / 100)
      $('csvLeft').textContent = money(available({...state().budget, trackerSpent:Math.ceil(pending.paise / 100)}))
      $('csvReview').hidden = false
    } catch (error) { report(error) }
  }
  function load(text) {
    table = parseCsv(text)
    const names = table.headers.map(name => name.trim().toLowerCase().replace(/[_-]/g,' '))
    function column(id, pattern) {
      const index = names.findIndex(name => pattern.test(name))
      const select = $(id)
      table.headers.forEach((name,i) => select.add(new Option(name.trim() || '#' + (i+1), i)))
      select.selectedIndex = index
      return index
    }
    column('csvDate', /^(?:date|transaction date|txn date|posted date|timestamp|date time)$/)
    const amount = column('csvAmount', /^(?:amount(?: \(inr\))?|value|expense|(?:debit|withdrawal)(?: amount)?|amount inr)$/)
    const type = column('csvType', /^(?:type|transaction type|txn type|income\/expense|dr\/cr)$/)
    const signed = table.rows.some(row => /^₹?\s*-/.test(row[amount]?.trim()))
    $('csvMode').value = type >= 0 ? 'type' : signed ? 'negative' : 'positive'
    $('csvFormat').value = 'dmy'
    $('csvFields').hidden = false
    review()
  }
  $('csvFields').onchange = review
  file.onchange = async () => {
    const input = file.files[0]
    if (!input) return
    reset()
    if (input.size > 2 * 1024 * 1024) return report(new Error('size'))
    selected = input
    try {
      const text = await input.text()
      if (selected === input && dialog.open) load(text)
    } catch (error) {
      if (selected === input) report(error)
    }
  }
  $('sampleCsv').onclick = () => {
    reset()
    const today = indiaDate.format(Date.now())
    load('Date,Amount,Type\n' + today + ',2200,Expense\n' + today + ',650,Debit\n' + today + ',5000,Income')
  }
  $('applyCsv').onclick = () => {
    if (!pending?.count) return
    const {week, paise} = pending
    if (week !== weekStart()) {
      reset()
      $('csvError').textContent = copy.stale
      return
    }
    save(JSON.stringify({week, paise}))
  }
  $('exportCsv').onclick = () => {
    const link = document.createElement('a')
    link.download = 'VaaniPay-demo-' + indiaDate.format(Date.now()) + '.csv'
    link.href = URL.createObjectURL(new Blob([paymentsCsv(state().entries)], {type:'text/csv;charset=utf-8'}))
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return function refresh({lang, close, paise, trackerInvalid, corrupt, entries}) {
    copy = trackerCopy[lang]
    document.querySelectorAll('[data-tracker]').forEach(el => { el.textContent = copy[el.dataset.tracker] })
    $('closeTracker').setAttribute('aria-label', close)
    $('trackerBadge').textContent = paise === null ? '' : money(paise / 100)
    $('trackerSaved').hidden = paise === null && !trackerInvalid
    $('budgetTracker').hidden = $('trackerScope').hidden = paise === null
    $('weekSpentLabel').textContent = paise === null ? '' : ' · ' + copy.local
    $('externalSpent').textContent = money(Math.ceil(paise / 100))
    $('trackerValue').textContent = trackerInvalid ? '—' : $('trackerBadge').textContent
    $('exportCsv').disabled = corrupt || !entries.some(e => e.status === 'paid')
  }
}
