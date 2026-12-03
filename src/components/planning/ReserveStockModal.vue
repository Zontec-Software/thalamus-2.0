<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseModal from '../BaseModal.vue'
import { planningLines } from '../../domain/planning'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import { fmtNumber } from '../../utils/format'

/** Reserva do produto acabado para a linha: o que fica reservado não precisa ser produzido. */
const props = defineProps<{ lineId: string | null }>()
const emit = defineEmits<{ close: [] }>()
const store = useErpStore()
const ui = useUiStore()

const line = computed(() => props.lineId ? planningLines(store.state, ui.activeTenantId).find(entry => entry.id === props.lineId) : undefined)
const quantity = ref(0)
watch(() => props.lineId, () => { quantity.value = line.value?.reserved ?? 0 }, { immediate: true })

const maximum = computed(() => line.value ? Math.min(line.value.quantity, line.value.available) : 0)
const reserved = computed(() => Math.min(Math.max(Number(quantity.value) || 0, 0), maximum.value))
const produce = computed(() => line.value ? Math.max(0, line.value.quantity - reserved.value) : 0)

function save() {
  if (line.value && store.reservePlanningStock(line.value.id, reserved.value)) emit('close')
}
</script>

<template>
  <BaseModal :open="Boolean(line)" title="Reservar estoque em expedição" :subtitle="line ? `${store.itemLabel(line.itemId)} · Proposta ${line.document}` : ''" width="460px" @close="emit('close')">
    <template v-if="line">
      <div class="reserve-cards">
        <div><span>Necessário</span><strong>{{ fmtNumber(line.quantity) }}</strong></div>
        <div><span>Disponível em expedição</span><strong>{{ fmtNumber(Math.max(0, line.available - line.reserved)) }}</strong></div>
      </div>
      <div class="field">
        <label for="reserve-quantity">Quantidade a reservar</label>
        <input id="reserve-quantity" v-model.number="quantity" type="number" min="0" :max="maximum" />
        <small>Máximo disponível para reserva: {{ fmtNumber(maximum) }}</small>
      </div>
      <div class="reserve-produce"><span>Produzir</span><strong>{{ fmtNumber(produce) }} un</strong></div>
    </template>
    <template #footer>
      <button type="button" class="button secondary" @click="emit('close')">Cancelar</button>
      <button type="button" class="button" @click="save">Salvar reserva</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.reserve-cards { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
.reserve-cards div { display: grid; gap: 4px; padding: 12px; border: 1px solid var(--border); border-radius: 10px; background: #f8f9fa; }
.reserve-cards span { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.reserve-cards strong { font-size: 18px; color: #2C3051; }
.reserve-produce { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: #F3EDFA; color: #5B3F86; font-size: 13px; }
</style>
