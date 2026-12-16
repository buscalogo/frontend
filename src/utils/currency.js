// Conversor de moedas: detecção de consultas ("dólar hoje", "100 euros em reais")
// e acesso às APIs públicas de câmbio (AwesomeAPI para cotação ao vivo com BRL,
// Frankfurter/BCE para histórico e demais pares). Ambas sem chave e com CORS.

// Moedas suportadas (lista da Frankfurter/BCE)
export const CURRENCIES = [
  'BRL', 'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'CNY', 'MXN',
  'ARS', 'INR', 'KRW', 'HKD', 'NZD', 'SGD', 'SEK', 'NOK', 'DKK', 'PLN',
  'CZK', 'HUF', 'ILS', 'IDR', 'ISK', 'MYR', 'PHP', 'RON', 'THB', 'TRY', 'ZAR'
]

// Moedas sem histórico na Frankfurter (só cotação via AwesomeAPI)
const NO_HISTORY = new Set(['ARS'])

// Aliases em pt-BR (sem acento). `ambiguous` exige palavra-chave de câmbio
// para não disparar em buscas como "real madrid" ou "signo de libra".
const ALIASES = [
  ['dolar americano', 'USD'], ['dolares americanos', 'USD'],
  ['dolar canadense', 'CAD'], ['dolares canadenses', 'CAD'],
  ['dolar australiano', 'AUD'], ['dolares australianos', 'AUD'],
  ['dolar neozelandes', 'NZD'], ['dolar de hong kong', 'HKD'],
  ['dolar de singapura', 'SGD'], ['dolar de cingapura', 'SGD'],
  ['peso argentino', 'ARS'], ['pesos argentinos', 'ARS'],
  ['peso mexicano', 'MXN'], ['pesos mexicanos', 'MXN'],
  ['franco suico', 'CHF'], ['francos suicos', 'CHF'],
  ['libra esterlina', 'GBP'], ['libras esterlinas', 'GBP'],
  ['real brasileiro', 'BRL'], ['reais brasileiros', 'BRL'],
  ['yuan chines', 'CNY'], ['rupia indiana', 'INR'],
  ['coroa sueca', 'SEK'], ['coroa norueguesa', 'NOK'], ['coroa dinamarquesa', 'DKK'],
  ['lira turca', 'TRY'], ['rand sul africano', 'ZAR'], ['zloty polones', 'PLN'],
  ['dolar', 'USD'], ['dolares', 'USD'], ['dollar', 'USD'], ['dollars', 'USD'], ['us$', 'USD'],
  ['euro', 'EUR'], ['euros', 'EUR'], ['€', 'EUR'],
  ['reais', 'BRL'], ['r$', 'BRL'],
  ['iene', 'JPY'], ['ienes', 'JPY'], ['yen', 'JPY'],
  ['yuan', 'CNY'], ['renminbi', 'CNY'],
  ['zloty', 'PLN'], ['shekel', 'ILS'], ['rupia', 'INR'],
  // ambíguas
  ['real', 'BRL', true], ['libra', 'GBP', true], ['libras', 'GBP', true],
  ['peso', 'MXN', true], ['franco', 'CHF', true], ['won', 'KRW', true],
  ['lira', 'TRY', true], ['rand', 'ZAR', true]
].sort((a, b) => b[0].length - a[0].length)

const KEYWORDS = /\b(hoje|agora|cotacao|cambio|converter|conversao|conversor|quanto|valor|preco|taxa|vale|custa|comercial|turismo)\b/

const normalize = (s) => s
  .toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\s+/g, ' ')
  .trim()

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const parseAmount = (raw) => {
  let s = raw
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '')
  else s = s.replace(',', '.')
  const n = parseFloat(s)
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * Detecta intenção de câmbio na consulta.
 * @returns {{from: string, to: string, amount: number} | null}
 */
export function parseCurrencyQuery (query) {
  if (!query || query.length > 80) return null
  let text = ' ' + normalize(query) + ' '

  // Pares por código: "usd brl", "usd/brl", "usd-brl", "usdbrl"
  const codeList = CURRENCIES.map(c => c.toLowerCase()).join('|')
  const pair = text.match(new RegExp(`\\b(${codeList})\\s*[/\\-x]?\\s*(${codeList})\\b`))
  const found = [] // { code, index, ambiguous }
  if (pair && pair[1] !== pair[2]) {
    found.push({ code: pair[1].toUpperCase(), index: pair.index, ambiguous: false })
    found.push({ code: pair[2].toUpperCase(), index: pair.index + 1, ambiguous: false })
  } else {
    for (const [alias, code, ambiguous] of ALIASES) {
      const re = new RegExp(`(^|[\\s\\d])${escapeRe(alias)}(?=[\\s\\d?.!,]|$)`)
      const m = text.match(re)
      if (m) {
        found.push({ code, index: m.index, ambiguous: !!ambiguous })
        // remove o trecho para não casar de novo num alias menor ("dolar canadense" → "dolar")
        text = text.slice(0, m.index + m[1].length) + ' '.repeat(alias.length) + text.slice(m.index + m[0].length)
      }
    }
    for (const c of CURRENCIES) {
      const m = text.match(new RegExp(`\\b${c.toLowerCase()}\\b`))
      if (m) {
        found.push({ code: c, index: m.index, ambiguous: false })
        text = text.slice(0, m.index) + '   ' + text.slice(m.index + 3)
      }
    }
  }
  if (!found.length) return null

  found.sort((a, b) => a.index - b.index)
  const unique = []
  for (const f of found) if (!unique.some(u => u.code === f.code)) unique.push(f)

  const norm = normalize(query)
  const amountMatch = norm.match(/\d[\d.,]*/)
  const amount = amountMatch ? parseAmount(amountMatch[0].replace(/[.,]$/, '')) : null
  const hasKeyword = KEYWORDS.test(norm) || /\b(em|para|pra|x)\b/.test(norm) || amount !== null

  // Sobra de palavras que não são moeda/número/palavra-chave → provavelmente outra busca
  const leftover = norm
    .replace(/\d[\d.,]*/g, ' ')
    .replace(new RegExp(KEYWORDS.source, 'g'), ' ')
    .replace(/\b(em|para|pra|x|de|do|da|dos|das|o|a|os|as|no|na|quanto|esta|ta|e|eh|hj|um|uma|ao|vs|contra)\b/g, ' ')
  const onlyCurrencyWords = ALIASES.reduce((s, [alias]) => s.replace(new RegExp(`(^|\\s)${escapeRe(alias)}(?=\\s|$)`, 'g'), ' '), leftover)
    .replace(new RegExp(`\\b(${codeList})\\b`, 'g'), ' ')
    .replace(/[/\-?!.,]/g, ' ')
    .trim()
  if (onlyCurrencyWords.split(' ').filter(Boolean).length > 0) return null

  if (unique.every(u => u.ambiguous) && !hasKeyword) return null
  if (unique.length === 1 && unique[0].code === 'BRL' && !hasKeyword) return null

  const from = unique[0].code
  const to = unique[1]?.code || (from === 'BRL' ? 'USD' : 'BRL')
  return { from, to, amount: amount ?? 1 }
}

// ---------- APIs ----------

const cache = new Map()
const cached = async (key, ttlMs, fn) => {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.t < ttlMs) return hit.v
  const v = await fn()
  cache.set(key, { t: Date.now(), v })
  return v
}

const fetchJson = async (url, timeoutMs = 4000) => {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  const res = await fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(timer))
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

// Endpoint próprio (functions/api/cambio.js no Cloudflare Pages). Tem
// prioridade porque bloqueadores (Brave Shields, uBlock) barram as APIs de
// terceiros chamadas direto do navegador. Em `vite dev` ele não existe e a
// chamada cai nas APIs diretas.
const proxy = (params) => fetchJson('/api/cambio?' + new URLSearchParams(params))

/** Cotação atual: 1 `from` = rate `to`. */
export function getLiveRate (from, to) {
  if (from === to) return Promise.resolve({ rate: 1, time: new Date(), source: '' })
  return cached(`live:${from}-${to}`, 60_000, async () => {
    try {
      const r = await proxy({ tipo: 'atual', de: from, para: to })
      if (Number.isFinite(r?.rate) && r.rate > 0) return { rate: r.rate, time: new Date(r.time), source: r.source }
    } catch { /* tenta as APIs direto */ }
    // AwesomeAPI (intradiária) quando o par envolve BRL ou ARS
    if (['BRL', 'ARS'].includes(from) || ['BRL', 'ARS'].includes(to)) {
      try {
        const data = await fetchJson(`https://economia.awesomeapi.com.br/json/last/${from}-${to}`)
        const q = data[`${from}${to}`]
        const rate = parseFloat(q?.bid)
        if (Number.isFinite(rate) && rate > 0) {
          return { rate, time: new Date(Number(q.timestamp) * 1000), source: 'AwesomeAPI' }
        }
      } catch { /* cai para a Frankfurter */ }
    }
    const data = await fetchJson(`https://api.frankfurter.dev/v1/latest?from=${from}&to=${to}`)
    const rate = data?.rates?.[to]
    if (!rate) throw new Error('Cotação indisponível')
    return { rate, time: new Date(data.date + 'T16:00:00Z'), source: 'BCE (Frankfurter)' }
  })
}

export const RANGES = [
  { key: '5D', label: '5 D', days: 7 },
  { key: '1M', label: '1 M', days: 31 },
  { key: '6M', label: '6 M', days: 183 },
  { key: '1A', label: '1 A', days: 366 },
  { key: '5A', label: '5 A', days: 1827 }
]

export const hasHistory = (from, to) => !NO_HISTORY.has(from) && !NO_HISTORY.has(to) && from !== to

/** Série histórica diária: [{ date: 'YYYY-MM-DD', value }] */
export function getHistory (from, to, rangeKey) {
  const range = RANGES.find(r => r.key === rangeKey) || RANGES[1]
  return cached(`hist:${from}-${to}:${range.key}`, 30 * 60_000, async () => {
    const start = new Date(Date.now() - range.days * 86_400_000).toISOString().slice(0, 10)
    try {
      const pts = await proxy({ tipo: 'historico', de: from, para: to, inicio: start })
      if (Array.isArray(pts)) return pts
    } catch { /* tenta a API direto */ }
    const data = await fetchJson(`https://api.frankfurter.dev/v1/${start}..?from=${from}&to=${to}`)
    return Object.entries(data?.rates || {})
      .map(([date, r]) => ({ date, value: r[to] }))
      .filter(p => Number.isFinite(p.value))
      .sort((a, b) => a.date.localeCompare(b.date))
  })
}

let displayNames = null
export function currencyName (code) {
  try {
    displayNames ||= new Intl.DisplayNames(['pt-BR'], { type: 'currency' })
    const n = displayNames.of(code)
    return n ? n.charAt(0).toUpperCase() + n.slice(1) : code
  } catch {
    return code
  }
}
