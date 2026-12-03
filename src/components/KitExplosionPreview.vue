<script setup lang="ts">
import { computed } from 'vue'
import { proposalOrderPreview } from '../domain/enterprise'
import { useErpStore } from '../stores/erp'
import { fmtCurrency } from '../utils/format'

const props = defineProps<{ proposalId: string }>()
const store = useErpStore()

const proposal = computed(() => store.state.proposals.find(entry => entry.id === props.proposalId))
/** Só antes do aceite e só na trilha Produtos, que é a que gera pedido e explode o kit. */
const preview = computed(() => {
  const target = proposal.value
  if (!target || !['Rascunho', 'Em aprovação', 'Enviada'].includes(target.status)) return undefined
  const result = proposalOrderPreview(store.state, target)
  return result.track === 'Produtos' && result.hasKit ? result : undefined
})
const total = computed(() => preview.value?.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0) ?? 0)
</script>

<template>
  <section v-if="preview" class="kit-preview">
    <h3 class="drawer-title">O que o pedido vai receber</h3>
    <div v-if="preview.issues.length" class="notice danger">
      <b>O aceite vai ser recusado enquanto isto não for resolvido na Engenharia:</b>
      <ul class="plain-list">
        <li v-for="(issue, index) in preview.issues" :key="index">{{ issue.message }}</li>
      </ul>
    </div>
    <div v-if="preview.lines.length" class="card flush">
      <table class="compact">
        <thead><tr><th>Código</th><th>Descrição</th><th>Un.</th><th>Qtd.</th><th>Preço un.</th><th>Tipo</th></tr></thead>
        <tbody>
          <tr v-for="(line, index) in preview.lines" :key="index">
            <td>{{ line.code }}</td>
            <td>{{ line.description }}<small v-if="line.kitId" class="cell-sub">do kit {{ store.item(line.kitId).code }} · preço rateado</small></td>
            <td>{{ line.unit }}</td>
            <td>{{ line.quantity }}</td>
            <td>{{ fmtCurrency(line.unitPrice) }}</td>
            <td><span class="status" :class="line.isService ? 'info' : 'neutral'">{{ line.isService ? 'Serviço' : 'Produto' }}</span></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="preview.lines.length" class="hint">
      Soma das linhas antes do desconto: {{ fmtCurrency(total) }}. Linha de serviço vai ao Omie como serviço (a NFS-e é do Omie) e não gera OP, reserva nem embarque.
    </p>
  </section>
</template>

<style scoped>
.kit-preview .plain-list {
  margin: 6px 0 0;
  padding-left: 18px;
}
</style>
