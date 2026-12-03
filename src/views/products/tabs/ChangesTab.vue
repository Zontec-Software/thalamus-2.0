<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Plus } from 'lucide-vue-next'
import StatusBadge from '../../../components/StatusBadge.vue'
import { useErpStore } from '../../../stores/erp'
import type { Item } from '../../../types/domain'
import ChangeDetail from '../ChangeDetail.vue'

const props = defineProps<{ item: Item }>()
const store = useErpStore()
const changes = computed(() => store.state.engineeringChanges.filter(change => change.itemIds.includes(props.item.id)))
const selectedId = ref('')
watch(changes, list => {
  if (!list.some(change => change.id === selectedId.value)) selectedId.value = (list.find(change => change.stage !== 'Implementada' && change.stage !== 'Recusada') ?? list[0])?.id ?? ''
}, { immediate: true })
const selected = computed(() => changes.value.find(change => change.id === selectedId.value))
</script>

<template>
  <div class="section-head" style="margin-top:0">
    <div><p>Mudanças de engenharia que atingem este produto. A mudança nasce do aceite de um pedido de revisão (PAP): analisa o impacto, abre as revisões e publica tudo junto.</p></div>
    <RouterLink v-if="store.can('produtos.manufatura.gerir')" class="button small" :to="`/revisoes?novo=1&produto=${item.id}`"><Plus :size="13" /> Pedir revisão</RouterLink>
  </div>
  <div v-if="changes.length" class="version-grid">
    <div class="version-list">
      <button v-for="change in changes" :key="change.id" :class="{ active: change.id === selectedId }" @click="selectedId = change.id">
        <header>{{ change.id }} <StatusBadge :value="change.stage" /></header>
        <span>{{ change.title }}</span>
        <span>{{ change.priority }} · efetiva {{ change.effectiveDate.split('-').reverse().join('/') }}</span>
      </button>
    </div>
    <ChangeDetail v-if="selected" :change="selected" />
  </div>
  <p v-else class="empty-note">Nenhuma mudança registrada para este produto.</p>
</template>
