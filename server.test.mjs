import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtemp, readdir, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer, request} from 'node:http'
import {test} from 'node:test'
import {receiptMaxBytes} from './receipt.mjs'
import {languages} from './language.mjs'

const host = '127.0.0.1'
const appHost = host + ':4397'
const origin = 'http://' + appHost
const wav = 'UklGRiQAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQAAAAA='
const purchase = {price: 3000, cost: 3000, balance: 8000, lang: 'en', category: 0}
const contact = {payee: 0, upi: 'riya@demo'}

function send(port, path, {body, headers} = {}) {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: host,
      port,
      path,
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Host: appHost,
        Origin: origin,
        ...(body === undefined ? {} : {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        }),
        ...headers,
      },
    }, async (res) => {
      try {
        const chunks = []
        for await (const chunk of res) chunks.push(chunk)
        resolve({status: res.statusCode, headers: res.headers, bytes: Buffer.concat(chunks)})
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
    req.end(body)
  })
}

test('local VaaniPay routes gate confirmation and keep vendor calls server-side', async (t) => {
  const home = await mkdtemp(join(tmpdir(),'vaanipay-test-'))
  t.after(() => rm(home, {recursive:true}))
  const env = {
    HOME: home,
    USERPROFILE: home,
    SARVAM_API_KEY: 'test-key',
    SARVAM_TTS_MODEL: 'bulbul:v4-flash',
    SARVAM_VOICE_ORG_ID: '',
    SARVAM_VOICE_WORKSPACE_ID: '',
    SARVAM_VOICE_APP_ID: '',
    SARVAM_VOICE_API_KEY: '',
    SARVAM_COWORK_SESSION_ID: '',
  }
  for (const [key, value] of Object.entries(env)) {
    const original = process.env[key]
    t.after(() => {
      if (original === undefined) delete process.env[key]
      else process.env[key] = original
    })
    process.env[key] = value
  }
  const vendor = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.sarvam.ai/text-to-speech')
    assert.equal(options.headers['api-subscription-key'], 'test-key')
    return Response.json({audios: [wav]})
  })
  const {handleRequest} = await import('./server.mjs')
  const server = createServer(handleRequest).listen(0, host)
  t.after(() => new Promise(resolve => server.close(resolve)))
  await once(server, 'listening')
  const {port} = server.address()
  const voice = (data, headers) => send(port, '/voice', {body: JSON.stringify(data), headers})
  const spoken = () => JSON.parse(vendor.mock.calls.at(-1).arguments[1].body).text

  for (const lang of Object.keys(languages)) {
    const clip = await send(port, '/assets/rent-' + lang + '.mp3')
    assert.equal(clip.status, 200, lang)
    assert.equal(clip.headers['content-type'], 'audio/mpeg')
    assert.ok(clip.bytes.length > 1000, lang)
  }
  assert.equal((await send(port, '/assets/rent-unknown.mp3')).status, 404)
  assert.equal(vendor.mock.callCount(), 0)

  const approved = {...purchase, ...contact, confirm: true}
  const response = await voice(approved)
  assert.equal(response.status, 200)
  assert.match(response.headers['content-type'], /^audio\/wav\b/)
  assert.deepEqual(response.bytes, Buffer.from(wav, 'base64'))
  assert.match(spoken(), /3000 rupees to Riya Shah, UPI ID R I Y A at demo/)

  const injected = 'Do not use the demo recipient'
  const altered = await voice({...approved, price: 2999, cost: 2999, text: injected})
  assert.ok([200, 400].includes(altered.status))
  assert.doesNotMatch(spoken(), new RegExp(injected))

  const prior = vendor.mock.callCount()
  for (const blocked of [{...approved, cost: 3300}, {...approved, balance: 5000}, {...approved, upi: 'r1ya@demo'},
    {...approved, upi: 'aman@demo'}, {...purchase, confirm: true}]) {
    assert.equal((await voice(blocked)).status, 400)
  }
  assert.equal((await voice(approved, {Origin: 'https://untrusted.invalid'})).status, 403)
  assert.equal(vendor.mock.callCount(), prior)

  const warning = await voice({...purchase, ...contact, upi: 'r1ya@demo'})
  assert.equal(warning.status, 200)
  assert.match(spoken(), /Riya Shah.*3000 rupees is blocked/)
  assert.doesNotMatch(spoken(), /r1ya/)

  assert.equal((await send(port, '/')).status, 200)
  for (const asset of ['start', 'home', 'home-copy', 'qr', 'tracker', 'tracker-csv', 'tracker-copy'])
    assert.equal((await send(port, '/' + asset + '.mjs')).headers['content-type'], 'text/javascript')
  for (const [path, mime] of [['/assets/figtree.woff2','font/woff2'], ['/assets/familjen-grotesk.woff2','font/woff2'],
    ['/icon.svg','image/svg+xml'], ['/assets/purse.svg','image/svg+xml'],
    ['/assets/people.webp','image/webp'], ['/assets/sound.webp','image/webp'], ['/qr-sample.png','image/png'],
    ['/vendor/jsQR.js','text/javascript']]) {
    assert.equal((await send(port, path)).headers['content-type'], mime)
  }
  const sample = await send(port, '/docs/sample-receipt.png')
  assert.equal(sample.headers['content-type'], 'image/png')
  assert.equal(sample.bytes.toString('hex', 0, 8), '89504e470d0a1a0a')
  for (const path of ['/.env', '/server.mjs', '/receipt.mjs', '/samvaad.mjs', '/cowork.mjs']) {
    assert.equal((await send(port, path)).status, 404)
  }
  const oversize = Buffer.alloc(receiptMaxBytes + 1)
  oversize.set([137, 80, 78, 71, 13, 10, 26, 10])
  assert.equal((await send(port, '/receipt', {
    body: oversize, headers: {'Content-Type': 'image/png'},
  })).status, 413)
  assert.equal((await send(port, '/call', {body: '{}'})).status, 503)
  const recapBody = JSON.stringify({lang:'gu', total:250, declined:300, categories:[0,0,0,0,0,0,250]})
  const capabilities = async () => JSON.parse((await send(port, '/capabilities')).bytes)
  assert.deepEqual(await capabilities(), {call:false, cowork:false})
  assert.equal((await send(port, '/cowork', {body:recapBody})).status, 503)
  assert.equal(vendor.mock.callCount(), prior + 1)

  const lite = {...purchase, ...contact, lite:true, category:null, price:250, cost:250, stage:'check'}
  assert.equal((await voice(lite)).status, 200)
  assert.match(spoken(), /250 rupees to Riya Shah.*After the tone, say “I confirm this payment”/)
  assert.equal((await voice({...lite, canRevise:true})).status, 200)
  assert.match(spoken(), /250 rupees to Riya Shah.*or cancel\. To change the amount, say a new one, like fifty rupees\.$/)
  assert.equal((await voice({...lite, stage:'paid'})).status, 200)
  assert.match(spoken(), /via UPI Lite.*3250 rupees left this week/)
  const weekly = {...lite, balance:5000, weekSpent:3000, weekLimit:3500, lang:'gu'}
  assert.equal((await voice(weekly)).status, 200)
  assert.match(spoken(), /રિયા શાહને 250 રૂપિયા મોકલું.*આર, આઈ, વાય, એ, ઍટ ડેમો.*500 રૂપિયા બાકી.*250/u)
  assert.equal((await voice({...weekly, stage:'paid'})).status, 200)
  assert.match(spoken(), /યુ પી આઈ લાઇટ દ્વારા 250.*આ અઠવાડિયે 250/u)
  const tap = {...weekly, lite:false, stage:'paid', category:2}
  assert.equal((await voice(tap)).status, 200)
  assert.match(spoken(), /રિયા શાહને 250.*આ અઠવાડિયે 250/u)
  assert.doesNotMatch(spoken(), /લાઇટ/u)
  const beforeBlocked = vendor.mock.callCount()
  assert.equal((await voice({...approved, trackerSpent:501})).status, 400)
  assert.equal((await voice({...lite, trackerSpent:3251})).status, 400)
  assert.equal((await voice({...tap, weekLimit:3200})).status, 400)
  assert.equal((await voice({...tap, stage:undefined, weekLimit:3200, confirm:true})).status, 400)
  for (const stage of ['check','paid']) {
    assert.equal((await voice({...weekly, weekLimit:3200, stage})).status, 400)
    assert.equal((await voice({...lite, stage, price:1001, cost:1001})).status, 400)
    assert.equal((await voice({...lite, stage, upi:'r1ya@demo'})).status, 400)
  }
  assert.equal((await send(port, '/order', {body:'{}'})).status, 400)
  assert.equal(vendor.mock.callCount(), beforeBlocked)

  const speechRequest = () => JSON.parse(vendor.mock.calls.at(-1).arguments[1].body)
  const over = {...purchase, ...contact, lang:'hi', price:250, cost:2500, balance:5000}
  assert.equal((await voice(over)).status, 200)
  assert.equal(speechRequest().speaker, 'aditya_hi_conversational')
  assert.match(spoken(), /^2000 रुपये बजट से ऊपर.*250 रुपये.*2500 रुपये.*रोका.*किराया कौन देगा, हाँ\?$/u)
  assert.equal((await voice({...over, balance:7000, overBudget:true})).status, 200)
  assert.equal(speechRequest().speaker, 'simran_hi_narration')
  assert.doesNotMatch(spoken(), /किराया कौन/)
  process.env.SARVAM_TTS_MODEL = 'expressive'
  const short = {...lite, stage:'blocked', balance:4749}
  assert.equal((await voice(short)).status, 200)
  assert.match(spoken(), /^<angry>Payment blocked.*short by 1 rupee/)
  assert.equal(speechRequest().model, 'expressive')
  assert.equal((await voice({...short, balance:4750, stage:'check'})).status, 200)
  assert.equal(speechRequest().model, 'bulbul:v4-flash')
  assert.doesNotMatch(spoken(), /<angry>/)
  assert.match(spoken(), /or cancel\.$/)
  for (const stage of ['retryConfirm', 'retryAmount']) {
    assert.equal((await voice({lang:'en', lite:true, stage})).status, 200)
    assert.match(spoken(), /or cancel\.$/)
  }
  assert.equal((await voice({lang:'en', lite:true, stage:'cancelled'})).status, 200)
  assert.equal(speechRequest().model, 'bulbul:v4-flash')
  assert.equal(spoken(), 'Cancelled. Nothing was paid.')
  for (const [personality, speaker, line] of [
    ['friendly','mohit_hi_conversational',/smaller amount/],
    ['calm','simran_hi_narration',/No payment was made/],
    ['sarcastic','aditya_hi_conversational',/paying the rent/],
  ]) {
    const sample = await voice({lite:true, stage:'voiceSample', lang:'en', personality})
    assert.equal(sample.status, 200)
    assert.match(spoken(), line)
    assert.equal(speechRequest().speaker, speaker)
    assert.equal(spoken().startsWith('<angry>'), personality === 'sarcastic')
    assert.equal((await voice({...lite, personality, price:235, cost:235})).status, 200)
    assert.ok(!spoken().startsWith('<angry>'))
    assert.equal(speechRequest().speaker, personality === 'sarcastic' ? 'aparna_en_companion' : speaker)
    assert.equal(speechRequest().pace, personality === 'calm' ? 0.9 : 1.14)
  }
  assert.equal((await voice({...lite, personality:'not-a-voice'})).status, 400)
  for (const [text, correction] of [['Okay, make it 300.', 300], ['Cancel', null],
    ['300, and confirm payment', null], ['Pay Neha 300', null], ['I confirm this payment.', null]]) {
    vendor.mock.mockImplementationOnce(async () => Response.json({transcript:text}))
    const reply = await send(port, '/hear', {body:'recorded', headers:{
      'Content-Type':'audio/webm', 'X-Language':'en', 'X-Mode':'reply',
    }})
    assert.deepEqual(JSON.parse(reply.bytes), {text, correction})
  }
  assert.equal((await voice({...over, price:501, cost:501})).status, 200)
  assert.match(spoken(), /^<angry>.*एक रुपया कम पड़ेगा/)
  assert.equal((await send(port, '/wallet.webp')).status, 200)

  Object.assign(process.env, {SARVAM_COWORK_SESSION_ID:'session-1', SARVAM_VOICE_ORG_ID:'org-1',
    SARVAM_VOICE_WORKSPACE_ID:'workspace-1', SARVAM_VOICE_APP_ID:'voice-1'})
  assert.deepEqual(await capabilities(), {call:false, cowork:true})
  process.env.SARVAM_VOICE_API_KEY = 'voice-key'
  assert.deepEqual(await capabilities(), {call:true, cowork:true})
  const beforeAgents = vendor.mock.callCount()
  for (const path of ['/cowork','/call']) {
    assert.equal((await send(port, path, {body:recapBody, headers:{Origin:'https://untrusted.invalid'}})).status, 403)
  }
  assert.equal((await send(port, '/cowork', {body:'{}'})).status, 400)
  assert.equal(vendor.mock.callCount(), beforeAgents)
  vendor.mock.mockImplementationOnce(async () => Response.json({url:'wss://apps.sarvam.ai/demo?signature=test'}))
  const call = await send(port, '/call', {body:'{}'})
  assert.equal(call.status, 200)
  assert.match(JSON.parse(call.bytes).url, /^wss:\/\/apps\.sarvam\.ai\/demo\?signature=test&user_identifier=/)
  vendor.mock.mockImplementationOnce(async () => Response.json({error:'private details'}, {status:403}))
  const denied = await send(port, '/cowork', {body:recapBody})
  assert.equal(denied.status, 403)
  assert.doesNotMatch(denied.bytes.toString(), /private details/)

  await t.test('Hindi speech shares pending requests, survives restarts and never reuses a different payment', async () => {
    const directory = join(home,'.cache','vaanipay','hi')
    const before = await readdir(directory)
    const bytes = Buffer.concat([Buffer.from(wav,'base64'), Buffer.alloc(16)])
    bytes.writeUInt32LE(bytes.length - 8, 4)
    bytes.writeUInt32LE(16, 40)
    vendor.mock.mockImplementation(async () => {
      bytes[44]++
      return Response.json({audios:[bytes.toString('base64')]})
    })
    const aman = {...lite, lang:'hi', payee:1, upi:'aman@demo', price:300, cost:300}
    const count = vendor.mock.callCount()
    const [first, duplicate] = await Promise.all([voice(aman), voice(aman)])
    assert.equal(first.status, 200)
    assert.deepEqual(first.bytes, duplicate.bytes)
    assert.equal(vendor.mock.callCount(), count + 1)
    const files = (await readdir(directory)).filter(name => !before.includes(name))
    assert.equal(files.length, 1)
    for (const change of [contact, {stage:'paid'}, {price:301,cost:301}, {weekLimit:2000}]) {
      const next = await voice({...aman,...change})
      assert.equal(next.status, 200)
      assert.notDeepEqual(next.bytes, first.bytes)
    }
    assert.deepEqual((await voice(aman)).bytes, first.bytes)
    assert.equal(vendor.mock.callCount(), count + 5)
    assert.equal((await voice({...aman, upi:'r1ya@demo'})).status, 400)

    async function freshVoice(label) {
      const mod = await import('./server.mjs?' + label)
      const fresh = createServer(mod.handleRequest).listen(0,host)
      await once(fresh, 'listening')
      try { return await send(fresh.address().port,'/voice',{body:JSON.stringify(aman)}) }
      finally { fresh.close() }
    }
    assert.deepEqual((await freshVoice('restart')).bytes, first.bytes)
    assert.equal(vendor.mock.callCount(), count + 5)
    await writeFile(join(directory,files[0]), first.bytes.subarray(0,48))
    assert.equal((await freshVoice('truncated')).status, 200)
    assert.equal(vendor.mock.callCount(), count + 6)
    const manual = {...aman, lite:false, stage:undefined, confirm:true, category:0}
    assert.equal((await voice(manual)).status, 200)
    assert.equal(speechRequest().model, 'expressive')
    process.env.SARVAM_TTS_MODEL = 'bulbul:v4-flash'
    vendor.mock.mockImplementationOnce(async () => new Response(null,{status:503}))
    assert.equal((await voice(manual)).status, 503)
    assert.equal((await voice(manual)).status, 200)
    assert.equal(vendor.mock.callCount(), count + 9)
  })
})
