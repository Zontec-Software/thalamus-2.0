<script setup lang="ts">
import { computed } from 'vue'
import StatusBadge from '../StatusBadge.vue'
import { availableQty, lineNeed } from '../../domain/engine'
import { componentShortfall, isMadeInHouse, planningDemandFor, stockRequestFor } from '../../domain/planning'
import { useErpStore } from '../../stores/erp'
import { fmtNumber } from '../../utils/format'
import type { OpMaterial } from '../../types/domain'

/**
 * Estrutura de produtos. Na linha em planejamento mostra saldo, situação e o tratamento do componente em falta;
 * na OP mostra o total da ordem e o lote separado.
 */
const props = defineProps<{ itemId: string; quantity: number; lineId?: string; materials?: OpMaterial[]; canAct?: boolean }>()
const store = useErpStore()
const product = computed(() => store.item(props.itemId))

const rows = computed(() => (product.value.bom ?? []).map(line => {
  const component = store.item(line.itemId)
  const material = props.materials?.find(entry => entry.itemId === line.itemId)
  const shortfall = componentShortfall(store.state, line, props.quantity)
  const demand = planningDemandFor(store.state, component.id)
  const request = stockRequestFor(store.state, component.id)
  return {
    line, component, material, shortfall, demand, request, made: isMadeInHouse(component),
    total: material?.required ?? lineNeed(line, props.quantity), balance: availableQty(store.state, component.id),
    lot: material?.lots || (component.lots ?? [])[0]?.code || '—',
  }
}))
</script>

<template>
  <p v-if="!rows.length" class="empty-note">Estrutura de produto não cadastrada na Engenharia.</p>
  <table v-else>
    <thead>
      <tr v-if="materials"><th>Componente</th><th>Qtd/un</th><th>Total OP</th><th>Lote</th></tr>
      <tr v-else><th>Componente</th><th>Qtd/un</th><th>Saldo</th><th>Situação</th><th>Tratamento</th></tr>
    </thead>
    <tbody>
      <tr v-for="row in rows" :key="row.line.itemId">
        <td><span class="cell-main">{{ row.component.code }}</span><span class="cell-sub">{{ store.itemLabel(row.component.id) }}</span></td>
        <td>{{ fmtNumber(row.line.quantity, 3) }} {{ row.component.unit }}<span v-if="row.line.loss" class="cell-sub">perda {{ row.line.loss }}%</span></td>
        <template v-if="materials">
          <td>{{ fmtNumber(row.total, 2) }} {{ row.component.unit }}</td>
          <td>{{ row.lot }}</td>
        </template>
        <template v-else>
          <td>{{ fmtNumber(row.balance, 2) }}</td>
          <td><StatusBadge :value="row.shortfall > 0 ? `Faltam ${fmtNumber(row.shortfall, 2)}` : 'Disponível'" :tone="row.shortfall > 0 ? 'danger' : 'success'" /></td>
          <td>
            <template v-if="row.shortfall > 0 && lineId">
              <span v-if="!row.made && row.demand" class="status info">{{ row.demand.id }}</span>
              <span v-else-if="row.made && row.request" class="status info">{{ row.request.id }}</span>
              <button v-else-if="canAct && !row.made" type="button" class="button small secondary" @click.stop="store.demandPlanningComponent(lineId, row.component.id)">Demandar compra</button>
              <button v-else-if="canAct" type="button" class="button small secondary" @click.stop="store.producePlanningComponent(lineId, row.component.id)">Gerar OP</button>
              <span v-else class="cell-sub">—</span>
            </template>
            <span v-else class="cell-sub">—</span>
          </td>
        </template>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
th { position: static; }
</style>
