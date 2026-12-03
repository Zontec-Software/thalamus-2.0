<script setup lang="ts">
import { computed, ref } from 'vue'
import { GitBranch, Pencil } from 'lucide-vue-next'
import StatusBadge from '../../components/StatusBadge.vue'
import { changeImpact, changeRevisionOf } from '../../domain/engineering'
import { catalogOf } from '../../domain/catalog'
import { useErpStore } from '../../stores/erp'
import type { ChangeStage, EngineeringChange } from '../../types/domain'
import { fmtCurrency, fmtDateTime, fmtNumber } from '../../utils/format'
import ChangeFormModal from './ChangeFormModal.vue'
import ReasonModal from './ReasonModal.vue'

const props = defineProps<{ change: EngineeringChange }>()
const store = useErpStore()
const impact = computed(() => changeImpact(store.state, props.change))
const closed = computed(() => props.change.stage === 'Implementada' || props.change.stage === 'Recusada')
const editing = ref(false)
const refusing = ref(false)

interface StageAction { to: ChangeStage; label: string; secondary?: boolean }
const actions = computed<StageAction[]>(() => {
  switch (props.change.stage) {
    case 'Solicitada': return [{ to: 'Em análise', label: 'Iniciar análise' }]
    case 'Em análise': return [{ to: 'Implementada', label: 'Implementar e publicar' }, { to: 'Solicitada', label: 'Devolver', secondary: true }]
    default: return []
  }
})
const revisionOf = (itemId: string) => changeRevisionOf(store.state, props.change, itemId)
/** Revisão do mesmo produto aberta por outra origem: a mudança não a toma. */
const otherOrigin = (itemId: string) => {
  const item = store.state.items.find(entry => entry.id === itemId)
  const target = item?.draft ?? (item && catalogOf(item).lifecycle === 'Em criação ou revisão' ? item : undefined)
  const origin = target ? catalogOf(target).revisionOrigin : undefined
  return origin && !(origin.kind === 'ECO' && origin.id === props.change.id) ? origin.id : undefined
}
const publishedIn = (itemId: string) => {
  const item = store.state.items.find(entry => entry.id === itemId)
  return item ? catalogOf(item).history.find(entry => entry.events.some(event => event.after.includes(props.change.id)))?.version : undefined
}
const STAGE_TONE: Record<ChangeStage, string> = { Solicitada: 'neutral', 'Em análise': 'info', Implementada: 'success', Recusada: 'danger' }
</script>

<template>
  <div class="change-detail">
    <div class="section-head" style="margin-top:0">
      <div>
        <span class="eyebrow">{{ change.id }} · {{ change.priority }}</span>
        <h3 style="margin:2px 0 4px">{{ change.title }}</h3>
        <p>{{ change.reason }}</p>
        <p v-if="change.papId" class="cell-sub">Aberta pelo pedido <RouterLink :to="`/revisoes/${change.papId}`">{{ change.papId }}</RouterLink><template v-if="change.opportunityId"> da oportunidade {{ change.opportunityId }}</template>.</p>
        <p v-else-if="change.opportunityId" class="cell-sub">Ligada à oportunidade {{ change.opportunityId }}.</p>
      </div>
      <StatusBadge :value="change.stage" :tone="STAGE_TONE[change.stage]" />
    </div>
    <div class="meta-line">
      <span>Pedida por <b>{{ change.requestedBy }}</b> em {{ fmtDateTime(change.requestedAt) }}</span>
      <span>Estoque atual: <b>{{ change.disposition }}</b></span>
      <span>Efetiva em <b>{{ change.effectiveDate.split('-').reverse().join('/') }}</b></span>
    </div>

    <h4 class="drawer-title">Impacto hoje</h4>
    <table class="dense">
      <thead><tr><th>Produto</th><th>Saldo</th><th>OPs abertas</th><th>Pedidos</th><th>Compras</th><th>Usado em</th><th>Revisão</th></tr></thead>
      <tbody>
        <tr v-for="row in impact" :key="row.item.id">
          <td><RouterLink :to="`/produtos/item/${row.item.id}?aba=manufatura`" class="cell-main code">{{ row.item.code }}</RouterLink><span class="cell-sub">{{ row.item.name }}</span></td>
          <td>{{ fmtNumber(row.stock, 2) }} {{ row.item.unit }}<span v-if="row.stockValue" class="cell-sub">{{ fmtCurrency(row.stockValue) }}</span></td>
          <td :class="{ warn: row.openOps.length }">{{ row.openOps.length }}<span v-if="row.openOps.length" class="cell-sub">{{ row.openOps.slice(0, 3).map(op => op.id).join(', ') }}</span></td>
          <td :class="{ warn: row.openOrders.length }">{{ row.openOrders.length }}</td>
          <td>{{ row.openPurchases.length }}</td>
          <td>{{ row.parents.length }}<span v-if="row.parents.length" class="cell-sub">{{ row.parents.slice(0, 3).map(parent => parent.code).join(', ') }}</span></td>
          <td>
            <template v-if="change.stage === 'Implementada' && publishedIn(row.item.id)"><span class="status success">publicada v{{ publishedIn(row.item.id) }}</span></template>
            <RouterLink v-else-if="revisionOf(row.item.id)" :to="`/produtos/item/${row.item.id}`" class="status warning">revisão aberta</RouterLink>
            <template v-else-if="otherOrigin(row.item.id)"><span class="cell-sub">revisão de {{ otherOrigin(row.item.id) }}</span><button v-if="!closed && change.stage === 'Em análise' && !otherOrigin(row.item.id)!.startsWith('ECO')" class="button ghost small" @click="store.openChangeRevision(change.id, row.item.id)">Vincular</button></template>
            <button v-else-if="!closed && change.stage === 'Em análise'" class="button secondary small" @click="store.openChangeRevision(change.id, row.item.id)"><GitBranch :size="12" /> Abrir revisão</button>
            <span v-else class="cell-sub">—</span>
          </td>
        </tr>
      </tbody>
    </table>
    <p class="cell-sub">Em análise, cada produto do escopo ganha a sua revisão do cadastro inteiro (com estrutura e roteiro, quando o tipo tem). Ao implementar, todas são publicadas juntas, cada uma na sua próxima versão. Recusar descarta as revisões abertas pela mudança.</p>

    <div v-if="!closed" class="filter-row" style="margin-top:10px">
      <button v-for="action in actions" :key="action.to" class="button small" :class="{ secondary: action.secondary }" @click="store.moveChange(change.id, action.to, '')">{{ action.label }}</button>
      <button class="button ghost small" @click="editing = true"><Pencil :size="12" /> Editar</button>
      <button class="button ghost small danger-text" @click="refusing = true">Recusar</button>
    </div>

    <h4 class="drawer-title">Histórico</h4>
    <div v-for="(entry, index) in change.history" :key="index" class="list-row static">
      <div><strong>{{ entry.text }}</strong><span>{{ entry.actor }} · {{ fmtDateTime(entry.at) }}</span></div>
    </div>

    <ChangeFormModal :open="editing" :change="change" @close="editing = false" />
    <ReasonModal :open="refusing" :title="`Recusar ${change.id}`" tone="danger" confirm="Recusar" @close="refusing = false" @confirm="reason => { if (store.moveChange(change.id, 'Recusada', reason) !== undefined) refusing = false }" />
  </div>
</template>
