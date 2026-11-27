<style scoped>
.opp-title { width: 100%; border: 1px solid transparent; border-radius: 8px; background: transparent; padding: 4px 6px; margin: 2px 0 0 -6px; font: 600 15px Outfit; color: #1F2D3A; }
.opp-title:hover:not(:disabled), .opp-title:focus { border-color: var(--border); background: white; outline: none; }
.stage-step.lost i { background: #f2c7bb; }
.stage-step.lost.current i { background: #c2410c; border-color: #c2410c; box-shadow: 0 0 0 4px #fdeee9; }
.stage-step.lost.current { color: #93391f; }
.kpi.temp[data-temp="Quente"] { background: #fdeee9; }
.kpi.temp[data-temp="Morno"] { background: #fff6e9; }
.kpi.temp[data-temp="Frio"] { background: #EEF4FB; }
.kpi.temp select { border: 0; background: transparent; font: 700 17px Outfit; color: #1F2D3A; padding: 0; }
.highlight textarea { background: #F6F9FD; border-color: #D3E1F2; }
.action-type { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; color: var(--muted); margin-right: 6px; }
.action-list .list-row { align-items: flex-start; }
.action-list .list-row .actions { display: flex; gap: 8px; align-items: center; flex-shrink: 0; }
</style>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bot, ChevronRight, FilePlus2, Rocket, ThumbsDown } from 'lucide-vue-next'
import BaseModal from '../../components/BaseModal.vue'
import CrumbBack from '../../components/CrumbBack.vue'
import RecordTimeline from '../../components/records/RecordTimeline.vue'
import StatusBadge from '../../components/StatusBadge.vue'
import NewProposalModal from '../../components/sales/NewProposalModal.vue'
import { proposalNumber } from '../../domain/commercial'
import { addDays, today } from '../../domain/engine'
import { PRODUCT_STAGES, SOLUTION_STAGES, funnelOf, opportunityIsOpen, opportunityIsWon, proposalTotal, stageBlockers, stageIsReturn } from '../../domain/enterprise'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import type { CrmActivity, Opportunity, OpportunityDeal, OpportunityTemperature } from '../../types/domain'
import { fmtCurrency, fmtDate, fmtDateTime } from '../../utils/format'
import ActivityEvidenceModal from './ActivityEvidenceModal.vue'
import McpRecordModal from './McpRecordModal.vue'
import { useCrmLists, useCrmScope } from './shared'

type ActionKind = 'Tarefa' | 'Reunião' | 'Visita' | 'Demanda' | 'Ligação' | 'PAP' | 'Projeto'
const ACTION_KINDS: ActionKind[] = ['Tarefa', 'Reunião', 'Visita', 'Demanda', 'Ligação', 'PAP', 'Projeto']
/** Produto é a venda, Serviço é a recorrência e Locação é o contrato. */
const DEAL_LABEL: Record<OpportunityDeal, string> = { Venda: 'Produto', Recorrente: 'Serviço', Locação: 'Locação' }
const TEMPERATURES: OpportunityTemperature[] = ['Quente', 'Morno', 'Frio']

const store = useErpStore()
const ui = useUiStore()
const route = useRoute()
const router = useRouter()
const { tenantName } = useCrmScope()
const { sources } = useCrmLists()

const opportunity = computed(() => store.state.opportunities.find(entry => entry.id === route.params.id))
const closed = computed(() => !!opportunity.value && !opportunityIsOpen(opportunity.value))
const solutions = computed(() => !!opportunity.value && funnelOf(opportunity.value) === 'Soluções')
const stages = computed(() => solutions.value ? SOLUTION_STAGES.filter(stage => stage !== 'Implantação') : PRODUCT_STAGES)
const stageIndex = computed(() => opportunity.value ? stages.value.indexOf(opportunity.value.stage === 'Implantação' ? 'Conquistado' : opportunity.value.stage) : -1)
const partner = computed(() => store.state.partners.find(entry => entry.id === opportunity.value?.partnerId))
const contact = computed(() => partner.value?.contacts.find(entry => entry.name === opportunity.value?.contact))
const proposals = computed(() => store.state.proposals.filter(entry => entry.opportunityId === opportunity.value?.id && entry.status !== 'Rascunho'))
const demands = computed(() => store.state.demands.filter(entry => entry.origin === 'Oportunidade' && entry.originId === opportunity.value?.id))
const demandCost = computed(() => demands.value.reduce((sum, entry) => sum + (entry.estimatedCost ?? 0), 0))
const changes = computed(() => store.state.engineeringChanges.filter(entry => entry.opportunityId === opportunity.value?.id))
const projects = computed(() => store.state.projects.filter(entry => entry.opportunityId === opportunity.value?.id))
const people = computed(() => store.state.users.filter(entry => entry.active !== false && !entry.platformMaster).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')))
const materials = computed(() => store.state.items.filter(entry => entry.type === '01' || entry.type === '02' || entry.type === '07'))
const services = computed(() => store.state.services.filter(entry => entry.status === 'Ativo'))
const defaultStatus = computed(() => !opportunity.value ? '' : opportunityIsWon(opportunity.value) ? 'Ganho' : opportunity.value.stage === 'Perdido' ? 'Perdido' : 'Em andamento')

/* Texto livre: título, status, motivação e solução. Gravam ao sair do campo. */
const text = reactive({ title: '', status: '', notes: '', solution: '' })
const resetText = () => Object.assign(text, {
  title: opportunity.value?.title ?? '', status: opportunity.value?.statusNote || defaultStatus.value,
  notes: opportunity.value?.notes ?? '', solution: opportunity.value?.solution ?? '',
})
watch(() => opportunity.value?.id, resetText, { immediate: true })
function save(patch: Partial<Pick<Opportunity, 'title' | 'value' | 'mrr' | 'expectedClose' | 'temperature' | 'statusNote' | 'notes' | 'solution' | 'dealType' | 'source'>>) {
  const entry = opportunity.value
  if (!entry || closed.value) return
  const changed = (Object.keys(patch) as (keyof typeof patch)[]).some(key => patch[key] !== entry[key])
  if (changed && !store.updateOpportunity(entry.id, patch)) resetText()
}
function saveTitle() {
  if (text.title.trim()) save({ title: text.title.trim() })
  else resetText()
}

/* Fases: avançar move; voltar pede justificativa; Perdido abre a perda. */
const returning = reactive({ open: false, stage: 'Novo contato' as Opportunity['stage'], reason: '' })
const losing = reactive({ open: false, reason: '' })
function move(stage: Opportunity['stage']) {
  const entry = opportunity.value
  if (!entry || closed.value || stage === entry.stage) return
  if (stage === 'Ganho' || stage === 'Conquistado') return ui.notify('info', 'A oportunidade é ganha ao aprovar uma proposta')
  if (stageIsReturn(entry, stage)) Object.assign(returning, { open: true, stage, reason: '' })
  else store.moveOpportunity(entry.id, stage)
}
function confirmReturn() {
  if (opportunity.value && store.moveOpportunity(opportunity.value.id, returning.stage, returning.reason)) returning.open = false
}
function lose() {
  if (opportunity.value && store.loseOpportunity(opportunity.value.id, losing.reason.trim())) {
    losing.open = false
    resetText()
  }
}

/* Ações. Cada tipo pede o que precisa; Ligação e Visita com ata já entram concluídas. */
const blankAction = () => ({
  kind: 'Tarefa' as ActionKind, text: '', details: '', assigneeId: '', due: addDays(today(), 1), start: `${addDays(today(), 1)}T09:00`,
  hasMinutes: false, minutes: '', participants: '', demandKind: 'Produto' as 'Produto' | 'Serviço', itemId: '', serviceId: '', quantity: 1,
})
const action = reactive(blankAction())
watch(() => action.kind, kind => Object.assign(action, { ...blankAction(), kind }))
const demandPrice = computed(() => action.demandKind === 'Produto'
  ? store.state.items.find(entry => entry.id === action.itemId)?.cost ?? 0
  : store.state.services.find(entry => entry.id === action.serviceId)?.cost ?? 0)
const actionReady = computed(() => {
  switch (action.kind) {
    case 'Tarefa': return !!action.text.trim() && !!action.assigneeId && !!action.due
    case 'Reunião': return !!action.text.trim() && !!action.start
    case 'Visita': return !!action.text.trim() && !!action.due && (!action.hasMinutes || (action.minutes.trim().length >= 3 && !!action.participants.trim()))
    case 'Demanda': return (action.demandKind === 'Produto' ? !!action.itemId : !!action.serviceId) && action.quantity > 0 && !!action.due
    case 'Ligação': return action.minutes.trim().length >= 3
    default: return action.text.trim().length >= 5 && !!action.due
  }
})
function register() {
  const entry = opportunity.value
  if (!entry || !actionReady.value) return
  const done = () => Object.assign(action, { ...blankAction(), kind: action.kind })
  if (action.kind === 'Demanda') {
    const item = store.state.items.find(option => option.id === action.itemId)
    const service = store.state.services.find(option => option.id === action.serviceId)
    const description = [action.demandKind === 'Produto' ? item?.name : service?.name, action.details.trim()].filter(Boolean).join(' · ')
    const created = store.createDemand({
      kind: action.demandKind === 'Produto' ? 'Material' : 'Serviço', itemId: action.demandKind === 'Produto' ? action.itemId : undefined,
      serviceId: action.demandKind === 'Serviço' ? action.serviceId : undefined, description, quantity: action.quantity,
      estimatedCost: demandPrice.value * action.quantity || undefined, origin: 'Oportunidade', originId: entry.id, neededBy: action.due,
      priority: 'Normal', assigneeRole: 'Compras', notes: action.details.trim() || undefined,
    })
    if (created) done()
    return
  }
  if (action.kind === 'PAP') {
    if (store.requestPap(entry.id, { title: action.text, deadline: action.due })) done()
    return
  }
  if (action.kind === 'Projeto') {
    const created = store.createProject({
      name: action.text.trim(), kind: 'Produto novo', ownerId: entry.ownerId, startDate: today(), endDate: action.due,
      partnerId: entry.partnerId, opportunityId: entry.id, description: entry.notes, scope: 'P&D',
    })
    if (created) {
      ui.notify('success', 'Avaliação solicitada à Gestão')
      done()
    }
    return
  }
  const at = action.kind === 'Reunião' ? `${action.start}:00.000Z` : `${action.kind === 'Ligação' ? today() : action.due}T09:00:00.000Z`
  const textOf = action.kind === 'Ligação' ? `Ligação com ${entry.contact || store.partnerName(entry.partnerId)}` : action.text
  const created = store.addActivity(entry.id, {
    type: action.kind, text: textOf, at, details: action.kind === 'Reunião' ? action.details : undefined,
    assigneeId: action.kind === 'Tarefa' ? action.assigneeId : undefined,
  })
  if (!created || created === true) return
  const closeNow = action.kind === 'Ligação' || (action.kind === 'Visita' && action.hasMinutes)
  if (closeNow) store.completeActivity(entry.id, created.id, { occurredOn: action.kind === 'Visita' && action.due <= today() ? action.due : today(), summary: action.minutes, participants: action.participants || undefined })
  done()
}

interface ActionRow { key: string; type: string; title: string; lines: string[]; when: string; created?: string; status: string; activity?: CrmActivity; open?: () => void }
const actionRows = computed<ActionRow[]>(() => {
  const entry = opportunity.value
  if (!entry) return []
  const rows: ActionRow[] = entry.activities.map(activity => ({
    key: activity.id, type: activity.type, title: activity.text, activity,
    lines: [
      activity.assigneeName ? `Responsável: ${activity.assigneeName}` : '',
      activity.details ?? '',
      activity.calendar ? `Agenda Google de ${activity.calendar.ownerName} (simulado)` : '',
      activity.summary ? `Evidência: ${activity.summary}` : '',
      activity.participants ? `Participantes: ${activity.participants}` : '',
    ].filter(Boolean),
    when: activity.type === 'Reunião' ? fmtDateTime(activity.at) : fmtDate(activity.completedAt ?? activity.at),
    created: activity.registeredAt, status: activity.done ? 'Concluída' : activity.at.slice(0, 10) < today() ? 'Vencida' : 'Agendada',
  }))
  for (const demand of demands.value) rows.push({
    key: demand.id, type: 'Demanda', title: `${demand.id} · ${demand.description}`, when: `Entrega até ${fmtDate(demand.neededBy)}`, created: demand.createdAt, status: demand.status,
    lines: [`${demand.quantity} un. · ${fmtCurrency(demand.estimatedCost ?? 0)}`, 'Enviada para Suprimentos'], open: () => ui.openRecord('demand', demand.id),
  })
  for (const change of changes.value) rows.push({
    key: change.id, type: 'PAP', title: `${change.id} · ${change.title}`, when: `Prazo ${fmtDate(change.effectiveDate)}`, created: change.requestedAt, status: change.stage,
    lines: ['Enviado para Engenharia'], open: () => router.push('/produtos/acoes'),
  })
  for (const project of projects.value) rows.push({
    key: project.id, type: 'Projeto', title: `${project.id} · ${project.name}`, when: `Prazo ${fmtDate(project.endDate)}`, status: project.status,
    lines: ['Avaliação solicitada à Gestão'], open: () => ui.openRecord('project', project.id),
  })
  return rows.sort((a, b) => Number(a.status === 'Concluída') - Number(b.status === 'Concluída') || (b.created ?? '').localeCompare(a.created ?? ''))
})

const evidenceId = ref('')

/* Discovery, só na trilha Soluções Zontec. */
const discoveryForm = reactive({ pain: '', decider: '', fit: 'A avaliar' as NonNullable<NonNullable<Opportunity['discovery']>['fit']>, scope: '', baseline: '', success: '', risks: '', pilot: '', review: '' })
const blankDiscovery = () => ({ pain: '', decider: '', fit: 'A avaliar' as const, scope: '', baseline: '', success: '', risks: '', pilot: '', review: '', ...(opportunity.value?.discovery ?? {}) })
const resetDiscovery = () => Object.assign(discoveryForm, blankDiscovery())
watch(() => opportunity.value?.id, resetDiscovery, { immediate: true })
const discoveryDirty = computed(() => JSON.stringify(discoveryForm) !== JSON.stringify(blankDiscovery()))
const nextBlockers = computed(() => {
  const entry = opportunity.value
  if (!entry || !solutions.value || closed.value) return []
  const next = SOLUTION_STAGES[SOLUTION_STAGES.indexOf(entry.stage) + 1]
  return next ? stageBlockers({ ...entry, discovery: { ...discoveryForm } }, next) : []
})
function saveDiscovery() {
  if (opportunity.value && store.saveDiscovery(opportunity.value.id, { ...discoveryForm }, undefined)) resetDiscovery()
}
const implementation = reactive({ open: false, responsibleId: '', milestone: '' })
function startImplementation() {
  if (opportunity.value && store.startImplementation(opportunity.value.id, { responsibleId: implementation.responsibleId, milestone: implementation.milestone })) implementation.open = false
}

const proposalOpen = ref(false)
const mcpOpen = ref(false)
</script>

<template>
  <nav class="crumb-bar" aria-label="Caminho">
    <CrumbBack fallback="/crm/oportunidades" title="Voltar para Oportunidades" />
    <RouterLink to="/crm/oportunidades" class="crumb">Oportunidades</RouterLink>
    <ChevronRight :size="14" class="sep" />
    <span class="crumb here">{{ opportunity ? opportunity.id : 'Oportunidade não encontrada' }}</span>
  </nav>

  <div v-if="!opportunity" class="card empty-note">Oportunidade não encontrada. <RouterLink to="/crm/oportunidades">Voltar à lista</RouterLink></div>

  <template v-else>
    <article class="card item-hero opp-hero" data-tour="opp-header">
      <div class="item-head">
        <div class="item-head-main">
          <span class="eyebrow">{{ opportunity.id }} · {{ tenantName(opportunity.tenantId) }}</span>
          <h2>{{ store.partnerName(opportunity.partnerId) }}</h2>
          <input v-model="text.title" class="opp-title" :disabled="closed" aria-label="Título da oportunidade" @blur="saveTitle" @keydown.enter="($event.target as HTMLInputElement).blur()" />
          <p v-if="opportunity.directProposal" class="cell-sub">Criada diretamente em Propostas comerciais.</p>
        </div>
        <div class="actions" data-tour="opp-actions">
          <button v-if="solutions && opportunity.stage === 'Conquistado'" class="button small" @click="implementation.open = true"><Rocket :size="13" /> Iniciar implantação</button>
          <button v-if="!closed" class="button secondary small" @click="Object.assign(losing, { open: true, reason: '' })"><ThumbsDown :size="13" /> Perder oportunidade</button>
        </div>
      </div>

      <div v-if="opportunity.stage === 'Perdido'" class="notice danger">Perdida: {{ opportunity.lossReason }}</div>
      <div v-if="opportunity.implementation" class="notice">Implantação iniciada em {{ fmtDate(opportunity.implementation.startedAt) }} com <b>{{ opportunity.implementation.responsibleName }}</b>. Primeiro marco: {{ opportunity.implementation.milestone }}.</div>

      <div class="stage-stepper" data-tour="opp-stages">
        <button
          v-for="(stage, index) in stages" :key="stage" type="button" class="stage-step as-button"
          :class="{ done: opportunity.stage !== 'Perdido' && index < stageIndex, current: index === stageIndex }"
          :disabled="closed" :title="stage === 'Ganho' || stage === 'Conquistado' ? 'Ganha ao aprovar uma proposta' : `Mover para ${stage}`" @click="move(stage)"
        >
          <i></i><span>{{ index + 1 }}. {{ stage }}</span>
        </button>
        <button type="button" class="stage-step as-button lost" :class="{ current: opportunity.stage === 'Perdido' }" :disabled="closed" title="Perder oportunidade" @click="Object.assign(losing, { open: true, reason: '' })">
          <i></i><span>Perdido</span>
        </button>
      </div>

      <div class="kpi-strip" data-tour="opp-kpis">
        <label class="kpi temp" :data-temp="opportunity.temperature ?? 'Frio'">
          <span>Temperatura</span>
          <select :value="opportunity.temperature ?? 'Frio'" :disabled="closed" @change="save({ temperature: ($event.target as HTMLSelectElement).value as OpportunityTemperature })">
            <option v-for="value in TEMPERATURES" :key="value">{{ value }}</option>
          </select>
        </label>
        <label class="kpi"><span>Ticket</span><input :value="opportunity.value" type="number" min="0" :disabled="closed" @change="save({ value: Number(($event.target as HTMLInputElement).value) })" /></label>
        <label v-if="solutions" class="kpi"><span>MRR</span><input :value="opportunity.mrr ?? 0" type="number" min="0" :disabled="closed" @change="save({ mrr: Number(($event.target as HTMLInputElement).value) })" /></label>
        <div class="kpi"><span>CAC</span><strong>{{ fmtCurrency(demandCost) }}</strong><small>{{ demands.length }} demanda(s)</small></div>
        <label class="kpi" :class="{ danger: !closed && opportunity.expectedClose < today() }"><span>Previsão de fechamento</span><input :value="opportunity.expectedClose" type="date" :disabled="closed" @change="save({ expectedClose: ($event.target as HTMLInputElement).value })" /></label>
      </div>

      <div class="field" style="margin-top:12px">
        <label>Status</label>
        <textarea v-model="text.status" rows="2" :disabled="closed"></textarea>
        <div class="filter-row"><button type="button" class="button small" :disabled="closed || text.status === (opportunity.statusNote || defaultStatus)" @click="save({ statusNote: text.status.trim() })">Salvar status</button></div>
      </div>
    </article>

    <article class="card">
      <section class="person-section">
        <h3>Cliente e negócio</h3>
        <div class="form-grid">
          <div class="field"><label>Cliente</label><RouterLink :to="`/clientes/${opportunity.partnerId}`" class="cell-main">{{ store.partnerName(opportunity.partnerId) }}</RouterLink></div>
          <div class="field"><label>Contato</label><input :value="opportunity.contact || partner?.contact || '—'" disabled /></div>
          <div class="field"><label>E-mail</label><input :value="opportunity.email || contact?.email || partner?.email || '—'" disabled /></div>
          <div class="field"><label>Telefone</label><input :value="opportunity.phone || contact?.phone || partner?.phone || '—'" disabled /></div>
          <div class="field"><label>Vertical</label><input :value="partner?.vertical ?? opportunity.segment ?? '—'" disabled /></div>
          <div class="field"><label>Vendedor</label><input :value="store.userName(opportunity.ownerId)" disabled /></div>
          <div class="field"><label>Empresa</label><input :value="tenantName(opportunity.tenantId)" disabled /></div>
          <div class="field">
            <label>Tipo</label>
            <select :value="opportunity.dealType ?? 'Venda'" :disabled="closed || solutions" @change="save({ dealType: ($event.target as HTMLSelectElement).value as OpportunityDeal })">
              <option v-for="(label, value) in DEAL_LABEL" :key="value" :value="value">{{ label }}</option>
            </select>
          </div>
          <div class="field">
            <label>Origem</label>
            <select :value="opportunity.source" :disabled="closed" @change="save({ source: ($event.target as HTMLSelectElement).value })">
              <option v-if="!sources.includes(opportunity.source)" :value="opportunity.source">{{ opportunity.source }}</option>
              <option v-for="source in sources" :key="source">{{ source }}</option>
            </select>
          </div>
        </div>
        <div class="form-grid" style="margin-top:12px">
          <div class="field highlight"><label>Motivação</label><textarea v-model="text.notes" rows="4" :disabled="closed" placeholder="Por que o cliente quer comprar" @blur="save({ notes: text.notes.trim() })"></textarea></div>
          <div class="field highlight"><label>Solução</label><textarea v-model="text.solution" rows="4" :disabled="closed" placeholder="O que vamos propor" @blur="save({ solution: text.solution.trim() })"></textarea></div>
        </div>
        <p class="cell-sub">Motivação e solução gravam ao sair do campo.</p>
      </section>
    </article>

    <article v-if="solutions" class="card" data-tour="opp-discovery">
      <section class="person-section">
        <h3>Discovery</h3>
        <p class="hint">Diagnóstico da trilha Soluções Zontec, compartilhado com a pré-venda. De Discovery para Cálculo de custo pede dor, decisor, linha de base e critério de sucesso; a Demonstração pede o piloto.</p>
        <div class="form-grid">
          <div class="field"><label>Dor do cliente</label><textarea v-model="discoveryForm.pain" rows="2" :disabled="closed"></textarea></div>
          <div class="field"><label>Decisor</label><input v-model="discoveryForm.decider" :disabled="closed" /></div>
          <div class="field"><label>Aderência</label><select v-model="discoveryForm.fit" :disabled="closed"><option>A avaliar</option><option>Tier 1</option><option>Tier 2</option><option>Fora do perfil</option></select></div>
          <div class="field"><label>Escopo</label><input v-model="discoveryForm.scope" :disabled="closed" /></div>
          <div class="field"><label>Linha de base</label><input v-model="discoveryForm.baseline" :disabled="closed" placeholder="Como é hoje, com número" /></div>
          <div class="field"><label>Critério de sucesso</label><input v-model="discoveryForm.success" :disabled="closed" /></div>
          <div class="field"><label>Riscos</label><input v-model="discoveryForm.risks" :disabled="closed" /></div>
          <div class="field"><label>Piloto</label><input v-model="discoveryForm.pilot" :disabled="closed" placeholder="Obrigatório para a Demonstração" /></div>
        </div>
        <p v-if="nextBlockers.length" class="cell-sub risk-text">Para a próxima fase falta: {{ nextBlockers.join(', ') }}.</p>
        <div v-if="!closed" class="save-bar"><button class="button" :disabled="!discoveryDirty" @click="saveDiscovery">Salvar Discovery</button></div>
      </section>
    </article>

    <article class="card" data-tour="opp-proposals">
      <section class="person-section">
        <div class="filter-row" style="justify-content:space-between">
          <h3 style="margin:0">Propostas</h3>
          <button v-if="!closed" class="button small" @click="proposalOpen = true"><FilePlus2 :size="13" /> Nova proposta</button>
        </div>
        <table class="dense" style="margin-top:10px">
          <thead><tr><th>Número</th><th>Versão</th><th>Valor</th><th>Data de criação</th><th>Situação</th></tr></thead>
          <tbody>
            <tr v-for="proposal in proposals" :key="proposal.id" class="clickable" @click="router.push(`/pedidos/proposta/${proposal.id}`)">
              <td><span class="cell-main code">{{ proposalNumber(proposal) }}</span></td>
              <td>{{ proposal.version ?? 1 }}</td>
              <td>{{ fmtCurrency(proposalTotal(proposal)) }}</td>
              <td>{{ fmtDate(proposal.createdAt) }}</td>
              <td><StatusBadge :value="proposal.status" /></td>
            </tr>
          </tbody>
        </table>
        <p v-if="!proposals.length" class="empty-note">Nenhuma proposta ainda.</p>
      </section>
    </article>

    <article class="card" data-tour="opp-activities">
      <section class="person-section action-list">
        <div class="filter-row" style="justify-content:space-between">
          <h3 style="margin:0">Ações</h3>
          <button v-if="!closed" class="button secondary small" data-tour="opp-mcp" @click="mcpOpen = true"><Bot :size="13" /> Registrar pelo ChatGPT</button>
        </div>

        <form v-if="!closed" class="inline-form" style="margin-top:10px" @submit.prevent="register">
          <div class="form-grid">
            <div class="field"><label>Tipo</label><select v-model="action.kind"><option v-for="kind in ACTION_KINDS" :key="kind">{{ kind }}</option></select></div>

            <template v-if="action.kind === 'Tarefa'">
              <div class="field"><label>Descrição</label><input v-model="action.text" placeholder="O que precisa ser feito" /></div>
              <div class="field"><label>Responsável</label><select v-model="action.assigneeId"><option value="">Escolha a pessoa</option><option v-for="person in people" :key="person.id" :value="person.id">{{ person.name }}</option></select></div>
              <div class="field"><label>Fim</label><input v-model="action.due" type="date" /></div>
            </template>

            <template v-else-if="action.kind === 'Reunião'">
              <div class="field"><label>Título</label><input v-model="action.text" placeholder="Assunto da reunião" /></div>
              <div class="field"><label>Início</label><input v-model="action.start" type="datetime-local" /></div>
            </template>

            <template v-else-if="action.kind === 'Visita'">
              <div class="field"><label>Título</label><input v-model="action.text" placeholder="Objetivo da visita" /></div>
              <div class="field"><label>Data</label><input v-model="action.due" type="date" /></div>
            </template>

            <template v-else-if="action.kind === 'Demanda'">
              <div class="field"><label>Tipo da demanda</label><select v-model="action.demandKind"><option>Produto</option><option>Serviço</option></select></div>
              <div v-if="action.demandKind === 'Produto'" class="field"><label>Item</label><select v-model="action.itemId"><option value="">Escolha o item</option><option v-for="item in materials" :key="item.id" :value="item.id">{{ item.code }} · {{ item.name }}</option></select></div>
              <div v-else class="field"><label>Serviço</label><select v-model="action.serviceId"><option value="">Escolha o serviço</option><option v-for="service in services" :key="service.id" :value="service.id">{{ service.code }} · {{ service.name }}</option></select></div>
              <div class="field"><label>Qtd.</label><input v-model.number="action.quantity" type="number" min="1" /></div>
              <div class="field"><label>Entrega até</label><input v-model="action.due" type="date" /></div>
            </template>

            <template v-else-if="action.kind === 'PAP' || action.kind === 'Projeto'">
              <div class="field"><label>Título</label><input v-model="action.text" :placeholder="action.kind === 'PAP' ? 'O que a Engenharia precisa desenvolver' : 'Projeto a avaliar'" /></div>
              <div class="field"><label>Prazo</label><input v-model="action.due" type="date" /></div>
            </template>
          </div>

          <div v-if="action.kind === 'Reunião'" class="field"><label>Pauta</label><textarea v-model="action.details" rows="2"></textarea><small>A reunião entra na agenda Google de quem está logado, com o contato. Simulado.</small></div>
          <template v-if="action.kind === 'Visita'">
            <label class="check-option"><input v-model="action.hasMinutes" type="checkbox" /> Já tenho a ata da visita</label>
            <template v-if="action.hasMinutes">
              <div class="field"><label>Ata</label><textarea v-model="action.minutes" rows="3"></textarea></div>
              <div class="field"><label>Participantes</label><input v-model="action.participants" placeholder="Quem esteve na visita" /></div>
            </template>
          </template>
          <div v-if="action.kind === 'Ligação'" class="field"><label>Ata</label><textarea v-model="action.minutes" rows="3" placeholder="O que foi conversado"></textarea><small>A ligação entra concluída.</small></div>
          <div v-if="action.kind === 'Demanda'" class="field"><label>Observação</label><input v-model="action.details" placeholder="Opcional" /><small>Vai para Suprimentos. O custo entra no CAC da oportunidade.</small></div>
          <div class="filter-row" style="justify-content:flex-end"><button type="submit" class="button small" :disabled="!actionReady">Registrar</button></div>
        </form>

        <article v-for="row in actionRows" :key="row.key" class="list-row" :class="{ muted: row.status === 'Concluída', clickable: !!row.open }" @click="row.open?.()">
          <div>
            <strong><span class="action-type">{{ row.type }}</span>{{ row.title }}</strong>
            <span v-for="line in row.lines" :key="line">{{ line }}</span>
            <span class="cell-sub">{{ row.when }}<template v-if="row.created"> · criada em {{ fmtDate(row.created) }}</template></span>
          </div>
          <div class="actions">
            <StatusBadge :value="row.status" />
            <button v-if="row.activity && !row.activity.done && !closed" type="button" class="button small" @click.stop="evidenceId = row.activity.id">Concluir</button>
          </div>
        </article>
        <p v-if="!actionRows.length" class="empty-note">Nenhuma ação registrada.</p>
      </section>
    </article>

    <article class="card">
      <section class="person-section">
        <h3>Histórico</h3>
        <RecordTimeline :ref-id="opportunity.id" :created-at="opportunity.createdAt" created-text="Oportunidade registrada" />
      </section>
    </article>

    <NewProposalModal :open="proposalOpen" :opportunity-id="opportunity.id" @close="proposalOpen = false" />
    <McpRecordModal :open="mcpOpen" :opportunity-id="opportunity.id" @close="mcpOpen = false" />

    <ActivityEvidenceModal :open="!!evidenceId" :opportunity-id="opportunity.id" :activity-id="evidenceId" @close="evidenceId = ''" />

    <BaseModal :open="returning.open" title="Voltar etapa" width="460px" @close="returning.open = false">
      <p>A oportunidade vai retornar de <b>{{ opportunity.stage }}</b> para <b>{{ returning.stage }}</b>. Informe a justificativa.</p>
      <div class="field"><label>Justificativa</label><textarea v-model="returning.reason" rows="3"></textarea></div>
      <template #footer>
        <button class="button secondary" @click="returning.open = false">Cancelar</button>
        <button class="button" :disabled="!returning.reason.trim()" @click="confirmReturn">Confirmar retorno</button>
      </template>
    </BaseModal>

    <BaseModal :open="losing.open" title="Perder oportunidade" :subtitle="`${opportunity.id} · as propostas em aberto são canceladas`" width="460px" @close="losing.open = false">
      <div class="field"><label>Justificativa</label><textarea v-model="losing.reason" rows="3"></textarea></div>
      <template #footer>
        <button class="button secondary" @click="losing.open = false">Cancelar</button>
        <button class="button danger" :disabled="!losing.reason.trim()" @click="lose">Confirmar perda</button>
      </template>
    </BaseModal>

    <BaseModal :open="implementation.open" title="Iniciar implantação" :subtitle="`${opportunity.id} · escolha quem conduz e o primeiro marco`" width="480px" @close="implementation.open = false">
      <div class="field"><label>Responsável</label><select v-model="implementation.responsibleId"><option value="">Escolha</option><option v-for="person in people" :key="person.id" :value="person.id">{{ person.name }}</option></select></div>
      <div class="field"><label>Primeiro marco</label><input v-model="implementation.milestone" placeholder="Ex.: kickoff com o cliente" /></div>
      <template #footer>
        <button class="button secondary" @click="implementation.open = false">Cancelar</button>
        <button class="button" @click="startImplementation">Iniciar</button>
      </template>
    </BaseModal>
  </template>
</template>
