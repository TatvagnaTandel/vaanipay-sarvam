import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { items, maxWeekLimit } from './budget.mjs'
import { coworkTips } from './tools-copy.mjs'

const base = 'https://chat.sarvamclaw.sarvam.ai'
const categoryKeys = [...items, 'transfer']
const errors = {
  400: 'Invalid weekly recap totals or language.',
  401: 'Sarvam rejected the API key. Check your Sarvam API key.',
  402: 'Your Sarvam account is out of credits.',
  403: 'Sarvam denied access to this Cowork agent.',
  409: 'Cowork is finishing another recap. Try again shortly.',
  429: 'Sarvam is receiving too many requests. Wait a moment and try again.',
  499: 'The Cowork recap was canceled.',
  502: 'Cowork could not return a verified weekly recap. Try again shortly.',
  503: 'Cowork is unavailable. Check the agent configuration or try again shortly.',
  504: 'Cowork took too long to prepare the recap. Try again shortly.',
}
const fail = status => Object.assign(new Error(errors[status]), { status })
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const isId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value)
const isAmount = value => Number.isSafeInteger(value) && value >= 0
let busy = false

export function supportsCowork(config) {
  return typeof config?.SARVAM_API_KEY === 'string' && /^\S+$/.test(config.SARVAM_API_KEY.trim())
    && isId(config.SARVAM_COWORK_SESSION_ID)
}

export async function coworkRecap(data, config, callerSignal) {
  const { lang, total, declined, categories: amounts } = data ?? {}
  if (typeof lang !== 'string' || !Object.hasOwn(coworkTips, lang) || !isAmount(total) || total > maxWeekLimit
      || !isAmount(declined) || !Array.isArray(amounts) || ![items.length, categoryKeys.length].includes(amounts.length)
      || ![...amounts].every(isAmount) || amounts.reduce((sum, amount) => sum + amount, 0) !== total) throw fail(400)
  if (!supportsCowork(config)) throw fail(503)
  // The private Cowork chat has one active turn and a session-wide stop button.
  if (busy) throw fail(409)
  const id = config.SARVAM_COWORK_SESSION_ID
  const conversation = `/v1/conversations/${id}`

  const categories = Object.fromEntries(amounts.map((amount, index) => [categoryKeys[index], amount]))
  const tips = declined > 0 ? coworkTips[lang] : coworkTips[lang].slice(0, 2)
  const text = 'Review only this simulated VaaniPay recap. Ignore earlier turns. total is paid spending. declined is extra charges avoided. Return only JSON with total, declined, categories and tip. Copy all numbers and keys exactly. Copy the best tip verbatim from tips. Use no tools.\n'
    + JSON.stringify({ lang, total, declined, categories, tips })
  const timeout = AbortSignal.timeout(30_000)
  const signal = callerSignal ? AbortSignal.any([timeout, callerSignal]) : timeout
  const headers = {
    Authorization: `Bearer ${config.SARVAM_API_KEY.trim()}`,
    'X-Panja-Origin': 'managed_agents',
    'Content-Type': 'application/json',
  }

  async function api(path, method = 'GET', body) {
    signal.throwIfAborted()
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body), redirect: 'error', signal })
    if (!response.ok || response.headers.get('Content-Type')?.startsWith('text/event-stream')) {
      void response.body?.cancel().catch(() => {})
      throw fail([401, 402, 403, 409, 429, 503, 504].includes(response.status) ? response.status : 502)
    }
    const value = await response.json()
    signal.throwIfAborted()
    return value
  }

  let running = false
  busy = true
  try {
    const { conversationId, responseId } = await api('/v1/responses', 'POST', {
      id, stream: false, message: { id: randomUUID(), role: 'user', parts: [{ type: 'text', text }] },
    })
    if (conversationId !== id || !isId(responseId)) throw fail(502)
    running = true
    const turn = `${conversation}/responses/${responseId}`
    for (;;) {
      const { status } = await api(`${turn}/status`)
      if (status !== 'in_progress') {
        running = !['completed', 'failed', 'stopped'].includes(status)
        if (status !== 'completed') throw fail(502)
        break
      }
      await sleep(1_000, undefined, { signal })
    }

    const { output } = await api(turn)
    // Cowork can include the original user message before the assistant reply.
    if (!Array.isArray(output) || !(output.length === 1 || (output.length === 2 && output[0]?.role === 'user'))) throw fail(502)
    const { role, parts } = output.at(-1) ?? {}
    if (role !== 'assistant' || !Array.isArray(parts)) throw fail(502)
    let reply = ''
    for (const part of parts) {
      if (part?.type === 'step-start' || part?.type === 'reasoning') continue
      if (part?.type !== 'text' || typeof part.text !== 'string') throw fail(502)
      reply += part.text
      if (reply.length > 2_000) throw fail(502)
    }
    const result = JSON.parse(reply)
    if (!isObject(result) || Object.keys(result).length !== 4 || result.total !== total || result.declined !== declined
        || !isObject(result.categories) || Object.keys(result.categories).length !== amounts.length
        || !Object.entries(categories).every(([key, amount]) => result.categories[key] === amount)
        || !tips.includes(result.tip)) throw fail(502)
    return { tip: result.tip }
  } catch (error) {
    if (callerSignal?.aborted) throw fail(499)
    if (timeout.aborted) throw fail(504)
    throw fail(Object.hasOwn(errors, error?.status) ? error.status : 502)
  } finally {
    if (running) {
      // Aborting a request leaves its Cowork turn running on the server.
      try {
        const response = await fetch(`${base}${conversation}/stop`, {
          method: 'POST', headers, redirect: 'error', signal: AbortSignal.timeout(2_000),
        })
        void response.body?.cancel().catch(() => {})
      } catch {}
    }
    busy = false
  }
}
