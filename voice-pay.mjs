import {available, contacts, liteOrder, liteReply, liteSpeech, summaryText, wallet} from './budget.mjs'
import {liteCopy} from './lite-copy.mjs'
import {languages} from './language.mjs'
import {listenTurn} from './listen-turn.mjs'
import {post} from './assistant.mjs'

export function initVoicePay({$, money, stopVoice, state, record}) {
  const dialog = $('lite')
  let session
  $('handsFree').hidden = false
  $('liteContacts').textContent = contacts.map(c => c.name).join(' · ')
  $('voicePay').onclick = $('retryLite').onclick = start
  $('stopLite').onclick = () => dialog.close()
  dialog.onclose = () => { if (!dialog.open) session?.abort() }
  document.addEventListener('visibilitychange', () => { if (document.hidden && dialog.open) dialog.close() })
  window.addEventListener('pagehide', () => { if (dialog.open) dialog.close() })

  async function start() {
    const checkout = state()
    if (checkout.corrupt || document.hidden) return
    stopVoice()
    session?.abort()
    const controller = new AbortController()
    session = controller
    const {signal} = controller
    const {lang, balance} = checkout
    const before = available(checkout)
    const copy = liteCopy[lang], t = languages[lang]
    const prompt = $('litePrompt')
    let audio, paid = false, finished = false
    function active() {
      if (!dialog.open || document.hidden) controller.abort()
      signal.throwIfAborted()
    }
    function status(mode) {
      $('liteState').dataset.mode = mode
      $('liteStatus').textContent = copy[mode] ?? t[mode] ?? ''
    }
    async function say(data) {
      active()
      prompt.textContent = data.summary ? summaryText(data) : liteSpeech(data)
      status('loading')
      const wav = await post('/voice', data, signal)
      const buffer = await audio.decodeAudioData(await wav.arrayBuffer())
      active()
      status('speaking')
      const source = audio.createBufferSource()
      source.buffer = buffer
      source.connect(audio.destination)
      await new Promise((resolve, reject) => {
        const abort = () => reject(signal.reason)
        signal.addEventListener('abort', abort, {once:true})
        source.onended = () => {
          signal.removeEventListener('abort', abort)
          resolve()
        }
        source.start()
      })
    }
    async function hear() {
      active()
      status('working')
      const clip = await listenTurn(signal, () => {
        active()
        status('listening')
        const cue = audio.createOscillator(), volume = audio.createGain()
        cue.frequency.value = 740
        volume.gain.value = 0.09
        volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.1)
        cue.connect(volume).connect(audio.destination)
        cue.start()
        cue.stop(audio.currentTime + 0.1)
      })
      active()
      status('working')
      const {text} = await post('/hear', clip, signal, {'X-Language':lang, 'X-Mode':'purchase'})
      active()
      return text
    }
    const message = stage => ({lang, lite:true, stage})
    async function finish(data) {
      finished = true
      $('liteProjection').hidden = true
      await say(data)
    }

    $('liteHelp').hidden = false
    $('liteDetails').hidden = $('retryLite').hidden = $('liteProjection').hidden = true
    prompt.textContent = copy.ready
    $('liteExample').textContent = '“' + copy.example + '”'
    $('liteBalance').textContent = money(before)
    $('stopLite').textContent = copy.stop
    if (!dialog.open) dialog.showModal()
    $('stopLite').focus()
    try {
      audio = new AudioContext()
      signal.addEventListener('abort', () => audio.close(), {once:true})
      await audio.resume()
      // Allow a balance question or a correction, then stop after one payment attempt.
      for (let turn = 0; turn < 3; turn++) {
        const text = await hear()
        if (liteReply(text, lang) === 'cancelled') return await finish(message('cancelled'))
        prompt.textContent = '“' + text + '”'
        const order = await post('/order', {text}, signal)
        active()
        if (order.intent === 'cancel') return await finish(message('cancelled'))
        if (order.intent === 'available' || order.intent === 'spent') {
          const total = order.intent === 'spent' ? wallet - balance : before
          const answer = {lang, summary:order.intent, category:null, total}
          if (turn === 2) return await finish(answer)
          await say(answer)
          continue
        }
        const data = liteOrder(order, checkout)
        if (data.stage === 'invalid' && turn < 2) {
          prompt.textContent += ' ' + copy.invalid
          continue
        }
        if (!data.lite) return await finish(message(data.stage))
        $('liteHelp').hidden = true
        $('liteDetails').hidden = false
        $('liteAmount').textContent = money(data.cost)
        $('liteName').textContent = contacts[data.payee].name
        $('liteId').textContent = data.upi
        if (data.stage !== 'check') return await finish(data)
        $('liteAfter').textContent = money(before - data.cost)
        $('liteProjection').hidden = false
        await say(data)
        const expires = performance.now() + 30_000
        const reply = liteReply(await hear(), lang)
        if (reply !== 'confirm') return await finish(message(reply))
        active()
        if (performance.now() > expires || JSON.stringify(checkout) !== JSON.stringify(state()))
          return await finish(message('unclear'))
        if (!record(data)) return await finish(message('failed'))
        paid = true
        $('liteBalance').textContent = money(before - data.cost)
        $('stopLite').textContent = t.done
        return await finish({...data, stage:'paid'})
      }
    } catch {
      if (signal.aborted) return
      if (!finished) {
        prompt.textContent = copy.failed
        if (audio?.state === 'running') await say(message('failed')).catch(() => {})
      }
    } finally {
      if (!signal.aborted && dialog.open) {
        $('liteProjection').hidden = true
        status(paid ? 'received' : 'done')
        $('stopLite').textContent = t.done
        $('retryLite').hidden = paid
      }
      controller.abort()
    }
  }
}
