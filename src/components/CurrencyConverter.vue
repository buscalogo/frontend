<template>
  <section class="cc fade-in rounded-2xl border border-[var(--bl-border)] bg-[var(--bl-surface)] p-5 md:p-6 mb-6">
    <div class="grid gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <!-- Coluna esquerda: cotação + conversor -->
      <div class="min-w-0">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-sm text-[var(--bl-muted)]">1 {{ currencyName(from) }} igual a</p>
            <p v-if="rate" class="text-3xl md:text-4xl font-semibold leading-tight mt-1 break-words">
              {{ formatRate(rate) }} {{ currencyName(to) }}
            </p>
            <p v-else-if="error" class="text-base mt-2 text-red-500">{{ error }}</p>
            <div v-else class="h-9 w-56 mt-2 rounded animate-pulse bg-[var(--bl-border)]"></div>
          </div>
          <button
            type="button"
            class="shrink-0 w-10 h-10 rounded-full border border-[var(--bl-border)] flex items-center justify-center text-[var(--bl-muted)] hover:text-[var(--bl-amber)] hover:border-[var(--bl-amber)] transition-colors"
            title="Inverter moedas"
            @click="swap"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M7 4v16m0 0l-3-3m3 3l3-3M17 20V4m0 0l-3 3m3-3l3 3" />
            </svg>
          </button>
        </div>
        <p v-if="rateTime" class="text-xs text-[var(--bl-muted)] mt-2">
          {{ formatTime(rateTime) }}<span v-if="rateSource"> · Fonte: {{ rateSource }}</span>
        </p>

        <div class="mt-5 space-y-3">
          <div class="cc-field">
            <input
              :value="amountFromText"
              inputmode="decimal"
              aria-label="Valor de origem"
              class="cc-input"
              @input="onInputFrom($event.target.value)"
              @blur="normalizeInputs"
            >
            <span class="cc-sep"></span>
            <select v-model="from" class="cc-select" aria-label="Moeda de origem">
              <option v-for="c in currencyOptions" :key="c.code" :value="c.code">{{ c.name }}</option>
            </select>
          </div>
          <div class="cc-field">
            <input
              :value="amountToText"
              inputmode="decimal"
              aria-label="Valor convertido"
              class="cc-input"
              @input="onInputTo($event.target.value)"
              @blur="normalizeInputs"
            >
            <span class="cc-sep"></span>
            <select v-model="to" class="cc-select" aria-label="Moeda de destino">
              <option v-for="c in currencyOptions" :key="c.code" :value="c.code">{{ c.name }}</option>
            </select>
          </div>
        </div>
      </div>

      <!-- Coluna direita: gráfico -->
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-1 mb-2">
          <button
            v-for="r in RANGES"
            :key="r.key"
            type="button"
            :class="['px-2.5 py-1 rounded-full text-xs font-medium transition-colors',
              range === r.key ? 'bg-[var(--bl-amber-soft)] text-[var(--bl-amber)]' : 'text-[var(--bl-muted)] hover:text-[var(--bl-ink)]']"
            :disabled="!historyAvailable"
            @click="range = r.key"
          >{{ r.label }}</button>
          <span v-if="variation !== null" :class="['ml-auto text-xs font-medium', variation >= 0 ? 'text-[var(--bl-url)]' : 'text-red-500']">
            {{ variation >= 0 ? '▲' : '▼' }} {{ formatPct(variation) }}
          </span>
        </div>

        <div class="relative h-48 select-none" ref="chartBox" @mousemove="onHover" @mouseleave="hoverIndex = null" @touchmove.passive="onHover">
          <p v-if="!historyAvailable" class="absolute inset-0 flex items-center justify-center text-xs text-[var(--bl-muted)]">
            Histórico indisponível para este par.
          </p>
          <div v-else-if="historyLoading && !points.length" class="absolute inset-0 rounded-lg animate-pulse bg-[var(--bl-border)]/40"></div>
          <svg v-else-if="points.length > 1" :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" class="w-full h-full overflow-visible">
            <defs>
              <linearGradient :id="gradId" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" :stop-color="lineColor" stop-opacity="0.28" />
                <stop offset="100%" :stop-color="lineColor" stop-opacity="0" />
              </linearGradient>
            </defs>
            <g v-for="t in yTicks" :key="t.value">
              <line :x1="PL" :x2="W" :y1="t.y" :y2="t.y" stroke="var(--bl-border)" stroke-width="1" vector-effect="non-scaling-stroke" />
            </g>
            <path :d="areaPath" :fill="`url(#${gradId})`" />
            <path :d="linePath" fill="none" :stroke="lineColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" />
            <line v-if="hover" :x1="hover.x" :x2="hover.x" :y1="PT" :y2="H - PB" stroke="var(--bl-muted)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
          </svg>
          <!-- rótulos fora do SVG para não distorcer o texto -->
          <template v-if="historyAvailable && points.length > 1">
            <span v-for="t in yTicks" :key="'l' + t.value" class="absolute left-0 -translate-y-1/2 text-[11px] text-[var(--bl-muted)]" :style="{ top: (t.y / H * 100) + '%' }">
              {{ formatAxis(t.value) }}
            </span>
            <span v-for="t in xTicks" :key="'x' + t.date" class="absolute bottom-0 -translate-x-1/2 text-[11px] text-[var(--bl-muted)] whitespace-nowrap" :style="{ left: (t.x / W * 100) + '%' }">
              {{ t.label }}
            </span>
            <span class="absolute w-2.5 h-2.5 rounded-full -translate-x-1/2 -translate-y-1/2" :style="{ background: lineColor, left: (dot.x / W * 100) + '%', top: (dot.y / H * 100) + '%' }"></span>
            <div v-if="hover" class="absolute top-0 px-2 py-1 rounded-md text-xs bg-[var(--bl-bg)] border border-[var(--bl-border)] shadow-sm whitespace-nowrap pointer-events-none"
              :style="tooltipStyle">
              <strong>{{ formatRate(hover.p.value) }}</strong>
              <span class="text-[var(--bl-muted)] ml-1">{{ formatDay(hover.p.date) }}</span>
            </div>
          </template>
        </div>
        <p v-if="historyAvailable && points.length" class="text-[11px] text-[var(--bl-muted)] mt-2 text-right">Histórico diário · BCE via Frankfurter</p>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { CURRENCIES, RANGES, getLiveRate, getHistory, hasHistory, currencyName } from '../utils/currency.js'

const props = defineProps({
  from: { type: String, default: 'USD' },
  to: { type: String, default: 'BRL' },
  amount: { type: Number, default: 1 }
})

const from = ref(props.from)
const to = ref(props.to)
const amountFrom = ref(props.amount)
const lastEdited = ref('from') // qual campo o usuário digitou por último
const amountFromText = ref('')
const amountToText = ref('')

const rate = ref(null)
const rateTime = ref(null)
const rateSource = ref('')
const error = ref('')

const range = ref('1M')
const points = ref([])
const historyLoading = ref(false)
const gradId = `cc-grad-${Math.random().toString(36).slice(2, 8)}`

const currencyOptions = computed(() =>
  CURRENCIES.map(code => ({ code, name: currencyName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
)
const historyAvailable = computed(() => hasHistory(from.value, to.value))

// ---------- formatação ----------
const decimalsFor = (v) => (v >= 1 ? 2 : v >= 0.01 ? 4 : 6)
const formatRate = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: decimalsFor(v), maximumFractionDigits: decimalsFor(v) })
const formatMoney = (v) => (Number.isFinite(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: v < 1 && v > 0 ? 6 : 2 }) : '')
const formatAxis = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: v >= 10 ? 1 : v >= 0.1 ? 2 : 4 })
const formatPct = (v) => Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%'
const formatTime = (d) => rateSource.value === 'AwesomeAPI'
  ? d.toLocaleString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  : 'Fechamento de ' + d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const formatDay = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: range.value === '1A' || range.value === '5A' ? 'numeric' : undefined })

const parseInput = (s) => {
  let t = String(s).replace(/[^\d.,]/g, '')
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  const n = parseFloat(t)
  return Number.isFinite(n) ? n : null
}

// ---------- conversão ----------
const syncTexts = () => {
  if (!rate.value) return
  if (lastEdited.value === 'from') {
    amountToText.value = formatMoney(amountFrom.value * rate.value)
  } else {
    const n = parseInput(amountToText.value)
    if (n !== null) {
      amountFrom.value = n / rate.value
      amountFromText.value = formatMoney(amountFrom.value)
    }
  }
}

const onInputFrom = (v) => {
  lastEdited.value = 'from'
  amountFromText.value = v
  const n = parseInput(v)
  amountFrom.value = n ?? 0
  amountToText.value = n === null ? '' : formatMoney(n * (rate.value || 0))
}

const onInputTo = (v) => {
  lastEdited.value = 'to'
  amountToText.value = v
  const n = parseInput(v)
  if (n === null || !rate.value) { amountFromText.value = ''; return }
  amountFrom.value = n / rate.value
  amountFromText.value = formatMoney(amountFrom.value)
}

const normalizeInputs = () => {
  amountFromText.value = formatMoney(amountFrom.value)
  if (rate.value) amountToText.value = formatMoney(amountFrom.value * rate.value)
  lastEdited.value = 'from'
}

// Como no Google: mantém o valor digitado e só troca as moedas de lugar
const swap = () => {
  const f = from.value
  from.value = to.value
  to.value = f
  amountFromText.value = formatMoney(amountFrom.value)
  amountToText.value = ''
  lastEdited.value = 'from'
}

let rateReq = 0
const loadRate = async (retry = true) => {
  const id = ++rateReq
  error.value = ''
  try {
    const r = await getLiveRate(from.value, to.value)
    if (id !== rateReq) return
    rate.value = r.rate
    rateTime.value = r.source ? r.time : null
    rateSource.value = r.source
    syncTexts()
  } catch {
    if (id !== rateReq) return
    if (retry) { setTimeout(() => { if (id === rateReq) loadRate(false) }, 1500); return }
    rate.value = null
    error.value = 'Não foi possível obter a cotação agora.'
  }
}

let histReq = 0
const loadHistory = async () => {
  const id = ++histReq
  if (!historyAvailable.value) { points.value = []; return }
  historyLoading.value = true
  try {
    const data = await getHistory(from.value, to.value, range.value)
    if (id === histReq) points.value = data
  } catch {
    if (id === histReq) points.value = []
  } finally {
    if (id === histReq) historyLoading.value = false
  }
}

amountFromText.value = formatMoney(amountFrom.value)
watch([from, to], () => { rate.value = null; loadRate(); loadHistory() }, { immediate: true })
watch(range, loadHistory)
watch(() => [props.from, props.to, props.amount], ([f, t, a]) => {
  from.value = f; to.value = t; amountFrom.value = a
  amountFromText.value = formatMoney(a)
  lastEdited.value = 'from'
})

// ---------- gráfico ----------
const W = 400, H = 200, PL = 46, PT = 8, PB = 22
const lineColor = computed(() => (variation.value ?? 0) >= 0 ? '#22a06b' : '#e5484d')

const series = computed(() => {
  // inclui a cotação ao vivo como último ponto, se for mais recente
  const pts = [...points.value]
  if (pts.length && rate.value && rateTime.value) {
    const today = new Date().toISOString().slice(0, 10)
    if (pts[pts.length - 1].date < today && rateSource.value === 'AwesomeAPI') pts.push({ date: today, value: rate.value })
  }
  return pts
})

const bounds = computed(() => {
  const vals = series.value.map(p => p.value)
  let min = Math.min(...vals), max = Math.max(...vals)
  if (min === max) { min *= 0.99; max *= 1.01 }
  const pad = (max - min) * 0.08
  return { min: min - pad, max: max + pad }
})

const xy = (i, v) => {
  const n = series.value.length - 1 || 1
  const x = PL + (i / n) * (W - PL)
  const { min, max } = bounds.value
  const y = PT + (1 - (v - min) / (max - min)) * (H - PT - PB)
  return { x, y }
}

const linePath = computed(() => series.value.map((p, i) => {
  const { x, y } = xy(i, p.value)
  return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`
}).join(''))

const areaPath = computed(() => {
  if (!series.value.length) return ''
  const last = xy(series.value.length - 1, 0).x
  return `${linePath.value}L${last},${H - PB}L${PL},${H - PB}Z`
})

const yTicks = computed(() => {
  const { min, max } = bounds.value
  return [0, 1, 2, 3].map(k => {
    const value = max - ((max - min) * k) / 3
    return { value, y: xy(0, value).y }
  })
})

const xTicks = computed(() => {
  const n = series.value.length
  if (n < 3) return []
  return [Math.round(n * 0.3), Math.round(n * 0.75)].map(i => {
    const p = series.value[i]
    const d = new Date(p.date + 'T12:00:00')
    const label = range.value === '5A' || range.value === '1A'
      ? d.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' })
      : d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })
    return { date: p.date, x: xy(i, p.value).x, label }
  })
})

const dot = computed(() => {
  const i = hover.value ? hover.value.i : series.value.length - 1
  return xy(i, series.value[i]?.value ?? 0)
})

const variation = computed(() => {
  const s = series.value
  if (s.length < 2) return null
  return ((s[s.length - 1].value - s[0].value) / s[0].value) * 100
})

const chartBox = ref(null)
const hoverIndex = ref(null)
const onHover = (e) => {
  const box = chartBox.value?.getBoundingClientRect()
  if (!box || series.value.length < 2) return
  const clientX = e.touches ? e.touches[0].clientX : e.clientX
  const xSvg = ((clientX - box.left) / box.width) * W
  const n = series.value.length - 1
  hoverIndex.value = Math.max(0, Math.min(n, Math.round(((xSvg - PL) / (W - PL)) * n)))
}
const hover = computed(() => {
  if (hoverIndex.value === null || !series.value[hoverIndex.value]) return null
  const i = hoverIndex.value
  const p = series.value[i]
  return { i, p, ...xy(i, p.value) }
})
const tooltipStyle = computed(() => {
  const pct = (hover.value.x / W) * 100
  return pct > 60 ? { right: (100 - pct) + '%', marginRight: '8px' } : { left: pct + '%', marginLeft: '8px' }
})
</script>

<style scoped>
.cc-field {
  display: flex;
  align-items: center;
  border: 1px solid var(--bl-border);
  border-radius: 0.75rem;
  background: var(--bl-surface);
  transition: border-color 0.15s, box-shadow 0.15s;
}
.cc-field:focus-within {
  border-color: var(--bl-amber);
  box-shadow: 0 0 0 2px rgba(232, 148, 42, 0.25);
}
.cc-input {
  flex: 1 1 5rem;
  width: 5rem;
  min-width: 0;
  padding: 0.85rem 1rem;
  background: transparent;
  color: var(--bl-ink);
  font-size: 1.05rem;
  outline: none;
}
.cc-sep {
  width: 1px;
  align-self: stretch;
  margin: 0.6rem 0;
  background: var(--bl-border);
}
.cc-select {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 70%;
  padding: 0.85rem 0.5rem 0.85rem 0.75rem;
  background: transparent;
  color: var(--bl-ink);
  font-size: 0.95rem;
  text-align: right;
  outline: none;
  cursor: pointer;
}
.cc-select option {
  background: var(--bl-surface);
  color: var(--bl-ink);
}
</style>
