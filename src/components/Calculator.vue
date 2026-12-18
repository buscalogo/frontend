<template>
  <section
    ref="root"
    class="calc fade-in rounded-2xl border border-[var(--bl-border)] bg-[var(--bl-surface)] p-4 md:p-5 mb-6 outline-none"
    tabindex="0"
    aria-label="Calculadora"
    @keydown="onKey"
  >
    <!-- Visor -->
    <div class="calc-display rounded-xl border border-[var(--bl-border)] px-4 pt-2 pb-3 mb-3 text-right">
      <div class="h-5 text-xs text-[var(--bl-muted)] truncate">{{ topLine }}</div>
      <div class="calc-main text-3xl md:text-4xl font-medium leading-tight break-all">
        <span>{{ mainText }}</span><span v-if="ghostParens" class="opacity-35">{{ ghostParens }}</span>
      </div>
    </div>

    <!-- Teclado (7 colunas, como no Google) -->
    <div class="grid grid-cols-7 gap-1.5 md:gap-2">
      <button type="button" class="calc-btn calc-fn text-[11px] md:text-xs" :class="!deg && 'calc-on'" @click="deg = false">Rad</button>
      <button type="button" class="calc-btn calc-fn text-[11px] md:text-xs" :class="deg && 'calc-on'" @click="deg = true">Deg</button>
      <button type="button" class="calc-btn calc-fn" @click="press('!')">x!</button>
      <button type="button" class="calc-btn calc-fn" @click="press('(')">(</button>
      <button type="button" class="calc-btn calc-fn" @click="press(')')">)</button>
      <button type="button" class="calc-btn calc-fn" @click="press('%')">%</button>
      <button type="button" class="calc-btn calc-fn" @click="clearKey">{{ showAC ? 'AC' : 'CE' }}</button>

      <button type="button" class="calc-btn calc-fn" :class="inv && 'calc-on'" @click="inv = !inv">Inv</button>
      <button type="button" class="calc-btn calc-fn" @click="fnKey('sin')" v-html="inv ? 'sin<sup>-1</sup>' : 'sin'"></button>
      <button type="button" class="calc-btn calc-fn" @click="fnKey('ln')" v-html="inv ? 'e<sup>x</sup>' : 'ln'"></button>
      <button type="button" class="calc-btn calc-num" @click="press('7')">7</button>
      <button type="button" class="calc-btn calc-num" @click="press('8')">8</button>
      <button type="button" class="calc-btn calc-num" @click="press('9')">9</button>
      <button type="button" class="calc-btn calc-fn" @click="press('/')">÷</button>

      <button type="button" class="calc-btn calc-fn" @click="press('π')">π</button>
      <button type="button" class="calc-btn calc-fn" @click="fnKey('cos')" v-html="inv ? 'cos<sup>-1</sup>' : 'cos'"></button>
      <button type="button" class="calc-btn calc-fn" @click="fnKey('log')" v-html="inv ? '10<sup>x</sup>' : 'log'"></button>
      <button type="button" class="calc-btn calc-num" @click="press('4')">4</button>
      <button type="button" class="calc-btn calc-num" @click="press('5')">5</button>
      <button type="button" class="calc-btn calc-num" @click="press('6')">6</button>
      <button type="button" class="calc-btn calc-fn" @click="press('*')">×</button>

      <button type="button" class="calc-btn calc-fn" @click="press('e')">e</button>
      <button type="button" class="calc-btn calc-fn" @click="fnKey('tan')" v-html="inv ? 'tan<sup>-1</sup>' : 'tan'"></button>
      <button type="button" class="calc-btn calc-fn" @click="fnKey('sqrt')" v-html="inv ? 'x<sup>2</sup>' : '√'"></button>
      <button type="button" class="calc-btn calc-num" @click="press('1')">1</button>
      <button type="button" class="calc-btn calc-num" @click="press('2')">2</button>
      <button type="button" class="calc-btn calc-num" @click="press('3')">3</button>
      <button type="button" class="calc-btn calc-fn" @click="press('-')">−</button>

      <button type="button" class="calc-btn calc-fn" @click="fnKey('ans')">{{ inv ? 'Rnd' : 'Ans' }}</button>
      <button type="button" class="calc-btn calc-fn" @click="press('E')">EXP</button>
      <button type="button" class="calc-btn calc-fn" @click="fnKey('pow')" v-html="inv ? '<sup>y</sup>√x' : 'x<sup>y</sup>'"></button>
      <button type="button" class="calc-btn calc-num" @click="press('0')">0</button>
      <button type="button" class="calc-btn calc-num" @click="press('.')">,</button>
      <button type="button" class="calc-btn calc-eq" @click="equals">=</button>
      <button type="button" class="calc-btn calc-fn" @click="press('+')">+</button>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { evaluate, formatNumber, prettify } from '../utils/calc.js'

const props = defineProps({
  initial: { type: String, default: '' }
})

const root = ref(null)
const expr = ref('')          // expressão sendo digitada (sintaxe interna)
const ans = ref(0)
const lastExpr = ref('')      // conta anterior, exibida como "2 + 2 ="
const justEvaluated = ref(false)
const error = ref(false)
const deg = ref(true)
const inv = ref(false)


const ghostParens = computed(() => {
  if (justEvaluated.value || error.value) return ''
  let n = 0
  for (const c of expr.value) n += c === '(' ? 1 : c === ')' ? -1 : 0
  return n > 0 ? ')'.repeat(n) : ''
})

const mainText = computed(() => {
  if (error.value) return 'Error'
  if (justEvaluated.value) return formatNumber(ans.value)
  return expr.value ? prettify(expr.value) : '0'
})

const topLine = computed(() => {
  if (justEvaluated.value || error.value) return lastExpr.value ? `${lastExpr.value} =` : ''
  return lastExpr.value ? `Ans = ${formatNumber(ans.value)}` : ''
})

const showAC = computed(() => justEvaluated.value || error.value || !expr.value)

function press (token) {
  if (error.value) { expr.value = ''; error.value = false }
  if (justEvaluated.value) {
    justEvaluated.value = false
    // operador depois do "=" continua a partir do resultado (Ans)
    expr.value = /^[+\-*/^!%E]/.test(token) ? 'Ans' : ''
  }
  // evita dois operadores binários seguidos: troca o anterior
  if (/^[+*/^]/.test(token) && /[+\-*/^]$/.test(expr.value)) {
    expr.value = expr.value.slice(0, -1)
  }
  // operador sem nada antes usa o resultado anterior (o "−" vira sinal)
  if (/^[+*/^!%E]/.test(token) && !expr.value) expr.value = 'Ans'
  expr.value += token
  inv.value = false
}

function fnKey (name) {
  const i = inv.value
  switch (name) {
    case 'sin': case 'cos': case 'tan': return press((i ? 'a' : '') + name + '(')
    case 'ln': return press(i ? 'e^(' : 'ln(')
    case 'log': return press(i ? '10^(' : 'log(')
    case 'sqrt': return press(i ? '^2' : '√(')
    case 'pow': return press(i ? '^(1/' : '^')
    case 'ans': return press(i ? String(Math.round(Math.random() * 1e7) / 1e7) : 'Ans')
  }
}

function equals () {
  if (error.value || justEvaluated.value || !expr.value) return
  const shown = prettify(expr.value) + ghostParens.value
  try {
    ans.value = evaluate(expr.value, { deg: deg.value, ans: ans.value })
    lastExpr.value = shown
    justEvaluated.value = true
  } catch {
    lastExpr.value = shown
    error.value = true
  }
  inv.value = false
}

const TOKEN_TAIL = /(asin\(|acos\(|atan\(|sin\(|cos\(|tan\(|ln\(|log\(|√\(|Ans|.)$/
function clearKey () {
  if (showAC.value) {
    expr.value = ''
    justEvaluated.value = false
    error.value = false
    return
  }
  expr.value = expr.value.replace(TOKEN_TAIL, '')
}

// Teclado físico (com a calculadora em foco)
function onKey (e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const k = e.key
  let handled = true
  if (/^[0-9]$/.test(k)) press(k)
  else if (k === '.' || k === ',') press('.')
  else if (['+', '-', '*', '/', '^', '(', ')', '%', '!'].includes(k)) press(k)
  else if (k === 'x' || k === 'X') press('*')
  else if (k === 'Enter' || k === '=') equals()
  else if (k === 'Backspace') clearKey()
  else if (k === 'Escape' || k === 'Delete') { expr.value = ''; justEvaluated.value = false; error.value = false }
  else if (k === 'p') press('π')
  else if (k === 'e') press('e')
  else if (k === 's') fnKey('sin')
  else if (k === 'c') fnKey('cos')
  else if (k === 't') fnKey('tan')
  else if (k === 'l') fnKey('ln')
  else if (k === 'r') fnKey('sqrt')
  else handled = false
  if (handled) e.preventDefault()
}

// Conta vinda da busca ("2+2") já aparece resolvida, como no Google
function loadFromQuery (q) {
  expr.value = q || ''
  justEvaluated.value = false
  error.value = false
  lastExpr.value = ''
  if (q) equals()
}

watch(() => props.initial, loadFromQuery)
onMounted(() => {
  loadFromQuery(props.initial)
  // foca para o teclado funcionar, sem roubar a rolagem da página
  if (!props.initial) root.value?.focus({ preventScroll: true })
})
</script>

<style scoped>
.calc:focus-visible {
  box-shadow: 0 0 0 2px rgba(232, 148, 42, 0.35);
}
.calc-display {
  background: var(--bl-bg);
}
.calc-btn {
  height: 2.5rem;
  border-radius: 0.6rem;
  font-size: 0.95rem;
  font-weight: 500;
  color: var(--bl-ink);
  transition: background-color 0.12s, transform 0.05s;
  display: flex;
  align-items: center;
  justify-content: center;
  user-select: none;
}
.calc-btn:active {
  transform: scale(0.96);
}
.calc-num {
  background: var(--bl-bg);
  border: 1px solid var(--bl-border);
  font-size: 1.05rem;
}
.calc-num:hover {
  background: var(--bl-border);
}
.calc-fn {
  background: color-mix(in srgb, var(--bl-border) 55%, transparent);
}
.calc-fn:hover {
  background: var(--bl-border);
}
.calc-on {
  color: var(--bl-amber);
  background: var(--bl-amber-soft);
}
.calc-eq {
  background: var(--bl-amber);
  color: #fff;
  font-size: 1.15rem;
}
.calc-eq:hover {
  background: var(--bl-amber-hover);
}
.calc-btn :deep(sup) {
  font-size: 0.65em;
  margin-left: 1px;
}
@media (max-width: 480px) {
  .calc-btn { height: 2.25rem; font-size: 0.8rem; }
  .calc-num { font-size: 0.95rem; }
}
</style>
