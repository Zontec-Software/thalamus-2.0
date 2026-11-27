<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { CheckCircle2 } from 'lucide-vue-next'
import BaseModal from '../components/BaseModal.vue'
import { hasFullAccess } from '../domain/access'
import { pendencyOf, taskRows } from '../domain/commercial'
import { today } from '../domain/engine'
import { missingProfile } from '../domain/organization'
import { allocationOf } from '../domain/budget'
import { opportunityIsOpen } from '../domain/enterprise'
import { useErpStore } from '../stores/erp'
import { useUiStore } from '../stores/ui'
import type { Role } from '../types/domain'
import { fmtDate } from '../utils/format'
import ActivityEvidenceModal from './crm/ActivityEvidenceModal.vue'

interface Task {
  id: string
  owner: Role
  title: string
  detail: string
  urgent?: boolean
  action: string
  run: () => void
  open?: () => void
}

const store = useErpStore()
const ui = useUiStore()
const router = useRouter()
const area = ref<'Todas' | Role>('Todas')
const completing = reactive({ opportunityId: '', activityId: '' })
const correcting = reactive({ id: '', note: '', reason: '' })
function correct() {
  if (store.correctEffort(correcting.id, correcting.note)) Object.assign(correcting, { id: '', note: '', reason: '' })
}

const tasks = computed<Task[]>(() => {
  const list: Task[] = []
  const s = store.state
  const account = s.users.find(entry => entry.id === ui.sessionUserId)
  const person = s.persons.find(entry => entry.id === account?.personId && entry.tenantId === ui.activeTenantId)
  const gaps = person ? missingProfile(person) : []
  if (person && gaps.length) list.push({
    id: 'cadastro', owner: ui.role, title: 'Complete seus dados cadastrais', detail: gaps.join(', '), urgent: true,
    action: 'Abrir minha ficha', run: () => router.push(`/pessoas/pessoa/${person.id}?aba=dados`),
  })
  for (const order of s.salesOrders.filter(entry => store.stage(entry) === 'Entrada')) {
    list.push({ id: `plan-${order.id}`, owner: 'PCP', title: `Planejar ${order.id}`, detail: `${store.customerName(order.customerId)} · ${order.quantity} ${store.itemLabel(order.itemId)} · entrega ${fmtDate(order.promisedDate)}`, urgent: order.priority !== 'Normal', action: 'Planejar', run: () => store.planOrder(order.id), open: () => { ui.orderDrawer = order.id } })
  }
  for (const req of s.requisitions.filter(entry => entry.status !== 'Recebida')) {
    const item = store.item(req.itemId)
    const base = `${req.quantity} ${item.unit} de ${item.name} · ${req.origin}`
    if (req.status === 'Solicitada') list.push({ id: req.id, owner: 'Compras', title: `Cotar ${req.id}`, detail: base, action: 'Abrir cotação', run: () => store.advanceRequisition(req.id) })
    if (req.status === 'Em cotação') list.push({ id: req.id, owner: 'Gestor', title: `Aprovar compra ${req.id}`, detail: `${base} · ${(req.quantity * req.unitPrice).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`, action: 'Aprovar', run: () => store.advanceRequisition(req.id) })
    if (req.status === 'Aprovada') list.push({ id: req.id, owner: 'Compras', title: `Emitir pedido de ${req.id} no Omie`, detail: `${base} · ${req.supplier}`, action: 'Emitir pedido', run: () => store.advanceRequisition(req.id) })
    if (req.status === 'Pedido emitido') list.push({ id: req.id, owner: 'Almoxarifado', title: `Receber ${req.omiePo}`, detail: `${base} · previsto até ${fmtDate(req.neededBy)}`, action: 'Registrar recebimento', run: () => store.advanceRequisition(req.id) })
  }
  for (const op of s.productionOrders.filter(entry => entry.status === 'Planejada')) {
    list.push({ id: `pick-${op.id}`, owner: 'Almoxarifado', title: `Separar kit da ${op.id}`, detail: `${store.itemLabel(op.itemId)} · ${op.quantity} un. · ${store.resourceName(op.resourceId)}`, action: 'Separar', run: () => store.pickOp(op.id), open: () => { ui.opDrawer = op.id } })
  }
  for (const alert of s.alerts.filter(entry => !entry.resolved)) {
    list.push({ id: alert.id, owner: 'Líder de produção', title: alert.message, detail: `${store.resourceName(alert.resourceId)} · ${alert.operator}`, urgent: true, action: 'Atender', run: () => store.resolveAlert(alert.id) })
  }
  for (const op of s.productionOrders) {
    const paused = op.operations.find(operation => operation.status === 'Pausada')
    if (paused) list.push({ id: `pause-${op.id}`, owner: 'Líder de produção', title: `${op.id} parada: ${paused.pauseReason}`, detail: `${paused.name} · ${store.resourceName(paused.resourceId)}`, urgent: true, action: 'Ver OP', run: () => { ui.opDrawer = op.id } })
    if (op.status === 'Inspeção') list.push({ id: `insp-${op.id}`, owner: 'Qualidade', title: `Inspecionar ${op.id}`, detail: `${store.itemLabel(op.itemId)} · ${op.quantity} un.`, action: 'Inspecionar', run: () => router.push('/qualidade') })
  }
  for (const nc of s.nonConformities.filter(entry => entry.status === 'Aberta')) {
    list.push({ id: nc.id, owner: 'Qualidade', title: `Analisar ${nc.id}`, detail: `${nc.reason} · ${nc.quantity} un. · ${nc.opId}`, action: 'Analisar', run: () => router.push('/qualidade') })
  }
  for (const order of s.salesOrders.filter(entry => entry.shipment && ['Aguardando conferência', 'Conferido'].includes(entry.shipment.status))) {
    list.push({ id: `ship-${order.id}`, owner: 'Expedição', title: `${order.shipment!.status === 'Conferido' ? 'Expedir' : 'Conferir'} ${order.id}`, detail: `${store.customerName(order.customerId)} · ${order.quantity} un.`, action: 'Abrir expedição', run: () => router.push('/expedicao') })
  }
  for (const maintenance of s.maintenanceOrders.filter(entry => entry.status !== 'Concluída')) {
    list.push({ id: maintenance.id, owner: 'Manutenção', title: `${maintenance.id} · ${maintenance.description}`, detail: `${s.assets.find(asset => asset.id === maintenance.assetId)?.name} · ${maintenance.type}`, urgent: maintenance.type === 'Corretiva', action: maintenance.status === 'Aberta' ? 'Iniciar' : 'Concluir', run: () => store.advanceMaintenance(maintenance.id) })
  }
  const seller = hasFullAccess(ui.role) ? '' : ui.sessionUserId
  const opportunities = s.opportunities.filter(entry => (entry.tenantId ?? ui.activeTenantId) === ui.activeTenantId)
  for (const row of taskRows(s, opportunities, seller, today())) {
    const where = `${row.source} · ${store.partnerName(row.opportunity.partnerId)}`
    const openOpportunity = () => router.push(`/crm/oportunidade/${row.opportunity.id}`)
    if (row.situation === 'Devolvida' && row.effortId) {
      const record = s.effortRecords.find(entry => entry.id === row.effortId)
      if (record?.ownerId === ui.sessionUserId) list.push({ id: `ret-${record.id}`, owner: 'Comercial', title: `Corrigir registro: ${row.title}`, detail: `${where} · devolvido: ${row.returnReason ?? 'sem motivo'}`, urgent: true, action: 'Corrigir', run: () => Object.assign(correcting, { id: record.id, note: record.note, reason: record.reason ?? '' }), open: openOpportunity })
    } else if (row.kind === 'ação' && row.activity && !row.activity.done && opportunityIsOpen(row.opportunity)) {
      const activityId = row.activity.id
      list.push({ id: activityId, owner: 'Comercial', title: row.title, detail: `${where} · ${row.type} · ${row.situation === 'Vencida' ? 'venceu' : 'prazo'} ${fmtDate(row.due)} · ${row.responsible}`, urgent: row.situation === 'Vencida', action: 'Concluir', run: () => Object.assign(completing, { opportunityId: row.opportunity.id, activityId }), open: openOpportunity })
    }
  }
  for (const entry of opportunities.filter(opportunityIsOpen).filter(entry => !seller || entry.ownerId === seller)) {
    if (pendencyOf(entry, today()) === 'Sem próxima ação') list.push({ id: `next-${entry.id}`, owner: 'Comercial', title: `Definir a próxima ação de ${entry.id}`, detail: `${store.partnerName(entry.partnerId)} · ${entry.title}`, action: 'Abrir oportunidade', run: () => router.push(`/crm/oportunidade/${entry.id}`) })
  }
  for (const demand of s.demands.filter(entry => entry.status === 'Aberta')) {
    list.push({ id: demand.id, owner: demand.assigneeRole, title: `Atender ${demand.id}`, detail: `${demand.description} · origem ${demand.origin}`, urgent: demand.priority === 'Urgente', action: 'Ver demanda', run: () => ui.openRecord('demand', demand.id) })
  }
  for (const proposal of s.proposals.filter(entry => entry.status === 'Enviada')) {
    list.push({ id: proposal.id, owner: 'Comercial', title: `Cobrar retorno da ${proposal.id}`, detail: `${store.partnerName(proposal.partnerId)} · válida até ${fmtDate(proposal.validUntil)}`, action: 'Abrir proposta', run: () => router.push(`/pedidos/proposta/${proposal.id}`) })
  }
  for (const project of s.projects.filter(entry => entry.status !== 'Concluído')) {
    const late = project.milestones.find(entry => !entry.done && entry.dueDate < '2026-10-15')
    if (late) list.push({ id: `ms-${project.id}`, owner: 'Engenharia', title: `Marco atrasado: ${late.title}`, detail: `${project.id} · ${project.name} · previsto ${fmtDate(late.dueDate)}`, urgent: true, action: 'Abrir projeto', run: () => ui.openRecord('project', project.id) })
  }
  for (const order of s.purchaseOrders.filter(entry => entry.status === 'Aguardando aprovação')) {
    list.push({ id: order.id, owner: 'Gestor', title: `Aprovar ${order.id}`, detail: `${store.partnerName(order.supplierId)} · ${store.itemLabel(order.itemId)}`, action: 'Aprovar', run: () => store.advancePurchaseOrder(order.id), open: () => ui.openRecord('purchase', order.id) })
  }
  for (const service of s.technicalServiceOrders.filter(entry => !['Concluída', 'Cancelada'].includes(entry.status))) {
    list.push({ id: service.id, owner: 'Assistência', title: `${service.id} · ${service.description}`, detail: `${store.partnerName(service.partnerId)} · ${service.status}`, urgent: service.status === 'Aguardando peça', action: 'Abrir chamado', run: () => ui.openRecord('technical', service.id) })
  }
  for (const alert of s.budgetAlerts.filter(entry => entry.tenantId === ui.activeTenantId && entry.status === 'Aberto' && entry.kind === 'Alerta')) {
    const mine = (alert.notifiedUserIds ?? []).includes(ui.sessionUserId)
    const allocation = allocationOf(s, alert.categoryId, alert.period)
    list.push({
      id: alert.id, owner: mine ? ui.role : 'Financeiro', title: mine ? `Conta em alerta · ${alert.period}` : `Orçamento em alerta · ${alert.period}`, detail: alert.message, urgent: alert.use >= 100,
      action: 'Ciente', run: () => store.acknowledgeBudgetAlert(alert.id), open: allocation ? () => ui.openRecord('budget', allocation.id, { window: alert.period }) : undefined,
    })
  }
  return list
})

const visible = computed(() => {
  const owner = hasFullAccess(ui.role) ? area.value : ui.role
  return tasks.value.filter(task => owner === 'Todas' || task.owner === owner).sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent))
})

const areas = computed(() => {
  const counts = new Map<Role, number>()
  for (const task of tasks.value) counts.set(task.owner, (counts.get(task.owner) ?? 0) + 1)
  return [...counts.entries()]
})
</script>

<template>
  <div class="toolbar">
    <p v-if="hasFullAccess(ui.role)">Visão consolidada: o que cada área precisa fazer agora para os pedidos avançarem</p>
    <p v-else>Tarefas de <strong>{{ ui.role }}</strong> · {{ ui.userName }}</p>
    <div v-if="hasFullAccess(ui.role)" class="filter-row">
      <button class="chip" :class="{ active: area === 'Todas' }" @click="area = 'Todas'">Todas <b>{{ tasks.length }}</b></button>
      <button v-for="[owner, count] in areas" :key="owner" class="chip" :class="{ active: area === owner }" @click="area = owner">{{ owner }} <b>{{ count }}</b></button>
    </div>
  </div>

  <article class="card" data-tour="task-list">
    <div v-if="!visible.length" class="empty-note"><CheckCircle2 :size="28" style="color: var(--green-600)" /><p>Nenhuma tarefa pendente para este perfil.</p></div>
    <div v-for="task in visible" :key="task.id + task.owner" class="list-row static">
      <div style="display:flex; gap:12px; align-items:flex-start">
        <i class="alert-dot" :class="{ red: task.urgent }"></i>
        <div><strong>{{ task.title }}</strong><span>{{ task.detail }}</span></div>
      </div>
      <div class="row-end">
        <span class="status neutral">{{ task.owner }}</span>
        <button v-if="task.open" class="button secondary small" @click="task.open()">Detalhes</button>
        <button class="button small" @click="task.run()">{{ task.action }}</button>
      </div>
    </div>
  </article>

  <ActivityEvidenceModal :open="!!completing.activityId" :opportunity-id="completing.opportunityId" :activity-id="completing.activityId" @close="Object.assign(completing, { opportunityId: '', activityId: '' })" />
  <BaseModal :open="!!correcting.id" title="Corrigir registro devolvido" :subtitle="correcting.reason ? `Motivo da supervisão: ${correcting.reason}` : ''" width="520px" @close="correcting.id = ''">
    <div class="field"><label>Registro corrigido</label><textarea v-model="correcting.note" rows="4"></textarea></div>
    <template #footer><button class="button secondary" @click="correcting.id = ''">Cancelar</button><button class="button" :disabled="!correcting.note.trim()" @click="correct">Reenviar para conferência</button></template>
  </BaseModal>
</template>
