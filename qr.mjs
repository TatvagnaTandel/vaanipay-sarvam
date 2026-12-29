import {contacts} from './budget.mjs'

export function parseQr(value) {
  if (typeof value !== 'string' || value.length > 2048 || !/^upi:\/\/pay\?/i.test(value)
    || /[\p{Cc}\p{Cf}#]|%(?![\da-f]{2})/iu.test(value)) return null
  const params = new URL(value).searchParams
  for (const key of params.keys()) {
    if (!['pa', 'am', 'cu', 'pn', 'tn'].includes(key) || params.getAll(key).length !== 1) return null
  }
  const payee = contacts.findIndex(contact => contact.id === params.get('pa'))
  if (payee === -1 || (params.has('cu') && params.get('cu') !== 'INR')) return null
  const rupees = params.get('am')
  if (rupees === null) return {payee}
  const amount = Number(rupees)
  if (!/^\d+(?:\.0{1,2})?$/.test(rupees) || amount < 1 || amount > 99999) return null
  return {payee, amount}
}

async function createReader() {
  let detector
  try {
    const Detector = globalThis.BarcodeDetector
    if ((await Detector?.getSupportedFormats())?.includes('qr_code')) {
      detector = new Detector({formats:['qr_code']})
    }
  } catch {
    // Fall back when native QR recognition is unavailable.
  }
  let canvas, context
  return async source => {
    if (detector) {
      try {
        const codes = await detector.detect(source)
        if (codes.length || source.videoWidth !== undefined) return codes.map(code => code.rawValue)
      } catch {
        detector = null
      }
    }
    if (!canvas) {
      await import('./vendor/jsQR.js')
      canvas = document.createElement('canvas')
      context = canvas.getContext('2d', {willReadFrequently:true})
    }
    const width = source.videoWidth ?? source.naturalWidth
    const height = source.videoHeight ?? source.naturalHeight
    const scale = Math.min(1, 1024 / Math.max(width, height))
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    const frame = context.getImageData(0, 0, canvas.width, canvas.height)
    const code = globalThis.jsQR(frame.data, frame.width, frame.height)
    return code ? [code.data] : []
  }
}

export function initQr({$, copy, openAmount}) {
  const dialog = $('qrDialog'), camera = $('qrCamera'), video = $('qrVideo')
  const fileInput = $('qrFile'), error = $('qrError')
  let revision = 0, timer, reader
  const stop = () => {
    revision++
    clearTimeout(timer)
    if (video.srcObject) {
      video.pause()
      video.srcObject.getTracks().forEach(track => track.stop())
      video.srcObject = null
    }
    video.hidden = true
    camera.disabled = false
  }
  const active = token => token === revision && dialog.open && !document.hidden
  const start = () => {
    stop()
    error.hidden = true
    return revision
  }
  const close = () => {
    stop()
    dialog.close()
  }
  const finish = (token, codes) => {
    if (!active(token)) return
    const match = codes.length === 1 ? parseQr(codes[0]) : null
    if (match) {
      close()
      openAmount(match.payee, match.amount)
    } else {
      stop()
      error.textContent = copy().qrError
      error.hidden = false
    }
  }
  const decode = async source => (await (reader ??= createReader()))(source)
  const readImage = async src => {
    const token = start()
    try {
      const image = new Image()
      image.src = src
      await image.decode()
      if (active(token)) finish(token, await decode(image))
    } catch {
      finish(token, [])
    }
  }
  camera.addEventListener('click', async () => {
    const token = start()
    camera.disabled = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video:{facingMode:{ideal:'environment'}}, audio:false
      })
      if (!active(token)) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      video.srcObject = stream
      video.hidden = false
      await video.play()
      const scan = async () => {
        if (!active(token)) return
        try {
          const codes = video.readyState >= 2 ? await decode(video) : []
          if (!active(token)) return
          if (codes.length) finish(token, codes)
          else timer = setTimeout(scan, 180)
        } catch {
          finish(token, [])
        }
      }
      await scan()
    } catch {
      finish(token, [])
    }
  })
  $('qr').addEventListener('click', () => {
    start()
    dialog.showModal()
  })
  $('qrClose').addEventListener('click', close)
  $('qrSample').addEventListener('click', () => readImage('./qr-sample.png'))
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0]
    fileInput.value = ''
    if (!file || !dialog.open) return
    const src = URL.createObjectURL(file)
    try {
      await readImage(src)
    } finally {
      URL.revokeObjectURL(src)
    }
  })
  dialog.addEventListener('cancel', stop)
  dialog.addEventListener('close', () => { if (!dialog.open) stop() })
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() })
  window.addEventListener('pagehide', stop)
}
