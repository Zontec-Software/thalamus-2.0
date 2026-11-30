import { computed, ref } from 'vue'
import { useErpStore } from '../stores/erp'
import { useUiStore } from '../stores/ui'

/** Ano e intervalo de meses vistos numa tela de Finanças. Os dados são sempre do tenant ativo. */
export function usePeriodScope(initialYear = '2026') {
  const store = useErpStore()
  const ui = useUiStore()
  const year = ref(initialYear)
  const fromMonth = ref(1)
  const toMonth = ref(12)

  const viewingTenantId = computed(() => ui.activeTenantId)
  const tenantIds = computed(() => [ui.activeTenantId])
  const scopeLabel = computed(() => store.state.tenants.find(entry => entry.id === ui.activeTenantId)?.tradeName ?? '')
  const fullYear = computed(() => fromMonth.value === 1 && toMonth.value === 12)

  return { year, fromMonth, toMonth, tenantIds, viewingTenantId, scopeLabel, fullYear }
}
