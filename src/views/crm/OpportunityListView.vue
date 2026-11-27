<style scoped>
.crm-list-tools { position: static; transform: none; justify-content: flex-end; flex-wrap: wrap; padding: 14px 18px 14px; margin-bottom: 4px; }
.crm-list-tools .grow { flex: 1 1 240px; min-width: 0; }
</style>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Plus, Search } from 'lucide-vue-next'
import StatusBadge from '../../components/StatusBadge.vue'
import { today } from '../../domain/engine'
import { opportunityIsOpen } from '../../domain/enterprise'
import { useErpStore } from '../../stores/erp'
import { useOpportunityChatStore } from '../../stores/opportunityChat'
import type { Opportunity } from '../../types/domain'
import { fmtCurrency, fmtDate } from '../../utils/format'
import TablePager from '../products/TablePager.vue'
import { usePager } from '../products/shared'
import { opportunityList, useCrmScope } from './shared'

const store = useErpStore()
const router = useRouter()
const chat = useOpportunityChatStore()
const { opportunities, tenantName } = useCrmScope()
const typed = ref(opportunityList.query)

function haystack(entry: Opportunity) {
  return [entry.id, entry.title, entry.stage, entry.temperature, store.partnerName(entry.partnerId), store.userName(entry.ownerId), tenantName(entry.tenantId), fmtDate(entry.expectedClose), fmtCurrency(entry.value)]
    .join(' ').toLowerCase()
}
const filtered = computed(() => {
  const terms = opportunityList.query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return opportunities.value
    .filter(entry => terms.every(term => haystack(entry).includes(term)))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || b.id.localeCompare(a.id))
})
const { page, size, pages, slice } = usePager(filtered, 25, 'oportunidades')
const search = () => { opportunityList.query = typed.value }
const open = (entry: Opportunity) => router.push(`/crm/oportunidade/${entry.id}`)
</script>

<template>
  <article class="card flush" data-tour="record-list">
    <form class="list-tools crm-list-tools" @submit.prevent="search">
      <input v-model="typed" class="filter grow" placeholder="Pesquisar oportunidades" aria-label="Pesquisar oportunidades" />
      <button type="submit" class="button secondary"><Search :size="14" /> Buscar</button>
      <button type="button" class="button" data-tour="new-record" @click="chat.start()"><Plus :size="14" /> Nova oportunidade</button>
    </form>

    <table class="dense">
      <thead>
        <tr><th>Código</th><th>Descrição</th><th>Cliente</th><th>Fase</th><th>Temperatura</th><th>Vendedor</th><th>Previsão</th><th>Empresa</th></tr>
      </thead>
      <tbody>
        <tr v-for="entry in slice" :key="entry.id" class="clickable" @click="open(entry)">
          <td><RouterLink :to="`/crm/oportunidade/${entry.id}`" class="code" @click.stop>{{ entry.id }}</RouterLink></td>
          <td><span class="cell-main">{{ entry.title }}</span><span class="cell-sub">{{ fmtCurrency(entry.value) }}</span></td>
          <td>{{ store.partnerName(entry.partnerId) }}</td>
          <td><StatusBadge :value="entry.stage" /></td>
          <td><StatusBadge :value="entry.temperature ?? 'Frio'" /></td>
          <td>{{ store.userName(entry.ownerId) }}</td>
          <td :class="{ 'risk-text': opportunityIsOpen(entry) && entry.expectedClose < today() }">{{ fmtDate(entry.expectedClose) }}</td>
          <td>{{ tenantName(entry.tenantId) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="!filtered.length" class="empty-note">Nenhuma oportunidade para essa pesquisa.</p>
    <TablePager v-model:page="page" v-model:size="size" :pages="pages" :range="`${filtered.length} oportunidade(s)`" />
  </article>
</template>
