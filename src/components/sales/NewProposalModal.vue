<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Plus, Trash2 } from 'lucide-vue-next'
import BaseModal from '../BaseModal.vue'
import { sellable } from '../../domain/catalog'
import { addBusinessDays, today } from '../../domain/engine'
import { FISCAL_SCENARIOS, PAYMENT_TERMS, PROPOSAL_VALIDITY_BUSINESS_DAYS, funnelOf, listPrice } from '../../domain/enterprise'
import { roleIsOpen } from '../../domain/partners'
import { useErpStore } from '../../stores/erp'
import type { FiscalScenario, Proposal } from '../../types/domain'
import { fmtCurrency, fmtDate } from '../../utils/format'

/** Nova proposta. Da oportunidade, o cliente já vem; de Propostas comerciais, escolhe-se o cliente e a oportunidade nasce junto. */
const props = defineProps<{ open: boolean; opportunityId?: string }>()
const emit = defineEmits<{ close: [] }>()
const store = useErpStore()
const router = useRouter()

interface Row { key: number; label: string; quantity: number }
const opportunity = computed(() => store.state.opportunities.find(entry => entry.id === props.opportunityId))
const solutions = computed(() => !!opportunity.value && funnelOf(opportunity.value) === 'Soluções')
const clients = computed(() => store.state.partners.filter(entry => roleIsOpen(entry, 'Cliente')).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')))
const products = computed(() => store.state.items.filter(entry => sellable(entry)).map(item => ({ label: `${item.code} · ${item.name}${item.variant ? ` · ${item.variant}` : ''}`, itemId: item.id, price: listPrice(item) })))
const services = computed(() => store.state.services.filter(entry => entry.sellable && entry.status === 'Ativo').map(service => ({ label: `${service.code} · ${service.name}`, serviceId: service.id, price: service.price })))
const choices = computed(() => [...products.value, ...(solutions.value ? services.value : [])])
const choiceOf = (label: string) => choices.value.find(entry => entry.label === label)

let next = 1
const form = reactive({ partnerId: '', rows: [] as Row[], paymentTerms: PAYMENT_TERMS[0], deliveryDate: '', fiscalScenario: '' as FiscalScenario | '' })
function reset() {
  const entry = opportunity.value
  const rows = (entry?.itemIds ?? []).map(itemId => products.value.find(option => option.itemId === itemId)).filter(Boolean).map(option => ({ key: next++, label: option!.label, quantity: entry?.quantity ?? 1 }))
  Object.assign(form, {
    partnerId: entry?.partnerId ?? '', rows: rows.length ? rows : [{ key: next++, label: '', quantity: 1 }], paymentTerms: PAYMENT_TERMS[0],
    deliveryDate: '', fiscalScenario: '',
  })
}
watch(() => props.open, open => { if (open) reset() }, { immediate: true })

const validUntil = computed(() => addBusinessDays(today(), PROPOSAL_VALIDITY_BUSINESS_DAYS))
const lineTotal = (row: Row) => (choiceOf(row.label)?.price ?? 0) * (row.quantity || 0)
const total = computed(() => form.rows.reduce((sum, row) => sum + lineTotal(row), 0))
const ready = computed(() => (!!props.opportunityId || !!form.partnerId) && form.rows.length > 0 && form.rows.every(row => !!choiceOf(row.label) && row.quantity > 0) && !!form.deliveryDate && !!form.fiscalScenario)

/** `send` false salva como rascunho; true cria e envia ao cliente. */
function save(send: boolean) {
  if (!form.fiscalScenario) return
  const lines = form.rows.map(row => {
    const choice = choiceOf(row.label)!
    return 'itemId' in choice ? { itemId: choice.itemId, quantity: row.quantity } : { serviceId: choice.serviceId, quantity: row.quantity }
  })
  const input = { lines, paymentTerms: form.paymentTerms, deliveryDate: form.deliveryDate, fiscalScenario: form.fiscalScenario, send }
  const created = props.opportunityId ? store.createProposalWithItems(props.opportunityId, input) : store.createDirectProposal({ ...input, partnerId: form.partnerId })
  if (!created || created === true) return
  emit('close')
  if (!props.opportunityId) router.push(`/pedidos/proposta/${(created as Proposal).id}`)
}
</script>

<template>
  <BaseModal :open="open" title="Nova proposta" :subtitle="opportunity ? `${opportunity.id} · ${store.partnerName(opportunity.partnerId)}` : 'A oportunidade nasce junto, já na fase Proposta'" width="760px" @close="emit('close')">
    <div v-if="!opportunityId" class="field">
      <label>Cliente</label>
      <select v-model="form.partnerId"><option value="">Escolha o cliente</option><option v-for="client in clients" :key="client.id" :value="client.id">{{ client.name }}</option></select>
    </div>

    <datalist id="proposal-products"><option v-for="choice in choices" :key="choice.label" :value="choice.label" /></datalist>
    <table class="dense">
      <thead><tr><th>Produto ou SKU</th><th style="width:110px">Quantidade</th><th style="width:140px">Preço unitário</th><th style="width:40px"></th></tr></thead>
      <tbody>
        <tr v-for="(row, index) in form.rows" :key="row.key">
          <td><input v-model="row.label" class="cell-input fluid" list="proposal-products" placeholder="Busque pelo código ou nome" :aria-label="`Produto da linha ${index + 1}`" /></td>
          <td><input v-model.number="row.quantity" class="cell-input fluid" type="number" min="1" :aria-label="`Quantidade da linha ${index + 1}`" /></td>
          <td>{{ choiceOf(row.label) ? fmtCurrency(choiceOf(row.label)!.price) : '—' }}</td>
          <td><button type="button" class="icon-plain" :disabled="form.rows.length === 1" title="Remover item" @click="form.rows.splice(index, 1)"><Trash2 :size="14" /></button></td>
        </tr>
      </tbody>
    </table>
    <div class="filter-row" style="justify-content:space-between; margin:8px 0 14px">
      <button type="button" class="button secondary small" @click="form.rows.push({ key: next++, label: '', quantity: 1 })"><Plus :size="13" /> Adicionar item</button>
      <strong>Total {{ fmtCurrency(total) }}</strong>
    </div>

    <div class="form-grid">
      <div class="field"><label>Condição de pagamento</label><select v-model="form.paymentTerms"><option v-for="term in PAYMENT_TERMS" :key="term">{{ term }}</option></select></div>
      <div class="field"><label>Validade</label><input :value="fmtDate(validUntil)" readonly /><small>7 dias úteis a partir da criação.</small></div>
      <div class="field"><label>Data de entrega *</label><input v-model="form.deliveryDate" type="date" :min="today()" /></div>
      <div class="field"><label>Cenário fiscal *</label><select v-model="form.fiscalScenario"><option value="" disabled>Selecione</option><option v-for="scenario in FISCAL_SCENARIOS" :key="scenario">{{ scenario }}</option></select></div>
    </div>
    <template #footer>
      <button class="button secondary" @click="emit('close')">Cancelar</button>
      <button class="button secondary" :disabled="!ready" @click="save(false)">Salvar rascunho</button>
      <button class="button" :disabled="!ready" @click="save(true)">Criar e enviar ao cliente</button>
    </template>
  </BaseModal>
</template>
