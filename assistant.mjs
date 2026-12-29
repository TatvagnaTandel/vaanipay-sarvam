import {available, checkRecipient, dailyPace, items, preview, prices, recap, rent, spentThisWeek, summaryText, weekMs} from './budget.mjs'
import {languages} from './language.mjs'
import {toolsCopy} from './tools-copy.mjs'
import {liteCopy} from './lite-copy.mjs'
import {startCall} from './call.mjs'

const insightKeys = ['mostSpent', 'todayBudget', 'weekTrend', 'skipPurchase', 'shoesBudget']
const questionKey = text => text.toLowerCase().replace(/[?？]+$/u, '').trimEnd()

export function insightText(key, data, entries, money, now = Date.now()) {
  const {lang} = data
  const t = languages[lang], copy = toolsCopy[lang], lite = liteCopy[lang]
  switch (key) {
    case 'mostSpent': {
      const {categories} = recap(entries, now)
      const most = Math.max(...categories)
      const leaders = categories.flatMap((total, i) => most && total === most ? [t.categories[i] ?? lite.transfer] : [])
      return [t.demo, copy.recap, leaders.join(', ') || copy.paidTotal, money(most)].join(' · ')
    }
    case 'todayBudget': {
      const left = available(data)
      return lite.weekLeft + ' ' + money(left) + ' · ' + copy.dailyPace + ' ' + money(dailyPace(left, now))
    }
    case 'weekTrend': {
      const current = spentThisWeek(entries, now)
      const previous = spentThisWeek(entries, now - weekMs)
      const change = current - previous
      return [t.demo, copy.paidTotal, copy.currentWeek + ' ' + money(current), copy.previousWeek + ' ' + money(previous),
        copy.weekChange + ' ' + (change ? (change < 0 ? '−' : '+') : '') + money(Math.abs(change))].join(' · ')
    }
    case 'skipPurchase': {
      if (!data.price) return t.invalid
      const blocked = data.cost && preview(data).blocked
      return [t.price + ' ' + money(data.price), copy.ifSkip + ' ' + money(available(data)), blocked && t.blocked]
        .filter(Boolean).join(' · ')
    }
    case 'shoesBudget': {
      const category = items.indexOf('shoes')
      return summaryText({summary:'affordability', price:prices[category], total:available(data), category, lang})
    }
  }
}

export async function post(path, data, signal, headers = {}) {
  const binary = data instanceof Blob
  const response = await fetch(path, {method:'POST', signal,
    headers:{'Content-Type':binary ? data.type : 'application/json', ...headers},
    body:binary ? data : JSON.stringify(data)})
  if (!response.ok) throw Object.assign(new Error(await response.text()), {status:response.status})
  return path === '/dub' || path === '/voice' ? response.blob() : response.json()
}

export function initAssistant({$, money, amount, stopVoice, play, state, apply}) {
  const dialog = $('assistant')
  const prompt = $('prompt')
  const insights = $('insights')
  const insightResult = $('insightResult')
  let t, copy, mode, pending, microphone, answer, recorder, timer, callEnabled = false
  let week, dub, dubUrl, directReading = false, cowork

  $('tools').hidden = false
  fetch('/capabilities').then(r => r.json()).then(result => {
    callEnabled = result.call
    $('callPanel').hidden = mode !== 'ask' || !callEnabled
    $('coworkPanel').hidden = !result.cowork
  }).catch(() => {})

  function status(message = '') {
    $('toolStatus').textContent = message
  }

  function clearAnswer() {
    stopVoice()
    status()
    insightResult.textContent = ''
    answer = null
    $('backToInput').hidden = $('answer').hidden = true
    $('scanForm').hidden = mode !== 'scan'
    $('askForm').hidden = mode === 'scan'
    $('assistantTitle').textContent = copy[mode]
    $('translation').hidden = true
  }

  function busy(working, except) {
    $('askForm').classList.toggle('talking', working && except === 'call')
    for (const el of dialog.querySelectorAll('button, input, textarea, select')) {
      if (el.id !== 'closeAssistant' && el.id !== except) el.disabled = working
    }
    $('sendQuestion').disabled = working || !prompt.value.trim()
  }

  function stopRecording() {
    clearTimeout(timer)
    if (!recorder) return
    if (recorder.state !== 'inactive') recorder.stop()
    recorder.stream.getTracks().forEach(track => track.stop())
    recorder = null
  }

  function cancel() {
    pending?.abort()
    pending = microphone = null
    stopRecording()
    stopVoice()
  }
  function close() {
    cancel()
    dialog.close()
  }
  dialog.oncancel = cancel
  dialog.onclose = () => { if (!dialog.open) cancel() }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return
    $('dubAudio').pause()
    if (microphone) {
      microphone.abort()
      stopRecording()
    }
  })

  async function run(action, except) {
    const controller = new AbortController()
    pending = controller
    if (except === 'record' || except === 'call') microphone = controller
    busy(true, except)
    status(copy.working)
    try {
      await action(controller.signal)
    } catch (error) {
      const fallback = except === 'call' ? copy.callError : copy.unavailable
      if (!controller.signal.aborted) status(t === languages.en ? error.message : fallback)
    } finally {
      if (pending === controller) {
        pending = microphone = null
        stopRecording()
        busy(false)
        $('recordLabel').textContent = copy.record
        $('call').textContent = copy.call
        if (controller.signal.aborted) status()
        if (!$('answer').hidden) {
          if (!$('draft').hidden) validateDraft()
          if ($('backToInput').hidden) {
            $('askForm').hidden = $('scanForm').hidden = true
            $('backToInput').hidden = false
            $('assistantTitle').textContent = $('draft').hidden ? copy.ask : copy.review
            $('original').textContent = mode === 'scan' ? '' : prompt.value.trim()
            $('backToInput').focus()
            dialog.scrollTop = 0
          } else if (!$('translation').hidden) {
            $('translation').scrollIntoView({block:'nearest'})
          }
        }
      }
    }
  }

  for (const id of ['ask','note','scan']) $(id).onclick = () => {
    mode = id
    clearAnswer()
    $('closeAssistant').setAttribute('aria-label', t.cancel)
    $('backToInput').setAttribute('aria-label', copy[id])
    $('examples').hidden = id !== 'ask'
    $('insightHint').hidden = insights.hidden = id !== 'ask'
    insightResult.hidden = id !== 'ask'
    if (id === 'ask') {
      insights.replaceChildren(...insightKeys.map(key => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = copy[key]
        button.onclick = () => {
          clearAnswer()
          showInsight(key, state())
        }
        return button
      }))
    }
    $('image').value = ''
    $('fileName').textContent = ''
    $('upload').hidden = true
    $('compareModels').checked = false
    $('promptLabel').textContent = id === 'note' ? copy.onlyNotes : copy.question
    prompt.placeholder = copy.enter
    prompt.value = ''
    $('recordHint').textContent = (id === 'note' ? 'Dictate' : 'Saaras') + ' · ' + copy.minutes
    $('recordLabel').textContent = copy.record
    $('callPanel').hidden = id !== 'ask' || !callEnabled
    $('call').textContent = copy.call
    busy(false)
    dialog.showModal()
    dialog.scrollTop = 0
  }
  $('backToInput').onclick = () => {
    clearAnswer()
    if (mode !== 'scan') prompt.focus()
    dialog.scrollTop = 0
  }
  $('closeAssistant').onclick = close
  prompt.oninput = () => {
    clearAnswer()
    $('sendQuestion').disabled = !prompt.value.trim()
  }
  $('compareModels').onchange = clearAnswer
  for (const button of $('examples').children) {
    button.hidden = ['cheaper', 'spending'].includes(button.dataset.tool)
    button.onclick = () => {
      prompt.value = button.textContent
      prompt.oninput()
      prompt.focus()
    }
  }

  function showInsight(key, {data, entries, corrupt}) {
    insightResult.textContent = corrupt ? t.storageError : insightText(key, data, entries, money)
  }

  $('record').onclick = () => {
    if (recorder) return stopRecording()
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return status(copy.enter)
    clearAnswer()
    run(async signal => {
      $('record').disabled = true
      const stream = await navigator.mediaDevices.getUserMedia({audio:true})
      if (signal.aborted) return stream.getTracks().forEach(track => track.stop())
      const chunks = []
      try {
        const type = ['audio/webm','audio/ogg','audio/mp4'].find(type => MediaRecorder.isTypeSupported(type))
        if (!type) throw new Error(copy.enter)
        recorder = new MediaRecorder(stream, {mimeType:type})
        $('record').disabled = false
        $('recordLabel').textContent = copy.stop
        status(copy.listening)
        await new Promise((resolve, reject) => {
          recorder.ondataavailable = event => chunks.push(event.data)
          recorder.onstop = resolve
          recorder.onerror = () => reject(new Error(copy.enter))
          recorder.start()
          timer = setTimeout(stopRecording, 25_000)
        })
        if (signal.aborted) return
        microphone = null
        stopRecording()
        $('record').disabled = true
        status(copy.working)
        const result = await post('/hear', new Blob(chunks, {type}), signal,
          {'X-Mode':mode === 'note' ? 'note' : 'purchase', 'X-Language':state().data.lang})
        if (signal.aborted) return
        prompt.value = [prompt.value.trim(),result.text].filter(Boolean).join(' ')
        status((result.degraded ? 'Dictate · ' : '') + copy.edit)
      } finally {
        stream.getTracks().forEach(track => track.stop())
      }
    }, 'record')
  }

  $('call').onclick = () => {
    if (pending) return pending.abort()
    const {data, corrupt} = state()
    if (corrupt || !data.price || !data.cost) return status(corrupt ? t.storageError : t.invalid)
    clearAnswer()
    const {price, cost, lang} = data
    const {before, left, blocked, difference, recipient} = preview(data)
    const context = JSON.stringify({simulation:true, price, cost, availableThisWeek:before, left, difference, recipient, blocked, lang})
    $('callPrice').textContent = money(price)
    $('callCost').textContent = money(cost)
    $('callAvailable').textContent = money(before)
    $('callOutcome').textContent = blocked ? t.blocked : liteCopy[lang].after
    $('callOutcome').classList.toggle('declined', blocked)
    $('callLeft').textContent = blocked ? '' : money(left)
    $('call').textContent = copy.stop
    run(async signal => {
      await startCall(post('/call', {}, signal), context, phase => {
        if (!signal.aborted) status(phase === 'connected' ? copy.listening : phase === 'ended' ? '' : copy.working)
      }, signal, lang)
    }, 'call')
  }

  function describe({intent, price, request, category}) {
    if (intent === 'affordability') return [t.categories[category], money(price)].filter(Boolean).join(' · ')
    if (intent === 'purchase') {
      return [price && t.price + ' ' + money(price), request && t.request + ' ' + money(request),
        t.categories[category]].filter(Boolean).join(' · ')
    }
    return {spent:t.spent, available:t.available, checkout:copy.explain, unsupported:copy.unavailable}[intent]
      + (category === null ? '' : ' · ' + t.categories[category])
  }

  $('sendQuestion').onclick = () => {
    clearAnswer()
    const {data, entries, corrupt} = state()
    if (corrupt) return status(t.storageError)
    const text = prompt.value.trim()
    if (!text || text.length > 600) return status(copy.unavailable)
    const key = mode === 'ask' && insightKeys.find(key => questionKey(text) === questionKey(copy[key]))
    if (key) return showInsight(key, {data, entries})
    const compare = $('compareModels').checked
    run(async signal => {
      const {reading, category, second} = await post('/ask', {text,compare}, signal)
      if (signal.aborted) return
      const {intent, price, request} = reading
      if (intent === 'unsupported' || (mode === 'note' && intent !== 'purchase')) return status(mode === 'note' ? copy.onlyNotes : copy.unavailable)
      const lines = ['Sarvam 105B · ' + describe(reading)]
      if (compare) {
        lines.push('Token Factory · ' + (second ? describe(second) : copy.unavailable))
        lines.push(second && JSON.stringify(reading) === JSON.stringify(second) ? copy.agree : copy.disagree)
      }
      $('readings').textContent = lines.join('\n')
      status()
      if (intent === 'purchase') {
        const conflict = reading.category !== null && category !== reading.category
        return showDraft(price, request, conflict ? null : category)
      }
      if (intent === 'affordability') {
        return showAnswer({summary:intent, total:available(data), price, category:reading.category ?? category, lang:data.lang})
      }
      if (intent === 'checkout') {
        if (!data.price || !data.cost) return status(t.invalid)
        showAnswer(data)
      } else {
        const total = intent === 'available' ? available(data) :
          entries.reduce((sum, e) => e.status === 'paid' && (reading.category === null || reading.category === e.category) ? sum + e.cost : sum, 0)
        showAnswer({summary:intent, total, category:reading.category, lang:data.lang})
      }
    })
  }

  $('chooseFile').onclick = () => $('image').click()
  $('image').onchange = () => {
    clearAnswer()
    const file = $('image').files[0]
    $('fileName').textContent = file?.name || ''
    $('upload').hidden = !file || !['image/jpeg','image/png'].includes(file.type) || file.size > 2 * 1024 * 1024
    if (file && $('upload').hidden) status(copy.imageHint)
  }
  $('upload').onclick = () => scan($('image').files[0])
  $('sample').onclick = () => {
    $('image').value = ''
    $('image').onchange()
    scan()
  }
  function scan(file) {
    clearAnswer()
    if (state().corrupt) return status(t.storageError)
    run(async signal => {
      const image = file || await (await fetch('/docs/sample-receipt.png', {signal})).blob()
      const result = await post('/receipt', image, signal)
      if (signal.aborted) return
      $('merchant').value = result.merchant
      $('date').value = result.date
      $('readings').textContent = 'Document AI · ' + copy.review
      status()
      showDraft(result.total, null, result.category)
    })
  }

  function showDraft(price, request, suggested) {
    $('suggestion').replaceChildren(new Option(copy.choose,''))
    t.categories.forEach((name,i) => $('suggestion').add(new Option(name,i)))
    $('suggestion').value = suggested ?? ''
    $('certainty').hidden = false
    $('certainty').textContent = 'Prism · ' + (t.categories[suggested] || copy.unsure)
    $('draftPrice').value = price ?? ''
    $('draftRequest').value = request ?? ''
    $('receiptInfo').hidden = mode !== 'scan'
    $('answer').hidden = $('draft').hidden = $('use').hidden = $('previewOnly').hidden = false
    updateDraft()
  }

  function validateDraft() {
    $('use').disabled = !answer || $('suggestion').value === '' ||
      (mode === 'scan' && (!$('merchant').value.trim() || !$('date').value || !$('date').validity.valid))
    $('sayAnswer').disabled = !answer || ($('suggestion').value === '' && answer.price === answer.cost)
    $('translate').disabled = !answer
  }

  function updateDraft(event) {
    if (event?.target === $('merchant')) $('suggestion').value = ''
    if (event?.target === $('suggestion') || event?.target === $('merchant')) {
      $('certainty').hidden = $('suggestion').value !== ''
      $('certainty').textContent = copy.unsure
    }
    const price = amount($('draftPrice'))
    const cost = $('draftRequest').value.trim() ? amount($('draftRequest')) : price
    stopVoice()
    $('translation').hidden = true
    if (price && cost) {
      const {balance, weekLimit, weekSpent, trackerSpent, lang} = state().data
      showAnswer({price,cost,balance,weekLimit,weekSpent,trackerSpent,lang,category:Number($('suggestion').value)}, true)
    } else {
      answer = null
      $('explanation').textContent = !price && cost ? copy.requestedOnly : t.invalid
      $('math').textContent = ''
      $('translate').hidden = $('sayAnswer').hidden = true
    }
    validateDraft()
  }
  for (const field of $('draft').querySelectorAll('input, select')) field.oninput = updateDraft

  function showAnswer(data, draft = false) {
    answer = data
    $('answer').hidden = $('sayAnswer').hidden = false
    $('previewOnly').hidden = Boolean(data.summary)
    $('draft').hidden = $('use').hidden = !draft
    $('translate').hidden = Boolean(data.summary) || (data.upi !== undefined && checkRecipient(data.payee, data.upi) !== 'matched')
    $('translate').textContent = copy.translate + (data.lang === 'hi' ? ' · हिन्दी → EN' : ' · EN → हिन्दी')
    if (data.summary) {
      $('math').textContent = ''
      $('explanation').textContent = summaryText(data)
      return
    }
    const {speech, left, difference, weekly} = preview(data)
    const start = weekly ? liteCopy[data.lang].weekLimit + ' ' + money(data.weekLimit) + ' − ' + money(data.weekSpent + data.trackerSpent)
      : money(data.balance) + ' − ' + money(rent)
    $('math').textContent = start + ' − ' + money(data.cost)
      + ' = ' + (left < 0 ? '−' : '') + money(Math.abs(left))
    $('explanation').textContent = draft && !difference && !weekly && $('suggestion').value === ''
      ? (left < 0 ? t.over : t.left) + ' · ' + money(Math.abs(left)) : speech
  }
  $('sayAnswer').onclick = () => play(answer, $('sayAnswer'))
  $('translate').onclick = () => {
    stopVoice()
    $('translation').hidden = true
    run(async signal => {
      const {price,cost,balance,weekLimit,weekSpent,trackerSpent,category,lang} = answer
      const result = await post('/translate', {price,cost,balance,weekLimit,weekSpent,trackerSpent,category,lang}, signal)
      if (signal.aborted) return
      status()
      $('translation').lang = result.lang
      $('translation').textContent = result.text
      $('translation').hidden = false
    })
  }
  $('use').onclick = () => {
    if (!answer || $('use').disabled) return
    const draft = {
      category:answer.category, price:answer.price, request:$('draftRequest').value.trim() ? answer.cost : null,
      note:mode === 'scan' ? $('merchant').value.trim() : mode === 'note' ? prompt.value.trim() : '',
      receiptDate:mode === 'scan' ? $('date').value : undefined
    }
    close()
    apply(draft)
  }

  const categoryLabel = i => t.categories[i] ?? liteCopy[state().data.lang].transfer
  $('cowork').onclick = async () => {
    if (cowork) return cowork.abort()
    const controller = new AbortController()
    cowork = controller
    const result = $('coworkStatus')
    $('cowork').textContent = copy.stop
    result.textContent = copy.working
    try {
      const {tip} = await post('/cowork', {...week, lang:state().data.lang}, controller.signal)
      if (controller.signal.aborted) return
      const title = document.createElement('strong')
      title.textContent = copy.coworkResult
      result.replaceChildren(title, tip)
    } catch (error) {
      if (cowork === controller) result.textContent = controller.signal.aborted ? ''
        : t === languages.en ? error.message : copy.coworkError
    } finally {
      if (cowork === controller) {
        cowork = null
        $('cowork').textContent = copy.cowork
      }
    }
  }
  $('copy').onclick = async () => {
    const totals = week.categories.map((n,i) => categoryLabel(i) + ' ' + money(n))
    const note = ['Write a brief summary of this simulated wallet in ' + t.name + '. Use only these figures. Keep declined extras separate from spending.',
      copy.recap, ...totals, copy.paidTotal + ' ' + money(week.total), copy.overcharges + ' ' + money(week.declined)].join('\n')
    $('handoff').value = note
    $('handoff').hidden = false
    try {
      await navigator.clipboard.writeText(note)
      $('weekStatus').textContent = copy.copied
    } catch {
      $('handoff').select()
    }
  }
  $('dub').onclick = async () => {
    if (dubUrl) return $('dubAudio').play().catch(() => {})
    const controller = new AbortController()
    dub = controller
    $('dub').disabled = true
    $('weekStatus').textContent = copy.working
    try {
      const total = week.total
      let blob
      try {
        blob = await post('/dub', {total}, controller.signal)
      } catch (error) {
        if (error.status !== 422 || controller.signal.aborted) throw error
        // Never play a rejected export. Read the original ledger total from a fixed Hindi template.
        blob = await post('/voice', {summary:'hindiRecap', total, category:null, lang:'hi'}, controller.signal)
        if (!controller.signal.aborted) directReading = true
      }
      if (controller.signal.aborted) return
      dubUrl = URL.createObjectURL(blob)
      $('dubAudio').src = dubUrl
      $('dubAudio').hidden = false
      $('dub').textContent = t.replay
      $('weekStatus').textContent = directReading ? copy.directReading : ''
      if (!$('weekly').hidden && !document.hidden) await $('dubAudio').play().catch(() => {})
    } catch (error) {
      if (!controller.signal.aborted) $('weekStatus').textContent = t === languages.en ? error.message : t.error
    } finally {
      if (dub === controller) {
        dub = null
        $('dub').disabled = false
      }
    }
  }

  function refresh(show) {
    const {data, entries} = state()
    t = languages[data.lang]
    copy = toolsCopy[data.lang]
    cowork?.abort()
    cowork = null
    $('coworkStatus').textContent = ''
    $('weekly').hidden = !show
    $('dubAudio').pause()
    $('handoff').hidden = true
    $('handoff').value = ''
    const next = recap(entries)
    if (next.total !== week?.total) {
      dub?.abort()
      dub = null
      if (dubUrl) URL.revokeObjectURL(dubUrl)
      dubUrl = null
      directReading = false
      $('dubAudio').removeAttribute('src')
    }
    week = next
    if (!show) return
    $('weekStatus').textContent = dub ? copy.working : directReading ? copy.directReading : ''
    $('dubAudio').hidden = !dubUrl
    if (dubUrl) $('dub').textContent = t.replay
    $('weekPaid').textContent = money(week.total)
    $('declinedExtra').textContent = money(week.declined)
    $('dub').disabled = !week.total || Boolean(dub)
    $('totals').replaceChildren()
    week.categories.forEach((n,i) => {
      if (!n) return
      const line = document.createElement('div')
      line.className = 'line'
      const total = document.createElement('b')
      total.textContent = money(n)
      line.append(categoryLabel(i),total)
      $('totals').append(line)
    })
  }
  return {refresh}
}
