// Calculadora: avaliador de expressões (sem eval) e detecção de consultas
// como "calculadora", "cal" ou "2+3*4".
//
// Sintaxe interna: números com ponto decimal, + - * / ^ % ! ( ), constantes
// π, e, Ans; funções sin cos tan asin acos atan ln log √; E = ×10^ (EXP).
// Multiplicação implícita: 2π, 3(4), 2sin(30), (1+2)(3).

const FUNCS = ['asin', 'acos', 'atan', 'sin', 'cos', 'tan', 'ln', 'log', '√']

function tokenize (src) {
  const tokens = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (c === ' ') { i++; continue }
    if (/[\d.]/.test(c)) {
      let j = i
      while (j < src.length && /[\d.]/.test(src[j])) j++
      const raw = src.slice(i, j)
      if ((raw.match(/\./g) || []).length > 1 || raw === '.') throw new Error('número inválido')
      tokens.push({ t: 'num', v: parseFloat(raw) })
      i = j
      continue
    }
    if (src.startsWith('Ans', i)) { tokens.push({ t: 'ans' }); i += 3; continue }
    const fn = FUNCS.find(f => src.startsWith(f, i))
    if (fn) { tokens.push({ t: 'fn', v: fn }); i += fn.length; continue }
    if (c === 'π') { tokens.push({ t: 'num', v: Math.PI }); i++; continue }
    if (c === 'e') { tokens.push({ t: 'num', v: Math.E }); i++; continue }
    if ('+-*/^%!()E'.includes(c)) { tokens.push({ t: c }); i++; continue }
    throw new Error(`caractere inválido: ${c}`)
  }
  return tokens
}

const factorial = (n) => {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN
  let r = 1
  for (let k = 2; k <= n; k++) r *= k
  return r
}

/**
 * Avalia a expressão. Parênteses abertos são fechados no fim (como no Google).
 * @param {string} src
 * @param {{ deg?: boolean, ans?: number }} opts
 */
export function evaluate (src, { deg = false, ans = 0 } = {}) {
  const tokens = tokenize(src)
  let open = 0
  for (const tk of tokens) open += tk.t === '(' ? 1 : tk.t === ')' ? -1 : 0
  for (; open > 0; open--) tokens.push({ t: ')' })

  let pos = 0
  const peek = () => tokens[pos]
  const take = (t) => {
    if (peek()?.t !== t) throw new Error(`esperado ${t}`)
    pos++
  }
  const toRad = (x) => (deg ? (x * Math.PI) / 180 : x)
  const fromRad = (x) => (deg ? (x * 180) / Math.PI : x)
  // Evita 1e-16 em sin(180°) e afins
  const clean = (x) => (Math.abs(x) < 1e-12 ? 0 : x)

  const applyFn = (fn, x) => {
    switch (fn) {
      case 'sin': return clean(Math.sin(toRad(x)))
      case 'cos': return clean(Math.cos(toRad(x)))
      case 'tan': {
        if (deg && Math.abs(x % 180) === 90) return NaN
        return clean(Math.tan(toRad(x)))
      }
      case 'asin': return fromRad(Math.asin(x))
      case 'acos': return fromRad(Math.acos(x))
      case 'atan': return fromRad(Math.atan(x))
      case 'ln': return Math.log(x)
      case 'log': return Math.log10(x)
      case '√': return Math.sqrt(x)
    }
    return NaN
  }

  // início de um fator (para multiplicação implícita)
  const startsFactor = (tk) => tk && (tk.t === 'num' || tk.t === 'ans' || tk.t === 'fn' || tk.t === '(')

  function primary () {
    const tk = peek()
    if (!tk) throw new Error('expressão incompleta')
    if (tk.t === 'num') { pos++; return tk.v }
    if (tk.t === 'ans') { pos++; return ans }
    if (tk.t === '(') {
      pos++
      const v = expr()
      take(')')
      return v
    }
    if (tk.t === 'fn') {
      pos++
      return applyFn(tk.v, unary())
    }
    throw new Error('expressão inválida')
  }

  function postfix () {
    let v = primary()
    for (;;) {
      const t = peek()?.t
      if (t === '!') { pos++; v = factorial(v) } else if (t === '%') { pos++; v = v / 100 } else if (t === 'E') {
        pos++
        let sign = 1
        if (peek()?.t === '-') { pos++; sign = -1 } else if (peek()?.t === '+') pos++
        const exp = peek()
        if (exp?.t !== 'num') throw new Error('expoente inválido')
        pos++
        v = v * Math.pow(10, sign * exp.v)
      } else break
    }
    return v
  }

  function power () {
    const base = postfix()
    if (peek()?.t === '^') {
      pos++
      return Math.pow(base, unary()) // associativo à direita: 2^3^2 = 2^9
    }
    return base
  }

  function unary () {
    const t = peek()?.t
    if (t === '-') { pos++; return -unary() }
    if (t === '+') { pos++; return unary() }
    return power()
  }

  function term () {
    let v = unary()
    for (;;) {
      const tk = peek()
      if (tk?.t === '*') { pos++; v *= unary() } else if (tk?.t === '/') { pos++; v /= unary() } else if (startsFactor(tk)) v *= power()
      else break
    }
    return v
  }

  function expr () {
    let v = term()
    for (;;) {
      const t = peek()?.t
      if (t === '+') { pos++; v += term() } else if (t === '-') { pos++; v -= term() } else break
    }
    return v
  }

  if (!tokens.length) throw new Error('vazia')
  const result = expr()
  if (pos < tokens.length) throw new Error('expressão inválida')
  if (!Number.isFinite(result)) throw new Error('resultado indefinido')
  return result
}

/** Formata como o Google: até 12 dígitos significativos, notação científica nos extremos. */
export function formatNumber (x) {
  if (x === 0) return '0'
  const abs = Math.abs(x)
  let s
  if (abs >= 1e12 || abs < 1e-7) {
    s = x.toExponential(8).replace(/\.?0+e/, 'e').replace('e+', 'e+')
  } else {
    s = String(parseFloat(x.toPrecision(12)))
  }
  return s.replace('.', ',')
}

// Texto interno → texto exibido
export function prettify (src) {
  return src
    .replace(/asin/g, 'sin⁻¹').replace(/acos/g, 'cos⁻¹').replace(/atan/g, 'tan⁻¹')
    .replace(/\*/g, ' × ').replace(/\//g, ' ÷ ')
    .replace(/(?<=[\d)πe!%sn])\+/g, ' + ').replace(/(?<=[\d)πe!%sn])-/g, ' − ')
    .replace(/-/g, '−')
    .replace(/\./g, ',')
}

// ---------- detecção na busca ----------

const normalize = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()

const OPEN_WORDS = /^(cal|calc|calculadora|calculator|calculadora online|calculadora cientifica|calculadora google|abrir calculadora|calculadora simples)$/

/**
 * @returns {{ expr: string } | null} expr vazio = abrir a calculadora zerada
 */
export function parseCalcQuery (query) {
  if (!query || query.length > 120) return null
  const q = normalize(query)
  if (OPEN_WORDS.test(q)) return { expr: '' }

  // Conta digitada na busca: "2+3*4", "2,5 x 4", "raiz de 16", "5!", "sen(30)"
  let e = q
    .replace(/^(quanto e|quanto da|calcule|calcular|calcula)\s+/, '')
    .replace(/[=?]\s*$/, '')
    .replace(/(\d)\s*%\s*de\s*/g, '$1%*')
    .replace(/raiz quadrada de|raiz de|sqrt/g, '√')
    .replace(/\bsen\b/g, 'sin').replace(/\bpi\b/g, 'π')
    .replace(/\b(vezes)\b/g, '*').replace(/\bmais\b/g, '+').replace(/\bmenos\b/g, '-')
    .replace(/\b(dividido por)\b/g, '/').replace(/\belevado a\b/g, '^')
    .replace(/(\d)\s*x\s*(?=[\d(])/g, '$1*')
    .replace(/[×]/g, '*').replace(/[÷:]/g, '/').replace(/[−–]/g, '-').replace(/\*\*/g, '^')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s+/g, '')

  if (!/[+\-*/^!%√]|sin|cos|tan|ln|log/.test(e)) return null
  if (/^-?[\d.]+$/.test(e)) return null // só um número
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(e) || /^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(e)) return null // datas
  if (/^[\d\s()-]{8,}$/.test(e) && !/[+*/^]/.test(e)) return null // telefones/CEP
  e = e.replace(/\be\b/g, 'e')
  try {
    evaluate(e, { deg: true })
    return { expr: e }
  } catch {
    return null
  }
}
