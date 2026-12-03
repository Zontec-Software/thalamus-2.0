<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { addDays, today } from '../../domain/engine'

/** Calendário da OP: quantas OPs começam em cada dia. É o que o almoxarifado separa. */
const props = defineProps<{ start?: string; end?: string; max?: string; counts: Record<string, number> }>()
const emit = defineEmits<{ pick: [date: string] }>()

const month = ref((props.start || today()).slice(0, 7))
watch(() => props.start, value => { if (value) month.value = value.slice(0, 7) })

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const title = computed(() => `${MONTHS[Number(month.value.slice(5, 7)) - 1]} de ${month.value.slice(0, 4)}`)
const cells = computed(() => {
  const first = `${month.value}-01`
  const offset = new Date(`${first}T12:00:00`).getDay()
  const start = addDays(first, -offset)
  return Array.from({ length: 42 }, (_, index) => addDays(start, index))
})
function move(delta: number) {
  const [year, value] = month.value.split('-').map(Number)
  const next = new Date(year, value - 1 + delta, 1)
  month.value = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
}
const disabled = (date: string) => Boolean(props.max && props.max >= today() && date > props.max)
const inRange = (date: string) => Boolean(props.start && props.end && date >= props.start && date <= props.end)
</script>

<template>
  <div class="op-picker">
    <header>
      <button type="button" class="icon-plain" title="Mês anterior" @click="move(-1)"><ChevronLeft :size="16" /></button>
      <strong>{{ title }}</strong>
      <button type="button" class="icon-plain" title="Próximo mês" @click="move(1)"><ChevronRight :size="16" /></button>
    </header>
    <div class="op-grid">
      <span v-for="(day, index) in ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']" :key="`h-${index}`" class="head">{{ day }}</span>
      <button
        v-for="date in cells" :key="date" type="button" :disabled="disabled(date)"
        :class="{ out: date.slice(0, 7) !== month, range: inRange(date), edge: date === start || date === end, today: date === today() }"
        @click="emit('pick', date)"
      >
        {{ Number(date.slice(8, 10)) }}
        <b v-if="counts[date]">{{ counts[date] }}</b>
      </button>
    </div>
    <p class="cell-sub">Os números indicam as OPs que o almoxarifado separa no dia.</p>
  </div>
</template>

<style scoped>
.op-picker { border: 1px solid var(--border); border-radius: 10px; padding: 10px; background: #fbfcfd; }
.op-picker header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; font-size: 13px; }
.op-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; }
.op-grid .head { text-align: center; font-size: 10.5px; font-weight: 700; color: var(--muted); }
.op-grid button { position: relative; border: 0; border-radius: 6px; background: transparent; padding: 6px 0 8px; font-size: 12px; color: #2C3051; }
.op-grid button:hover:not(:disabled) { background: #EEF3F8; }
.op-grid button.out { color: #A9B0B8; }
.op-grid button.today { font-weight: 800; text-decoration: underline; }
.op-grid button.range { background: #E5EEF8; }
.op-grid button.edge { background: var(--green-800); color: white; }
.op-grid button:disabled { color: #CDD2D8; cursor: not-allowed; }
.op-grid button b { position: absolute; right: 2px; top: 1px; min-width: 14px; padding: 0 3px; border-radius: 99px; background: #fbe4df; color: #a4442d; font-size: 9px; line-height: 14px; }
</style>
