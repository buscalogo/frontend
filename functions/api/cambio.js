// Cloudflare Pages Function: GET /api/cambio
// Proxy das cotações para o conversor de moedas. Servir pelo próprio domínio
// evita bloqueio por extensões/Shields (Brave, uBlock) que barram as APIs de
// terceiros chamadas direto do navegador.
//
//   /api/cambio?tipo=atual&de=USD&para=BRL
//   /api/cambio?tipo=historico&de=USD&para=BRL&inicio=2026-11-16

const MOEDAS = new Set([
  'BRL', 'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'CNY', 'MXN',
  'ARS', 'INR', 'KRW', 'HKD', 'NZD', 'SGD', 'SEK', 'NOK', 'DKK', 'PLN',
  'CZK', 'HUF', 'ILS', 'IDR', 'ISK', 'MYR', 'PHP', 'RON', 'THB', 'TRY', 'ZAR'
])

const json = (data, status = 200, maxAge = 60) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': status === 200 ? `public, max-age=${maxAge}` : 'no-store'
  }
})

const buscar = async (url, cacheTtl) => {
  const res = await fetch(url, {
    headers: { accept: 'application/json', 'user-agent': 'BuscaLogo-Cambio/1.0' },
    cf: { cacheTtl, cacheEverything: true },
    signal: AbortSignal.timeout(5000)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

async function cotacaoAtual (de, para) {
  if (['BRL', 'ARS'].includes(de) || ['BRL', 'ARS'].includes(para)) {
    try {
      const data = await buscar(`https://economia.awesomeapi.com.br/json/last/${de}-${para}`, 60)
      const q = data?.[`${de}${para}`]
      const rate = parseFloat(q?.bid)
      if (Number.isFinite(rate) && rate > 0) {
        return { rate, time: Number(q.timestamp) * 1000, source: 'AwesomeAPI' }
      }
    } catch { /* cai para a Frankfurter */ }
  }
  const data = await buscar(`https://api.frankfurter.dev/v1/latest?from=${de}&to=${para}`, 600)
  const rate = data?.rates?.[para]
  if (!rate) throw new Error('cotação indisponível')
  return { rate, time: Date.parse(data.date + 'T16:00:00Z'), source: 'BCE (Frankfurter)' }
}

export async function onRequestGet ({ request }) {
  const url = new URL(request.url)
  const tipo = url.searchParams.get('tipo') || 'atual'
  const de = (url.searchParams.get('de') || '').toUpperCase()
  const para = (url.searchParams.get('para') || '').toUpperCase()

  if (!MOEDAS.has(de) || !MOEDAS.has(para)) return json({ erro: 'moeda inválida' }, 400)

  try {
    if (tipo === 'atual') {
      if (de === para) return json({ rate: 1, time: Date.now(), source: '' })
      return json(await cotacaoAtual(de, para), 200, 60)
    }
    if (tipo === 'historico') {
      const inicio = url.searchParams.get('inicio') || ''
      if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio)) return json({ erro: 'data inválida' }, 400)
      const data = await buscar(`https://api.frankfurter.dev/v1/${inicio}..?from=${de}&to=${para}`, 1800)
      const pontos = Object.entries(data?.rates || {})
        .map(([date, r]) => ({ date, value: r[para] }))
        .filter(p => Number.isFinite(p.value))
        .sort((a, b) => a.date.localeCompare(b.date))
      return json(pontos, 200, 1800)
    }
    return json({ erro: 'tipo inválido' }, 400)
  } catch (e) {
    return json({ erro: 'falha ao consultar a cotação' }, 502)
  }
}
