import {homeCopy} from './home-copy.mjs'
import {languages} from './language.mjs'
import {liteCopy} from './lite-copy.mjs'

const $ = id => document.getElementById(id)
export const android = location.hostname === 'appassets.androidplatform.net'
export const languageCode = code => code === 'od' ? 'or' : code
export let initialLanguage = 'en'
try {
  const saved = localStorage.getItem('vaanipay.lang')
  if (Object.hasOwn(languages, saved)) initialLanguage = saved
  document.documentElement.classList.toggle('large', localStorage.getItem('vaanipay.large') === 'true')
} catch {}

function drawSignal() {
  const ns = 'http://www.w3.org/2000/svg'
  const wave = document.createElementNS(ns, 'svg')
  wave.setAttribute('viewBox','0 0 199 146')
  for (let n = 0; n < 48; n++) {
    const path = document.createElementNS(ns, 'path')
    path.setAttribute('opacity', 0.45 + n * 0.011)
    path.setAttribute('d', `M0 ${68+n*.25} C20 ${25+n*2.1} 38 ${116-n*1.3} 56 ${72-n*.16} C79 ${5+n*2.95} 104 ${8+n*2.74} 130 ${73-n*.4} S163 ${134-n*2.4} 199 ${77+n*.05}`)
    wave.append(path)
  }
  for (const node of document.querySelectorAll('.signal')) node.append(wave.cloneNode(true))
}

let displayedLanguage
export function labelHome(lang) {
  if (displayedLanguage === lang) return
  displayedLanguage = lang
  const copy = homeCopy[lang]
  document.documentElement.lang = languageCode(lang) + '-IN'
  $('localeName').textContent = languages[lang].name
  $('myProfile').setAttribute('aria-label', copy.profile)
  for (const el of document.querySelectorAll('[data-home]')) el.textContent = copy[el.dataset.home]
  $('tabs').querySelector('[data-lite=home]').textContent = liteCopy[lang].home
  $('tabs').querySelector('[data-text=history]').textContent = languages[lang].history
}

// The first paint only needs saved display preferences. app.mjs enables actions
// after it has validated the wallet and installed the handlers.
if (!android) {
  labelHome(initialLanguage)
  drawSignal()
  document.body.dataset.screen = 'home'
  $('front').hidden = $('handsFree').hidden = $('tabs').hidden = false
  if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
    const rows = [$('find'), document.querySelector('.hero'), $('shortcuts'),
      document.querySelector('.directoryTitle'), $('people'), $('weekRow'), $('tabs')]
    rows.forEach((row, i) => row.animate(
      [{opacity:0, transform:'translateY(5px)'}, {opacity:1, transform:'none'}],
      {duration:155, delay:i * 32, easing:'ease-out', fill:'backwards'}
    ))
  }
}
