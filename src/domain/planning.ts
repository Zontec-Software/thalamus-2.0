import type {
  CancelledProductionOrder, Demand, Item, OpDateChange, OpPlanLine, PartnerPatternFile, Person, ProductionArea, ProductionOrder,
  Proposal, SalesOrder, StockProductionReason, StockProductionRequest,
} from '../types/domain'
import * as budgetDomain from './budget'
import {
  DomainError, addDays, allocate, applyDueRevisions, assertUsable, availableQty, getItem, getOp, lineNeed, log, nextId, now,
  opsOf, planningReservedQty, toOperation, today, type ErpState,
} from './engine'
import { advanceProposalStage, createDemand, orderSalesStage, proposalSalesStage, revertProposalStage } from './enterprise'
import { planningComplete, syncOrderShipment } from './shipping'

/*
 * Planejamento da produção (Operações).
 * O planejador vê as linhas das propostas em "Em planejamento" e gera a OP à mão, uma por produto,
 * juntando linhas do mesmo produto. A capacidade é das áreas de produção: subsetores da Estruturação
 * com as pessoas do módulo Pessoas.
 */

export const STOCK_REASONS: StockProductionReason[] = ['Estoque', 'Lote piloto', 'Produção assistida']
export const HOURS_PER_PERSON = 8
export const MINUTES_PER_PERSON_DAY = HOURS_PER_PERSON * 60
export const WEEK_LABELS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX']

const round = (value: number) => Math.round(value * 1000) / 1000
const openDemand = (demand: Demand) => demand.status === 'Aberta' || demand.status === 'Em atendimento'

/* ---------- Datas ---------- */

/** Dias úteis (segunda a sexta) entre as datas, inclusive. */
export function workdaysBetween(start: string, end: string): string[] {
  if (!start || !end || end < start) return []
  const days: string[] = []
  for (let day = start; day <= end && days.length < 400; day = addDays(day, 1)) {
    const weekday = new Date(`${day}T12:00:00`).getDay()
    if (weekday !== 0 && weekday !== 6) days.push(day)
  }
  return days
}

export function mondayOf(date: string): string {
  const weekday = new Date(`${date}T12:00:00`).getDay()
  return addDays(date, weekday === 0 ? -6 : 1 - weekday)
}

/** Segunda a sexta da semana da data. */
export function weekOf(date: string): string[] {
  const monday = mondayOf(date)
  return [0, 1, 2, 3, 4].map(offset => addDays(monday, offset))
}

/* ---------- Linhas em planejamento ---------- */

export interface PlanningLine {
  /** Pedido + posição da linha, ou o id da produção para estoque. */
  id: string
  /** Número da proposta, do pedido sem proposta, ou "Estoque". */
  document: string
  proposalId?: string
  salesOrderId?: string
  partnerId?: string
  companyId?: string
  itemId: string
  quantity: number
  deliveryDate?: string
  stockRequestId?: string
  reason?: StockProductionReason
  patternId?: string
  patternName?: string
  files: PartnerPatternFile[]
  /** Saldo do produto acabado livre para esta linha, já descontadas as reservas das outras. */
  available: number
  reserved: number
  /** Quantidade menos a reserva. Na linha enviada, é a que a OP gravou. */
  produce: number
  opId?: string
  sent: boolean
  missingMaterial: boolean
  missingRouting: boolean
  blocked: boolean
}

const producible = (item: Item) => !item.catalog || (item.catalog.nature !== 'Serviço' && item.catalog.nature !== 'Kit virtual')

function proposalOf(state: ErpState, order: SalesOrder): Proposal | undefined {
  return state.proposals.find(entry => entry.id === order.proposalId)
    ?? state.proposals.find(entry => entry.salesOrderId === order.id && entry.status !== 'Cancelada')
}

function stageOf(state: ErpState, order: SalesOrder) {
  const proposal = proposalOf(state, order)
  return proposal ? proposalSalesStage(state, proposal) : orderSalesStage(state, order)
}

/** Pedidos da OP para a tela; a OP sem pedido é produção para estoque. */
export function opOrdersLabel(op: Pick<ProductionOrder, 'salesOrderId' | 'salesOrderIds'>) {
  const ids = [...new Set([op.salesOrderId, ...(op.salesOrderIds ?? [])].filter(Boolean))]
  return ids.length ? ids.join(', ') : 'Produção para estoque'
}

/**
 * Avanço automático: quando todas as linhas do pedido viraram OP ou têm estoque reservado, a proposta sai de
 * Em planejamento para Em produção, com registro no histórico. Se a OP é cancelada e uma linha volta a pendente, ela volta.
 */
export function syncPlanningStage(state: ErpState, orderId: string | undefined) {
  const order = state.salesOrders.find(entry => entry.id === orderId)
  if (!order || order.cancelledAt) return undefined
  const proposal = proposalOf(state, order)
  let advanced: string | undefined
  if (planningComplete(state, order)) {
    if (proposal && advanceProposalStage(state, proposal.id, 'Em produção', 'Sistema', 'todas as linhas viraram OP ou têm estoque reservado (automático)')) advanced = proposal.id
  } else if (proposal) {
    revertProposalStage(state, proposal.id, 'Em produção', 'Em planejamento', 'Sistema', 'uma linha voltou a pendente no planejamento (automático)')
  }
  syncOrderShipment(state, order)
  return advanced
}

/** OP do planejamento que consolidou a linha. Cancelada, ela sai da lista e a linha volta a pendente. */
export function lineOrder(state: ErpState, lineId: string): ProductionOrder | undefined {
  return state.productionOrders.find(op => op.planLines?.some(line => line.lineId === lineId))
}

/** Falta material: estrutura não cadastrada, ou algum componente sem saldo livre para a quantidade a produzir. */
export function missingMaterialFor(state: ErpState, item: Item, produce: number) {
  if (!item.bom?.length) return true
  return item.bom.some(line => round(lineNeed(line, produce) - availableQty(state, line.itemId)) > 0)
}

function enrich(state: ErpState, base: Omit<PlanningLine, 'available' | 'reserved' | 'produce' | 'opId' | 'sent' | 'missingMaterial' | 'missingRouting' | 'blocked'>): PlanningLine {
  const item = getItem(state, base.itemId)
  const op = lineOrder(state, base.id)
  const reserved = state.planningReservations.find(entry => entry.lineId === base.id)?.quantity ?? 0
  const available = Math.max(0, round(item.stock - planningReservedQty(state, item.id, base.id) - opMaterialReserved(state, item.id)))
  const produce = op ? op.planLines!.find(line => line.lineId === base.id)!.produce : Math.max(0, base.quantity - reserved)
  const pending = !op && produce > 0
  const missingRouting = pending && !item.routing?.length
  const missingMaterial = pending && missingMaterialFor(state, item, produce)
  return { ...base, available, reserved, produce, opId: op?.id, sent: Boolean(op), missingMaterial, missingRouting, blocked: missingMaterial || missingRouting }
}

/** Saldo do item já reservado para materiais de OPs (sem as reservas do planejamento). */
function opMaterialReserved(state: ErpState, itemId: string) {
  return state.productionOrders
    .filter(op => op.status !== 'Concluída')
    .flatMap(op => op.materials)
    .filter(line => line.itemId === itemId && !line.picked)
    .reduce((sum, line) => sum + line.reserved, 0)
}

function patternFiles(state: ErpState, partnerId: string | undefined, key: string | undefined) {
  const partner = state.partners.find(entry => entry.id === partnerId)
  const pattern = key ? partner?.patterns?.find(entry => entry.id === key || entry.name === key) : undefined
  return { patternId: pattern?.id, patternName: pattern?.name, files: pattern?.files ?? [] }
}

/**
 * Linhas da tabela do planejamento: as das propostas (ou pedidos sem proposta) em "Em planejamento",
 * as que já estão numa OP do planejamento ainda aberta e as de produção para estoque.
 */
export function planningLines(state: ErpState, tenantId?: string): PlanningLine[] {
  const rows: PlanningLine[] = []
  for (const order of state.salesOrders) {
    const lines = order.lines?.length ? order.lines : [{ itemId: order.itemId, quantity: order.quantity, unitPrice: 0 }]
    const ids = lines.map((_, index) => `${order.id}#${index}`)
    const linked = ids.some(id => {
      const op = lineOrder(state, id)
      return op && op.status !== 'Concluída'
    })
    const inPlanning = !order.cancelledAt && !order.shipment && stageOf(state, order) === 'Em planejamento'
    if (!linked && !inPlanning) continue
    const proposal = proposalOf(state, order)
    lines.forEach((line, index) => {
      // Linha de serviço (vinda do kit virtual) não gera OP nem reserva.
      if ('isService' in line && line.isService) return
      const item = state.items.find(entry => entry.id === line.itemId)
      if (!item || !producible(item)) return
      const key = proposal?.lines.find(entry => entry.itemId === item.id)?.patternId
        ?? order.customizations?.find(entry => entry.itemId === item.id)?.pattern
      rows.push(enrich(state, {
        id: ids[index], document: proposal?.id ?? order.id, proposalId: proposal?.id, salesOrderId: order.id, partnerId: order.customerId,
        companyId: proposal?.companyId ?? order.companyId, itemId: item.id, quantity: line.quantity, deliveryDate: order.promisedDate,
        ...patternFiles(state, order.customerId, key),
      }))
    })
  }
  for (const request of state.stockProductionRequests.filter(entry => !tenantId || entry.tenantId === tenantId)) {
    const op = lineOrder(state, request.id)
    if (op?.status === 'Concluída') continue
    rows.push(enrich(state, {
      id: request.id, document: 'Estoque', itemId: request.itemId, quantity: request.quantity, stockRequestId: request.id,
      reason: request.reason, deliveryDate: request.endDate, files: [],
    }))
  }
  return rows
}

export function planningLine(state: ErpState, lineId: string) {
  const line = planningLines(state).find(entry => entry.id === lineId)
  if (!line) throw new DomainError('Linha de planejamento não encontrada')
  return line
}

/* ---------- Agrupamento da tabela ---------- */

export interface PlanningBlock {
  key: string
  lines: PlanningLine[]
  opId?: string
}

export interface PlanningGroup {
  key: string
  itemId: string
  sent: boolean
  alert: boolean
  blocks: PlanningBlock[]
}

const byDelivery = (a: PlanningLine, b: PlanningLine) =>
  Number(Boolean(a.stockRequestId)) - Number(Boolean(b.stockRequestId)) || (a.deliveryDate ?? '9999').localeCompare(b.deliveryDate ?? '9999') || a.id.localeCompare(b.id)

/**
 * Grupos por produto: os pendentes primeiro (com impedimento no topo), depois os enviados.
 * `links[lineId]` junta a linha pendente com a próxima do mesmo produto; um bloco vira uma OP.
 * As linhas enviadas na mesma OP ficam num bloco só.
 */
export function planningGroups(lines: PlanningLine[], links: Record<string, boolean> = {}): PlanningGroup[] {
  const groups: PlanningGroup[] = []
  const items = [...new Set(lines.map(line => line.itemId))]
  for (const sent of [false, true]) {
    for (const itemId of items) {
      const own = lines.filter(line => line.itemId === itemId && line.sent === sent).sort(byDelivery)
      if (!own.length) continue
      const blocks: PlanningBlock[] = []
      if (sent) {
        for (const line of own) {
          const block = blocks.find(entry => entry.opId === line.opId)
          if (block) block.lines.push(line)
          else blocks.push({ key: line.opId!, lines: [line], opId: line.opId })
        }
      } else {
        own.forEach((line, index) => {
          const previous = own[index - 1]
          if (previous && links[previous.id]) blocks[blocks.length - 1].lines.push(line)
          else blocks.push({ key: line.id, lines: [line] })
        })
      }
      groups.push({ key: `${itemId}:${sent ? 'enviado' : 'pendente'}`, itemId, sent, alert: own.some(line => line.blocked), blocks })
    }
  }
  const earliest = (group: PlanningGroup) => group.blocks.flatMap(block => block.lines).map(line => line.deliveryDate ?? '9999').sort()[0]
  return groups.sort((a, b) => Number(a.sent) - Number(b.sent) || (a.sent ? 0 : Number(b.alert) - Number(a.alert)) || earliest(a).localeCompare(earliest(b)))
}

/**
 * Fim da OP: até a entrega mais próxima das linhas que ela junta. Sem entrega, não há limite.
 * Entrega já vencida não limita: a OP sai atrasada e a tela avisa.
 */
export function endLimit(lines: Pick<PlanningLine, 'deliveryDate'>[]) {
  return lines.map(line => line.deliveryDate).filter((date): date is string => Boolean(date)).sort()[0]
}

/** Início hoje; fim dois dias antes do limite, ou hoje quando o limite é curto ou não existe. */
export function suggestedWindow(lines: Pick<PlanningLine, 'deliveryDate'>[], from = today()) {
  const limit = endLimit(lines)
  const end = limit && addDays(limit, -2) >= from ? addDays(limit, -2) : from
  return { startDate: from, endDate: end, limit }
}

/** Quantas OPs começam em cada dia: é o que o almoxarifado separa. */
export function opsStartingByDay(state: ErpState) {
  const counts: Record<string, number> = {}
  for (const op of state.productionOrders) {
    const start = opWindow(op).start
    counts[start] = (counts[start] ?? 0) + 1
  }
  return counts
}

/* ---------- Gerar, juntar, cancelar e reprogramar a OP ---------- */

const brDate = (date: string) => date.split('-').reverse().join('/')

export interface GenerateInput {
  lineIds: string[]
  startDate: string
  endDate: string
}

/** Gera a OP de um produto juntando as linhas pendentes do bloco. A empresa vem do pedido ou da proposta. */
export function generatePlannedOrder(state: ErpState, input: GenerateInput, actor: string): ProductionOrder {
  applyDueRevisions(state)
  const all = planningLines(state)
  const lines = [...new Set(input.lineIds)].map(id => all.find(line => line.id === id))
  if (!lines.length || lines.some(line => !line)) throw new DomainError('Linha de planejamento não encontrada')
  const pending = (lines as PlanningLine[]).filter(line => !line.sent && line.produce > 0)
  if (!pending.length) throw new DomainError('Nada a produzir: as linhas já foram enviadas ou estão cobertas pela reserva')
  if (pending.some(line => line.itemId !== pending[0].itemId)) throw new DomainError('A OP é de um produto só: junte apenas linhas do mesmo produto')
  const companies = new Set(pending.map(line => line.companyId ?? ''))
  if (companies.size > 1) throw new DomainError('A OP junta só linhas da mesma empresa')
  if (pending.some(line => line.blocked)) throw new DomainError('Envio bloqueado: resolva os impedimentos de material ou roteiro')
  if (!input.startDate || !input.endDate) throw new DomainError('Informe as datas de início e fim.')
  if (input.endDate < input.startDate) throw new DomainError('A data de fim não pode ser antes do início.')
  const limit = endLimit(pending)
  if (limit && limit >= today() && input.endDate > limit) throw new DomainError(`A data de fim deve ser até ${brDate(limit)}.`)

  const product = getItem(state, pending[0].itemId)
  assertUsable(product, 'produção')
  const quantity = round(pending.reduce((sum, line) => sum + line.produce, 0))
  if (missingMaterialFor(state, product, quantity)) throw new DomainError(`Falta material para ${quantity} un. de ${product.code}: a soma das linhas passa do saldo dos componentes`)
  for (const line of product.bom ?? []) assertUsable(getItem(state, line.itemId), 'consumo')

  const id = nextId(state, 'OP')
  const salesOrderIds = [...new Set(pending.map(line => line.salesOrderId).filter((entry): entry is string => Boolean(entry)))]
  const planLines: OpPlanLine[] = pending.map(line => ({
    lineId: line.id, document: line.document, salesOrderId: line.salesOrderId, proposalId: line.proposalId, partnerId: line.partnerId,
    quantity: line.quantity, produce: line.produce, patternId: line.patternId, reason: line.reason,
  }))
  const op: ProductionOrder = {
    id, kind: 'Montagem', origin: 'Planejamento', salesOrderId: salesOrderIds[0] ?? '', salesOrderIds, itemId: product.id,
    revisionId: product.currentRevisionId, quantity, startDate: input.startDate, endDate: input.endDate,
    scheduledDate: input.startDate, dueDate: input.endDate, resourceId: product.routing![0].resourceId, status: 'Aguardando material',
    materials: product.bom!.map(line => ({ itemId: line.itemId, required: lineNeed(line, quantity), reserved: 0, picked: false })),
    operations: product.routing!.map(step => toOperation({ ...step, id: `${id}-${step.id}` })),
    createdAt: now(), budgetCategoryId: 'BC-OPER', budgetPeriod: input.endDate.slice(0, 7), estimatedCost: round(product.cost * quantity),
    planLines, history: [], companyId: pending[0].companyId,
  }
  state.productionOrders.push(op)
  for (const orderId of salesOrderIds) {
    const order = state.salesOrders.find(entry => entry.id === orderId)
    if (order) order.planned = true
  }
  const documents = [...new Set(pending.map(line => line.document))].join(', ')
  log(state, 'PCP', actor, `${id} gerada: ${quantity} un. de ${product.name} (${documents}), de ${brDate(input.startDate)} a ${brDate(input.endDate)}`, op.salesOrderId || undefined, id)
  allocate(state)
  budgetDomain.upsertForecast(state, {
    categoryId: op.budgetCategoryId!, period: op.budgetPeriod!, amount: op.estimatedCost ?? 0,
    sourceModule: 'Produção', sourceType: `OP ${op.kind}`, sourceId: op.id, description: `${op.id} · ${product.name}`,
  }, actor)
  for (const orderId of salesOrderIds) syncPlanningStage(state, orderId)
  return op
}

/** Cancela a OP antes da separação: os itens voltam à programação e o número não é reaproveitado. */
export function cancelPlannedOrder(state: ErpState, opId: string, actor: string): CancelledProductionOrder {
  const op = getOp(state, opId)
  if (op.origin !== 'Planejamento') throw new DomainError(`${op.id} não nasceu no planejamento`)
  if (op.status !== 'Aguardando material' && op.status !== 'Planejada') throw new DomainError(`${op.id} já foi separada ou está em produção: não é cancelada pelo planejamento`)
  state.productionOrders = state.productionOrders.filter(entry => entry.id !== op.id)
  const record: CancelledProductionOrder = {
    id: op.id, itemId: op.itemId, quantity: op.quantity, lineIds: (op.planLines ?? []).map(line => line.lineId), companyId: op.companyId,
    startDate: op.startDate, endDate: op.endDate, cancelledAt: now(), cancelledBy: actor,
  }
  state.cancelledProductionOrders.unshift(record)
  for (const orderId of op.salesOrderIds ?? []) {
    const order = state.salesOrders.find(entry => entry.id === orderId)
    if (order && !opsOf(state, order.id).length) order.planned = false
  }
  budgetDomain.cancelForecast(state, 'Produção', op.id, 'OP cancelada no planejamento', actor)
  log(state, 'PCP', actor, `${op.id} cancelada: os itens voltaram à programação`, op.salesOrderId || undefined, op.id)
  allocate(state)
  for (const orderId of op.salesOrderIds ?? []) syncPlanningStage(state, orderId)
  return record
}

export function opWindow(op: Pick<ProductionOrder, 'startDate' | 'endDate' | 'scheduledDate' | 'dueDate'>) {
  const start = op.startDate ?? op.scheduledDate
  const end = op.endDate ?? op.dueDate
  return { start, end: end < start ? start : end }
}

/** Muda início e fim da OP. O fim nunca fica antes do início; cada mudança entra no histórico. */
export function reschedulePlannedOrder(state: ErpState, opId: string, input: { startDate?: string; endDate?: string }, actor: string) {
  const op = getOp(state, opId)
  if (op.status === 'Concluída') throw new DomainError('OP concluída não é reprogramada')
  const current = opWindow(op)
  const start = input.startDate || current.start
  let end = input.endDate || current.end
  if (end < start) end = start
  const changes: OpDateChange[] = []
  if (start !== current.start) changes.push({ field: 'Início', from: current.start, to: start, actor, at: now() })
  if (end !== current.end) changes.push({ field: 'Fim', from: current.end, to: end, actor, at: now() })
  if (!changes.length) return op
  op.startDate = start
  op.endDate = end
  op.scheduledDate = start
  op.dueDate = end
  op.history = [...changes, ...(op.history ?? [])]
  log(state, 'PCP', actor, `${op.id} reprogramada: ${changes.map(change => `${change.field} ${brDate(change.from)} → ${brDate(change.to)}`).join(' · ')}`, op.salesOrderId || undefined, op.id)
  return op
}

/* ---------- Reserva e produção para estoque ---------- */

/** Reserva o produto acabado para a linha. Zero desfaz a reserva. A linha já enviada não muda. */
export function reservePlanningStock(state: ErpState, lineId: string, quantity: number, actor: string) {
  const line = planningLine(state, lineId)
  if (line.sent) throw new DomainError('A linha já está numa OP: cancele a OP para mudar a reserva')
  if (line.stockRequestId) throw new DomainError('Produção para estoque não reserva estoque')
  if (!Number.isFinite(quantity) || quantity < 0) throw new DomainError('Informe uma quantidade válida')
  const maximum = Math.min(line.quantity, line.available)
  if (quantity > maximum) throw new DomainError(`Máximo disponível para reserva: ${maximum}`)
  state.planningReservations = state.planningReservations.filter(entry => entry.lineId !== lineId)
  if (quantity > 0) state.planningReservations.push({ lineId, itemId: line.itemId, quantity: round(quantity), salesOrderId: line.salesOrderId, at: now(), actor })
  const item = getItem(state, line.itemId)
  log(state, 'PCP', actor, quantity > 0 ? `Reserva de ${quantity} un. de ${item.name} para ${line.document}` : `Reserva de ${item.name} desfeita em ${line.document}`, line.salesOrderId)
  syncPlanningStage(state, line.salesOrderId)
  return state.planningReservations.find(entry => entry.lineId === lineId)
}

export interface StockProductionInput {
  tenantId: string
  itemId: string
  quantity: number
  reason: StockProductionReason
  sourceLineId?: string
  startDate?: string
  endDate?: string
}

/** Nova produção sem proposta, ou o componente em processo que faltou na estrutura de uma linha. */
export function createStockProduction(state: ErpState, input: StockProductionInput, actor: string): StockProductionRequest {
  if (!input.itemId) throw new DomainError('Selecione o produto.')
  if (!Number.isFinite(input.quantity) || input.quantity < 1) throw new DomainError('Informe uma quantidade válida.')
  if (!STOCK_REASONS.includes(input.reason)) throw new DomainError('Escolha a motivação da produção')
  const item = getItem(state, input.itemId)
  assertUsable(item, 'produção')
  if (!item.bom?.length && !item.routing?.length && !item.moldId) throw new DomainError(`${item.code} não é produzido: não tem estrutura nem roteiro`)
  if (input.sourceLineId) {
    const open = state.stockProductionRequests.find(entry => entry.itemId === item.id && entry.sourceLineId && lineOrder(state, entry.id)?.status !== 'Concluída')
    if (open) throw new DomainError(`Já existe uma OP vinculada ao estoque para ${item.code}`)
  }
  const request: StockProductionRequest = {
    id: nextId(state, 'PE'), tenantId: input.tenantId, itemId: item.id, quantity: Math.round(input.quantity), reason: input.reason,
    sourceLineId: input.sourceLineId, startDate: input.startDate, endDate: input.endDate, createdAt: now(), createdBy: actor,
  }
  state.stockProductionRequests.unshift(request)
  log(state, 'PCP', actor, `Produção sugerida para ${item.code} · ${item.name}: ${request.quantity} un. (${request.reason})`, undefined, request.id)
  return request
}

/** A quantidade da produção para estoque é editável até a OP; o mínimo é 1. */
export function setStockProductionQuantity(state: ErpState, requestId: string, quantity: number, actor: string) {
  const request = state.stockProductionRequests.find(entry => entry.id === requestId)
  if (!request) throw new DomainError('Produção para estoque não encontrada')
  if (lineOrder(state, request.id)) throw new DomainError('A linha já está numa OP')
  const next = Math.max(1, Math.round(Number(quantity) || 1))
  if (next === request.quantity) return request
  log(state, 'PCP', actor, `${request.id}: quantidade ${request.quantity} → ${next}`, undefined, request.id)
  request.quantity = next
  return request
}

/* ---------- Estrutura da linha e tratamento do componente em falta ---------- */

/** Componente produzido (com estrutura, roteiro ou molde) vira produção; o resto é comprado. */
export const isMadeInHouse = (item: Item) => Boolean(item.bom?.length || item.routing?.length || item.moldId)

export function componentShortfall(state: ErpState, line: { quantity: number; loss?: number; itemId: string }, produce: number) {
  return Math.max(0, round(lineNeed(line, produce) - availableQty(state, line.itemId)))
}

export function planningDemandFor(state: ErpState, componentId: string) {
  return state.demands.find(entry => entry.itemId === componentId && entry.origin === 'OP' && entry.notes === 'Planejamento' && openDemand(entry))
}

export function stockRequestFor(state: ErpState, componentId: string) {
  return state.stockProductionRequests.find(entry => entry.itemId === componentId && entry.sourceLineId && lineOrder(state, entry.id)?.status !== 'Concluída')
}

/** Demanda de compra do componente em falta, com a quantidade que falta e a data da entrega da linha. */
export function demandPlanningComponent(state: ErpState, lineId: string, componentId: string, actor: string) {
  const line = planningLine(state, lineId)
  const product = getItem(state, line.itemId)
  const bomLine = product.bom?.find(entry => entry.itemId === componentId)
  if (!bomLine) throw new DomainError('Componente fora da estrutura do produto')
  const component = getItem(state, componentId)
  if (isMadeInHouse(component)) throw new DomainError(`${component.code} é produzido: gere a OP do componente`)
  const existing = planningDemandFor(state, componentId)
  if (existing) throw new DomainError(`Compra já demandada (${existing.id})`)
  const quantity = Math.max(1, Math.ceil(componentShortfall(state, bomLine, line.produce)))
  return createDemand(state, {
    kind: 'Material', itemId: component.id, description: `${component.name} para ${product.code} · ${line.document}`, quantity,
    origin: 'OP', originId: line.salesOrderId, neededBy: line.deliveryDate ?? addDays(today(), component.leadTimeDays ?? 7),
    priority: 'Alta', assigneeRole: 'Compras', notes: 'Planejamento',
  }, actor)
}

/** Produção para estoque do componente em processo que falta, com as datas da linha que pediu. */
export function producePlanningComponent(state: ErpState, lineId: string, componentId: string, tenantId: string, actor: string) {
  const line = planningLine(state, lineId)
  const product = getItem(state, line.itemId)
  const bomLine = product.bom?.find(entry => entry.itemId === componentId)
  if (!bomLine) throw new DomainError('Componente fora da estrutura do produto')
  const component = getItem(state, componentId)
  if (!isMadeInHouse(component)) throw new DomainError(`${component.code} é comprado: demande a compra`)
  const quantity = Math.max(1, Math.ceil(componentShortfall(state, bomLine, line.produce)))
  return createStockProduction(state, {
    tenantId, itemId: component.id, quantity, reason: 'Estoque', sourceLineId: line.id, startDate: today(), endDate: line.deliveryDate,
  }, actor)
}

/* ---------- Áreas de produção com pessoas ---------- */

const activePerson = (state: ErpState, personId: string) => state.employments.some(entry => entry.personId === personId && entry.status === 'Ativo')

/** Pessoas da área que contam na capacidade: só quem tem vínculo ativo em Pessoas. */
export function areaPeople(state: ErpState, area: ProductionArea) {
  return area.personIds.filter(id => activePerson(state, id)).map(id => state.persons.find(person => person.id === id)).filter((person): person is Person => !!person)
}

export function areaName(state: ErpState, area: ProductionArea) {
  return state.productionSubsectors.find(entry => entry.id === area.subsectorId)?.name ?? 'Área sem subsetor'
}

export function areaCapacity(state: ErpState, area: ProductionArea) {
  return areaPeople(state, area).length * MINUTES_PER_PERSON_DAY
}

export function productionAreas(state: ErpState, tenantId?: string) {
  return state.productionAreas.filter(area => !tenantId || area.tenantId === tenantId)
    .sort((a, b) => areaName(state, a).localeCompare(areaName(state, b), 'pt-BR'))
}

function assignPeople(state: ErpState, area: ProductionArea, personIds: string[], actor: string) {
  const unique = [...new Set(personIds)]
  for (const id of unique) {
    if (!state.persons.some(person => person.id === id)) throw new DomainError('Pessoa não encontrada em Pessoas')
    if (!activePerson(state, id)) throw new DomainError(`${state.persons.find(person => person.id === id)!.fullName} não tem vínculo ativo`)
  }
  for (const other of state.productionAreas.filter(entry => entry.id !== area.id)) {
    const moved = other.personIds.filter(id => unique.includes(id))
    if (!moved.length) continue
    other.personIds = other.personIds.filter(id => !unique.includes(id))
    const names = moved.map(id => state.persons.find(person => person.id === id)?.fullName ?? id).join(', ')
    log(state, 'PCP', actor, `${names} saiu de ${areaName(state, other)} para ${areaName(state, area)}`)
  }
  area.personIds = unique
}

/** Nova área: um subsetor de produção ainda sem área. Cada pessoa fica numa área só. */
export function createProductionArea(state: ErpState, input: { tenantId: string; subsectorId: string; personIds: string[] }, actor: string) {
  const subsector = state.productionSubsectors.find(entry => entry.id === input.subsectorId)
  if (!subsector) throw new DomainError('Informe o nome da área.')
  if (state.productionAreas.some(entry => entry.tenantId === input.tenantId && entry.subsectorId === subsector.id)) throw new DomainError('Já existe uma área com esse nome.')
  const area: ProductionArea = { id: nextId(state, 'AREA'), tenantId: input.tenantId, subsectorId: subsector.id, personIds: [], createdAt: now(), createdBy: actor }
  state.productionAreas.push(area)
  assignPeople(state, area, input.personIds, actor)
  log(state, 'PCP', actor, `Área de produção ${subsector.name} criada com ${area.personIds.length} pessoa(s)`)
  return area
}

export function setAreaPeople(state: ErpState, areaId: string, personIds: string[], actor: string) {
  const area = state.productionAreas.find(entry => entry.id === areaId)
  if (!area) throw new DomainError('Área de produção não encontrada')
  assignPeople(state, area, personIds, actor)
  log(state, 'PCP', actor, `Área ${areaName(state, area)}: ${area.personIds.length} pessoa(s) alocada(s)`)
  return area
}

export function removeProductionArea(state: ErpState, areaId: string, actor: string) {
  const area = state.productionAreas.find(entry => entry.id === areaId)
  if (!area) throw new DomainError('Área de produção não encontrada')
  state.productionAreas = state.productionAreas.filter(entry => entry.id !== areaId)
  log(state, 'PCP', actor, `Área de produção ${areaName(state, area)} removida`)
  return area
}

/* ---------- Agenda e capacidade por área ---------- */

export interface AreaStep {
  operationId: string
  name: string
  areaId?: string
  /** Minutos de pessoa: quantidade × tempo por peça × pessoas na operação, mais a preparação. */
  minutes: number
  days: string[]
}

type StepLike = { id: string; name: string; minutesPerUnit: number; setupMinutes?: number; crew?: number; serviceId?: string }

/** Área do passo do roteiro: serviço do banco de serviços → subsetor de produção → área. */
export function areaOfStep(state: ErpState, step: Pick<StepLike, 'serviceId'>, areas = state.productionAreas) {
  const subsectorId = state.services.find(entry => entry.id === step.serviceId)?.productionSubsectorId
  return subsectorId ? areas.find(area => area.subsectorId === subsectorId) : undefined
}

const stepMinutes = (step: StepLike, quantity: number) => round(quantity * step.minutesPerUnit * Math.max(1, step.crew ?? 1) + (step.setupMinutes ?? 0))

/**
 * Distribui o roteiro na janela da OP: cada passo ocupa de 1 a 2 dias úteis, proporcional ao tempo, em sequência.
 * Os minutos do passo se dividem igualmente pelos dias dele.
 */
export function distributeSteps(state: ErpState, steps: StepLike[], quantity: number, start: string, end: string, areas = state.productionAreas): AreaStep[] {
  const days = workdaysBetween(start, end)
  if (!days.length) return []
  const minutes = steps.map(step => stepMinutes(step, quantity))
  const total = minutes.reduce((sum, value) => sum + value, 0)
  let cursor = 0
  return steps.map((step, index) => {
    const proportional = total > 0 ? Math.ceil(minutes[index] / total * days.length) : 1
    const duration = Math.max(1, Math.min(2, proportional))
    const first = Math.min(cursor, days.length - 1)
    const last = Math.min(first + duration - 1, days.length - 1)
    cursor = last + 1
    return { operationId: step.id, name: step.name, areaId: areaOfStep(state, step, areas)?.id, minutes: minutes[index], days: days.slice(first, last + 1) }
  })
}

export function opSteps(state: ErpState, op: ProductionOrder, areas = state.productionAreas) {
  const window = opWindow(op)
  return distributeSteps(state, op.operations.filter(operation => operation.name !== 'Retrabalho'), op.quantity, window.start, window.end, areas)
}

export interface AreaDay {
  minutes: number
  opIds: string[]
}

/** Carga de cada área por dia: soma dos minutos dos passos de todas as OPs programadas. */
export function areaLoad(state: ErpState, tenantId?: string): Record<string, Record<string, AreaDay>> {
  const areas = productionAreas(state, tenantId)
  const load: Record<string, Record<string, AreaDay>> = {}
  for (const op of state.productionOrders) {
    for (const step of opSteps(state, op, areas)) {
      if (!step.areaId) continue
      const share = step.minutes / step.days.length
      for (const day of step.days) {
        const entry = (load[step.areaId] ??= {})[day] ??= { minutes: 0, opIds: [] }
        entry.minutes = round(entry.minutes + share)
        if (!entry.opIds.includes(op.id)) entry.opIds.push(op.id)
      }
    }
  }
  return load
}

export type CardStatus = 'concluido' | 'hoje' | 'programado'

export interface FactoryCard {
  key: string
  opId: string
  itemId: string
  start: string
  end: string
  status: CardStatus
}

/** Cor pela OP inteira: concluída quando o fim passou, programada quando o início ainda vem, senão hoje. */
export function cardStatus(start: string, end: string, reference = today()): CardStatus {
  if (end && end < reference) return 'concluido'
  if (start && start > reference) return 'programado'
  return 'hoje'
}

/** Cartões do calendário da fábrica: a OP aparece em cada área e dia em que um passo dela cai. */
export function factoryCards(state: ErpState, tenantId?: string): Record<string, Record<string, FactoryCard[]>> {
  const areas = productionAreas(state, tenantId)
  const cards: Record<string, Record<string, FactoryCard[]>> = {}
  for (const op of state.productionOrders) {
    const window = opWindow(op)
    for (const step of opSteps(state, op, areas)) {
      if (!step.areaId) continue
      for (const day of step.days) {
        const list = (cards[step.areaId] ??= {})[day] ??= []
        if (list.some(card => card.opId === op.id)) continue
        list.push({ key: `${op.id}-${step.areaId}-${day}`, opId: op.id, itemId: op.itemId, start: window.start, end: window.end, status: cardStatus(window.start, window.end) })
      }
    }
  }
  return cards
}

export type DayStatus = 'livre' | 'sobrecarga' | 'atencao' | 'equilibrado' | 'ocioso'

export function dayStatus(minutes: number, capacity: number): DayStatus {
  if (minutes <= 0) return 'livre'
  if (capacity <= 0) return 'sobrecarga'
  const usage = minutes / capacity
  if (usage > 1) return 'sobrecarga'
  if (usage >= 0.8) return 'atencao'
  if (usage >= 0.5) return 'equilibrado'
  return 'ocioso'
}

export function dayUsage(minutes: number, capacity: number) {
  if (minutes <= 0) return 0
  if (capacity <= 0) return Infinity
  return minutes / capacity
}

export function weekLabel(statuses: DayStatus[]) {
  const overloaded = statuses.filter(status => status === 'sobrecarga').length
  if (overloaded > 0) return `Sobrecarga em ${overloaded} dia${overloaded > 1 ? 's' : ''}`
  if (statuses.every(status => status === 'livre' || status === 'ocioso')) return 'Ocioso'
  return 'Equilibrado'
}

/** Tom do uso médio (em %): o mesmo das barras. */
export function usageTone(percent: number): Exclude<DayStatus, 'livre'> {
  if (percent > 100) return 'sobrecarga'
  if (percent >= 80) return 'atencao'
  if (percent >= 50) return 'equilibrado'
  return 'ocioso'
}

export interface AreaWeek {
  area: ProductionArea
  name: string
  people: number
  capacity: number
  days: { date: string; label: string; minutes: number; capacity: number; opIds: string[]; status: DayStatus }[]
  label: string
}

/** Painel de capacidade da semana: indicadores e uma linha por área. */
export function capacityWeek(state: ErpState, reference: string, tenantId?: string) {
  const days = weekOf(reference)
  const load = areaLoad(state, tenantId)
  const areas: AreaWeek[] = productionAreas(state, tenantId).map(area => {
    const capacity = areaCapacity(state, area)
    const entries = days.map((date, index) => {
      const day = load[area.id]?.[date]
      const minutes = day?.minutes ?? 0
      return { date, label: `${WEEK_LABELS[index]} ${date.slice(8, 10)}/${date.slice(5, 7)}`, minutes, capacity, opIds: day?.opIds ?? [], status: dayStatus(minutes, capacity) }
    })
    return { area, name: areaName(state, area), people: areaPeople(state, area).length, capacity, days: entries, label: weekLabel(entries.map(entry => entry.status)) }
  })
  const totalMinutes = areas.reduce((sum, row) => sum + row.days.reduce((inner, day) => inner + day.minutes, 0), 0)
  const totalCapacity = areas.reduce((sum, row) => sum + row.capacity * days.length, 0)
  const ops = new Set(areas.flatMap(row => row.days.flatMap(day => day.opIds)))
  const overloaded = areas.filter(row => row.days.some(day => day.status === 'sobrecarga')).length
  const idle = areas.filter(row => !row.days.some(day => day.status === 'sobrecarga') && row.days.every(day => day.status === 'livre' || day.status === 'ocioso')).length
  return {
    days, areas, opCount: ops.size, occupancy: totalCapacity > 0 ? Math.round(totalMinutes / totalCapacity * 100) : 0, overloaded, idle,
  }
}

/**
 * Capacidade para gerar a OP: tempo do roteiro (minutos de pessoa por unidade) e pessoas das áreas por onde ele passa.
 * Dias necessários = tempo total ÷ (pessoas × 8 h), no mínimo 1. Sem pessoas, não há como calcular.
 */
export function productionEstimate(state: ErpState, itemId: string, quantity: number, startDate: string, endDate: string, tenantId?: string) {
  const item = getItem(state, itemId)
  const steps = item.routing ?? []
  const areas = productionAreas(state, tenantId)
  const perUnit = round(steps.reduce((sum, step) => sum + step.minutesPerUnit * Math.max(1, step.crew ?? 1), 0))
  const totalMinutes = round(steps.reduce((sum, step) => sum + stepMinutes(step, quantity), 0))
  const used = [...new Set(steps.map(step => areaOfStep(state, step, areas)).filter((area): area is ProductionArea => !!area))]
  const people = used.reduce((sum, area) => sum + areaPeople(state, area).length, 0)
  const daysNeeded = people > 0 ? Math.max(1, Math.ceil(totalMinutes / (people * MINUTES_PER_PERSON_DAY))) : undefined
  const selectedDays = workdaysBetween(startDate, endDate).length
  return {
    perUnit, perUnitPersonDays: round(perUnit / MINUTES_PER_PERSON_DAY), totalMinutes, people, areaNames: used.map(area => areaName(state, area)),
    unmappedSteps: steps.filter(step => !areaOfStep(state, step, areas)).length, daysNeeded, selectedDays,
    short: daysNeeded === undefined ? steps.length > 0 : daysNeeded > selectedDays,
  }
}
