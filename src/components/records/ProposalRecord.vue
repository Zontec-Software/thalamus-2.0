<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Ban, CheckCircle2, CopyPlus, Plus, Send, Trash2, XCircle } from 'lucide-vue-next'
import RecordHeader from './RecordHeader.vue'
import RecordTimeline from './RecordTimeline.vue'
import KitExplosionPreview from '../KitExplosionPreview.vue'
import { DEFAULT_PRICE_TABLE, currentPrice, isKitVirtual, sellable } from '../../domain/catalog'
import { today } from '../../domain/engine'
import { DISCOUNT_APPROVAL_LIMIT, FISCAL_SCENARIOS, FREIGHT_TYPES, SALES_STEPS, deliveryLead, proposalIsLive, proposalSalesStage, proposalTotal, transportSuggestion } from '../../domain/enterprise'
import { carrierChoices } from '../../domain/partners'
import { registryOptions } from '../../domain/registry'
import { useCrmLists } from '../../views/crm/shared'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import { fmtCurrency, fmtDate } from '../../utils/format'

const props = defineProps<{ id: string; context: Record<string, string> }>()
const store = useErpStore()
const ui = useUiStore()
const router = useRouter()

const proposal = computed(() => store.state.proposals.find(entry => entry.id === props.id))
const draft = computed(() => proposal.value?.status === 'Rascunho')
const opportunity = computed(() => store.state.opportunities.find(entry => entry.id === proposal.value?.opportunityId))
const order = computed(() => store.state.salesOrders.find(entry => entry.id === proposal.value?.salesOrderId))
const stage = computed(() => proposal.value ? proposalSalesStage(store.state, proposal.value) : 'Rascunho')
const stepIndex = computed(() => SALES_STEPS.indexOf(stage.value))
const patterns = computed(() => store.state.partners.find(entry => entry.id === proposal.value?.partnerId)?.patterns ?? [])
const patternName = (id?: string) => patterns.value.find(entry => entry.id === id)?.name
const carriers = computed(() => carrierChoices(store.state))
const suggestion = computed(() => proposal.value ? transportSuggestion(store.state, proposal.value) : undefined)
const canEditTransport = computed(() => !!proposal.value && (proposalIsLive(proposal.value) || proposal.value.status === 'Aceita') && !order.value?.shipment && !order.value?.cancelledAt)

const subtotal = computed(() => proposal.value?.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0) ?? 0)
const cost = computed(() => proposal.value?.lines.reduce((sum, line) => {
  const unit = line.itemId ? store.item(line.itemId).cost : store.state.services.find(entry => entry.id === line.serviceId)?.cost ?? 0
  return sum + unit * line.quantity
}, 0) ?? 0)
const total = computed(() => proposal.value ? proposalTotal(proposal.value) : 0)
const margin = computed(() => total.value ? Math.round((1 - cost.value / total.value) * 100) : 0)
const lead = computed(() => Math.max(0, ...(proposal.value?.lines.filter(line => line.itemId).map(line => deliveryLead(store.state, store.item(line.itemId!))) ?? [])))
const table = computed(() => store.state.priceTables.find(entry => entry.id === DEFAULT_PRICE_TABLE))

/** Preço de tabela de cada linha, para mostrar quanto a negociação se afastou dele. */
function tablePrice(itemId?: string) {
  if (!itemId) return undefined
  return currentPrice(store.item(itemId))?.value
}

const newLine = reactive({ kind: 'item' as 'item' | 'service', id: '', quantity: 1 })
const products = computed(() => store.state.items.filter(entry => sellable(entry)))
const services = computed(() => store.state.services.filter(entry => entry.sellable && entry.status === 'Ativo'))
const rejecting = ref(false)
const rejection = ref('')
const rejectionDetail = ref('')
const cancelling = ref(false)
const cancelReason = ref('')
const { refusalReasons } = useCrmLists()
const paymentOptions = computed(() => {
  const list = registryOptions(store.state, 'Condição de pagamento', ui.activeTenantId)
  return list.length ? list : ['À vista', '28 dias', '28/56 dias', '30/60/90 dias']
})
const needsApproval = computed(() => (proposal.value?.discount ?? 0) > DISCOUNT_APPROVAL_LIMIT)
const canApproveDiscount = computed(() => store.can('crm.desconto.aprovar') && proposal.value?.approvalRequestedBy !== ui.userName)
const canRevise = computed(() => ['Enviada', 'Recusada', 'Vencida'].includes(proposal.value?.status ?? ''))

function addLine() {
  const id = newLine.id || (newLine.kind === 'item' ? products.value[0]?.id : services.value[0]?.id)
  if (!id) return
  store.addProposalLine(props.id, newLine.kind === 'item' ? { itemId: id, quantity: newLine.quantity } : { serviceId: id, quantity: newLine.quantity })
}

function editLine(index: number, field: 'quantity' | 'unitPrice', event: Event) {
  store.updateProposalLine(props.id, index, { [field]: Number((event.target as HTMLInputElement).value) })
}

function editCondition(field: 'discount' | 'validUntil' | 'suggestedDate' | 'paymentTerms' | 'fiscalScenario', event: Event) {
  const value = (event.target as HTMLInputElement).value
  store.updateProposal(props.id, { [field]: field === 'discount' ? Number(value) : value })
}

function editPattern(index: number, event: Event) {
  store.setProposalPattern(props.id, index, (event.target as HTMLSelectElement).value)
}

function editTransport(field: 'carrier' | 'freightType' | 'packaging' | 'grossWeightKg' | 'netWeightKg' | 'volumes', event: Event) {
  const raw = (event.target as HTMLInputElement).value
  const numeric = field === 'grossWeightKg' || field === 'netWeightKg' || field === 'volumes'
  store.setProposalTransport(props.id, { [field]: numeric ? (raw === '' ? undefined : Number(raw)) : raw })
}

function reject() {
  const reason = [rejection.value, rejectionDetail.value.trim()].filter(Boolean).join(': ')
  if (store.rejectProposal(props.id, reason)) {
    rejecting.value = false
    rejection.value = ''
    rejectionDetail.value = ''
  }
}

function cancel() {
  if (store.cancelProposal(props.id, cancelReason.value)) cancelling.value = false
}

function revise() {
  const next = store.reviseProposal(props.id)
  if (next && typeof next === 'object') ui.openRecord('proposal', next.id)
}

function openOrder(id: string) {
  ui.closeRecord()
  ui.orderDrawer = id
}
</script>

<template>
  <template v-if="proposal">
    <RecordHeader :eyebrow="`${order ? 'Pedido de venda' : 'Proposta comercial'} · ${proposal.id}${proposal.version && proposal.version > 1 ? ` · versão ${proposal.version}` : ''}`" :title="store.partnerName(proposal.partnerId)" :subtitle="opportunity?.title" />
    <div class="drawer-body">
      <div v-if="proposal.status === 'Recusada'" class="notice danger">Recusada: {{ proposal.rejectionReason }}</div>
      <div v-else-if="proposal.status === 'Vencida'" class="notice warning">Venceu em {{ fmtDate(proposal.validUntil) }} sem resposta. Gere uma nova versão para reenviar.</div>
      <div v-else-if="proposal.status === 'Cancelada'" class="notice">Cancelada{{ proposal.cancelReason ? `: ${proposal.cancelReason}` : '' }}</div>
      <div v-else-if="stage === 'Cancelada'" class="notice">Pedido cancelado{{ order?.cancelReason ? `: ${order.cancelReason}` : '' }}</div>
      <div v-else class="stage-stepper">
        <div v-for="(step, index) in SALES_STEPS" :key="step" class="stage-step" :class="{ done: index < stepIndex, current: index === stepIndex }"><i></i><span>{{ step }}</span></div>
      </div>

      <div class="mini-stats four">
        <div class="mini-stat"><strong>{{ fmtCurrency(total) }}</strong><span>total</span></div>
        <div class="mini-stat"><strong :class="{ 'risk-text': margin < 35 }">{{ margin }}%</strong><span>margem bruta estimada</span></div>
        <div class="mini-stat"><strong :class="{ 'risk-text': proposal.validUntil < today() && proposal.status === 'Enviada' }">{{ fmtDate(proposal.validUntil) }}</strong><span>validade</span></div>
        <div class="mini-stat"><strong>{{ fmtDate(proposal.suggestedDate) }}</strong><span>entrega sugerida</span></div>
      </div>
      <div v-if="margin < 35" class="notice warning">Margem abaixo de 35%. Revise preço ou desconto antes de enviar.</div>

      <div class="drawer-actions" data-tour="prop-actions">
        <button v-if="draft" class="button" @click="store.advanceProposal(proposal.id)"><Send :size="15" /> {{ needsApproval ? 'Pedir aprovação do desconto' : 'Enviar ao cliente' }}</button>
        <template v-if="proposal.status === 'Em aprovação' && canApproveDiscount">
          <button class="button" @click="store.advanceProposal(proposal.id)"><CheckCircle2 :size="15" /> Aprovar desconto e enviar</button>
          <button class="button secondary" @click="rejecting = !rejecting"><XCircle :size="15" /> Devolver ao vendedor</button>
        </template>
        <template v-if="proposal.status === 'Enviada'">
          <button class="button" @click="store.advanceProposal(proposal.id)"><CheckCircle2 :size="15" /> Cliente aceitou</button>
          <button class="button secondary" @click="rejecting = !rejecting"><XCircle :size="15" /> Cliente recusou</button>
        </template>
        <button v-if="canRevise" class="button secondary" @click="revise"><CopyPlus :size="15" /> Nova versão</button>
        <button v-if="proposalIsLive(proposal)" class="button secondary" @click="cancelling = !cancelling"><Ban :size="15" /> Cancelar</button>
        <button v-if="order" class="button" @click="openOrder(order.id)">Abrir pedido {{ order.id }}</button>
        <button v-if="opportunity" class="button secondary" @click="router.push(`/crm/oportunidade/${opportunity.id}`)">Ver oportunidade</button>
      </div>
      <div v-if="proposal.status === 'Em aprovação' && !canApproveDiscount" class="notice warning">Desconto de {{ proposal.discount }}% acima do limite de {{ DISCOUNT_APPROVAL_LIMIT }}%. Aguardando aprovação de outra pessoa{{ proposal.approvalRequestedBy ? `; pedido por ${proposal.approvalRequestedBy}` : '' }}.</div>
      <div v-if="rejecting" class="inline-form row">
        <select v-if="proposal.status === 'Enviada'" v-model="rejection" class="filter"><option v-for="reason in refusalReasons" :key="reason">{{ reason }}</option></select>
        <input v-if="proposal.status === 'Enviada'" v-model="rejectionDetail" class="filter grow" placeholder="Detalhe (opcional)" />
        <input v-else v-model="rejection" class="filter grow" placeholder="Por que o desconto não foi aprovado" />
        <button class="button danger small" :disabled="!rejection.trim()" @click="reject">{{ proposal.status === 'Enviada' ? 'Registrar recusa' : 'Devolver' }}</button>
      </div>
      <div v-if="cancelling" class="inline-form row">
        <input v-model="cancelReason" class="filter grow" placeholder="Motivo do cancelamento" />
        <button class="button danger small" :disabled="!cancelReason.trim()" @click="cancel">Cancelar proposta</button>
      </div>
      <p v-if="proposal.status === 'Enviada'" class="hint">Ao aceitar, nasce o pedido de venda no Thalamus, aguardando análise. Na confirmação ele vai ao Omie, se a empresa usa o Omie. Cada kit virtual é explodido nos componentes da estrutura vigente (produtos e serviços), com o preço rateado entre eles; veja abaixo o que o pedido vai receber.</p>

      <div data-tour="prop-items">
      <h3 class="drawer-title">Itens</h3>
      <div class="card flush">
        <table class="compact">
          <thead><tr><th>Descrição</th><th v-if="patterns.length">Personalização</th><th>Qtd.</th><th>Preço un.</th><th>Total</th><th v-if="draft"></th></tr></thead>
          <tbody>
            <tr v-for="(line, index) in proposal.lines" :key="index">
              <td>
                <b>{{ line.description }}</b>
                <small class="cell-sub">
                  <template v-if="line.itemId">{{ isKitVirtual(store.item(line.itemId)) ? 'Kit virtual · explode em componentes no aceite' : `Produto · disponível ${store.available(line.itemId)} un.` }}</template>
                  <template v-else>Serviço</template>
                </small>
              </td>
              <td v-if="patterns.length">
                <template v-if="line.itemId">
                  <select v-if="draft" class="cell-input wide" :value="line.patternId ?? ''" @change="editPattern(index, $event)"><option value="">Sem personalização</option><option v-for="pattern in patterns" :key="pattern.id" :value="pattern.id">{{ pattern.name }}</option></select>
                  <span v-else>{{ patternName(line.patternId) ?? 'Sem personalização' }}</span>
                </template>
                <span v-else class="cell-sub">—</span>
              </td>
              <td><input v-if="draft" class="cell-input" type="number" min="1" :value="line.quantity" @change="editLine(index, 'quantity', $event)" /><template v-else>{{ line.quantity }}</template></td>
              <td>
                <input v-if="draft" class="cell-input" type="number" min="0" :value="line.unitPrice" @change="editLine(index, 'unitPrice', $event)" /><template v-else>{{ fmtCurrency(line.unitPrice) }}</template>
                <small v-if="tablePrice(line.itemId) !== undefined" class="cell-sub">
                  {{ table?.name ?? 'Tabela padrão' }} {{ fmtCurrency(tablePrice(line.itemId)!) }}<template v-if="line.unitPrice !== tablePrice(line.itemId)"> · {{ line.unitPrice > tablePrice(line.itemId)! ? '+' : '' }}{{ Math.round((line.unitPrice / tablePrice(line.itemId)! - 1) * 100) }}%</template>
                </small>
                <small v-else-if="line.itemId" class="cell-sub risk-text">Sem preço de tabela</small>
              </td>
              <td>{{ fmtCurrency(line.quantity * line.unitPrice) }}</td>
              <td v-if="draft"><button class="icon-plain" title="Remover" @click="store.removeProposalLine(proposal.id, index)"><Trash2 :size="15" /></button></td>
            </tr>
          </tbody>
        </table>
        <p v-if="!proposal.lines.length" class="empty-note">Adicione produtos ou serviços.</p>
      </div>
      <div v-if="draft" class="inline-form row">
        <select v-model="newLine.kind" class="filter" @change="newLine.id = ''"><option value="item">Produto</option><option value="service">Serviço</option></select>
        <select v-model="newLine.id" class="filter grow">
          <template v-if="newLine.kind === 'item'"><option v-for="item in products" :key="item.id" :value="item.id">{{ store.itemLabel(item.id) }}</option></template>
          <template v-else><option v-for="service in services" :key="service.id" :value="service.id">{{ service.name }} · {{ fmtCurrency(service.price) }}</option></template>
        </select>
        <input v-model.number="newLine.quantity" class="filter narrow" type="number" min="1" />
        <button class="button small" @click="addLine"><Plus :size="14" /> Adicionar</button>
      </div>

      <KitExplosionPreview :proposal-id="proposal.id" />

      <h3 class="drawer-title">Condições</h3>
      <div class="card kv-card">
        <div class="kv"><span>Subtotal</span><b>{{ fmtCurrency(subtotal) }}</b></div>
        <div class="kv"><span>Desconto (%)</span><input v-if="draft" class="cell-input" type="number" min="0" max="100" :value="proposal.discount" @change="editCondition('discount', $event)" /><b v-else>{{ proposal.discount }}%</b><small v-if="draft && needsApproval" class="cell-sub risk-text">Acima de {{ DISCOUNT_APPROVAL_LIMIT }}%: passa por aprovação</small></div>
        <div class="kv"><span>Condição de pagamento</span><select v-if="draft" class="cell-input wide" :value="proposal.paymentTerms" @change="editCondition('paymentTerms', $event)"><option v-for="option in paymentOptions" :key="option">{{ option }}</option></select><b v-else>{{ proposal.paymentTerms ?? '28 dias' }}</b></div>
        <div class="kv"><span>Cenário fiscal</span><select v-if="draft" class="cell-input wide" :value="proposal.fiscalScenario ?? FISCAL_SCENARIOS[0]" @change="editCondition('fiscalScenario', $event)"><option v-for="option in FISCAL_SCENARIOS" :key="option">{{ option }}</option></select><b v-else>{{ proposal.fiscalScenario ?? FISCAL_SCENARIOS[0] }}</b></div>
        <div class="kv"><span>Validade</span><input v-if="draft" class="cell-input wide" type="date" :value="proposal.validUntil" @change="editCondition('validUntil', $event)" /><b v-else>{{ fmtDate(proposal.validUntil) }}</b></div>
        <div class="kv"><span>Entrega sugerida</span><input v-if="draft" class="cell-input wide" type="date" :value="proposal.suggestedDate" @change="editCondition('suggestedDate', $event)" /><b v-else>{{ fmtDate(proposal.suggestedDate) }}</b></div>
        <div class="kv"><span>Prazo dos produtos</span><b>{{ lead }} dias</b><small class="cell-sub">fabricação mais a compra dos componentes</small></div>
        <div class="kv"><span>Total</span><b>{{ fmtCurrency(total) }}</b></div>
      </div>

      <h3 class="drawer-title">Transporte</h3>
      <div class="card kv-card">
        <div class="kv"><span>Transportadora</span><select v-if="canEditTransport" class="cell-input wide" :value="proposal.transport?.carrier ?? ''" @change="editTransport('carrier', $event)"><option value="">A definir</option><option v-for="carrier in carriers" :key="carrier">{{ carrier }}</option></select><b v-else>{{ proposal.transport?.carrier || 'A definir' }}</b></div>
        <div class="kv"><span>Tipo de frete</span><select v-if="canEditTransport" class="cell-input wide" :value="proposal.transport?.freightType ?? ''" @change="editTransport('freightType', $event)"><option value="">A definir</option><option v-for="type in FREIGHT_TYPES" :key="type">{{ type }}</option></select><b v-else>{{ proposal.transport?.freightType || 'A definir' }}</b></div>
        <div class="kv"><span>Espécie dos volumes</span><input v-if="canEditTransport" class="cell-input wide" :value="proposal.transport?.packaging ?? ''" :placeholder="suggestion?.packaging" @change="editTransport('packaging', $event)" /><b v-else>{{ proposal.transport?.packaging || suggestion?.packaging }}</b></div>
        <div class="kv"><span>Peso bruto (kg)</span><input v-if="canEditTransport" class="cell-input wide" type="number" min="0" step="0.001" :value="proposal.transport?.grossWeightKg ?? ''" :placeholder="String(suggestion?.grossWeightKg ?? '')" @change="editTransport('grossWeightKg', $event)" /><b v-else>{{ proposal.transport?.grossWeightKg ?? suggestion?.grossWeightKg }}</b></div>
        <div class="kv"><span>Peso líquido (kg)</span><input v-if="canEditTransport" class="cell-input wide" type="number" min="0" step="0.001" :value="proposal.transport?.netWeightKg ?? ''" :placeholder="String(suggestion?.netWeightKg ?? '')" @change="editTransport('netWeightKg', $event)" /><b v-else>{{ proposal.transport?.netWeightKg ?? suggestion?.netWeightKg }}</b></div>
        <div class="kv"><span>Volumes</span><input v-if="canEditTransport" class="cell-input wide" type="number" min="0" step="1" :value="proposal.transport?.volumes ?? ''" @change="editTransport('volumes', $event)" /><b v-else>{{ proposal.transport?.volumes ?? '—' }}</b></div>
      </div>

      <template v-if="order">
        <h3 class="drawer-title">Pedido de venda</h3>
        <div class="card kv-card">
          <div class="kv"><span>Pedido</span><b>{{ order.id }}</b><small v-if="order.omieId" class="cell-sub">Omie {{ order.omieId }}</small></div>
          <div class="kv"><span>Etapa</span><b>{{ stage }}</b></div>
          <div class="kv"><span>Entrega prometida</span><b>{{ fmtDate(order.promisedDate) }}</b></div>
          <div class="kv"><span>Nota fiscal</span><b>{{ order.shipment?.invoice ?? 'Ainda não emitida' }}</b></div>
        </div>
      </template>
      </div>

      <RecordTimeline :ref-id="proposal.id" :created-at="proposal.createdAt" created-text="Proposta criada" />
    </div>
  </template>
  <p v-else class="empty-note">Proposta não encontrada.</p>
</template>
