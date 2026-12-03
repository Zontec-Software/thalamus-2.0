<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalendarDays } from 'lucide-vue-next'
import OpDayPicker from './OpDayPicker.vue'
import { opsStartingByDay } from '../../domain/planning'
import { useErpStore } from '../../stores/erp'
import { fmtDate } from '../../utils/format'

/** Campo de data da OP: abre o calendário com as OPs que começam em cada dia. */
const props = defineProps<{ label: string; value?: string; max?: string; start?: string; end?: string; note?: string; disabled?: boolean }>()
const emit = defineEmits<{ pick: [date: string] }>()
const store = useErpStore()
const open = ref(false)
const counts = computed(() => opsStartingByDay(store.state))
function pick(date: string) {
  open.value = false
  emit('pick', date)
}
</script>

<template>
  <div class="op-date">
    <span class="op-date-label">{{ label }}</span>
    <button type="button" class="op-date-button" :disabled="disabled" @click="open = !open">
      <CalendarDays :size="15" /> {{ props.value ? fmtDate(props.value) : 'Selecionar data' }}
    </button>
    <div v-if="open" class="op-date-pop">
      <OpDayPicker :start="start ?? value" :end="end ?? value" :max="max" :counts="counts" @pick="pick" />
      <p v-if="note" class="cell-sub">{{ note }}</p>
    </div>
  </div>
</template>

<style scoped>
.op-date { position: relative; display: grid; gap: 4px; }
.op-date-label { font-size: 10.5px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.op-date-button { display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: white; font-size: 13px; text-align: left; }
.op-date-button:disabled { background: #f4f6f8; cursor: default; }
.op-date-pop { max-width: 300px; padding: 8px; border: 1px solid var(--border); border-radius: 10px; background: white; box-shadow: 0 6px 18px rgba(20, 30, 50, .1); }
.op-date-pop .cell-sub { margin-top: 6px; }
</style>
