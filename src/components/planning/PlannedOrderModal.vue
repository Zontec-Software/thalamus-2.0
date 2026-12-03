<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Ban, History } from 'lucide-vue-next'
import BaseModal from '../BaseModal.vue'
import EmpresaBadge from '../EmpresaBadge.vue'
import StatusBadge from '../StatusBadge.vue'
import OpDateField from './OpDateField.vue'
import RoutingTable from './RoutingTable.vue'
import StructureTable from './StructureTable.vue'
import { opWindow, planningLines } from '../../domain/planning'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import { fmtDate, fmtDateTime, fmtNumber } from '../../utils/format'
import type { PartnerPatternFile } from '../../types/domain'

/**
 * OP gerada: quantidades, propostas, estrutura e roteiro.
 * Pelo calendário da fábrica as datas são editáveis e cada mudança entra no histórico.
 */
const props = defineProps<{ opId: string | null; editableDates?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const store = useErpStore()
const ui = useUiStore()
const showHistory = ref(false)
const confirmCancel = ref(false)
watch(() => props.opId, () => { showHistory.value = false; confirmCancel.value = false })

const op = computed(() => store.state.productionOrders.find(entry => entry.id === props.opId))
const dates = computed(() => op.value ? opWindow(op.value) : { start: '', end: '' })
const canManage = computed(() => store.can('modulo.planejamento.gerir'))
const cancellable = computed(() => op.value?.origin === 'Planejamento' && ['Aguardando material', 'Planejada'].includes(op.value.status))

/** Linhas da OP: as do planejamento ou, na OP antiga, o pedido de origem. */
const rows = computed<{ key: string; document: string; partner: string; quantity: number; files: PartnerPatternFile[]; pattern?: string }[]>(() => {
  if (!op.value) return []
  const lines = planningLines(store.state, ui.activeTenantId)
  if (op.value.planLines?.length) {
    return op.value.planLines.map(entry => {
      const line = lines.find(candidate => candidate.id === entry.lineId)
      return {
        key: entry.lineId, document: entry.document, partner: entry.partnerId ? store.partnerName(entry.partnerId) : entry.reason ?? 'Estoque',
        quantity: entry.produce, files: line?.files ?? [], pattern: line?.patternName,
      }
    })
  }
  const order = store.state.salesOrders.find(entry => entry.id === op.value!.salesOrderId)
  return order ? [{ key: order.id, document: order.id, partner: store.partnerName(order.customerId), quantity: op.value.quantity, files: [], pattern: undefined }] : []
})
const history = computed(() => op.value?.history ?? [])

function saveDates(input: { startDate?: string; endDate?: string }) {
  if (op.value) store.reschedulePlannedOrder(op.value.id, input)
}
function cancel() {
  if (!op.value) return
  if (store.cancelPlannedOrder(op.value.id)) emit('close')
}
</script>

<template>
  <BaseModal :open="Boolean(op)" :title="op?.id ?? ''" :subtitle="op ? `${store.item(op.itemId).code} · ${store.itemLabel(op.itemId)}` : ''" width="880px" @close="emit('close')">
    <template v-if="op">
      <div class="op-head">
        <StatusBadge :value="op.status" />
        <EmpresaBadge :company-id="op.companyId" />
        <span class="op-head-spacer" />
        <div class="op-history">
          <button type="button" class="button ghost small" title="Histórico de alterações da OP" @click="showHistory = !showHistory"><History :size="15" /> Histórico</button>
          <div v-if="showHistory" class="op-history-pop">
            <p class="op-history-title">Histórico da OP</p>
            <p v-if="!history.length" class="cell-sub">Nenhuma alteração registrada após a programação.</p>
            <ul v-else>
              <li v-for="(entry, index) in history" :key="`${entry.at}-${index}`">
                <strong>{{ entry.field }}: {{ entry.from ? fmtDate(entry.from) : '—' }} → {{ fmtDate(entry.to) }}</strong>
                <span class="cell-sub">{{ entry.actor }} · {{ fmtDateTime(entry.at) }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div class="op-cards">
        <div class="op-card"><span>Quantidade total</span><strong>{{ fmtNumber(op.quantity) }} un</strong></div>
        <template v-if="editableDates && canManage">
          <OpDateField label="Início" :value="dates.start" :start="dates.start" :end="dates.end" @pick="date => saveDates({ startDate: date })" />
          <OpDateField label="Fim" :value="dates.end" :start="dates.start" :end="dates.end" @pick="date => saveDates({ endDate: date })" />
        </template>
        <template v-else>
          <div class="op-card"><span>Início</span><strong>{{ dates.start ? fmtDate(dates.start) : '—' }}</strong></div>
          <div class="op-card"><span>Fim</span><strong>{{ dates.end ? fmtDate(dates.end) : '—' }}</strong></div>
        </template>
      </div>

      <div class="card flush op-section">
        <table>
          <thead><tr><th>Proposta</th><th>Cliente</th><th class="center">Qtd</th><th>Arquivo de personalização</th></tr></thead>
          <tbody>
            <tr v-for="row in rows" :key="row.key">
              <td><span class="cell-main">{{ row.document }}</span></td>
              <td>{{ row.partner }}</td>
              <td class="center"><strong>{{ fmtNumber(row.quantity) }} un</strong></td>
              <td>
                <span v-if="row.pattern" class="kind-tag">{{ row.pattern }}</span>
                <template v-for="file in row.files" :key="file.id">
                  <a v-if="file.dataUrl" class="cell-sub file-link" :href="file.dataUrl" :download="file.name">{{ file.name }}</a>
                  <span v-else class="cell-sub">{{ file.name }}</span>
                </template>
                <span v-if="!row.pattern && !row.files.length" class="cell-sub">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3 class="op-title">Estrutura de produtos</h3>
      <div class="card flush op-section"><StructureTable :item-id="op.itemId" :quantity="op.quantity" :materials="op.materials" /></div>
      <h3 class="op-title">Roteiro de produção</h3>
      <div class="card flush op-section"><RoutingTable :steps="op.operations.filter(step => step.name !== 'Retrabalho')" :quantity="op.quantity" /></div>
    </template>
    <template #footer>
      <template v-if="op && cancellable && canManage">
        <template v-if="confirmCancel">
          <span class="op-foot-note">Cancelar a OP {{ op.id }}? A ordem é excluída do sistema e os itens vinculados às propostas voltam para a programação, no topo da tabela.</span>
          <button type="button" class="button secondary" @click="confirmCancel = false">Manter OP</button>
          <button type="button" class="button danger" @click="cancel">Cancelar OP</button>
        </template>
        <template v-else>
          <span class="op-foot-note">O cancelamento devolve os itens vinculados às propostas à programação.</span>
          <button type="button" class="button secondary danger-outline" @click="confirmCancel = true"><Ban :size="15" /> Cancelar OP</button>
          <button type="button" class="button" @click="emit('close')">Fechar</button>
        </template>
      </template>
      <button v-else type="button" class="button" @click="emit('close')">Fechar</button>
    </template>
  </BaseModal>
</template>

<style scoped>
th { position: static; }
.op-head { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.op-head-spacer { flex: 1; }
.op-history { position: relative; }
.op-history-pop { position: absolute; right: 0; top: 34px; z-index: 30; width: 300px; max-height: 260px; overflow-y: auto; padding: 10px; border: 1px solid var(--border); border-radius: 10px; background: white; box-shadow: 0 12px 30px rgba(20, 30, 50, .16); }
.op-history-title { margin: 0 0 6px; font-size: 11px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: #2C3051; }
.op-history-pop ul { margin: 0; padding: 0; list-style: none; }
.op-history-pop li { display: grid; gap: 2px; padding: 6px 0; border-top: 1px solid var(--border); font-size: 12px; }
.op-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 14px; }
.op-card { display: grid; gap: 2px; padding: 9px 12px; border: 1px solid var(--border); border-radius: 10px; background: #f8f9fa; }
.op-card span { font-size: 10px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.op-card strong { font-size: 14px; color: #2C3051; }
.op-section { margin-bottom: 14px; }
.op-title { margin: 4px 0 8px; font-size: 11px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: #2C3051; }
.center { text-align: center; }
.op-foot-note { flex: 1; font-size: 11.5px; color: var(--muted); }
.danger-outline { color: #7A1C1C; border-color: #E0C4C4; }
</style>
