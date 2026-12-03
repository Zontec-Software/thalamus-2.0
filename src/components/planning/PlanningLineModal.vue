<script setup lang="ts">
import { computed } from 'vue'
import BaseModal from '../BaseModal.vue'
import EmpresaBadge from '../EmpresaBadge.vue'
import RoutingTable from './RoutingTable.vue'
import StructureTable from './StructureTable.vue'
import { planningLines } from '../../domain/planning'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import { fmtDate, fmtNumber } from '../../utils/format'

/** Linha em planejamento: estrutura com o tratamento do componente em falta e o roteiro do produto. */
const props = defineProps<{ lineId: string | null }>()
const emit = defineEmits<{ close: [] }>()
const store = useErpStore()
const ui = useUiStore()

const line = computed(() => props.lineId ? planningLines(store.state, ui.activeTenantId).find(entry => entry.id === props.lineId) : undefined)
const item = computed(() => line.value ? store.item(line.value.itemId) : undefined)
const quantity = computed(() => line.value ? line.value.produce || line.value.quantity : 0)
const canAct = computed(() => store.can('modulo.planejamento.gerir') && Boolean(line.value && !line.value.sent))
</script>

<template>
  <BaseModal :open="Boolean(line && item)" :title="item ? `${item.code} · ${store.itemLabel(item.id)}` : ''" width="980px" @close="emit('close')">
    <template v-if="line && item">
      <div class="line-fields">
        <div><span>Proposta</span><strong>{{ line.document }}</strong></div>
        <div><span>Cliente</span><strong>{{ line.partnerId ? store.partnerName(line.partnerId) : line.reason ?? 'Estoque' }}</strong></div>
        <div><span>Entrega</span><strong>{{ line.deliveryDate ? fmtDate(line.deliveryDate) : '—' }}</strong></div>
        <div><span>Quantidade</span><strong>{{ fmtNumber(line.quantity) }} un</strong></div>
        <div><span>Empresa</span><EmpresaBadge :company-id="line.companyId" /></div>
      </div>

      <section v-if="line.patternName || line.files.length" class="line-files">
        <h3 class="line-title">Arquivos de personalização</h3>
        <span v-if="line.patternName" class="kind-tag">{{ line.patternName }}</span>
        <template v-for="file in line.files" :key="file.id">
          <a v-if="file.dataUrl" class="file-link" :href="file.dataUrl" :download="file.name">{{ file.name }}</a>
          <span v-else class="cell-sub">{{ file.name }}</span>
        </template>
      </section>

      <h3 class="line-title">Estrutura de produtos</h3>
      <div class="card flush line-section"><StructureTable :item-id="item.id" :quantity="quantity" :line-id="line.id" :can-act="canAct" /></div>
      <h3 class="line-title">Roteiro de produção</h3>
      <div class="card flush line-section"><RoutingTable :steps="item.routing ?? []" :quantity="quantity" /></div>
    </template>
  </BaseModal>
</template>

<style scoped>
.line-fields { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; padding: 10px 12px; border: 1px solid #D8CCEC; border-radius: 10px; background: #F3EDFA; }
.line-fields div { display: grid; gap: 3px; min-width: 0; }
.line-fields span { font-size: 10px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: #8A9099; }
.line-fields strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13.5px; }
.line-files { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
.line-files .line-title { width: 100%; }
.line-title { margin: 4px 0 8px; font-size: 11px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: #2C3051; }
.line-section { margin-bottom: 14px; }
.file-link { font-size: 12.5px; }
</style>
