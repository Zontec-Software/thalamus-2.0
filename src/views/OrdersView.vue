<style scoped>
.orders-tools { position: static; transform: none; justify-content: flex-end; flex-wrap: wrap; padding: 14px 18px; margin-bottom: 4px; }
.orders-tools .grow { flex: 1 1 240px; min-width: 0; }
</style>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Plus, Search } from 'lucide-vue-next'
import StatusBadge from '../components/StatusBadge.vue'
import NewProposalModal from '../components/sales/NewProposalModal.vue'
import { commercialProposals, invoiceOf, proposalInvoice } from '../domain/commercial'
import type { SalesDocument } from '../domain/enterprise'
import { useErpStore } from '../stores/erp'
import { useUiStore } from '../stores/ui'
import { fmtCurrency, fmtDate } from '../utils/format'
import TablePager from './products/TablePager.vue'
import { usePager } from './products/shared'
import { useCrmScope } from './crm/shared'

const store = useErpStore()
const ui = useUiStore()
const router = useRouter()
const { tenantName } = useCrmScope()
const typed = ref('')
const query = ref('')
const creating = ref(false)

const customerOf = (row: SalesDocument) => row.order && !row.proposal ? store.customerName(row.order.customerId) : store.partnerName(row.partnerId)
const noteOf = (row: SalesDocument) => row.proposal ? proposalInvoice(store.state, row.proposal) : invoiceOf(store.state, row.order?.id)
const tenantOf = (row: SalesDocument) => tenantName(store.state.opportunities.find(entry => entry.id === row.opportunityId)?.tenantId)
const channelOf = (row: SalesDocument) => row.order?.channel ?? row.proposal?.channel ?? store.state.opportunities.find(entry => entry.id === row.opportunityId)?.channel ?? 'Direto'
const rows = computed(() => {
  const terms = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return commercialProposals(store.state).filter(row => {
    const text = [row.number, row.order?.id, row.order?.omieId, customerOf(row), row.stage, channelOf(row), noteOf(row), tenantOf(row)].join(' ').toLowerCase()
    return terms.every(term => text.includes(term))
  })
})
const { page, size, pages, slice } = usePager(rows, 25, 'propostas')

function open(row: SalesDocument) {
  if (row.proposal) router.push(`/pedidos/proposta/${row.proposal.id}`)
  else if (row.order) ui.orderDrawer = row.order.id
}
</script>

<template>
  <article class="card flush" data-tour="orders-table">
    <form class="list-tools orders-tools" @submit.prevent="query = typed">
      <input v-model="typed" class="filter grow" placeholder="Pesquisar propostas" aria-label="Pesquisar propostas" />
      <button type="submit" class="button secondary"><Search :size="14" /> Buscar</button>
      <button type="button" class="button" data-tour="new-proposal" @click="creating = true"><Plus :size="14" /> Nova proposta</button>
    </form>

    <table class="dense">
      <thead><tr><th>Proposta</th><th>Cliente</th><th>Valor</th><th>Entrega</th><th>Canal</th><th>Etapa</th><th>NF</th><th>Empresa</th></tr></thead>
      <tbody>
        <tr v-for="row in slice" :key="row.key" class="clickable" @click="open(row)">
          <td>
            <span class="cell-main code">{{ row.number }}</span>
            <span class="cell-sub">{{ row.proposal ? `versão ${row.proposal.version ?? 1}` : `Omie ${row.order?.omieId ?? ''}`.trim() }}</span>
          </td>
          <td>{{ customerOf(row) }}</td>
          <td>{{ fmtCurrency(row.value) }}</td>
          <td>{{ fmtDate(row.deliveryDate) }}<span v-if="row.order && store.risks(row.order).length" class="cell-sub risk-text">{{ store.risks(row.order)[0] }}</span></td>
          <td>{{ channelOf(row) }}</td>
          <td><StatusBadge :value="row.stage" /></td>
          <td>{{ noteOf(row) ?? '—' }}</td>
          <td>{{ tenantOf(row) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="!rows.length" class="empty-note">Nenhuma proposta para essa pesquisa.</p>
    <TablePager v-model:page="page" v-model:size="size" :pages="pages" :range="`${rows.length} proposta(s)`" />
  </article>

  <NewProposalModal :open="creating" @close="creating = false" />
</template>
