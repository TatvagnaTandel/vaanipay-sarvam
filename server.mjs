import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {parseEnv} from 'node:util'
import {preview, items} from './budget.mjs'
import {synthesize, defaultModel} from './voice.mjs'

const host = '127.0.0.1'
const port = 4397
const origin = `http://${host}:${port}`
const assets = new Map([
  ['/', 'text/html'], ['/style.css', 'text/css'], ['/icon.svg', 'image/svg+xml'],
  ['/language.mjs', 'text/javascript'], ...items.map(item => ['/categories/' + item + '.png', 'image/png']),
  ['/app.mjs', 'text/javascript'], ['/budget.mjs', 'text/javascript']
])
let lastClip

async function speak(speech, lang) {
  const env = await readFile(new URL('.env', import.meta.url), 'utf8').catch(e => {
    if (e.code !== 'ENOENT') throw e
    return ''
  })
  const local = parseEnv(env)
  const key = process.env.SARVAM_API_KEY || local.SARVAM_API_KEY
  if (!key) throw Object.assign(new Error('Add SARVAM_API_KEY to the local .env file, then try again.'), {status: 503})
  let model = process.env.SARVAM_TTS_MODEL || local.SARVAM_TTS_MODEL || defaultModel
  if (lastClip?.speech === speech && lastClip.model === model) return lastClip
  let result
  try {
    result = await synthesize(speech, key, model, lang)
  } catch (e) {
    if (e.status !== 422 || model === defaultModel) throw e
    model = defaultModel
    result = await synthesize(speech, key, model, lang)
  }
  if (result.warnings.length) console.warn('Sarvam speech warnings:', result.warnings)
  lastClip = {speech, audio:result.audio, model}
  return lastClip
}

createServer(async (req, res) => {
  const fail = (code, message) => res.writeHead(code, {'Content-Type':'text/plain; charset=utf-8'}).end(message)
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', "default-src 'self'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
  if (req.headers.host !== `${host}:${port}`) return fail(403, 'Use the local VaaniPay address.')
  try {
    if (req.method === 'GET' && assets.has(req.url)) {
      const bytes = await readFile(new URL(req.url === '/' ? 'index.html' : '.' + req.url, import.meta.url))
      res.writeHead(200, {'Content-Type':assets.get(req.url)}).end(bytes)
      return
    }
    if (req.method !== 'POST' || req.url !== '/voice') return fail(404, 'Not found')
    if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return fail(403, 'Invalid request')
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > 180) return fail(400, 'Invalid amount')
    }
    let speech, lang
    try {
      const data = JSON.parse(body)
      speech = preview(data).speech
      lang = data.lang
    } catch {
      return fail(400, 'Invalid purchase')
    }
    const {audio, model} = await speak(speech, lang)
    res.writeHead(200, {'Content-Type':'audio/wav', 'X-Voice-Model':model === defaultModel ? defaultModel : 'Sarvam AI'}).end(audio)
  } catch (e) {
    if (e.status) return fail(e.status, e.message)
    fail(500, 'VaaniPay could not complete the request. Check your local setup.')
  }
}).listen(port, host, () => console.log(`VaaniPay is running at ${origin}`))
