import {checkRecipient, contacts, liteLimit} from './budget.mjs'
import {languages} from './language.mjs'
import {payeeCopy, spokenNames} from './payee-copy.mjs'
import {homeCopy} from './home-copy.mjs'
import {labelHome} from './start.mjs'
import {initQr} from './qr.mjs'

export function initHome({$, navigate, amount, startTransfer}) {
  const directory = $('directory'), query = $('query'), sheet = $('amountSheet')
  const field = $('transfer'), big = $('largeText')
  let lang, copy, idOnly = false
  for (const button of document.querySelectorAll('[data-page]'))
    button.onclick = () => navigate(button.dataset.page)
  for (const button of document.querySelectorAll('[data-dismiss]'))
    button.onclick = () => button.closest('dialog').close()

  big.checked = document.documentElement.classList.contains('large')
  big.onchange = () => {
    document.documentElement.classList.toggle('large', big.checked)
    try { localStorage.setItem('vaanipay.large', String(big.checked)) } catch {}
  }
  $('weekRow').onclick = () => $('editWeek').click()
  $('profileSample').onclick = () => $('liteSample').click()
  $('liteSample').onclick = () => startTransfer(0, 250)
  for (const id of ['Scan','Ask','Note'])
    $('manual' + id).onclick = () => $(id.toLowerCase()).click()

  function openAmount(payee, value = '', category = null) {
    $('amountPerson').textContent = contacts[payee].name
    $('amountId').textContent = contacts[payee].id
    $('amountFace').dataset.face = payee
    field.value = value
    field.oninput = () => field.removeAttribute('aria-invalid')
    field.oninput()
    $('amountForm').onsubmit = event => {
      event.preventDefault()
      const rupees = amount(field)
      if (!rupees || rupees > liteLimit) {
        field.setAttribute('aria-invalid','true')
        field.focus()
        field.select()
        return
      }
      sheet.close()
      startTransfer(payee, rupees, category)
    }
    sheet.showModal()
    field.focus()
    field.select()
  }

  function contactButton(i, compact) {
    const person = contacts[i]
    const button = document.createElement('button')
    const face = document.createElement('i')
    face.className = 'portrait'
    face.dataset.face = i
    const label = document.createElement('span')
    label.textContent = compact ? person.name.split(' ')[0] : person.name
    if (!compact) {
      const id = document.createElement('small')
      id.textContent = person.id
      label.append(id)
    }
    button.setAttribute('aria-label', person.name + ' · ' + person.id)
    button.append(face, label)
    button.onclick = () => {
      directory.close()
      openAmount(i)
    }
    return button
  }
  function filter() {
    const key = query.value.trim().toLowerCase().normalize()
    const list = $('matches')
    list.replaceChildren()
    contacts.forEach(({name, id}, i) => {
      const match = idOnly || key.includes('@') ? id.startsWith(key)
        : [name, id, spokenNames[lang]?.[i]].some(s => s?.toLowerCase().normalize().includes(key))
      if (match) list.append(contactButton(i, false))
    })
    const similar = contacts.some((_,i) => checkRecipient(i, key) === 'lookalike')
    $('noMatch').textContent = list.childElementCount ? ''
      : similar ? payeeCopy[lang].lookalike : copy.empty
  }
  query.oninput = filter
  for (const id of ['contacts','seeAll','profilePeople','find','byId']) $(id).onclick = () => {
    idOnly = id === 'byId'
    $('directoryLabel').textContent = idOnly ? copy.upi : copy.saved
    query.placeholder = idOnly ? contacts[0].id : contacts[0].name + ' · ' + contacts[0].id
    query.setAttribute('aria-label', idOnly ? copy.upi : copy.search)
    query.value = ''
    filter()
    directory.showModal()
    if (idOnly || id === 'find') query.focus()
  }
  $('qrChoose').onclick = () => $('qrFile').click()
  initQr({$, copy:() => copy, openAmount})
  $('people').append(...contacts.map((_,i) => contactButton(i, true)))

  function refresh(locale, page, left) {
    lang = locale
    copy = homeCopy[lang]
    const t = languages[lang]
    labelHome(lang)
    for (const el of document.querySelectorAll('#tabs [data-page]')) {
      if (el.dataset.page === (page === 'manual' ? 'wallet' : page)) el.setAttribute('aria-current','page')
      else el.removeAttribute('aria-current')
    }
    $('weekRowTotal').textContent = copy.left.replace('{amount}',left)
    $('liteSample').title = copy.trySample
    for (const el of document.querySelectorAll('.close,.top button')) el.setAttribute('aria-label', t.cancel)
    $('receiptBack').setAttribute('aria-label', t.done)
  }
  return {refresh, openAmount}
}
