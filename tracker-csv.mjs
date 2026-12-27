import {weekStart} from './budget.mjs'

const maxBytes = 2 * 1024 * 1024
const maxRows = 20000
const maxColumns = 128
const maxPaise = 9999999999
const indiaOffset = 330 * 60000

function csvError(code, row) {
  const error = new Error(code)
  if (row !== undefined) error.row = row
  return error
}

function headerDelimiter(text) {
  const counts = new Map([['\t', 0], [';', 0], [',', 0]])
  let quoted = false
  for (const char of text.replace(/^(?: *(?:\r\n|[\r\n]))+/, '')) {
    if (char === '"') quoted = !quoted
    if (quoted) continue
    if (char === '\r' || char === '\n') break
    if (counts.has(char)) counts.set(char, counts.get(char) + 1)
  }
  return [...counts].reduce((best, entry) => entry[1] >= best[1] ? entry : best)[0]
}

export function parseCsv(text) {
  if (typeof text !== 'string') throw csvError('format')
  if (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes) throw csvError('size')
  text = text.replace(/^\uFEFF/, '')
  if (text.includes('\0')) throw csvError('format')
  const delimiter = headerDelimiter(text)
  const records = []
  let row = [], cell = '', quoted = false, closed = false

  for (let index = 0; index <= text.length; index++) {
    const char = text[index]
    const rowNumber = records.length + 1
    if (quoted) {
      if (char === undefined) throw csvError('format', rowNumber)
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"'
          index++
        } else {
          quoted = false
          closed = true
        }
      } else cell += char
    } else if (char === delimiter) {
      row.push(cell)
      if (row.length >= (records[0]?.length ?? maxColumns)) throw csvError('format', rowNumber)
      cell = ''
      closed = false
    } else if (char === '\r' || char === '\n' || char === undefined) {
      if (row.length || closed || cell.trim()) {
        row.push(cell)
        if (records.length && row.length !== records[0].length) throw csvError('format', rowNumber)
        if (records.length > maxRows) throw csvError('size', rowNumber)
        records.push(row)
      }
      row = []
      cell = ''
      closed = false
      if (char === '\r' && text[index + 1] === '\n') index++
    } else if (closed) throw csvError('format', rowNumber)
    else if (char === '"') {
      if (cell) throw csvError('format', rowNumber)
      quoted = true
    } else cell += char
  }

  const [headers, ...rows] = records
  if (!rows.length || headers.length < 2 || headers.every(header => !header.trim())) throw csvError('format', 1)
  return {headers, rows}
}

function importDate(value, format) {
  const [, day, time] = value.trim().match(/^([\d/.-]{1,10})(.*)$/) ?? []
  if (!day) return NaN
  if (time) {
    const [, hour, period] = time.match(/^[T ](\d{1,2}):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?: *(AM|PM)|Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?$/i) ?? []
    if (!hour || (period ? Number(hour) < 1 || Number(hour) > 12 : Number(hour) > 23)) return NaN
  }
  let iso = day
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    const [, first, , second, year] = day.match(/^(\d{1,2})([/.\-])(\d{1,2})\2(\d{4})$/) ?? []
    if (!year) return NaN
    const [date, month] = format === 'dmy' ? [first, second] : [second, first]
    iso = `${year}-${month.padStart(2, '0')}-${date.padStart(2, '0')}`
  }
  const midnight = new Date(iso)
  return midnight.toJSON() === iso + 'T00:00:00.000Z' ? midnight.getTime() - indiaOffset : NaN
}

function importPaise(value) {
  const [, sign, signedRupees, whole, fraction = ''] = value.trim().match(
    /^(?:([+-])\s*(?:₹\s*)?|₹\s*(?:([+-])\s*)?)?(\d+|\d{1,2}(?:,\d{2})+,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/
  ) ?? []
  if (!whole) return NaN
  const paise = Number(whole.replaceAll(',', '') + fraction.padEnd(2, '0'))
  return sign === '-' || signedRupees === '-' ? -paise : paise
}

const expenseTypes = new Set(['expense', 'debit', 'dr'])
const ignoredTypes = new Set(['', 'income', 'credit', 'cr', 'transfer', 'transfer in', 'transfer out', 'refund', 'reversal'])

export function weeklyImport({headers, rows}, {date, amount, type = -1, format, mode}, now = Date.now()) {
  const column = index => Number.isInteger(index) && index >= 0 && index < headers.length
  if (!column(date) || !column(amount) || date === amount || !['dmy', 'mdy'].includes(format)
    || !['positive', 'negative', 'type'].includes(mode)
    || (mode === 'type' && (!column(type) || type === date || type === amount))) throw csvError('format')

  const separateDebits = /^(debit|withdrawal)( amount)?$/i.test(headers[amount].trim())
    && headers.some(name => /^(credit|deposit)( amount)?$/i.test(name.trim()))
  const currency = headers.flatMap((header, index) => header.trim().toLowerCase() === 'currency' ? [index] : [])
  const week = weekStart(now)
  let paise = 0, count = 0, ignored = 0, excluded = 0
  for (const [index, row] of rows.entries()) {
    const rowNumber = index + 2
    if (row.some(cell => /^VP-DEMO-\d{1,16}$/.test(cell))) {
      excluded++
      continue
    }
    const at = importDate(row[date], format)
    if (!Number.isFinite(at)) throw csvError('date', rowNumber)
    if (at < week || at > now) {
      ignored++
      continue
    }
    if (currency.some(index => !/^(INR|₹)$/i.test(row[index].trim()))) throw csvError('currency', rowNumber)
    if (mode === 'type') {
      const label = row[type].trim().toLowerCase().replace(/[-_]/g, ' ')
      if (ignoredTypes.has(label)) {
        ignored++
        continue
      }
      if (!expenseTypes.has(label)) throw csvError('type', rowNumber)
    }
    if (separateDebits && mode !== 'type' && row[amount].trim() === '') {
      ignored++
      continue
    }
    const value = importPaise(row[amount])
    if (!Number.isSafeInteger(value)) throw csvError('amount', rowNumber)
    if (value === 0 || (mode === 'positive' && value < 0) || (mode === 'negative' && value > 0)) {
      ignored++
      continue
    }
    paise += Math.abs(value)
    if (paise > maxPaise) throw csvError('amount', rowNumber)
    count++
  }
  return {week, paise, count, ignored, excluded}
}
