<script setup lang="ts">
import { computed } from 'vue'
import { useErpStore } from '../stores/erp'

/** Empresa do registro (Roboflex, Zontec...). Sem empresa, mostra a padrão: é para o Omie dela que o registro vai. */
const props = defineProps<{ companyId?: string }>()
const store = useErpStore()
const company = computed(() => props.companyId
  ? store.state.companies.find(entry => entry.id === props.companyId)
  : store.state.companies.find(entry => entry.isDefault))
</script>

<template>
  <span class="empresa-badge" :title="company ? `${company.legalName}: vai para o Omie desta empresa` : 'Sem empresa'">{{ company?.tradeName ?? '—' }}</span>
</template>

<style scoped>
.empresa-badge { display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; background: #EEF2F8; color: #33465E; white-space: nowrap; }
</style>
