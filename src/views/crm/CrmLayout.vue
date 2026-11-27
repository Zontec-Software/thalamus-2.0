<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { channelCaseStatus } from '../../domain/crmRoutine'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import { useCrmScope } from './shared'

const store = useErpStore()
const ui = useUiStore()
const route = useRoute()
const { canTeam } = useCrmScope()

const evidenceToReview = computed(() => canTeam.value ? store.crmSellers([ui.activeTenantId]).reduce((sum, link) => sum + store.state.effortRecords.filter(entry => entry.ownerId === link.userId && entry.tenantId === link.tenantId && entry.review === 'pending').length, 0) : 0)
const overdueCases = computed(() => store.state.channelCases.filter(entry => entry.tenantId === ui.activeTenantId && channelCaseStatus(entry) === 'Vencido').length)
/** Faturamento, Canais e Equipe são leituras de apoio do Painel. Só elas mostram a faixa para voltar. */
const reading = computed(() => ['/crm/faturamento', '/crm/canais', '/crm/equipe'].includes(route.path.replace(/\/$/, '')))
const links = computed(() => [
  { to: '/crm', label: 'Painel', count: 0 },
  { to: '/crm/faturamento', label: 'Faturamento', count: 0 },
  { to: '/crm/canais', label: 'Canais', count: overdueCases.value },
  ...(canTeam.value ? [{ to: '/crm/equipe', label: 'Equipe', count: evidenceToReview.value }] : []),
])
</script>

<template>
  <div v-if="reading" class="tab-row">
    <nav class="orc-tabs">
      <RouterLink v-for="link in links" :key="link.to" :to="link.to" :class="{ on: route.path === link.to }">
        {{ link.label }}<b v-if="link.count">{{ link.count }}</b>
      </RouterLink>
    </nav>
  </div>
  <RouterView />
</template>
