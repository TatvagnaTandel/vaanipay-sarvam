import {available, liteReply, liteSpeech, summaryText, wallet} from './budget.mjs'
import {liteCopy} from './lite-copy.mjs'
import {homeCopy} from './home-copy.mjs'
import {languages} from './language.mjs'
import {listenTurn} from './listen-turn.mjs'
import {post} from './assistant.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

// Playback must finish, not just start, before a reply can authorize the demo.
async function say(data, audio, signal, onStart) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(60_000)])
  const clip = await post('/voice', data, deadline)
  const buffer = await audio.decodeAudioData(await clip.arrayBuffer())
  deadline.throwIfAborted()
  if (audio.state !== 'running' || !buffer.length) throw new Error('Voice playback unavailable')
  const source = audio.createBufferSource()
  source.buffer = buffer
  source.connect(audio.destination)
  await new Promise((resolve, reject) => {
    const abort = () => {
      reject(deadline.reason)
      source.stop()
    }
    source.onended = () => {
      deadline.removeEventListener('abort', abort)
      resolve()
    }
    source.start()
    deadline.addEventListener('abort', abort, {once:true})
    onStart?.()
  })
  deadline.throwIfAborted()
}

function tone(audio) {
  const cue = audio.createOscillator(), volume = audio.createGain()
  cue.frequency.value = 740
  volume.gain.value = 0.09
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.1)
  cue.connect(volume).connect(audio.destination)
  cue.start()
  cue.stop(audio.currentTime + 0.1)
}

export function initVoicePay({$, stopVoice, state, request, approve, home}) {
  const dialog = $('lite'), review = $('review'), receipt = $('receipt')
  const prompt = $('litePrompt'), status = $('liteStatus'), heard = $('liteHeard')
  const orbit = $('orbit'), halo = $('halo'), demo = $('voiceDemo')
  let session
  $('handsFree').hidden = false
  $('voicePay').onclick = () => start(false)
  $('confirmVoice').onclick = () => start(true)
  demo.onclick = () => {
    if (!session || demo.hidden) return
    stop()
    $('tryOver').click()
  }

  function level(value) {
    orbit.style.transform = 'scale(' + (1 + 0.16 * value) + ')'
    halo.style.transform = 'scale(' + (1 + 0.22 * value) + ')'
    halo.style.opacity = String(Math.min(1, value * 1.45))
  }
  function stop() {
    if (!session) return
    session.abort()
    session = undefined
    demo.hidden = true
    level(0)
    dialog.close()
    review.close()
    receipt.close()
  }
  for (const sheet of [dialog, review, receipt]) {
    sheet.addEventListener('cancel', stop)
    sheet.addEventListener('close', () => {
      if (!dialog.open && !review.open && !receipt.open) stop()
    })
  }
  function leave() {
    stop()
    review.close()
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave() })
  window.addEventListener('pagehide', leave)

  async function start(replyOnly) {
    const checkout = state()
    if (session || checkout.corrupt || document.hidden || replyOnly !== review.open) return
    stopVoice()
    session = new AbortController()
    const {signal} = session
    const channel = {}
    const {lang, balance, personality} = checkout, copy = liteCopy[lang], t = languages[lang]
    const speak = (data, onStart) => say({...data, personality}, channel.audio, signal, onStart)
    async function offerDemo() {
      await wait(2000)
      if (signal.aborted) return
      demo.hidden = false
      // Give even a short first request time to show a tappable question.
      await wait(1500)
    }
    function releaseMic() {
      channel.stream?.getTracks().forEach(track => track.stop())
      channel.stream = null
    }
    signal.addEventListener('abort', () => {
      releaseMic()
      channel.audio?.close().catch(() => {})
    }, {once:true})

    function show() {
      if (!dialog.open) dialog.showModal()
      dialog.scrollTop = 0
    }
    async function hear(payment) {
      signal.throwIfAborted()
      const confirming = Boolean(payment), blocked = payment?.stage === 'blocked'
      dialog.dataset.phase = 'listen'
      $('confirmFace').hidden = !confirming
      $('liteHint').hidden = confirming
      if (confirming) $('confirmFace').dataset.face = $('sendFace').dataset.face
      $('liteTitle').textContent = blocked ? copy.changeAmount : confirming ? homeCopy[lang].byVoice : homeCopy[lang].payVoice
      status.textContent = copy.working
      prompt.textContent = !confirming ? copy.ready : blocked ? copy.retryAmount :
        copy.prompt + (payment.canRevise ? ' ' + copy.editHint : '')
      heard.textContent = confirming ? $('sendTo').textContent + ' · ' + $('sendAmount').textContent : '“' + copy.example + '”'
      $('liteError').textContent = ''
      show()
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(30_000)])
      let clip
      try {
        channel.audio ??= new AudioContext()
        clip = await listenTurn(deadline, audio => {
          status.textContent = copy.listening
          dialog.dataset.phase = 'listening'
          tone(audio)
        }, {channel, onLevel:value => { if (!signal.aborted) level(value) }})
      } catch (error) {
        // The checkout demo also works without microphone access.
        if (!confirming && !deadline.aborted && dialog.dataset.phase === 'listen') {
          releaseMic()
          status.textContent = copy.unpaid
          prompt.textContent = copy.failed
          heard.textContent = ''
          $('liteHint').hidden = true
          await Promise.race([wait(8000), new Promise(resolve => deadline.addEventListener('abort', resolve, {once:true}))])
        }
        throw error
      }
      deadline.throwIfAborted()
      dialog.dataset.phase = 'working'
      status.textContent = copy.working
      const reply = await post('/hear', clip, deadline, {'X-Language':lang, 'X-Mode':confirming ? 'reply' : 'order'})
      deadline.throwIfAborted()
      if (!dialog.open || document.hidden || !reply.text?.trim()) throw new Error('Missing voice turn')
      heard.textContent = '“' + reply.text + '”'
      return reply
    }

    async function result(stage, summary) {
      releaseMic()
      review.close()
      dialog.dataset.phase = 'result'
      const data = summary ?? {lang, lite:true, stage}
      status.textContent = summary ? t[summary.summary] : copy.unpaid
      prompt.textContent = summary ? summaryText(data) : liteSpeech(data)
      $('confirmFace').hidden = true
      show()
      if (stage !== 'failed') {
        try { await speak(data) }
        catch { if (!signal.aborted) $('liteError').textContent = t.error }
      }
    }

    async function firstOrder() {
      const offer = offerDemo()
      for (let attempt = 0; attempt < 2; attempt++) {
        let text
        try {
          text = (await hear()).text
        } catch (error) {
          if (error.code !== 'NO_SPEECH' && error.status !== 422) throw error
        } finally {
          await offer
          if (!signal.aborted) demo.hidden = true
        }
        signal.throwIfAborted()
        if (text && liteReply(text, lang) === 'cancelled') return {intent:'cancel'}
        const order = text && await post('/order', {text}, AbortSignal.any([signal, AbortSignal.timeout(30_000)]))
        signal.throwIfAborted()
        if (order && order.intent !== 'unsupported') return {...order, text}
        if (attempt === 0) {
          status.textContent = copy.again
          prompt.textContent = copy.invalid
          dialog.dataset.phase = 'working'
          await speak({lang, lite:true, stage:'invalid'})
          await wait(250)
        }
      }
      return {intent:'unsupported'}
    }

    async function run() {
      let data = checkout.review
      if (replyOnly) {
        review.classList.add('spoken')
        channel.audio = new AudioContext()
        await channel.audio.resume()
        // Use the spoken confirmation cue even for a manual purchase. Its receipt keeps the original route.
        if (!data.lite) data = {...data, lite:true, stage:'check'}
      } else {
        const order = await firstOrder()
        if (!dialog.open || document.hidden) return
        if (order.intent === 'cancel') return result('cancelled')
        if (order.intent === 'available' || order.intent === 'spent') {
          const total = order.intent === 'spent' ? wallet - balance : available(checkout)
          return result(null, {lang, summary:order.intent, category:null, total})
        }
        if (order.intent !== 'pay') return result('invalid')
        data = request(order.payee, order.amount, order.category, order.text)
      }
      for (;;) {
        signal.throwIfAborted()
        if (!data?.price || !review.open) return result(data?.stage ?? 'failed')
        dialog.close()
        await speak(data, () => { $('voiceProgress').textContent = copy.speaking })
        if (data.stage !== 'check' && !data.canRevise) return
        // Leave a quiet gap so the prompt's tail cannot become the reply.
        await wait(250)
        if (!review.open || document.hidden) return
        const {text, correction} = await hear(data)
        signal.throwIfAborted()
        if (!review.open || document.hidden) return
        const reply = liteReply(text, lang)
        if (reply === 'cancelled') return result('cancelled')
        if (reply === 'confirm' && data.stage === 'check') break
        if (!data.canRevise || !Number.isInteger(correction)) return result('unclear')
        // A revision preserves the recipient and goes through a fresh review and readback.
        data = request(data.payee, correction, data.category, text)
      }
      releaseMic()
      dialog.close()
      const paid = approve()
      if (!paid) return result('unclear')
      try { await speak(paid) }
      catch { if (!signal.aborted) $('receiptError').textContent = t.error }
    }

    try {
      await run()
    } catch {
      if (!signal.aborted && !document.hidden && (dialog.open || review.open)) await result('failed')
    } finally {
      if (!signal.aborted) {
        releaseMic()
        await wait(3000)
        if (!signal.aborted) {
          stop()
          home()
        }
      }
    }
  }
}
