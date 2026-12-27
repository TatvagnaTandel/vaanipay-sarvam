import {setTimeout as wait} from 'node:timers/promises'

const endpoint = 'https://api.sarvam.ai/doc-ai/v1/job'
const formats = new Map([
  ['image/png', {extension: 'png', signature: [137, 80, 78, 71, 13, 10, 26, 10]}],
  ['image/jpeg', {extension: 'jpg', signature: [255, 216, 255]}],
])
const schema = {
  type: 'object',
  properties: {
    merchant: {type: 'string', description: 'Name of the seller or merchant printed on the receipt'},
    date: {type: 'string', description: 'Date of purchase as YYYY-MM-DD'},
    total: {type: 'number', description: 'Final amount paid, including tax, in INR. Preserve any decimals. Leave empty if the currency is not INR.'},
  },
}
const messages = {
  401: 'Sarvam rejected the API key.',
  402: 'Your Sarvam account is out of credits.',
  403: 'This Sarvam account cannot access Document AI.',
  429: 'Sarvam received too many requests. Try again shortly.',
  503: 'Sarvam Document AI is temporarily unavailable.',
  504: 'Sarvam Document AI took too long to read the receipt.',
}
const invalidResponse = 'Sarvam returned an invalid receipt response.'
const unreadableReceipt = 'Sarvam could not read a merchant, date, and whole-rupee total from the receipt.'

export const receiptMaxBytes = 2 * 1024 * 1024

function fail(status, message) {
  throw Object.assign(new Error(message), {status})
}

async function request(path, apiKey, signal, body) {
  let response
  try {
    response = await fetch(endpoint + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      headers: {'api-subscription-key': apiKey},
      signal,
      body,
    })
  } catch {
    if (signal.aborted) fail(504, messages[504])
    fail(502, 'Could not connect to Sarvam Document AI.')
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => {})
    const status = response.status
    if (Object.hasOwn(messages, status)) fail(status, messages[status])
    if (body && [400, 413, 415, 422].includes(status)) fail(422, 'Sarvam could not open the receipt image.')
    fail(502, invalidResponse)
  }
  const data = await response.json().catch(() => null)
  if (signal.aborted) fail(504, messages[504])
  if (!data) fail(502, invalidResponse)
  return {data, retryAfter: Number(response.headers.get('Retry-After'))}
}

export async function readReceipt(bytes, mime, apiKey) {
  const format = formats.get(mime)
  if (!(bytes instanceof Uint8Array) || !format || !format.signature.every((byte, index) => bytes[index] === byte)) {
    fail(415, 'Use a PNG or JPEG receipt image.')
  }
  if (bytes.length > receiptMaxBytes) fail(413, 'Use a receipt image up to 2 MiB.')
  if (!apiKey) fail(503, 'Add SARVAM_API_KEY to the local .env file, then try again.')

  const form = new FormData()
  form.append('file', new Blob([bytes], {type: mime}), 'receipt.' + format.extension)
  form.set('schema', JSON.stringify(schema))
  form.set('mode', 'basic')
  form.set('language', 'en-IN')
  const signal = AbortSignal.timeout(45_000)
  let job = await request('/extract', apiKey, signal, form)
  const jobId = job.data.job_id
  if (typeof jobId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(jobId)) fail(502, invalidResponse)
  while (job.data.status === 'pending' || job.data.status === 'running') {
    const {retryAfter} = job
    const seconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2
    await wait(Math.min(Math.max(seconds, 1) * 1000, 45_000), undefined, {signal})
      .catch(() => fail(504, messages[504]))
    job = await request('/' + jobId + '/status', apiKey, signal)
  }
  if (['partially_completed', 'failed', 'rejected'].includes(job.data.status)) fail(422, unreadableReceipt)
  if (job.data.status !== 'completed') fail(502, invalidResponse)

  const {data: result} = await request('/' + jobId + '/results', apiKey, signal)
  if (result.status !== 'completed' || result.usage?.pages_total !== 1 || result.usage.pages_succeeded !== 1) {
    fail(422, unreadableReceipt)
  }
  const {merchant, date, total} = result.result ?? {}
  const name = typeof merchant === 'string' ? merchant.trim() : ''
  // shortcut: whole rupees only, expand when checkout can represent paise.
  if (!name || name.length > 100 || name.includes(apiKey) || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name)
    || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || new Date(date).toJSON() !== date + 'T00:00:00.000Z'
    || !Number.isInteger(total) || total < 1 || total > 99999) fail(422, unreadableReceipt)
  return {merchant: name, date, total}
}
