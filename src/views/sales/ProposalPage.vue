<style scoped>
.stage-step.lost i { background: #f2c7bb; }
.stage-step.lost.current i { background: #c2410c; border-color: #c2410c; box-shadow: 0 0 0 4px #fdeee9; }
.stage-step.lost.current { color: #93391f; }
.kpi select, .kpi input[type="date"] { border: 0; background: transparent; font: 700 15px Outfit; color: #1F2D3A; padding: 0; width: 100%; }
.pattern-cell { display: flex; flex-direction: column; gap: 4px; min-width: 180px; }
.pattern-pick { display: flex; align-items: center; gap: 6px; }
.pattern-pick select { max-width: 220px; }
.pattern-file { display: flex; align-items: center; gap: 4px; }
.head-links { display: flex; flex-wrap: wrap; gap: 14px; font-size: 12.5px; color: var(--muted); margin-top: 4px; }
</style>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Ban, CheckCircle2, ChevronRight, FileText, Pencil, Plus, Trash2, XCircle } from 'lucide-vue-next'
import BaseModal from '../../components/BaseModal.vue'
import CrumbBack from '../../components/CrumbBack.vue'
import KitExplosionPreview from '../../components/KitExplosionPreview.vue'
import RecordTimeline from '../../components/records/RecordTimeline.vue'
import StatusBadge from '../../components/StatusBadge.vue'
import { sellable } from '../../domain/catalog'
import { itemsEditable, proposalInvoice, proposalNumber } from '../../domain/commercial'
import { DISCOUNT_APPROVAL_LIMIT, FISCAL_SCENARIOS, FREIGHT_TYPES, PAYMENT_TERMS, PROPOSAL_CHANNELS, SALES_PIPELINE, listPrice, proposalSalesStage, proposalTotal, transportSuggestion, type SalesStage } from '../../domain/enterprise'
import { carrierChoices } from '../../domain/partners'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import type { FiscalScenario, Proposal, SalesChannel } from '../../types/domain'
import { fmtCurrency, fmtDate } from '../../utils/format'
import { useCrmScope } from '../crm/shared'

const store = useErpStore()
const ui = useUiStore()
const route = useRoute()
const router = useRouter()
const { companyName, companyOfRecord } = useCrmScope()

const proposal = computed(() => store.state.proposals.find(entry => entry.id === route.params.id))
const opportunity = computed(() => store.state.opportunities.find(entry => entry.id === proposal.value?.opportunityId))
const order = computed(() => store.state.salesOrders.find(entry => entry.id === proposal.value?.salesOrderId))
const stage = computed<SalesStage>(() => proposal.value ? proposalSalesStage(store.state, proposal.value) : 'Rascunho')
const stepIndex = computed(() => SALES_PIPELINE.indexOf(stage.value))
const ended = computed(() => ['Cancelada', 'Recusada', 'Vencida'].includes(stage.value))
/** Resumo, personalização e transporte seguem editáveis até o cancelamento. */
const adjustable = computed(() => stage.value !== 'Cancelada')
const editable = computed(() => !!proposal.value && itemsEditable(store.state, proposal.value))
const versions = computed(() => store.state.proposals.filter(entry => proposal.value && (entry.rootId ?? entry.id) === proposalNumber(proposal.value)).sort((a, b) => (b.version ?? 1) - (a.version ?? 1)))
const newest = computed(() => versions.value[0])
const partner = computed(() => store.state.partners.find(entry => entry.id === proposal.value?.partnerId))
const patterns = computed(() => partner.value?.patterns ?? [])
const carriers = computed(() => carrierChoices(store.state))
const suggestion = computed(() => proposal.value ? transportSuggestion(store.state, proposal.value) : undefined)
const invoice = computed(() => proposal.value ? proposalInvoice(store.state, proposal.value) : undefined)
const total = computed(() => order.value?.value ?? (proposal.value ? proposalTotal(proposal.value) : 0))
const canApproveDiscount = computed(() => store.can('crm.desconto.aprovar') && proposal.value?.approvalRequestedBy !== ui.userName)
const codeOf = (line: Proposal['lines'][number]) => line.itemId ? store.item(line.itemId).code : store.state.services.find(entry => entry.id === line.serviceId)?.code ?? '—'
const patternOf = (id?: string) => patterns.value.find(entry => entry.id === id)

function move(target: SalesStage) {
  if (!proposal.value || stepIndex.value < 0 || target === stage.value) return
  if (SALES_PIPELINE.indexOf(target) < stepIndex.value) Object.assign(returning, { open: true, from: stage.value, to: target, reason: '' })
  else if (target === 'Aprovada') accepting.open = true
  else store.moveSalesStage(proposal.value.id, target)
}
const accepting = reactive({ open: false })
function confirmAccept() {
  if (proposal.value && store.moveSalesStage(proposal.value.id, 'Aprovada')) accepting.open = false
}
const returning = reactive({ open: false, from: '' as SalesStage, to: '' as SalesStage, reason: '' })
function confirmReturn() {
  if (proposal.value && store.moveSalesStage(proposal.value.id, returning.to, returning.reason)) returning.open = false
}
function condition(patch: Partial<{ billingForecast: string; channel: SalesChannel; paymentTerms: string; fiscalScenario: FiscalScenario }>) {
  if (proposal.value) store.setProposalConditions(proposal.value.id, patch)
}
function transport(field: 'carrier' | 'freightType' | 'packaging' | 'grossWeightKg' | 'netWeightKg' | 'volumes', event: Event) {
  if (!proposal.value) return
  const raw = (event.target as HTMLInputElement).value
  const numeric = field === 'grossWeightKg' || field === 'netWeightKg' || field === 'volumes'
  store.setProposalTransport(proposal.value.id, { [field]: numeric ? (raw === '' ? undefined : Number(raw)) : raw })
}

const cancelling = reactive({ open: false, reason: '' })
function cancel() {
  if (proposal.value && store.cancelSalesDocument(proposal.value.id, cancelling.reason)) cancelling.open = false
}
const refusing = reactive({ open: false, reason: '' })
function refuse() {
  if (proposal.value && store.rejectProposal(proposal.value.id, refusing.reason)) refusing.open = false
}

/* Editar itens gera a versão seguinte, enviada de novo. */
interface Row { key: number; label: string; quantity: number; unitPrice?: number }
const choices = computed(() => [
  ...store.state.items.filter(entry => sellable(entry)).map(item => ({ label: `${item.code} · ${item.name}${item.variant ? ` · ${item.variant}` : ''}`, itemId: item.id as string | undefined, serviceId: undefined as string | undefined, price: listPrice(item) })),
  ...store.state.services.filter(entry => entry.sellable && entry.status === 'Ativo').map(service => ({ label: `${service.code} · ${service.name}`, itemId: undefined as string | undefined, serviceId: service.id as string | undefined, price: service.price })),
])
const choiceOf = (label: string) => choices.value.find(entry => entry.label === label)
let next = 1
const editing = reactive({ open: false, rows: [] as Row[] })
function openEdit() {
  const entry = proposal.value
  if (!entry) return
  editing.rows = entry.lines.map(line => ({
    key: next++, quantity: line.quantity, unitPrice: line.unitPrice,
    label: choices.value.find(choice => (line.itemId && choice.itemId === line.itemId) || (line.serviceId && choice.serviceId === line.serviceId))?.label ?? line.description,
  }))
  editing.open = true
}
const rowPrice = (row: Row) => {
  const choice = choiceOf(row.label)
  const kept = proposal.value?.lines.find(line => (choice?.itemId && line.itemId === choice.itemId) || (choice?.serviceId && line.serviceId === choice.serviceId))
  return kept?.unitPrice ?? choice?.price ?? 0
}
const editTotal = computed(() => editing.rows.reduce((sum, row) => sum + rowPrice(row) * (row.quantity || 0), 0))
const editReady = computed(() => editing.rows.length > 0 && editing.rows.every(row => !!choiceOf(row.label) && row.quantity > 0))
function saveEdit() {
  if (!proposal.value || !editReady.value) return
  const lines = editing.rows.map(row => {
    const choice = choiceOf(row.label)!
    return choice.itemId ? { itemId: choice.itemId, quantity: row.quantity } : { serviceId: choice.serviceId, quantity: row.quantity }
  })
  const saved = store.editProposalItems(proposal.value.id, lines)
  if (saved && saved !== true) {
    editing.open = false
    router.push(`/pedidos/proposta/${saved.id}`)
  }
}
watch(() => route.params.id, () => { editing.open = false })
</script>

<template>
  <nav class="crumb-bar" aria-label="Caminho">
    <CrumbBack fallback="/pedidos" title="Voltar para Propostas comerciais" />
    <RouterLink to="/pedidos" class="crumb">Propostas comerciais</RouterLink>
    <ChevronRight :size="14" class="sep" />
    <span class="crumb here">{{ proposal ? proposalNumber(proposal) : 'Proposta não encontrada' }}</span>
  </nav>

  <div v-if="!proposal" class="card empty-note">Proposta não encontrada. <RouterLink to="/pedidos">Voltar à lista</RouterLink></div>

  <template v-else>
    <article class="card item-hero" data-tour="prop-header">
      <div class="item-head">
        <div class="item-head-main">
          <span class="eyebrow">{{ proposalNumber(proposal) }} · versão {{ proposal.version ?? 1 }} · {{ companyName(companyOfRecord({ companyId: proposal.companyId ?? opportunity?.companyId })) }}</span>
          <h2>{{ store.partnerName(proposal.partnerId) }}</h2>
          <div class="head-links">
            <span v-if="opportunity?.directProposal">Criada diretamente em Propostas comerciais</span>
            <RouterLink v-else-if="opportunity" :to="`/crm/oportunidade/${opportunity.id}`">Oportunidade {{ opportunity.id }}</RouterLink>
            <span v-if="opportunity">Vendedor: <b>{{ store.userName(opportunity.ownerId) }}</b></span>
            <span v-if="stage === 'Enviada'">Válida até {{ fmtDate(proposal.validUntil) }}</span>
          </div>
        </div>
        <div class="actions" data-tour="prop-actions">
          <template v-if="proposal.status === 'Em aprovação' && canApproveDiscount">
            <button class="button small" @click="store.advanceProposal(proposal.id)"><CheckCircle2 :size="13" /> Aprovar desconto e enviar</button>
            <button class="button secondary small" @click="Object.assign(refusing, { open: true, reason: '' })"><XCircle :size="13" /> Devolver ao vendedor</button>
          </template>
          <button v-if="adjustable" class="button secondary small" @click="Object.assign(cancelling, { open: true, reason: '' })"><Ban :size="13" /> Cancelar proposta</button>
        </div>
      </div>

      <div v-if="proposal.cancelReason" class="notice danger"><b>Motivo do cancelamento:</b> {{ proposal.cancelReason }}<template v-if="newest && newest.id !== proposal.id"> · <RouterLink :to="`/pedidos/proposta/${newest.id}`">abrir a versão {{ newest.version }}</RouterLink></template></div>
      <div v-else-if="order?.cancelledAt" class="notice danger"><b>Motivo do cancelamento:</b> {{ order.cancelReason }}</div>
      <div v-else-if="proposal.status === 'Recusada'" class="notice danger">Recusada: {{ proposal.rejectionReason }}</div>
      <div v-else-if="proposal.status === 'Vencida'" class="notice warning">Venceu em {{ fmtDate(proposal.validUntil) }}. Edite os itens para enviar uma nova versão.</div>
      <div v-else-if="proposal.status === 'Rascunho'" class="notice warning">Rascunho, ainda não enviado. <button type="button" class="link" @click="ui.openRecord('proposal', proposal.id)">Editar e enviar</button></div>
      <div v-else-if="proposal.status === 'Em aprovação'" class="notice warning">Desconto de {{ proposal.discount }}% acima de {{ DISCOUNT_APPROVAL_LIMIT }}%: aguarda a aprovação de outra pessoa.</div>

      <div class="stage-stepper" data-tour="prop-stages">
        <button
          v-for="(step, index) in SALES_PIPELINE" :key="step" type="button" class="stage-step as-button"
          :class="{ done: !ended && index < stepIndex, current: index === stepIndex }" :disabled="stepIndex < 0" :title="`Mover para ${step}`" @click="move(step)"
        >
          <i></i><span>{{ index + 1 }}. {{ step }}</span>
        </button>
        <div v-if="ended" class="stage-step lost current"><i></i><span>{{ stage }}</span></div>
      </div>

      <div class="kpi-strip" data-tour="prop-summary">
        <div class="kpi"><span>Valor</span><strong>{{ fmtCurrency(total) }}</strong></div>
        <label class="kpi"><span>Previsão de faturamento</span><input type="date" :value="proposal.billingForecast ?? ''" :disabled="!adjustable" @change="condition({ billingForecast: ($event.target as HTMLInputElement).value })" /></label>
        <label class="kpi"><span>Canal</span><select :value="proposal.channel ?? order?.channel ?? opportunity?.channel ?? 'Direto'" :disabled="!adjustable" @change="condition({ channel: ($event.target as HTMLSelectElement).value as SalesChannel })"><option v-for="channel in PROPOSAL_CHANNELS" :key="channel">{{ channel }}</option></select></label>
        <label class="kpi"><span>Parcelas</span><select :value="proposal.paymentTerms ?? PAYMENT_TERMS[0]" :disabled="!adjustable" @change="condition({ paymentTerms: ($event.target as HTMLSelectElement).value })"><option v-if="proposal.paymentTerms && !PAYMENT_TERMS.includes(proposal.paymentTerms)">{{ proposal.paymentTerms }}</option><option v-for="term in PAYMENT_TERMS" :key="term">{{ term }}</option></select></label>
        <label class="kpi"><span>Cenário fiscal</span><select :value="proposal.fiscalScenario ?? FISCAL_SCENARIOS[0]" :disabled="!adjustable" @change="condition({ fiscalScenario: ($event.target as HTMLSelectElement).value as FiscalScenario })"><option v-for="scenario in FISCAL_SCENARIOS" :key="scenario">{{ scenario }}</option></select></label>
        <div class="kpi"><span>Nota fiscal</span><strong class="code">{{ invoice ?? '—' }}</strong></div>
      </div>
    </article>

    <article class="card" data-tour="prop-items">
      <section class="person-section">
        <div class="filter-row" style="justify-content:space-between">
          <h3 style="margin:0">Itens da proposta</h3>
          <button v-if="editable" class="button secondary small" @click="openEdit"><Pencil :size="13" /> Editar itens</button>
        </div>
        <table class="dense" style="margin-top:10px">
          <thead><tr><th>Código</th><th>Produto</th><th>Qtd.</th><th>Preço unitário</th><th>Personalização</th></tr></thead>
          <tbody>
            <tr v-for="(line, index) in proposal.lines" :key="index">
              <td><span class="code">{{ codeOf(line) }}</span></td>
              <td>{{ line.description }}</td>
              <td>{{ line.quantity }}</td>
              <td>{{ fmtCurrency(line.unitPrice) }}</td>
              <td>
                <div v-if="line.itemId" class="pattern-cell">
                  <template v-if="patterns.length">
                    <div class="pattern-pick">
                      <select :value="line.patternId ?? ''" :disabled="!adjustable" :aria-label="`Personalização de ${line.description}`" @change="store.setProposalPattern(proposal.id, index, ($event.target as HTMLSelectElement).value)">
                        <option value="" disabled>Selecionar padrão</option>
                        <option v-for="pattern in patterns" :key="pattern.id" :value="pattern.id">{{ pattern.name }}</option>
                      </select>
                      <button v-if="line.patternId && adjustable" type="button" class="icon-plain" :title="`Excluir ${patternOf(line.patternId)?.name ?? 'padrão'} deste item`" @click="store.setProposalPattern(proposal.id, index, '')"><Trash2 :size="14" /></button>
                    </div>
                    <span v-for="file in patternOf(line.patternId)?.files ?? []" :key="file.id" class="cell-sub pattern-file">
                      <FileText :size="11" />
                      <a v-if="file.dataUrl" :href="file.dataUrl" :download="file.name" target="_blank" rel="noopener">{{ file.name }}</a>
                      <template v-else>{{ file.name }}</template>
                    </span>
                  </template>
                  <span v-else class="cell-sub">Nenhum padrão cadastrado no cliente. <RouterLink :to="`/clientes/${proposal.partnerId}?aba=personalizacao`">Cadastrar</RouterLink></span>
                </div>
                <span v-else class="cell-sub">—</span>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-if="!proposal.lines.length" class="empty-note">Nenhum item na proposta. Use Editar itens para adicionar.</p>
        <p class="cell-sub" style="text-align:right; margin-top:8px">Total <b>{{ fmtCurrency(proposalTotal(proposal)) }}</b><template v-if="proposal.discount"> · desconto de {{ proposal.discount }}%</template></p>
        <KitExplosionPreview :proposal-id="proposal.id" />
      </section>
    </article>

    <article class="card" data-tour="prop-transport">
      <section class="person-section">
        <h3>Transporte</h3>
        <div class="form-grid">
          <div class="field"><label>Transportadora</label><input :value="proposal.transport?.carrier ?? ''" list="proposal-carriers" placeholder="Nome da transportadora" :disabled="!adjustable" @change="transport('carrier', $event)" /><datalist id="proposal-carriers"><option v-for="carrier in carriers" :key="carrier" :value="carrier" /></datalist></div>
          <div class="field"><label>Tipo de frete</label><select :value="proposal.transport?.freightType ?? ''" :disabled="!adjustable" @change="transport('freightType', $event)"><option value="" disabled>Selecionar</option><option v-for="type in FREIGHT_TYPES" :key="type">{{ type }}</option></select></div>
          <div class="field"><label>Espécie dos volumes</label><input :value="proposal.transport?.packaging ?? suggestion?.packaging" :disabled="!adjustable" @change="transport('packaging', $event)" /></div>
          <div class="field"><label>Peso bruto (kg)</label><input type="number" min="0" step="0.001" :value="proposal.transport?.grossWeightKg ?? suggestion?.grossWeightKg" :disabled="!adjustable" @change="transport('grossWeightKg', $event)" /></div>
          <div class="field"><label>Peso líquido (kg)</label><input type="number" min="0" step="0.001" :value="proposal.transport?.netWeightKg ?? suggestion?.netWeightKg" :disabled="!adjustable" @change="transport('netWeightKg', $event)" /></div>
          <div class="field"><label>Quantidade de volumes</label><input type="number" min="0" step="1" :value="proposal.transport?.volumes ?? ''" placeholder="0" :disabled="!adjustable" @change="transport('volumes', $event)" /></div>
        </div>
        <p class="cell-sub">Pesos e espécie vêm dos itens da proposta até alguém mudar.</p>
      </section>
    </article>

    <article v-if="versions.length > 1" class="card">
      <section class="person-section">
        <h3>Versões</h3>
        <table class="dense">
          <thead><tr><th>Versão</th><th>Valor</th><th>Data de criação</th><th>Situação</th></tr></thead>
          <tbody>
            <tr v-for="version in versions" :key="version.id" class="clickable" :class="{ muted: version.id !== proposal.id }" @click="router.push(`/pedidos/proposta/${version.id}`)">
              <td>{{ version.version ?? 1 }}</td><td>{{ fmtCurrency(proposalTotal(version)) }}</td><td>{{ fmtDate(version.createdAt) }}</td><td><StatusBadge :value="version.status" /></td>
            </tr>
          </tbody>
        </table>
      </section>
    </article>

    <article class="card">
      <section class="person-section">
        <h3>Histórico</h3>
        <RecordTimeline :ref-id="proposal.id" :created-at="proposal.createdAt" created-text="Proposta criada" />
      </section>
    </article>

    <BaseModal :open="editing.open" title="Editar itens da proposta" :subtitle="`Salvar as alterações gera uma nova versão da proposta (versão ${(newest?.version ?? 1) + 1}), que volta para a etapa Enviada`" width="720px" @close="editing.open = false">
      <datalist id="proposal-edit-products"><option v-for="choice in choices" :key="choice.label" :value="choice.label" /></datalist>
      <table class="dense">
        <thead><tr><th>Produto</th><th style="width:110px">Qtd.</th><th style="width:140px">Preço</th><th style="width:40px"></th></tr></thead>
        <tbody>
          <tr v-for="(row, index) in editing.rows" :key="row.key">
            <td><input v-model="row.label" list="proposal-edit-products" :aria-label="`Produto da linha ${index + 1}`" /></td>
            <td><input v-model.number="row.quantity" type="number" min="1" :aria-label="`Quantidade da linha ${index + 1}`" /></td>
            <td>{{ choiceOf(row.label) ? fmtCurrency(rowPrice(row)) : '—' }}</td>
            <td><button type="button" class="icon-plain" :disabled="editing.rows.length === 1" title="Remover item" @click="editing.rows.splice(index, 1)"><Trash2 :size="14" /></button></td>
          </tr>
        </tbody>
      </table>
      <div class="filter-row" style="justify-content:space-between; margin-top:8px">
        <button type="button" class="button secondary small" @click="editing.rows.push({ key: next++, label: '', quantity: 1 })"><Plus :size="13" /> Adicionar item</button>
        <strong>Total {{ fmtCurrency(editTotal) }}</strong>
      </div>
      <template #footer>
        <button class="button secondary" @click="editing.open = false">Cancelar</button>
        <button class="button" :disabled="!editReady" @click="saveEdit">Salvar alterações</button>
      </template>
    </BaseModal>

    <BaseModal :open="accepting.open" title="Aceitar proposta" subtitle="Ao aceitar, o pedido de venda é criado e segue para análise. Confirme que o cliente aceitou." width="460px" @close="accepting.open = false">
      <template #footer>
        <button class="button secondary" @click="accepting.open = false">Cancelar</button>
        <button class="button" @click="confirmAccept">Confirmar aceite</button>
      </template>
    </BaseModal>

    <BaseModal :open="returning.open" title="Voltar etapa" :subtitle="`A proposta vai retornar de ${returning.from} para ${returning.to}. Informe a justificativa antes de concluir.`" width="460px" @close="returning.open = false">
      <div class="field"><label>Justificativa</label><textarea v-model="returning.reason" rows="3" placeholder="Motivo do retorno"></textarea></div>
      <template #footer>
        <button class="button secondary" @click="returning.open = false">Cancelar</button>
        <button class="button" :disabled="returning.reason.trim().length < 3" @click="confirmReturn">Confirmar retorno</button>
      </template>
    </BaseModal>

    <BaseModal :open="cancelling.open" title="Cancelar proposta" subtitle="A proposta será marcada como cancelada. Informe o motivo antes de confirmar." width="460px" @close="cancelling.open = false">
      <div class="field"><label>Justificativa</label><textarea v-model="cancelling.reason" rows="3" placeholder="Por que a proposta foi cancelada?"></textarea></div>
      <p v-if="order && (order.planned || order.shipment)" class="notice warning">O pedido {{ order.id }} já foi planejado. Ele será cancelado e o PCP precisa encerrar as OPs.</p>
      <template #footer>
        <button class="button secondary" @click="cancelling.open = false">Voltar</button>
        <button class="button danger" :disabled="!cancelling.reason.trim()" @click="cancel">Confirmar cancelamento</button>
      </template>
    </BaseModal>

    <BaseModal :open="refusing.open" title="Devolver ao vendedor" subtitle="A proposta volta para rascunho" width="460px" @close="refusing.open = false">
      <div class="field"><label>Por que o desconto não foi aprovado</label><textarea v-model="refusing.reason" rows="3"></textarea></div>
      <template #footer>
        <button class="button secondary" @click="refusing.open = false">Voltar</button>
        <button class="button danger" :disabled="!refusing.reason.trim()" @click="refuse">Devolver</button>
      </template>
    </BaseModal>
  </template>
</template>
