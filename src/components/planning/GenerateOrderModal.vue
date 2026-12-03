<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { AlertTriangle, Gauge } from 'lucide-vue-next'
import BaseModal from '../BaseModal.vue'
import EmpresaBadge from '../EmpresaBadge.vue'
import OpDateField from './OpDateField.vue'
import { today } from '../../domain/engine'
import { planningLines, productionEstimate, suggestedWindow, workdaysBetween } from '../../domain/planning'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import { fmtDate, fmtNumber } from '../../utils/format'

/** Datas da OP enviada à fábrica, a partir da coluna Enviar da tabela. */
const props = defineProps<{ lineIds: string[] | null }>()
const emit = defineEmits<{ close: []; generated: [opId: string] }>()
const store = useErpStore()
const ui = useUiStore()

const lines = computed(() => {
  const ids = props.lineIds ?? []
  return planningLines(store.state, ui.activeTenantId).filter(line => ids.includes(line.id) && line.produce > 0 && !line.sent)
})
const item = computed(() => lines.value[0] ? store.item(lines.value[0].itemId) : undefined)
const quantity = computed(() => lines.value.reduce((sum, line) => sum + line.produce, 0))
const startDate = ref('')
const endDate = ref('')
const error = ref('')
const limit = computed(() => suggestedWindow(lines.value).limit)
const overdue = computed(() => Boolean(limit.value && limit.value < today()))

watch(() => props.lineIds, ids => {
  if (!ids) return
  const window = suggestedWindow(lines.value)
  startDate.value = window.startDate
  endDate.value = window.endDate
  error.value = ''
}, { immediate: true })

const estimate = computed(() => item.value && startDate.value && endDate.value
  ? productionEstimate(store.state, item.value.id, quantity.value, startDate.value, endDate.value, ui.activeTenantId)
  : undefined)
const selectedDays = computed(() => startDate.value && endDate.value ? workdaysBetween(startDate.value, endDate.value).length : 0)
const companyId = computed(() => lines.value[0]?.companyId)

const days = (value: number) => fmtNumber(value, 2)

function confirm() {
  if (!startDate.value || !endDate.value) { error.value = 'Informe as datas de início e fim.'; return }
  if (endDate.value < startDate.value) { error.value = 'A data de fim não pode ser antes do início.'; return }
  if (limit.value && !overdue.value && endDate.value > limit.value) { error.value = `A data de fim deve ser até ${fmtDate(limit.value)}.`; return }
  error.value = ''
  const op = store.generatePlannedOrder({ lineIds: lines.value.map(line => line.id), startDate: startDate.value, endDate: endDate.value })
  if (op && op !== true) emit('generated', op.id)
}
</script>

<template>
  <BaseModal
    :open="Boolean(lineIds && item)" title="Gerar ordem de produção" width="640px"
    :subtitle="item ? `${item.code} · ${store.itemLabel(item.id)} — ${fmtNumber(quantity)} un` : ''"
    @close="emit('close')"
  >
    <template v-if="item">
      <div class="gen-company"><span class="cell-sub">Empresa</span><EmpresaBadge :company-id="companyId" /></div>
      <div class="gen-dates">
        <OpDateField label="Início" :value="startDate" :start="startDate" :end="endDate" @pick="date => (startDate = date)" />
        <OpDateField
          label="Fim" :value="endDate" :start="startDate" :end="endDate" :max="limit"
          :note="limit ? `Até ${fmtDate(limit)}, a entrega mais próxima das propostas.` : 'Nenhuma data limite nas propostas comerciais.'"
          @pick="date => (endDate = date)"
        />
      </div>
      <p class="cell-sub">
        {{ limit ? `Fim até ${fmtDate(limit)}, a entrega mais próxima das propostas comerciais.` : 'Nenhuma data de entrega nas propostas comerciais.' }}
      </p>
      <p v-if="overdue" class="notice danger">A entrega de {{ fmtDate(limit!) }} já venceu: a OP sai atrasada. Combine a nova data com o cliente.</p>
      <p v-if="error" class="risk-text">{{ error }}</p>

      <section v-if="estimate" class="gen-capacity">
        <h3><Gauge :size="14" /> Capacidade de produção</h3>
        <dl>
          <div><dt>Quantidade</dt><dd>{{ fmtNumber(quantity) }} un</dd></div>
          <div><dt>Tempo por unidade</dt><dd>{{ days(estimate.perUnitPersonDays) }} dia/pessoa</dd></div>
          <div><dt>Pessoas nas áreas do roteiro</dt><dd>{{ estimate.people }}<span v-if="estimate.areaNames.length" class="cell-sub">{{ estimate.areaNames.join(', ') }}</span></dd></div>
          <div><dt>Tempo necessário</dt><dd>{{ estimate.daysNeeded !== undefined ? `${estimate.daysNeeded} dia(s) útil(eis)` : '—' }}</dd></div>
          <div><dt>Período selecionado</dt><dd>{{ selectedDays > 0 ? `${selectedDays} dia(s) útil(eis)` : '—' }}</dd></div>
        </dl>
        <p v-if="estimate.unmappedSteps" class="cell-sub">{{ estimate.unmappedSteps }} etapa(s) do roteiro sem área de produção: não entram na conta.</p>
        <p v-if="estimate.daysNeeded === undefined && estimate.short" class="notice warning"><AlertTriangle :size="14" /> Sem equipe nas áreas do roteiro: a OP pode ser gerada, mas o prazo e a capacidade ficam sem base. Cadastre a equipe na aba Fábrica.</p>
        <p v-else-if="estimate.short && selectedDays > 0" class="notice warning">
          <AlertTriangle :size="14" /> Falta de capacidade: são necessários {{ estimate.daysNeeded }} dia(s) útil(eis) e o período selecionado tem {{ selectedDays }}.
        </p>
      </section>
    </template>
    <template #footer>
      <button type="button" class="button secondary" @click="emit('close')">Cancelar</button>
      <button type="button" class="button" @click="confirm">Gerar OP</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.gen-company { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.gen-dates { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 6px; }
.gen-capacity { margin-top: 14px; padding: 12px; border: 1px solid var(--border); border-radius: 10px; background: #f8f9fa; }
.gen-capacity h3 { display: flex; align-items: center; gap: 6px; margin: 0 0 8px; font-size: 11px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: #2C3051; }
.gen-capacity dl { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; margin: 0; }
.gen-capacity dt { font-size: 10px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: #8A9099; }
.gen-capacity dd { margin: 0; font-size: 13.5px; font-weight: 600; }
.gen-capacity .notice { display: flex; gap: 6px; align-items: flex-start; margin-top: 10px; }
.risk-text { margin-top: 6px; }
</style>
