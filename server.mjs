import {createServer} from 'node:http'
import {mkdir, readFile, readdir, stat, unlink, writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {homedir, tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseEnv} from 'node:util'
import {preview, items, summaryText, liteSpeech, paymentReceipt} from './budget.mjs'
import {languages} from './language.mjs'
import {readOrder, readCorrection} from './spoken-order.mjs'
import {synthesize, defaultModel, speechBody} from './voice.mjs'
import {interpret, suggestCategory} from './advice.mjs'
import {transcribe, maxAudioBytes} from './hearing.mjs'
import {readReceipt, receiptMaxBytes} from './receipt.mjs'
import {translateBudget} from './translate.mjs'
import {callSession, supportsCall} from './samvaad.mjs'
import {coworkRecap, supportsCowork} from './cowork.mjs'
import {dubRecap} from './dub.mjs'

const vercel = process.env.VERCEL === '1'
const host = '127.0.0.1'
const port = 4397
const origin = `http://${host}:${port}`
const assets = new Map([
  ['/', 'text/html'], ['/style.css', 'text/css'], ['/icon.svg', 'image/svg+xml'],
  ['/docs/sample-receipt.png', 'image/png'],
  ['/wallet.webp', 'image/webp'],
  ['/assets/purse.svg', 'image/svg+xml'],
  ['/assets/people.webp', 'image/webp'], ['/assets/sound.webp', 'image/webp'],
  ['/assets/figtree.woff2', 'font/woff2'], ['/assets/familjen-grotesk.woff2', 'font/woff2'],
  ['/qr-sample.png', 'image/png'], ['/vendor/jsQR.js', 'text/javascript'],
  ...Object.keys(languages).map(lang => ['/assets/rent-' + lang + '.mp3', 'audio/mpeg']),
  ...items.map(item => ['/categories/' + item + '.png', 'image/png']),
  ...['start','app','home','home-copy','qr','budget','language','payee-copy','tools-copy','assistant','call','voice-pay','lite-copy','listen-turn','tracker','tracker-csv','tracker-copy'].map(name => ['/' + name + '.mjs', 'text/javascript'])
])
const routes = new Set(['/voice','/ask','/translate','/receipt','/hear','/call','/dub','/cowork','/order'])
const clips = new Map()
const hindiDir = join(vercel ? tmpdir() : join(homedir(), '.cache'), 'vaanipay', 'hi')

async function config() {
  const env = await readFile(new URL('.env', import.meta.url), 'utf8').catch(e => {
    if (e.code !== 'ENOENT') throw e
    return ''
  })
  return {...parseEnv(env), ...process.env}
}

async function storeHindi(file, audio) {
  await mkdir(hindiDir, {recursive:true, mode:0o700})
  await writeFile(file, audio, {mode:0o600})
  const names = (await readdir(hindiDir)).filter(name => /^[a-f0-9]{64}\.wav$/.test(name))
  if (names.length <= 96) return
  const files = await Promise.all(names.map(async name => {
    const path = join(hindiDir, name)
    return {path, time:(await stat(path)).mtimeMs}
  }))
  for (const old of files.sort((a,b) => b.time - a.time).slice(96)) await unlink(old.path)
}

async function loadClip(id, speech, lang, key, model, delivery) {
  const file = lang === 'hi' && join(hindiDir, id + '.wav')
  if (file) {
    const audio = await readFile(file).catch(() => null)
    if (audio?.length > 44 && audio.toString('ascii', 0, 4) === 'RIFF' &&
        audio.toString('ascii', 8, 12) === 'WAVE' && audio.readUInt32LE(4) === audio.length - 8)
      return {audio, model}
  }
  try {
    const {audio} = await synthesize(speech, key, model, lang, delivery)
    if (file) await storeHindi(file, audio).catch(() => {})
    return {audio, model}
  } catch (e) {
    if (e.status !== 422 || model === defaultModel) throw e
    return speak(speech, lang, key, defaultModel, delivery)
  }
}

function speak(speech, lang, key, model, delivery) {
  if (!key) throw Object.assign(new Error('Add SARVAM_API_KEY to the local .env file, then try again.'), {status: 503})
  const id = createHash('sha256').update(speechBody(speech, model, lang, delivery)).digest('hex')
  // Share a pending synthesis when two playback requests arrive together.
  if (!clips.has(id)) {
    if (clips.size >= 32) clips.delete(clips.keys().next().value)
    const clip = loadClip(id, speech, lang, key, model, delivery)
    clips.set(id, clip)
    clip.catch(() => { if (clips.get(id) === clip) clips.delete(id) })
  }
  return clips.get(id)
}

export async function handleRequest(req, res) {
  const fail = (code, message) => res.writeHead(code, {'Content-Type':'text/plain; charset=utf-8'}).end(message)
  const json = data => res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify(data))
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' wss://*.sarvam.ai wss://sarvam.ai; img-src 'self' blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  const allowedHost = vercel
    ? Boolean(req.headers.host && !/[/\\@]/.test(req.headers.host) && (req.headers['x-forwarded-proto'] ?? 'https') === 'https')
    : req.headers.host === `${host}:${port}`
  const expectedOrigin = vercel ? `https://${req.headers.host}` : origin
  if (!allowedHost) return fail(403, vercel ? 'Invalid host.' : 'Use the local VaaniPay address.')
  try {
    if (req.method === 'GET' && assets.has(req.url)) {
      const bytes = await readFile(new URL(req.url === '/' ? 'index.html' : '.' + req.url, import.meta.url))
      return res.writeHead(200, {'Content-Type':assets.get(req.url)}).end(bytes)
    }
    if (req.method === 'GET' && req.url === '/capabilities') {
      const env = await config()
      return json({call:supportsCall(env), cowork:supportsCowork(env)})
    }
    if (req.method !== 'POST' || !routes.has(req.url)) return fail(404, 'Not found')
    if (req.headers.origin !== expectedOrigin) return fail(403, 'Invalid origin')
    const mime = req.headers['content-type']
    const limit = req.url === '/receipt' ? receiptMaxBytes : req.url === '/hear' ? maxAudioBytes : 4096
    if (limit === 4096 && mime !== 'application/json') return fail(415, 'Expected JSON.')
    if (Number(req.headers['content-length']) > limit) return fail(413, 'Upload too large.')
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > limit) return fail(413, 'Upload too large.')
      chunks.push(chunk)
    }
    const bytes = Buffer.concat(chunks)
    const env = await config()
    const key = env.SARVAM_API_KEY
    if (req.url === '/hear') {
      const mode = req.headers['x-mode']
      const heard = await transcribe(bytes, mime, req.headers['x-language'], mode, key)
      if (mode === 'reply') heard.correction = readCorrection(heard.text)
      return json(heard)
    }
    if (req.url === '/receipt') {
      const draft = await readReceipt(bytes, mime, key)
      return json({...draft, category:await suggestCategory(draft.merchant, key).catch(() => null)})
    }
    let data
    try {
      data = JSON.parse(bytes)
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error()
    } catch {
      return fail(400, 'Invalid JSON request.')
    }
    if (req.url === '/order') return json(await readOrder(data.text, key))
    if (req.url === '/ask') {
      const [reading, category, second] = await Promise.all([
        interpret(data.text, key),
        suggestCategory(data.text, key).catch(() => null),
        data.compare === true ? interpret(data.text, key, true).catch(() => null) : undefined
      ])
      return json({reading, category, second})
    }
    if (req.url === '/call') return json(await callSession(env))
    if (req.url === '/dub' || req.url === '/cowork') {
      const controller = new AbortController()
      res.once('close', () => controller.abort())
      if (req.url === '/cowork') return json(await coworkRecap(data, env, controller.signal))
      const audio = await dubRecap(data.total, key, controller.signal)
      return res.writeHead(200, {'Content-Type':'audio/wav'}).end(audio)
    }
    if (req.url === '/translate') return json(await translateBudget(data, key))
    const {personality = 'sarcastic'} = data
    if (!['sarcastic', 'friendly', 'calm'].includes(personality)) return fail(400, 'Invalid wallet voice.')
    let speech, overBudget = false
    try {
      if (data.lite === true) {
        speech = liteSpeech(data)
        if (data.stage === 'voiceSample' || data.stage === 'overspend') overBudget = true
        if (data.stage === 'blocked') overBudget = preview(data).left < 0
      } else if (data.stage === 'paid' && !data.confirm) {
        speech = paymentReceipt(data)
      } else if (data.summary && !data.confirm) {
        speech = summaryText(data)
      } else {
        const result = preview(data)
        overBudget = result.left < 0
        speech = data.confirm === true ? result.confirmation : result.speech
        if (!speech) return fail(400, 'Check the recipient, price and budget first.')
      }
    } catch {
      return fail(400, 'Invalid purchase')
    }
    const fastReadback = data.lite === true && (data.stage === 'check' || data.stage === 'sample' || data.stage === 'paid'
      || (data.stage === 'cancelled' && data.lang === 'en'))
    const selected = fastReadback ? defaultModel : env.SARVAM_TTS_MODEL || defaultModel
    const delivery = {overBudget, personality, check:data.lite === true && data.stage === 'check'}
    const {audio, model} = await speak(speech, data.lang, key, selected, delivery)
    res.writeHead(200, {'Content-Type':'audio/wav', 'X-Voice-Model':model === defaultModel ? defaultModel : 'Sarvam AI'}).end(audio)
  } catch (e) {
    if (res.destroyed) return
    if (e.status) return fail(e.status, e.message)
    fail(500, 'VaaniPay could not complete the request. Check your local setup.')
  }
}

export default handleRequest

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer(handleRequest).listen(port, host, () => console.log(`VaaniPay is running at ${origin}`))
}
