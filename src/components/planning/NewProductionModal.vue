<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseModal from '../BaseModal.vue'
import { STOCK_REASONS, isMadeInHouse } from '../../domain/planning'
import { useErpStore } from '../../stores/erp'
import type { StockProductionReason } from '../../types/domain'

/** Produção criada manualmente, sem proposta comercial vinculada. */
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const store = useErpStore()

const itemId = ref('')
const quantity = ref<number | string>(1)
const reason = ref<StockProductionReason>(STOCK_REASONS[0])
const error = ref('')
watch(() => props.open, open => { if (open) { itemId.value = ''; quantity.value = 1; reason.value = STOCK_REASONS[0]; error.value = '' } })

/** Só produto Ativo e fabricado aqui (com estrutura, roteiro ou molde). */
const products = computed(() => store.state.items
  .filter(item => isMadeInHouse(item) && (!item.catalog || (item.catalog.lifecycle === 'Ativo' && !item.catalog.deletedAt)))
  .sort((a, b) => a.code.localeCompare(b.code)))

function confirm() {
  const value = Number(quantity.value)
  if (!itemId.value) { error.value = 'Selecione o produto.'; return }
  if (!value || value < 1) { error.value = 'Informe uma quantidade válida.'; return }
  error.value = ''
  if (store.createStockProduction({ itemId: itemId.value, quantity: value, reason: reason.value })) emit('close')
}
</script>

<template>
  <BaseModal :open="open" title="Nova produção" subtitle="Gera uma sugestão de produção na tabela, sem proposta comercial." width="460px" @close="emit('close')">
    <div class="field">
      <label for="new-production-item">Produto</label>
      <select id="new-production-item" v-model="itemId">
        <option value="" disabled>Selecione o produto</option>
        <option v-for="item in products" :key="item.id" :value="item.id">{{ item.code }} · {{ store.itemLabel(item.id) }}</option>
      </select>
    </div>
    <div class="field">
      <label for="new-production-quantity">Quantidade</label>
      <input id="new-production-quantity" v-model="quantity" type="number" min="1" />
    </div>
    <div class="field">
      <label for="new-production-reason">Motivação</label>
      <select id="new-production-reason" v-model="reason">
        <option v-for="option in STOCK_REASONS" :key="option" :value="option">{{ option }}</option>
      </select>
    </div>
    <p v-if="error" class="risk-text">{{ error }}</p>
    <template #footer>
      <button type="button" class="button secondary" @click="emit('close')">Cancelar</button>
      <button type="button" class="button" @click="confirm">Gerar sugestão</button>
    </template>
  </BaseModal>
</template>
