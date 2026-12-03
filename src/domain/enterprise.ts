import { currentPrice, hasRouting, isKitVirtual } from './catalog'
import { explodeKitLines, kitExplosion } from './catalogExtensions'
import { hasFullAccess } from './access'
import { currentOwnerOf, effortFromActivity, effortFromProposalSent, withdrawActivityEffort } from './crmEffort'
import * as budgetDomain from './budget'
import type { ErpState } from './engine'
import { activeCompanies, addBusinessDays, addDays, addSyncLog, applyDueRevisions, assertUsable, availableQty, companyIdOf, consumeStock, DEFAULT_TENANT, DomainError, getItem, getOp, log, nextId, now, omieBlock, orderStage, receiveStock, salesOrderStatus, today } from './engine'
import { assertClientOpen, assertPurchaseAllowed, assertSupplierOpen } from './partners'
import { fieldVisitService } from './services'
import { assertResourceChoice } from './resources'
import { createRental, warrantyCoverage } from './aftersales'
import type {
  ActivityAttachment, ActivityGuest, Asset, Budget, CrmActivity, Demand, FiscalScenario, FreightType, Item, NewActivityFile, NewActivityInput, Opportunity, OpportunityFunnel, Project, Proposal, ProposalLine,
  ProposalTransport, PurchaseOrder, Receipt, ReceiptCheck, Role, SalesChannel, SalesOrder, TechnicalServiceOrder, User,
} from '../types/domain'

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const find = <T extends { id: string }>(list: T[], id: string, label: string) => {
  const entry = list.find(candidate => candidate.id === id)
  if (!entry) throw new DomainError(`${label} não encontrado(a)`)
  return entry
}

/* ---------- Orçamento ---------- */

export function budgetFor(state: ErpState, input: { projectId?: string; category?: string; budgetId?: string }) {
  if (input.budgetId) return state.budgets.find(entry => entry.id === input.budgetId)
  const project = input.projectId ? state.projects.find(entry => entry.id === input.projectId) : undefined
  if (project?.budgetId) return state.budgets.find(entry => entry.id === project.budgetId)
  return state.budgets.find(entry => entry.categoryId === 'BC-CMV' && entry.period === budgetDomain.monthOf().slice(0, 4))
}

function commit(state: ErpState, budget: Budget | undefined, amount: number, actor: string, reference: string, sourceIds: string[]) {
  if (budgetDomain.isHeld(state, sourceIds)) throw new DomainError('Previsão retida por falta de saldo. Aguarde a liberação do Gestor em Orçamentos.')
  if (!budget) return
  const summary = budgetDomain.budgetSummary(state, budget.categoryId, budget.period)
  if (budget.blockOnOverrun && summary.balance < 0) throw new DomainError(`Orçamento sem saldo: disponível ${money(summary.balance)}`)
  log(state, 'Orçamentos', actor, `${reference} formalizado sem duplicar a previsão de ${money(amount)}`, undefined, budget.id)
}

function realize(state: ErpState, budget: Budget | undefined, amount: number, actor: string, reference: string) {
  if (!budget) return
  log(state, 'Orçamentos', actor, `${reference} concluído; ${money(amount)} aguarda pagamento do Omie`, undefined, budget.id)
}

export function createBudget(state: ErpState, input: { categoryId: string; period: string; amount: number; reason?: string }, actor: string) {
  const tenantId = budgetDomain.categoryOf(state, input.categoryId).tenantId
  return budgetDomain.setBudget(state, tenantId, input.categoryId, input.period, input.amount, input.reason ?? 'Planejamento inicial', actor, 'Financeiro')
}

export function adjustBudget(state: ErpState, id: string, amount: number, reason: string, actor: string) {
  const budget = find(state.budgets, id, 'Orçamento')
  return budgetDomain.setBudget(state, budget.tenantId, budget.categoryId, budget.period, amount, reason, actor, 'Financeiro')
}

/* ---------- Demandas ---------- */

type DemandInput = Pick<Demand, 'kind' | 'itemId' | 'serviceId' | 'description' | 'quantity' | 'origin' | 'originId' | 'neededBy' | 'priority' | 'assigneeRole'>
  & Partial<Pick<Demand, 'requester' | 'projectId' | 'notes' | 'estimatedCost' | 'unitPrice' | 'budgetCategoryId' | 'budgetPeriod'>>

export function createDemand(state: ErpState, input: DemandInput, actor: string) {
  if (!input.description.trim()) throw new DomainError('Descreva a necessidade')
  if (input.quantity <= 0) throw new DomainError('Informe uma quantidade válida')
  if (input.kind === 'Material' && !input.itemId) throw new DomainError('Escolha o material')
  if (input.itemId) assertUsable(getItem(state, input.itemId), 'consumo')
  if (input.kind === 'Serviço' && !input.serviceId) throw new DomainError('Escolha o serviço')
  const projectId = input.projectId ?? (input.origin === 'Projeto' ? input.originId : undefined)
  const estimate = input.estimatedCost
    ?? (input.itemId ? getItem(state, input.itemId).cost * input.quantity : undefined)
    ?? (input.serviceId ? (state.services.find(entry => entry.id === input.serviceId)?.cost ?? 0) * input.quantity : undefined)
  const categoryId = input.budgetCategoryId
    ?? (input.origin === 'Projeto' ? (input.kind === 'Material' ? 'BC-MAT-PD' : 'BC-PD')
      : input.origin === 'Oportunidade' ? (input.kind === 'Material' ? 'BC-CMV' : 'BC-PD')
        : input.origin === 'Manutenção' ? 'BC-OPER'
        : input.origin === 'Assistência' ? 'BC-GARANTIA'
          : input.kind === 'Material' ? 'BC-CMV' : 'BC-OPER')
  const period = input.budgetPeriod ?? input.neededBy.slice(0, 7)
  const demand: Demand = { id: nextId(state, 'DM'), status: 'Aberta', createdAt: now(), ...input, requester: input.requester ?? actor, projectId, estimatedCost: estimate, budgetCategoryId: categoryId, budgetPeriod: period }
  budgetDomain.upsertForecast(state, {
    categoryId, period, amount: estimate ?? 0, sourceModule: 'Demandas', sourceType: input.kind, sourceId: demand.id,
    description: demand.description, projectId,
  }, actor)
  state.demands.unshift(demand)
  log(state, 'Demandas', actor, `${demand.id} aberta: ${demand.description} (${demand.origin}${demand.originId ? ` ${demand.originId}` : ''})`, undefined, demand.id)
  if (demand.originId) log(state, 'Demandas', actor, `Necessidade ${demand.id} registrada`, undefined, demand.originId)
  return demand
}

export function attendDemandFromStock(state: ErpState, id: string, actor: string) {
  const demand = find(state.demands, id, 'Demanda')
  if (!demand.itemId) throw new DomainError('Somente demandas de material podem sair do estoque')
  if (demand.status !== 'Aberta') throw new DomainError('A demanda já está em atendimento')
  const item = getItem(state, demand.itemId)
  const free = availableQty(state, item.id)
  if (free < demand.quantity) throw new DomainError(`Saldo livre insuficiente: ${free} ${item.unit}. Gere uma compra.`)
  assertUsable(item, 'consumo')
  const lots = consumeStock(state, item, demand.quantity)
  state.movements.unshift({ id: nextId(state, 'MV'), itemId: item.id, type: 'Saída', quantity: -demand.quantity, reference: demand.id, at: now(), lots })
  demand.status = 'Atendida'
  demand.resolution = `Atendida pelo estoque (${item.location})`
  budgetDomain.cancelForecast(state, 'Demandas', demand.id, 'Atendida pelo estoque', actor)
  log(state, 'Almoxarifado', actor, `${demand.id} atendida pelo estoque: ${demand.quantity} ${item.unit} de ${item.name}`, undefined, demand.id)
  if (demand.originId) {
    log(state, 'Almoxarifado', actor, `${demand.id} entregue pelo almoxarifado`, undefined, demand.originId)
    const technical = state.technicalServiceOrders.find(entry => entry.id === demand.originId)
    const part = technical?.parts?.find(entry => entry.itemId === item.id && !entry.consumed)
    if (technical && part) {
      part.consumed = true
      if (technical.status === 'Aguardando peça' && technical.parts!.every(entry => entry.consumed)) technical.status = 'Agendada'
    }
  }
  return demand
}

export function contractService(state: ErpState, id: string, supplierId: string, actor: string) {
  const demand = find(state.demands, id, 'Demanda')
  if (demand.kind !== 'Serviço' || !demand.serviceId) throw new DomainError('Esta demanda não é de serviço')
  if (demand.status !== 'Aberta') throw new DomainError('A demanda já está em atendimento')
  assertSupplierOpen(state, supplierId)
  const service = find(state.services, demand.serviceId, 'Serviço')
  const amount = service.cost * demand.quantity
  const budget = budgetFor(state, { projectId: demand.projectId, category: 'Serviço' }) ?? budgetFor(state, { category: 'Material' })
  commit(state, budget, amount, actor, demand.id, [demand.id])
  demand.status = 'Em atendimento'
  demand.supplierId = supplierId
  demand.resolution = `Contratado com ${state.partners.find(entry => entry.id === supplierId)?.name ?? supplierId}`
  log(state, 'Compras', actor, `${demand.id}: ${service.name} contratado (${money(amount)})`, undefined, demand.id)
  return demand
}

export function completeDemand(state: ErpState, id: string, actor: string) {
  const demand = find(state.demands, id, 'Demanda')
  if (demand.status !== 'Em atendimento') throw new DomainError('A demanda precisa estar em atendimento')
  if (demand.purchaseOrderId) throw new DomainError('Esta demanda será concluída pelo recebimento do pedido de compra')
  demand.status = 'Atendida'
  if (demand.kind === 'Serviço' && demand.serviceId) {
    const service = find(state.services, demand.serviceId, 'Serviço')
    const amount = service.cost * demand.quantity
    const budget = budgetFor(state, { projectId: demand.projectId, category: 'Serviço' }) ?? budgetFor(state, { category: 'Material' })
    realize(state, budget, amount, actor, demand.id)
  }
  log(state, 'Demandas', actor, `${demand.id} concluída`, undefined, demand.id)
  return demand
}

export function cancelDemand(state: ErpState, id: string, reason: string, actor: string) {
  const demand = find(state.demands, id, 'Demanda')
  if (!reason.trim()) throw new DomainError('Informe o motivo do cancelamento')
  if (demand.status === 'Atendida' || demand.status === 'Cancelada') throw new DomainError('A demanda já foi encerrada')
  if (demand.purchaseOrderId) {
    const order = state.purchaseOrders.find(entry => entry.id === demand.purchaseOrderId)
    if (order && order.status !== 'Cancelado' && order.status !== 'Aguardando aprovação') throw new DomainError(`Cancele antes o pedido ${order.id}`)
    if (order) order.status = 'Cancelado'
  }
  demand.status = 'Cancelada'
  demand.resolution = reason
  budgetDomain.cancelForecast(state, 'Demandas', demand.id, reason, actor)
  log(state, 'Demandas', actor, `${demand.id} cancelada: ${reason}`, undefined, demand.id)
  return demand
}

/** Mantido para compatibilidade: abre ou conclui a demanda conforme o estado. */
export function attendDemand(state: ErpState, id: string, actor: string) {
  const demand = find(state.demands, id, 'Demanda')
  if (demand.status === 'Atendida' || demand.status === 'Cancelada') throw new DomainError('Esta demanda já foi encerrada')
  if (demand.status === 'Aberta') {
    demand.status = 'Em atendimento'
    log(state, 'Demandas', actor, `${demand.id}: em atendimento`, undefined, demand.id)
    return demand
  }
  return completeDemand(state, id, actor)
}

/* ---------- Compras ---------- */

export function createPurchaseOrder(state: ErpState, demandId: string, supplierId: string, actor: string) {
  const demand = find(state.demands, demandId, 'Demanda')
  if (!demand.itemId) throw new DomainError('A demanda precisa ter um material')
  if (demand.status !== 'Aberta') throw new DomainError('A demanda já está em atendimento')
  const item = getItem(state, demand.itemId)
  assertUsable(item, 'compra')
  assertPurchaseAllowed(state, supplierId, item.id)
  const lead = item.leadTimeDays ?? 7
  const other = state.partners.find(entry => entry.roles.includes('Fornecedor') && entry.id !== supplierId)
  const budget = demand.budgetCategoryId && demand.budgetPeriod ? budgetDomain.allocationOf(state, demand.budgetCategoryId, demand.budgetPeriod) : undefined
  const order: PurchaseOrder = {
    id: nextId(state, 'PC'), supplierId, demandIds: [demand.id], itemId: item.id, quantity: demand.quantity, received: 0,
    unitPrice: item.cost, promisedDate: addDays(today(), lead), status: 'Aguardando aprovação', projectId: demand.projectId, budgetId: budget?.id,
    quotes: [
      { supplierId, unitPrice: item.cost, leadDays: lead, selected: true },
      ...(other ? [{ supplierId: other.id, unitPrice: Math.round(item.cost * 1.08 * 100) / 100, leadDays: Math.max(2, lead - 2), selected: false }] : []),
    ],
    createdAt: now(),
  }
  state.purchaseOrders.unshift(order)
  demand.status = 'Em atendimento'
  demand.purchaseOrderId = order.id
  demand.supplierId = supplierId
  log(state, 'Compras', actor, `${order.id} criado para atender ${demand.id}`, undefined, order.id)
  log(state, 'Compras', actor, `Pedido de compra ${order.id} emitido (${money(order.quantity * order.unitPrice)})`, undefined, demand.id)
  if (demand.projectId) log(state, 'Compras', actor, `${order.id} vinculado ao projeto`, undefined, demand.projectId)
  return order
}

export function selectQuote(state: ErpState, orderId: string, supplierId: string, actor: string) {
  const order = find(state.purchaseOrders, orderId, 'Pedido de compra')
  if (order.status !== 'Aguardando aprovação') throw new DomainError('A cotação só pode mudar antes da aprovação')
  const quote = order.quotes.find(entry => entry.supplierId === supplierId)
  if (!quote) throw new DomainError('Cotação não encontrada')
  assertPurchaseAllowed(state, supplierId, order.itemId)
  order.quotes.forEach(entry => { entry.selected = entry === quote })
  order.supplierId = supplierId
  order.unitPrice = quote.unitPrice
  order.promisedDate = addDays(today(), quote.leadDays)
  for (const demandId of order.demandIds) {
    const demand = state.demands.find(entry => entry.id === demandId)
    if (!demand?.budgetCategoryId || !demand.budgetPeriod) continue
    demand.estimatedCost = order.quantity * order.unitPrice
    budgetDomain.upsertForecast(state, {
      categoryId: demand.budgetCategoryId, period: demand.budgetPeriod, amount: demand.estimatedCost,
      sourceModule: 'Demandas', sourceType: demand.kind, sourceId: demand.id, description: demand.description,
      projectId: demand.projectId,
    }, actor)
  }
  log(state, 'Compras', actor, `${order.id}: cotação de ${state.partners.find(entry => entry.id === supplierId)?.name} escolhida`, undefined, order.id)
  return order
}

export function advancePurchaseOrder(state: ErpState, id: string, actor: string, partial = false) {
  const order = find(state.purchaseOrders, id, 'Pedido de compra')
  const budget = budgetFor(state, { budgetId: order.budgetId, projectId: order.projectId, category: 'Material' })
  if (order.status === 'Aguardando aprovação') {
    commit(state, budget, order.quantity * order.unitPrice, actor, order.id, [order.id, ...order.demandIds])
    order.status = 'Aprovado'
    order.budgetId = budget?.id
    addSyncLog(state, { entity: 'Pedido de compra', reference: order.id, direction: 'Thalamus → Omie', status: 'sincronizado', message: `Pedido aprovado e enviado a ${state.partners.find(entry => entry.id === order.supplierId)?.name}` })
  } else if (order.status === 'Aprovado' || order.status === 'Recebido parcial') {
    const remaining = openToReceive(state, order)
    const received = partial && remaining > 1 ? Math.max(1, Math.floor(remaining / 2)) : remaining
    receivePurchase(state, order.id, { received, accepted: received, check: 'Conforme' }, actor)
    return order
  } else throw new DomainError('Este pedido não pode avançar')
  log(state, 'Compras', actor, `${order.id}: ${order.status}`, undefined, order.id)
  return order
}

/* ---------- Recebimento ---------- */

export const RECEIPT_CHECKS: ReceiptCheck[] = ['Conforme', 'Divergência', 'Avaria', 'Incompleto']

/** Quantidade do pedido que ainda pode entrar: o aceito já entrou e o bloqueado espera decisão. */
export function openToReceive(state: ErpState, order: PurchaseOrder) {
  const blocked = state.receipts.filter(entry => entry.purchaseOrderId === order.id && entry.status === 'Bloqueado').reduce((sum, entry) => sum + entry.received - entry.accepted, 0)
  return Math.max(0, order.quantity - order.received - blocked)
}

/** Entrada no saldo pela quantidade aceita. É o único caminho do recebimento até o estoque. */
function acceptIntoStock(state: ErpState, order: PurchaseOrder, quantity: number, actor: string, reference: string) {
  if (quantity <= 0) return
  order.received += quantity
  const lot = receiveStock(state, getItem(state, order.itemId), quantity, order.id)
  state.movements.unshift({ id: nextId(state, 'MV'), itemId: order.itemId, type: 'Entrada', quantity, reference, at: now(), lots: lot })
  order.status = order.received < order.quantity ? 'Recebido parcial' : 'Recebido'
  if (order.status !== 'Recebido') return
  for (const demandId of order.demandIds) {
    const demand = state.demands.find(entry => entry.id === demandId)
    if (!demand) continue
    demand.status = 'Atendida'
    demand.resolution = `Recebido pelo ${order.id}`
    log(state, 'Almoxarifado', actor, `${demand.id} atendida pelo recebimento de ${order.id}`, undefined, demand.id)
  }
  realize(state, budgetFor(state, { budgetId: order.budgetId, projectId: order.projectId, category: 'Material' }), order.quantity * order.unitPrice, actor, order.id)
}

/**
 * Conferência do que chegou. Só o aceito entra no saldo.
 * Divergência, avaria ou falta deixam o restante bloqueado até alguém decidir.
 */
export function receivePurchase(state: ErpState, purchaseOrderId: string, input: { received: number; accepted: number; check: ReceiptCheck; note?: string }, actor: string) {
  const order = find(state.purchaseOrders, purchaseOrderId, 'Pedido de compra')
  if (order.status !== 'Aprovado' && order.status !== 'Recebido parcial') throw new DomainError('Só pedido de compra aprovado recebe mercadoria')
  const open = openToReceive(state, order)
  const received = Number(input.received)
  const accepted = Number(input.accepted)
  if (!(received > 0)) throw new DomainError('Informe a quantidade que chegou')
  if (!(accepted >= 0) || accepted > received) throw new DomainError('A quantidade aceita vai de zero ao que chegou')
  if (accepted > open) throw new DomainError(`Aceito acima do pedido em aberto (${open}). O excedente é divergência`)
  if (input.check === 'Conforme' && (accepted !== received || received > open)) throw new DomainError('Conferência conforme aceita tudo o que chegou, dentro do pedido')
  if (input.check !== 'Conforme' && !input.note?.trim()) throw new DomainError('Descreva o que foi encontrado na conferência')
  const blocked = received - accepted
  const receipt: Receipt = {
    id: nextId(state, 'RB'), tenantId: DEFAULT_TENANT, purchaseOrderId: order.id, supplierId: order.supplierId, itemId: order.itemId,
    expected: open, received, accepted, check: input.check, note: input.note?.trim() || undefined, receivedBy: actor, receivedAt: now(),
    status: blocked > 0 ? 'Bloqueado' : 'Concluído',
  }
  state.receipts.unshift(receipt)
  acceptIntoStock(state, order, accepted, actor, receipt.id)
  const unit = getItem(state, order.itemId).unit
  log(state, 'Almoxarifado', actor, `${receipt.id}: ${input.check.toLowerCase()} · ${accepted} ${unit} aceitos${blocked ? `, ${blocked} bloqueados` : ''}`, undefined, order.id)
  addSyncLog(state, { entity: 'Recebimento', reference: order.id, direction: 'Omie → Thalamus', status: 'sincronizado', message: `NF-e de entrada conferida: ${accepted} ${unit} aceitos` })
  return receipt
}

/** Decisão sobre o bloqueado. Quem recebeu não decide; aceitar leva ao saldo, devolver mantém o pedido em aberto. */
export function decideReceipt(state: ErpState, receiptId: string, decision: 'Aceitar' | 'Devolver', note: string, actor: string) {
  const receipt = find(state.receipts, receiptId, 'Recebimento')
  if (receipt.status !== 'Bloqueado') throw new DomainError('Este recebimento não está bloqueado')
  if (receipt.receivedBy === actor) throw new DomainError('Quem conferiu não decide o bloqueio: a decisão é de outra pessoa')
  if (!note.trim()) throw new DomainError('Registre o motivo da decisão')
  const order = find(state.purchaseOrders, receipt.purchaseOrderId, 'Pedido de compra')
  const blocked = receipt.received - receipt.accepted
  receipt.status = 'Concluído'
  receipt.decision = decision
  receipt.decidedBy = actor
  receipt.decidedAt = now()
  receipt.decisionNote = note.trim()
  if (decision === 'Aceitar') {
    const quantity = Math.min(blocked, openToReceive(state, order))
    receipt.accepted += quantity
    acceptIntoStock(state, order, quantity, actor, receipt.id)
  }
  log(state, 'Compras', actor, `${receipt.id}: bloqueio ${decision === 'Aceitar' ? 'aceito com ressalva' : 'devolvido ao fornecedor'} (${note.trim()})`, undefined, order.id)
  return receipt
}

export function cancelPurchaseOrder(state: ErpState, id: string, actor: string) {
  const order = find(state.purchaseOrders, id, 'Pedido de compra')
  if (order.received > 0 || order.status === 'Recebido') throw new DomainError('Pedido com recebimento não pode ser cancelado')
  order.status = 'Cancelado'
  for (const demandId of order.demandIds) {
    const demand = state.demands.find(entry => entry.id === demandId)
    if (demand && demand.status === 'Em atendimento') {
      demand.status = 'Aberta'
      demand.purchaseOrderId = undefined
      log(state, 'Compras', actor, `${order.id} cancelado; demanda voltou para a fila`, undefined, demand.id)
    }
  }
  log(state, 'Compras', actor, `${order.id} cancelado`, undefined, order.id)
  return order
}

/* ---------- Almoxarifado ---------- */

export function undoPick(state: ErpState, opId: string, actor: string) {
  const op = getOp(state, opId)
  if (op.status !== 'Liberada' || op.operations.some(operation => operation.status !== 'Aguardando' && operation.status !== 'Disponível')) {
    throw new DomainError('Só é possível desfazer antes do início da primeira operação')
  }
  for (const line of op.materials) {
    if (!line.picked) continue
    const lot = receiveStock(state, getItem(state, line.itemId), line.reserved, `Estorno ${op.id}`)
    line.picked = false
    line.lots = undefined
    state.movements.unshift({ id: nextId(state, 'MV'), itemId: line.itemId, type: 'Entrada', quantity: line.reserved, reference: `Estorno ${op.id}`, at: now(), lots: lot })
  }
  op.status = 'Planejada'
  op.operations[0].status = 'Aguardando'
  log(state, 'Almoxarifado', actor, `${op.id}: separação desfeita`, op.salesOrderId)
  return op
}

/* ---------- CRM ---------- */

/** Trilha Produtos Roboflex. */
export const PRODUCT_STAGES: Opportunity['stage'][] = ['Novo contato', 'Levantamento', 'Qualificação', 'Proposta', 'Ganho']
/** Trilha Soluções Zontec. Conquistado e Implantação já são pós-venda: só as fases abertas entram no pipeline. */
export const SOLUTION_STAGES: Opportunity['stage'][] = ['Prospecção', 'Discovery', 'Cálculo de custo', 'Proposta', 'Demonstração', 'Conquistado', 'Implantação']
export const CRM_STAGES = PRODUCT_STAGES
export const CRM_FUNNELS: OpportunityFunnel[] = ['Produtos', 'Soluções']
export const FUNNEL_LABEL: Record<OpportunityFunnel, string> = { Produtos: 'Produtos Roboflex', Soluções: 'Soluções Zontec' }
export const CRM_TEMPERATURES: NonNullable<Opportunity['temperature']>[] = ['Quente', 'Morno', 'Frio']
const STAGE_PROBABILITY: Record<Opportunity['stage'], number> = {
  'Novo contato': 10, Levantamento: 20, Qualificação: 35, Proposta: 55, Ganho: 100, Perdido: 0,
  Prospecção: 10, Discovery: 25, 'Cálculo de custo': 40, Demonstração: 75, Conquistado: 100, Implantação: 100,
}
/** Catálogo de partida das soluções Zontec. A lista em uso vem de Cadastros gerais. */
export const ZONTEC_SOLUTIONS = ['Laundry', 'LifeGuard', 'Asset Control', 'Guard Enterprise']
export const SOLUTION_REGISTRY_KIND = 'Solução Zontec' as const

export const funnelOf = (entry: Pick<Opportunity, 'funnel'>): OpportunityFunnel => entry.funnel ?? 'Produtos'
export const stagesOf = (funnel: OpportunityFunnel) => funnel === 'Soluções' ? SOLUTION_STAGES : PRODUCT_STAGES
/** Fases de oportunidade conquistada. Daqui em diante é pedido, contrato ou implantação, não mais pipeline. */
export const opportunityIsWon = (entry: Pick<Opportunity, 'stage'>) => entry.stage === 'Ganho' || entry.stage === 'Conquistado' || entry.stage === 'Implantação'
export const opportunityIsOpen = (entry: Pick<Opportunity, 'stage'>) => !opportunityIsWon(entry) && entry.stage !== 'Perdido'
/** Fases em que o vendedor ainda trabalha: sem as de conquista e sem Perdido. */
export const openStagesOf = (funnel: OpportunityFunnel) => stagesOf(funnel).filter(stage => !opportunityIsWon({ stage }))

/** Soluções ativas do catálogo da empresa. Sem lista cadastrada, vale a de partida. */
export function solutionOptions(state: Pick<ErpState, 'registry'>, tenantId = DEFAULT_TENANT) {
  const list = state.registry.filter(entry => entry.tenantId === tenantId && entry.kind === SOLUTION_REGISTRY_KIND && entry.status === 'Ativo').map(entry => entry.description)
  return list.length ? list : ZONTEC_SOLUTIONS
}

type OpportunityInput = Pick<Opportunity, 'partnerId' | 'title' | 'ownerId' | 'value' | 'expectedClose' | 'source' | 'nextAction'>
  & Partial<Pick<Opportunity, 'contact' | 'segment' | 'itemIds' | 'quantity' | 'notes' | 'observation' | 'tenantId' | 'companyId' | 'mrr' | 'temperature' | 'statusNote' | 'phone' | 'email' | 'dealType' | 'funnel' | 'solutionIds' | 'channel' | 'solution' | 'directProposal'>>

export function createOpportunity(state: ErpState, input: OpportunityInput, actor: string) {
  if (!input.title.trim()) throw new DomainError('Dê um título à oportunidade')
  if (!input.partnerId) throw new DomainError('Escolha o cliente')
  assertClientOpen(state, input.partnerId)
  const funnel = input.funnel ?? 'Produtos'
  if (funnel === 'Soluções') {
    const catalog = solutionOptions(state, input.tenantId ?? DEFAULT_TENANT)
    const chosen = input.solutionIds ?? []
    if (!chosen.length) throw new DomainError('Escolha a solução do catálogo Zontec')
    if (chosen.some(solution => !catalog.includes(solution))) throw new DomainError('A solução precisa estar no catálogo')
    if (new Set(chosen).size !== chosen.length) throw new DomainError('A solução foi escolhida duas vezes')
  } else if (input.solutionIds?.length) throw new DomainError('Solução do catálogo é da trilha Soluções Zontec')
  const stage = stagesOf(funnel)[0]
  const tenantId = input.tenantId ?? DEFAULT_TENANT
  const companyId = input.companyId || companyIdOf(state, state.partners.find(entry => entry.id === input.partnerId), tenantId) || undefined
  if (companyId && !state.companies.some(entry => entry.tenantId === tenantId && entry.id === companyId)) throw new DomainError('Empresa não cadastrada')
  const opportunity: Opportunity = {
    id: `OPP-${String(state.counters.OPP = (state.counters.OPP ?? 26043) + 1)}`, stage, probability: STAGE_PROBABILITY[stage], temperature: 'Morno', mrr: 0,
    dealType: funnel === 'Soluções' ? 'Recorrente' : 'Venda', activities: [], createdAt: now(), ...input, companyId, funnel,
  }
  state.opportunities.unshift(opportunity)
  log(state, 'CRM', actor, `Oportunidade criada${funnel === 'Soluções' ? ' na trilha Soluções Zontec' : ''}: ${opportunity.title} (${money(opportunity.value)})`, undefined, opportunity.id)
  return opportunity
}

/** Diagnóstico de Discovery, compartilhado com a pré-venda. Só na trilha Soluções. */
export function saveDiscovery(state: ErpState, id: string, discovery: NonNullable<Opportunity['discovery']>, solutionIds: string[] | undefined, actor: string) {
  const opportunity = find(state.opportunities, id, 'Oportunidade')
  if (funnelOf(opportunity) !== 'Soluções') throw new DomainError('Discovery é da trilha Soluções Zontec')
  if (!opportunityIsOpen(opportunity)) throw new DomainError('Oportunidade encerrada não pode ser editada')
  if (solutionIds) {
    const catalog = solutionOptions(state, opportunity.tenantId ?? DEFAULT_TENANT)
    if (!solutionIds.length || solutionIds.some(solution => !catalog.includes(solution))) throw new DomainError('Escolha ao menos uma solução do catálogo')
    opportunity.solutionIds = [...new Set(solutionIds)]
  }
  opportunity.discovery = { ...opportunity.discovery, ...discovery }
  log(state, 'CRM', actor, 'Discovery atualizado', undefined, id)
  return opportunity
}

/** O que falta para entrar na fase pedida. Vazio quando pode avançar. */
export function stageBlockers(opportunity: Opportunity, stage: Opportunity['stage']) {
  const problems: string[] = []
  if (funnelOf(opportunity) !== 'Soluções') return problems
  const index = SOLUTION_STAGES.indexOf(stage)
  const discovery = opportunity.discovery ?? {}
  if (index >= SOLUTION_STAGES.indexOf('Cálculo de custo')) {
    if (!discovery.pain?.trim()) problems.push('dor do cliente')
    if (!discovery.decider?.trim()) problems.push('decisor')
    if (!discovery.baseline?.trim()) problems.push('linha de base')
    if (!discovery.success?.trim()) problems.push('critério de sucesso')
  }
  if (stage === 'Demonstração' && !discovery.pilot?.trim()) problems.push('plano de demonstração ou piloto')
  return problems
}

export function updateOpportunity(state: ErpState, id: string, patch: Partial<OpportunityInput>, actor: string) {
  const opportunity = find(state.opportunities, id, 'Oportunidade')
  if (!opportunityIsOpen(opportunity)) throw new DomainError('Oportunidade encerrada não pode ser editada')
  if (patch.funnel && patch.funnel !== funnelOf(opportunity)) throw new DomainError('A trilha não muda depois da criação')
  if (patch.solutionIds) {
    if (funnelOf(opportunity) !== 'Soluções') throw new DomainError('Solução do catálogo é da trilha Soluções Zontec')
    const catalog = solutionOptions(state, opportunity.tenantId ?? DEFAULT_TENANT)
    if (!patch.solutionIds.length || patch.solutionIds.some(solution => !catalog.includes(solution))) throw new DomainError('Escolha ao menos uma solução do catálogo')
  }
  Object.assign(opportunity, patch)
  log(state, 'CRM', actor, 'Dados da oportunidade atualizados', undefined, id)
  return opportunity
}

/** Voltar para uma fase anterior pede o motivo, que fica no histórico. */
export const stageIsReturn = (opportunity: Pick<Opportunity, 'stage' | 'funnel'>, stage: Opportunity['stage']) => {
  const order = stagesOf(funnelOf(opportunity))
  return order.indexOf(stage) >= 0 && order.indexOf(stage) < order.indexOf(opportunity.stage)
}

export function moveOpportunity(state: ErpState, id: string, stage: Opportunity['stage'], actor: string, reason?: string) {
  const opportunity = find(state.opportunities, id, 'Oportunidade')
  if (!opportunityIsOpen(opportunity)) throw new DomainError('Oportunidade já encerrada')
  if (stage === 'Ganho' || stage === 'Conquistado') throw new DomainError('A oportunidade é ganha ao aceitar uma proposta')
  if (stage === 'Implantação') throw new DomainError('A implantação começa depois do aceite, com responsável e marco')
  if (stage === 'Perdido') throw new DomainError('Use "Perder oportunidade" e informe o motivo')
  if (!stagesOf(funnelOf(opportunity)).includes(stage)) throw new DomainError(`${stage} não é fase da trilha ${FUNNEL_LABEL[funnelOf(opportunity)]}`)
  const blockers = stage === opportunity.stage ? [] : stageBlockers(opportunity, stage)
  if (blockers.length) throw new DomainError(`Para entrar em ${stage}, preencha no Discovery: ${blockers.join(', ')}`)
  const returning = stage !== opportunity.stage && stageIsReturn(opportunity, stage)
  if (returning && !reason?.trim()) throw new DomainError(`Para voltar para ${stage}, informe o motivo`)
  const from = opportunity.stage
  opportunity.stage = stage
  opportunity.probability = STAGE_PROBABILITY[stage]
  log(state, 'CRM', actor, returning ? `Voltou de ${from} para ${stage}: ${reason?.trim()}` : `Etapa alterada para ${stage}`, undefined, id)
  return opportunity
}

export function advanceOpportunity(state: ErpState, id: string, actor: string) {
  const opportunity = find(state.opportunities, id, 'Oportunidade')
  const open = openStagesOf(funnelOf(opportunity))
  const next = open[open.indexOf(opportunity.stage) + 1]
  if (!next) throw new DomainError('Para ganhar, aceite a proposta do cliente')
  return moveOpportunity(state, id, next, actor)
}

/** Depois do aceite, a Zontec começa a implantação com um responsável e o primeiro marco. */
export function startImplementation(state: ErpState, id: string, input: { responsibleId: string; milestone: string; startedAt?: string }, actor: string) {
  const opportunity = find(state.opportunities, id, 'Oportunidade')
  if (funnelOf(opportunity) !== 'Soluções') throw new DomainError('Implantação é da trilha Soluções Zontec')
  if (opportunity.stage === 'Implantação') throw new DomainError('A implantação já começou')
  if (opportunity.stage !== 'Conquistado') throw new DomainError('A implantação começa depois do aceite da proposta')
  const responsible = state.users.find(entry => entry.id === input.responsibleId)
  if (!responsible) throw new DomainError('Escolha o responsável pela implantação')
  if (!input.milestone.trim()) throw new DomainError('Informe o primeiro marco da implantação')
  const startedAt = input.startedAt ?? today()
  if (startedAt < (opportunity.wonAt ?? startedAt)) throw new DomainError('A implantação não começa antes do aceite')
  if (startedAt > today()) throw new DomainError('Informe uma data que já aconteceu')
  opportunity.implementation = { startedAt, responsibleId: responsible.id, responsibleName: responsible.name, milestone: input.milestone.trim() }
  opportunity.stage = 'Implantação'
  log(state, 'CRM', actor, `Implantação iniciada com ${responsible.name}: ${input.milestone.trim()}`, undefined, id)
  return opportunity
}

export function loseOpportunity(state: ErpState, id: string, reason: string, actor: string) {
  const opportunity = find(state.opportunities, id, 'Oportunidade')
  if (!reason.trim()) throw new DomainError('Informe o motivo da perda')
  if (opportunityIsWon(opportunity)) throw new DomainError('Oportunidade ganha não pode ser perdida')
  if (opportunity.stage === 'Perdido') throw new DomainError('Oportunidade já perdida')
  opportunity.stage = 'Perdido'
  opportunity.probability = 0
  opportunity.lossReason = reason
  for (const proposal of state.proposals.filter(entry => entry.opportunityId === id && proposalIsLive(entry))) {
    proposal.status = 'Cancelada'
    proposal.cancelReason = `Oportunidade perdida: ${reason}`
  }
  log(state, 'CRM', actor, `Oportunidade perdida: ${reason}`, undefined, id)
  return opportunity
}

/** Doze fatias. O último mês absorve o resto da divisão. */
export function splitSalesGoal(amount: number) {
  const total = Math.round(amount)
  const base = Math.floor(total / 12)
  const months = Array.from({ length: 12 }, () => base)
  months[11] = total - base * 11
  return months
}

const companyName = (state: ErpState, tenantId: string, companyId: string) =>
  state.companies.find(entry => entry.tenantId === tenantId && entry.id === companyId)?.tradeName ?? companyId

function activeCompany(state: ErpState, tenantId: string, companyId: string) {
  const company = activeCompanies(state, tenantId).find(entry => entry.id === companyId)
  if (!company) throw new DomainError('Escolha uma empresa ativa do cadastro')
  return company
}

/** Meta da empresa, com os doze meses. Sem meses informados, o ano é rateado por igual. "Todas as empresas" só soma. */
export function setSalesGoal(state: ErpState, tenantId: string, companyId: string, year: number, amount: number, monthly: number[] | undefined, actor: string) {
  activeCompany(state, tenantId, companyId)
  const months = monthly ?? splitSalesGoal(amount)
  if (months.length !== 12 || months.some(value => !(value >= 0) || !Number.isFinite(value))) throw new DomainError('Informe a meta dos doze meses')
  const total = months.reduce((sum, value) => sum + value, 0)
  if (!(total > 0)) throw new DomainError('Informe a meta anual')
  const current = state.salesGoals.find(entry => entry.tenantId === tenantId && entry.companyId === companyId && entry.year === year)
  if (current) Object.assign(current, { amount: total, monthlyAmounts: [...months], savedBy: actor, approvedBy: undefined, approvedAt: undefined })
  else state.salesGoals.push({ tenantId, companyId, year, amount: total, monthlyAmounts: [...months], savedBy: actor })
  log(state, 'CRM', actor, `Meta ${year} da ${companyName(state, tenantId, companyId)}: ${money(total)} · aguarda aprovação da gestão`)
  return state.salesGoals.find(entry => entry.tenantId === tenantId && entry.companyId === companyId && entry.year === year)!
}

/** A meta de trabalho só vale para o faturamento depois de aprovada por outra pessoa. */
export function approveSalesGoal(state: ErpState, tenantId: string, companyId: string, year: number, actor: string) {
  const goal = state.salesGoals.find(entry => entry.tenantId === tenantId && entry.companyId === companyId && entry.year === year)
  if (!goal) throw new DomainError('Não há meta gravada para esta empresa e ano')
  if (goal.approvedBy) throw new DomainError('A meta já está aprovada')
  if (goal.savedBy && goal.savedBy === actor) throw new DomainError('Quem gravou a meta não a aprova')
  goal.approvedBy = actor
  goal.approvedAt = now()
  log(state, 'CRM', actor, `Meta ${year} da ${companyName(state, tenantId, companyId)} aprovada: ${money(goal.amount)}`)
  return goal
}

const ACTIVITY_FILE_LIMIT = 450_000
/** Regra do sistema oficial: até 5 arquivos por registro, de até 10 MB, nestes formatos. Na demonstração o conteúdo só cabe abaixo de `ACTIVITY_FILE_LIMIT`. */
export const ACTIVITY_MAX_FILES = 5
export const ACTIVITY_FILE_BYTES = 10 * 1024 * 1024
export const ACTIVITY_FILE_FORMATS = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'txt', 'csv', 'docx', 'xlsx', 'pptx', 'mp3', 'm4a', 'wav']

/** Confere quantidade, formato e tamanho de arquivos de um registro, somando os que já existem. */
export function assertActivityFiles(files: Pick<NewActivityFile, 'name' | 'size'>[], existing = 0) {
  if (existing + files.length > ACTIVITY_MAX_FILES) throw new DomainError(`Cada registro aceita até ${ACTIVITY_MAX_FILES} arquivos`)
  for (const file of files) {
    const extension = file.name.trim().split('.').at(-1)?.toLowerCase() ?? ''
    if (!ACTIVITY_FILE_FORMATS.includes(extension)) throw new DomainError(`Formato não aceito: ${file.name}`)
    if (file.size > ACTIVITY_FILE_BYTES) throw new DomainError(`O arquivo deve ter até 10 MB: ${file.name}`)
  }
}

function storedFile(state: ErpState, file: NewActivityFile, at: string): ActivityAttachment {
  const name = file.name.trim()
  if (!name) throw new DomainError('O anexo precisa de um nome')
  if (file.size > ACTIVITY_FILE_LIMIT) throw new DomainError(`Arquivo de ${Math.round(file.size / 1024)} KB: na demonstração o limite é ${Math.round(ACTIVITY_FILE_LIMIT / 1024)} KB por arquivo`)
  return { id: nextId(state, 'ANX'), name, kind: 'arquivo', source: 'usuário', mime: file.mime, size: file.size, at, dataUrl: file.dataUrl }
}

/** Transcrição e gravação que o Google Meet devolveria ao encerrar a reunião. Sem chamada externa. */
function googleMeetArtifacts(state: ErpState, at: string): ActivityAttachment[] {
  const transcript = 'Transcrição simulada do Google Meet.\n\nNesta demonstração o Thalamus não acessa o Google. No sistema real, a transcrição gerada na reunião entra neste anexo.'
  return [
    {
      id: nextId(state, 'ANX'), name: 'Transcrição do Google Meet.txt', kind: 'transcrição', source: 'google',
      mime: 'text/plain', size: transcript.length, at, dataUrl: `data:text/plain;charset=utf-8,${encodeURIComponent(transcript)}`,
    },
    {
      id: nextId(state, 'ANX'), name: 'Gravação do Google Meet.mp4', kind: 'gravação', source: 'google',
      mime: 'video/mp4', size: 0, at,
    },
  ]
}

function meetingCalendar(state: ErpState, opportunity: Opportunity, actorUserId: string) {
  const creator = state.users.find(user => user.id === actorUserId)
  if (!creator) throw new DomainError('Usuário da agenda não encontrado')
  const contactName = opportunity.contact?.trim()
  if (!contactName) throw new DomainError('A reunião precisa do contato da oportunidade')
  const partner = state.partners.find(entry => entry.id === opportunity.partnerId)
  const contact = partner?.contacts.find(entry => entry.name === contactName)
  const guests: ActivityGuest[] = [{
    name: contactName,
    email: contact?.email || opportunity.email || partner?.email || undefined,
    role: 'contato',
  }]
  const seller = state.users.find(user => user.id === opportunity.ownerId)
  if (seller && seller.id !== creator.id) guests.push({ name: seller.name, email: seller.email, role: 'vendedor' })
  return { creator, guests }
}

export function addActivity(state: ErpState, id: string, input: NewActivityInput, actor: string, actorUserId = '') {
  const opportunity = find(state.opportunities, id, 'Oportunidade')
  if (!input.text.trim()) throw new DomainError(input.type === 'Reunião' ? 'Informe o título da reunião' : 'Descreva a atividade')
  if (input.type === 'Reunião' && !input.details?.trim()) throw new DomainError('Informe a pauta da reunião')
  const at = input.at
  assertActivityFiles(input.attachments ?? [])
  const assignee = input.assigneeId ? state.users.find(user => user.id === input.assigneeId) : undefined
  if (input.assigneeId && !assignee) throw new DomainError('Responsável não encontrado')
  const activity: CrmActivity = {
    id: nextId(state, 'ACT'), at, type: input.type, text: input.text.trim(), done: false, createdBy: actor,
    details: input.details?.trim() || undefined,
    sector: input.sector?.trim() || undefined,
    assigneeId: assignee?.id, assigneeName: assignee?.name,
    attachments: (input.attachments ?? []).map(file => storedFile(state, file, at)),
    origin: 'manual', registeredAt: today(), ownerId: opportunity.ownerId,
  }
  if (input.type === 'Reunião') {
    const { creator, guests } = meetingCalendar(state, opportunity, actorUserId)
    activity.calendar = { ownerUserId: creator.id, ownerName: creator.name, externalId: `gcal-sim-${activity.id}`, guests }
  }
  opportunity.activities.unshift(activity)
  if (activity.at >= now()) opportunity.nextAction = activity.text
  const invited = activity.calendar ? ` na agenda de ${activity.calendar.ownerName}` : ''
  log(state, 'CRM', actor, `${activity.type} agendada${invited}: ${activity.text}`, undefined, id)
  return activity
}

export function addActivityAttachment(state: ErpState, id: string, activityId: string, file: NewActivityFile, actor: string) {
  const opportunity = find(state.opportunities, id, 'Oportunidade')
  const activity = find(opportunity.activities, activityId, 'Atividade')
  assertActivityFiles([file], activity.attachments?.length ?? 0)
  const attachment = storedFile(state, file, now())
  activity.attachments = [...(activity.attachments ?? []), attachment]
  log(state, 'CRM', actor, `Anexo em ${activity.text}: ${attachment.name}`, undefined, id)
  return activity
}

function refreshNextAction(opportunity: Opportunity) {
  const pending = opportunity.activities.filter(entry => !entry.done).sort((a, b) => a.at.localeCompare(b.at))[0]
  opportunity.nextAction = pending?.text ?? 'Definir próxima ação'
}

export function toggleActivity(state: ErpState, id: string, activityId: string, actor: string) {
  const opportunity = find(state.opportunities, id, 'Oportunidade')
  const activity = find(opportunity.activities, activityId, 'Atividade')
  activity.done = !activity.done
  if (activity.done) {
    activity.completedAt = today()
    activity.registeredAt = today()
  } else {
    activity.completedAt = undefined
    withdrawActivityEffort(state, id, activityId)
  }
  if (activity.done && activity.type === 'Reunião') {
    const hasGoogle = activity.attachments?.some(file => file.source === 'google')
    if (!hasGoogle) activity.attachments = [...(activity.attachments ?? []), ...googleMeetArtifacts(state, now())]
  }
  if (activity.done) effortFromActivity(state, opportunity, activity)
  refreshNextAction(opportunity)
  log(state, 'CRM', actor, `${activity.type} ${activity.done ? 'concluída' : 'reaberta'}: ${activity.text}`, undefined, id)
  return activity
}

/**
 * Conclui a ação com a data em que aconteceu, os participantes e o resultado.
 * A data da interação define a semana de esforço; o dia do registro fica à parte.
 */
export function completeActivity(
  state: ErpState, id: string, activityId: string,
  input: { occurredOn: string; participants?: string; summary: string; nextStep?: string; attachments?: NewActivityFile[] },
  actor: string,
) {
  const opportunity = find(state.opportunities, id, 'Oportunidade')
  const activity = find(opportunity.activities, activityId, 'Atividade')
  if (activity.done) throw new DomainError('A ação já está concluída')
  if (!input.summary.trim()) throw new DomainError('Registre o resultado para concluir')
  if (!input.occurredOn || input.occurredOn > today()) throw new DomainError('Informe uma data em que a ação já aconteceu')
  if (input.summary.replace(/[^\p{L}]/gu, '').length < 3) throw new DomainError('Descreva a evidência com ao menos 3 letras')
  if (activity.type === 'Recompra' && !input.nextStep?.trim()) throw new DomainError('Informe o próximo passo da recompra')
  assertActivityFiles(input.attachments ?? [], activity.attachments?.length ?? 0)
  const extra = (input.attachments ?? []).map(file => storedFile(state, file, now()))
  Object.assign(activity, {
    done: true, completedAt: input.occurredOn, registeredAt: today(), summary: input.summary.trim(),
    participants: input.participants?.trim() || undefined, attachments: [...(activity.attachments ?? []), ...extra],
  })
  if (activity.type === 'Reunião' && !activity.attachments?.some(file => file.source === 'google')) activity.attachments = [...(activity.attachments ?? []), ...googleMeetArtifacts(state, now())]
  effortFromActivity(state, opportunity, activity)
  if (input.nextStep?.trim()) {
    const next: CrmActivity = {
      id: nextId(state, 'ACT'), at: `${addDays(today(), 3)}T09:00:00.000Z`, type: 'Tarefa', text: input.nextStep.trim(), done: false, createdBy: actor,
      origin: 'manual', registeredAt: today(), ownerId: opportunity.ownerId,
    }
    opportunity.activities.unshift(next)
    activity.nextActivityId = next.id
  }
  refreshNextAction(opportunity)
  log(state, 'CRM', actor, `${activity.type} concluída: ${activity.text}`, undefined, id)
  return activity
}

/* ---------- Propostas ---------- */

export const proposalTotal = (proposal: Proposal) =>
  proposal.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0) * (1 - proposal.discount / 100)

/** Acima disto o desconto passa por aprovação de outra pessoa. A política de descontos ainda não foi aprovada. */
export const DISCOUNT_APPROVAL_LIMIT = 15

/** A proposta vale por sete dias úteis a partir do dia em que nasce ou é revisada. */
export const PROPOSAL_VALIDITY_BUSINESS_DAYS = 7
export const FISCAL_SCENARIOS: FiscalScenario[] = ['1 - Venda direta', '2 - Venda indireta']
export const FREIGHT_TYPES: FreightType[] = ['1 - Contratação', '3 - Transporte próprio', '9 - Sem ocorrência']

/** Proposta que ainda pode virar pedido ou ser trabalhada. */
export const proposalIsLive = (proposal: Pick<Proposal, 'status'>) => proposal.status === 'Rascunho' || proposal.status === 'Em aprovação' || proposal.status === 'Enviada'

/** Enviada com validade passada vira Vencida. Roda ao abrir o sistema e antes de aceitar. */
export function expireProposals(state: ErpState) {
  for (const proposal of state.proposals.filter(entry => entry.status === 'Enviada' && entry.validUntil < today())) {
    proposal.status = 'Vencida'
    log(state, 'Comercial', 'Sistema', `${proposal.id} vencida em ${proposal.validUntil.split('-').reverse().join('/')}`, undefined, proposal.id)
  }
}

/** Preço vigente da tabela padrão; sem ele, a margem de referência sobre o custo. */
export function listPrice(item: Item) {
  return currentPrice(item)?.value ?? Math.round(item.cost * 2.4)
}

/** Prazo de fabricação do item mais o maior lead time de compra entre os componentes da estrutura vigente. */
export function deliveryLead(state: ErpState, item: Item): number {
  const production = item.catalog?.productionLeadDays ?? 0
  if (!production) return item.leadTimeDays ?? 14
  const components = (item.bom ?? []).map(line => getItem(state, line.itemId).leadTimeDays ?? 0)
  return production + Math.max(0, ...components)
}

/** Criar ou enviar a proposta leva a oportunidade até a fase Proposta da sua trilha, sem pular para trás. */
function moveToProposalStage(opportunity: Opportunity) {
  const stages = stagesOf(funnelOf(opportunity))
  if (stages.indexOf(opportunity.stage) < stages.indexOf('Proposta')) {
    opportunity.stage = 'Proposta'
    opportunity.probability = STAGE_PROBABILITY.Proposta
  }
}

/** A proposta aceita ganha nova versão: a oportunidade ganha volta para a fase Proposta, sem a data da conquista. */
export function reopenWonOpportunity(state: ErpState, opportunityId: string, actor: string) {
  const opportunity = find(state.opportunities, opportunityId, 'Oportunidade')
  if (!opportunityIsWon(opportunity)) return opportunity
  opportunity.stage = 'Proposta'
  opportunity.probability = STAGE_PROBABILITY.Proposta
  opportunity.wonAt = undefined
  log(state, 'CRM', actor, 'Reaberta na fase Proposta: a proposta aceita ganhou nova versão', undefined, opportunity.id)
  return opportunity
}

/**
 * A proposta leva o número da oportunidade: PROP-26042 para a OPP-26042. Uma nova proposta na mesma oportunidade
 * é a versão seguinte do mesmo número, e a anterior fica cancelada como substituída.
 */
export function proposalNumbering(state: Pick<ErpState, 'proposals'>, opportunity: Pick<Opportunity, 'id'>) {
  const rootId = `PROP-${opportunity.id.replace(/^OPP-/, '')}`
  const versions = state.proposals.filter(entry => entry.opportunityId === opportunity.id || (entry.rootId ?? entry.id) === rootId).map(entry => entry.version ?? 1)
  return { rootId, version: versions.length ? Math.max(...versions) + 1 : 1 }
}

export function createProposal(state: ErpState, opportunityId: string, actor: string) {
  const opportunity = find(state.opportunities, opportunityId, 'Oportunidade')
  if (!opportunityIsOpen(opportunity)) throw new DomainError('Oportunidade encerrada')
  const solutions = funnelOf(opportunity) === 'Soluções'
  if (solutions) {
    const blockers = stageBlockers(opportunity, 'Proposta')
    if (blockers.length) throw new DomainError(`Para propor, preencha no Discovery: ${blockers.join(', ')}`)
  }
  const quantity = opportunity.quantity ?? 1
  const lines: ProposalLine[] = solutions
    ? [{ description: `Implantação · ${(opportunity.solutionIds ?? []).join(' + ')}`, quantity: 1, unitPrice: opportunity.value }]
    : (opportunity.itemIds ?? []).map(itemId => {
      const item = getItem(state, itemId)
      assertUsable(item, 'venda')
      return { itemId, description: item.variant ? `${item.name} · ${item.variant}` : item.name, quantity, unitPrice: listPrice(item) }
    })
  const leadDays = solutions ? 30 : Math.max(14, ...lines.map(line => deliveryLead(state, getItem(state, line.itemId!))))
  const { rootId, version } = proposalNumbering(state, opportunity)
  const proposal: Proposal = {
    id: version === 1 ? rootId : `${rootId}-v${version}`, rootId: version === 1 ? undefined : rootId, opportunityId, partnerId: opportunity.partnerId,
    companyId: opportunity.companyId, lines,
    discount: 0, validUntil: addBusinessDays(today(), PROPOSAL_VALIDITY_BUSINESS_DAYS), suggestedDate: addDays(today(), leadDays + 7), status: 'Rascunho', createdAt: now(),
    fiscalScenario: fiscalScenarioOf(opportunity.channel),
    paymentTerms: solutions ? 'Mensalidade contratual' : '28 dias', version, createdBy: actor, mrr: solutions ? opportunity.mrr ?? 0 : undefined,
  }
  for (const previous of state.proposals.filter(entry => entry.opportunityId === opportunityId && entry.status !== 'Cancelada' && entry.status !== 'Aceita')) {
    previous.status = 'Cancelada'
    previous.cancelReason = `Substituída pela versão ${version}`
  }
  state.proposals.unshift(proposal)
  moveToProposalStage(opportunity)
  log(state, 'Comercial', actor, `${proposal.id} criada em rascunho`, undefined, opportunityId)
  log(state, 'Comercial', actor, `Proposta criada a partir de ${opportunityId}`, undefined, proposal.id)
  return proposal
}

function editableProposal(state: ErpState, id: string) {
  const proposal = find(state.proposals, id, 'Proposta')
  if (proposal.status !== 'Rascunho') throw new DomainError('Somente propostas em rascunho podem ser editadas')
  return proposal
}

export function updateProposal(state: ErpState, id: string, patch: Partial<Pick<Proposal, 'discount' | 'validUntil' | 'suggestedDate' | 'paymentTerms' | 'mrr' | 'fiscalScenario'>>, actor: string) {
  const proposal = editableProposal(state, id)
  if (patch.fiscalScenario !== undefined && !FISCAL_SCENARIOS.includes(patch.fiscalScenario)) throw new DomainError('Cenário fiscal desconhecido')
  if (patch.discount !== undefined && (patch.discount < 0 || patch.discount >= 100)) throw new DomainError('Desconto inválido')
  if (patch.mrr !== undefined && !(patch.mrr >= 0)) throw new DomainError('Mensalidade inválida')
  Object.assign(proposal, patch)
  syncOpportunityValue(state, proposal)
  log(state, 'Comercial', actor, 'Condições da proposta atualizadas', undefined, id)
  return proposal
}

export function addProposalLine(state: ErpState, id: string, input: { itemId?: string; serviceId?: string; quantity: number; unitPrice?: number }, actor: string) {
  const proposal = editableProposal(state, id)
  if (input.quantity <= 0) throw new DomainError('Quantidade inválida')
  let line: ProposalLine
  if (input.itemId) {
    const item = getItem(state, input.itemId)
    assertUsable(item, 'venda')
    line = { itemId: item.id, description: item.variant ? `${item.name} · ${item.variant}` : item.name, quantity: input.quantity, unitPrice: input.unitPrice ?? listPrice(item) }
  } else if (input.serviceId) {
    const service = find(state.services, input.serviceId, 'Serviço')
    line = { serviceId: service.id, description: service.name, quantity: input.quantity, unitPrice: input.unitPrice ?? service.price }
  } else throw new DomainError('Escolha um produto ou serviço')
  proposal.lines.push(line)
  syncOpportunityValue(state, proposal)
  log(state, 'Comercial', actor, `Linha adicionada: ${line.description}`, undefined, id)
  return proposal
}

export function updateProposalLine(state: ErpState, id: string, index: number, patch: Partial<Pick<ProposalLine, 'quantity' | 'unitPrice'>>, actor: string) {
  const proposal = editableProposal(state, id)
  const line = proposal.lines[index]
  if (!line) throw new DomainError('Linha não encontrada')
  if ((patch.quantity ?? 1) <= 0 || (patch.unitPrice ?? 1) < 0) throw new DomainError('Valores inválidos')
  Object.assign(line, patch)
  syncOpportunityValue(state, proposal)
  void actor
  return proposal
}

export function removeProposalLine(state: ErpState, id: string, index: number, actor: string) {
  const proposal = editableProposal(state, id)
  const [line] = proposal.lines.splice(index, 1)
  syncOpportunityValue(state, proposal)
  if (line) log(state, 'Comercial', actor, `Linha removida: ${line.description}`, undefined, id)
  return proposal
}

/** Venda por integrador ou revenda é indireta; o resto é direta. O vendedor ajusta na proposta. */
export function fiscalScenarioOf(channel?: Opportunity['channel']): FiscalScenario {
  return channel === 'Integrador' || channel === 'Revenda' ? '2 - Venda indireta' : '1 - Venda direta'
}

/** Proposta em qualquer etapa até o cancelamento, inclusive recusada ou vencida. O pedido recebe a mudança. */
function adjustableProposal(state: ErpState, id: string) {
  const proposal = find(state.proposals, id, 'Proposta')
  const order = proposal.salesOrderId ? state.salesOrders.find(entry => entry.id === proposal.salesOrderId) : undefined
  if (proposal.status === 'Cancelada' || order?.cancelledAt) throw new DomainError('Proposta cancelada não muda')
  return { proposal, order: proposal.status === 'Aceita' ? order : undefined }
}

/** Escolhe, para uma linha de produto, um dos padrões de personalização cadastrados no cliente. Vazio tira a personalização. O pedido recebe o nome do padrão. */
export function setProposalPattern(state: ErpState, id: string, index: number, patternId: string, actor: string) {
  const { proposal, order } = adjustableProposal(state, id)
  const line = proposal.lines[index]
  if (!line) throw new DomainError('Linha não encontrada')
  if (!line.itemId) throw new DomainError('Só produto recebe personalização')
  if (!patternId) {
    delete line.patternId
    if (order) order.customizations = customizationsOf(state, proposal)
    log(state, 'Comercial', actor, `Personalização retirada de ${line.description}`, order?.id, id)
    return proposal
  }
  const pattern = state.partners.find(entry => entry.id === proposal.partnerId)?.patterns?.find(entry => entry.id === patternId)
  if (!pattern) throw new DomainError('Esse padrão não é do cliente da proposta')
  line.patternId = pattern.id
  if (order) order.customizations = customizationsOf(state, proposal)
  log(state, 'Comercial', actor, `${pattern.name} aplicado em ${line.description}`, order?.id, id)
  return proposal
}

export const PAYMENT_TERMS = ['28 dias', '45 dias', '30/60/90 dias']
export const PROPOSAL_CHANNELS: SalesChannel[] = ['Direto', 'Mercado Livre', 'Representante']

/** Previsão de faturamento, canal, parcelas e cenário fiscal. O pedido recebe a mudança. */
export function setProposalConditions(
  state: ErpState, id: string,
  patch: Partial<Pick<Proposal, 'billingForecast' | 'channel' | 'paymentTerms' | 'fiscalScenario'>>,
  actor: string,
) {
  const { proposal, order } = adjustableProposal(state, id)
  if (patch.fiscalScenario !== undefined && !FISCAL_SCENARIOS.includes(patch.fiscalScenario)) throw new DomainError('Cenário fiscal desconhecido')
  if (patch.channel !== undefined && !PROPOSAL_CHANNELS.includes(patch.channel)) throw new DomainError('Canal desconhecido')
  if (patch.paymentTerms !== undefined && !patch.paymentTerms.trim()) throw new DomainError('Informe a condição de pagamento')
  if (patch.billingForecast && patch.billingForecast < proposal.createdAt.slice(0, 10)) throw new DomainError('A previsão de faturamento não fica antes da proposta')
  Object.assign(proposal, patch)
  if (order) {
    if (patch.channel !== undefined) order.channel = patch.channel
    if (patch.paymentTerms !== undefined) order.paymentTerms = patch.paymentTerms
    if (patch.fiscalScenario !== undefined) order.fiscalScenario = patch.fiscalScenario
  }
  log(state, 'Comercial', actor, 'Condições da proposta atualizadas', order?.id, id)
  return proposal
}

/** Pesos e embalagem sugeridos a partir dos produtos da proposta. O vendedor pode sobrescrever. */
export function transportSuggestion(state: ErpState, proposal: Proposal): Required<Pick<ProposalTransport, 'packaging' | 'netWeightKg' | 'grossWeightKg'>> {
  const net = proposal.lines.reduce((sum, line) => sum + (line.itemId ? (getItem(state, line.itemId).catalog?.weightKg ?? 0) * line.quantity : 0), 0)
  const rounded = Math.round(net * 1000) / 1000
  return { packaging: 'Caixa de papelão', netWeightKg: rounded, grossWeightKg: Math.round(rounded * 1.18 * 1000) / 1000 }
}

/** Transporte combinado com o cliente. O pedido recebe a mudança. */
export function setProposalTransport(state: ErpState, id: string, patch: ProposalTransport, actor: string) {
  const { proposal, order } = adjustableProposal(state, id)
  if (patch.freightType !== undefined && !FREIGHT_TYPES.includes(patch.freightType)) throw new DomainError('Tipo de frete desconhecido')
  for (const value of [patch.grossWeightKg, patch.netWeightKg, patch.volumes]) {
    if (value !== undefined && !(value >= 0)) throw new DomainError('Peso e volumes não podem ser negativos')
  }
  if (patch.volumes !== undefined && !Number.isInteger(patch.volumes)) throw new DomainError('Volumes é um número inteiro')
  proposal.transport = { ...proposal.transport, ...patch, carrier: patch.carrier?.trim() ?? proposal.transport?.carrier }
  if (order) order.transport = { ...proposal.transport }
  log(state, 'Comercial', actor, 'Transporte da proposta atualizado', order?.id, id)
  return proposal
}

function syncOpportunityValue(state: ErpState, proposal: Proposal) {
  const opportunity = state.opportunities.find(entry => entry.id === proposal.opportunityId)
  if (opportunity && opportunityIsOpen(opportunity)) {
    opportunity.value = Math.round(proposalTotal(proposal))
    if (funnelOf(opportunity) === 'Soluções' && proposal.mrr !== undefined) opportunity.mrr = proposal.mrr
  }
}

function sendProposal(state: ErpState, proposal: Proposal, actor: string) {
  proposal.status = 'Enviada'
  const opportunity = state.opportunities.find(entry => entry.id === proposal.opportunityId)
  if (opportunity) {
    moveToProposalStage(opportunity)
    effortFromProposalSent(state, opportunity, proposal)
  }
  log(state, 'Comercial', actor, `${proposal.id} enviada ao cliente (${money(proposalTotal(proposal))})`, undefined, proposal.opportunityId)
}

/**
 * Rascunho segue para o cliente; com desconto acima do limite, passa antes por aprovação de outra pessoa.
 * Enviada e aceita pelo cliente vira pedido no Thalamus.
 */
export function advanceProposal(state: ErpState, id: string, actor: string) {
  const proposal = find(state.proposals, id, 'Proposta')
  if (proposal.status === 'Rascunho') {
    if (!proposal.lines.length) throw new DomainError('Adicione ao menos uma linha antes de enviar')
    if (proposal.discount > DISCOUNT_APPROVAL_LIMIT) {
      proposal.status = 'Em aprovação'
      proposal.approvalRequestedBy = actor
      log(state, 'Comercial', actor, `${proposal.id} com ${proposal.discount}% de desconto: aguardando aprovação`, undefined, proposal.opportunityId)
    } else sendProposal(state, proposal, actor)
  } else if (proposal.status === 'Em aprovação') {
    if (proposal.approvalRequestedBy === actor) throw new DomainError('Quem pediu o desconto não aprova a própria proposta')
    proposal.approvedBy = actor
    proposal.approvedAt = now()
    sendProposal(state, proposal, actor)
  } else if (proposal.status === 'Enviada') {
    expireProposals(state)
    if (proposal.status !== 'Enviada') throw new DomainError('A proposta venceu. Gere uma nova versão com a validade atualizada')
    acceptProposal(state, proposal, actor)
  } else if (proposal.status === 'Aceita') {
    // Repetir o aceite não cria outro pedido nem outro contrato: o vínculo é único.
    return proposal
  } else throw new DomainError('A proposta não pode avançar')
  log(state, 'Comercial', actor, `${proposal.id}: ${proposal.status}`, undefined, proposal.id)
  return proposal
}

/** Recusa do cliente (proposta enviada) ou do aprovador (desconto devolvido ao rascunho). */
export function rejectProposal(state: ErpState, id: string, reason: string, actor: string) {
  const proposal = find(state.proposals, id, 'Proposta')
  if (!reason.trim()) throw new DomainError('Informe o motivo da recusa')
  if (proposal.status === 'Em aprovação') {
    proposal.status = 'Rascunho'
    log(state, 'Comercial', actor, `Desconto não aprovado: ${reason}`, undefined, proposal.id)
    return proposal
  }
  if (proposal.status !== 'Enviada') throw new DomainError('Somente propostas enviadas podem ser recusadas')
  proposal.status = 'Recusada'
  proposal.rejectionReason = reason
  log(state, 'Comercial', actor, `${proposal.id} recusada: ${reason}`, undefined, proposal.opportunityId)
  log(state, 'Comercial', actor, `Recusada pelo cliente: ${reason}`, undefined, proposal.id)
  return proposal
}

export function cancelProposal(state: ErpState, id: string, reason: string, actor: string) {
  const proposal = find(state.proposals, id, 'Proposta')
  if (!proposalIsLive(proposal)) throw new DomainError('Só proposta em andamento pode ser cancelada')
  if (!reason.trim()) throw new DomainError('Informe o motivo do cancelamento')
  proposal.status = 'Cancelada'
  proposal.cancelReason = reason
  log(state, 'Comercial', actor, `${proposal.id} cancelada: ${reason}`, undefined, proposal.opportunityId)
  return proposal
}

/** Nova versão em rascunho, com as mesmas linhas e condições. A enviada anterior é cancelada. */
export function reviseProposal(state: ErpState, id: string, actor: string) {
  const previous = find(state.proposals, id, 'Proposta')
  if (!['Enviada', 'Recusada', 'Vencida'].includes(previous.status)) throw new DomainError('Nova versão sai de proposta enviada, recusada ou vencida')
  const opportunity = find(state.opportunities, previous.opportunityId, 'Oportunidade')
  if (!opportunityIsOpen(opportunity)) throw new DomainError('Oportunidade encerrada')
  const rootId = previous.rootId ?? previous.id
  const version = Math.max(...state.proposals.filter(entry => (entry.rootId ?? entry.id) === rootId).map(entry => entry.version ?? 1)) + 1
  const proposal: Proposal = {
    ...previous, id: `${rootId}-v${version}`, rootId, version, status: 'Rascunho', createdAt: now(), createdBy: actor,
    lines: previous.lines.map(line => ({ ...line })), validUntil: addBusinessDays(today(), PROPOSAL_VALIDITY_BUSINESS_DAYS),
    salesOrderId: undefined, rejectionReason: undefined, approvalRequestedBy: undefined, approvedBy: undefined, approvedAt: undefined, cancelReason: undefined,
  }
  previous.status = 'Cancelada'
  previous.cancelReason = `Substituída pela versão ${version}`
  state.proposals.unshift(proposal)
  log(state, 'Comercial', actor, `${proposal.id}: versão ${version} aberta a partir de ${previous.id}`, undefined, opportunity.id)
  return proposal
}

function ensureCustomer(state: ErpState, partnerId: string, companyId?: string) {
  const existing = state.customers.find(entry => entry.id === partnerId)
  if (existing) return existing
  const partner = find(state.partners, partnerId, 'Parceiro')
  const sends = !omieBlock(state, 'Cliente', DEFAULT_TENANT, companyId)
  const customer = { id: partner.id, name: partner.name, city: partner.city, omieCode: sends ? `CL-${String(state.counters.CL = (state.counters.CL ?? 1400) + 1)}` : '' }
  state.customers.push(customer)
  addSyncLog(state, { entity: 'Cliente', reference: customer.omieCode || partner.name, direction: 'Thalamus → Omie', status: 'sincronizado', message: `${partner.name} cadastrado no Omie a partir do CRM` }, DEFAULT_TENANT, companyId)
  return customer
}

function assertServiceActive(state: ErpState, serviceId: string) {
  const service = state.services.find(entry => entry.id === serviceId)
  if (!service || service.deletedAt || service.status !== 'Ativo') throw new DomainError(`O serviço ${service?.code ?? serviceId} não está ativo no banco de serviços`)
}

/**
 * O que o pedido vai receber se a proposta for aceita agora: a mesma explosão do aceite, sem gravar.
 * Só a trilha Produtos gera pedido; Soluções e Locação não explodem kit.
 */
export function proposalOrderPreview(state: ErpState, proposal: Proposal) {
  const opportunity = state.opportunities.find(entry => entry.id === proposal.opportunityId)
  const track: 'Produtos' | 'Soluções' | 'Locação' = opportunity && funnelOf(opportunity) === 'Soluções' ? 'Soluções' : opportunity?.dealType === 'Locação' ? 'Locação' : 'Produtos'
  const productLines = proposal.lines.filter(line => line.itemId && state.items.some(item => item.id === line.itemId))
  const hasKit = productLines.some(line => isKitVirtual(getItem(state, line.itemId!)))
  const { lines, issues } = kitExplosion(state, productLines.map(line => ({ itemId: line.itemId!, quantity: line.quantity, unitPrice: line.unitPrice })))
  return { track, hasKit, lines, issues }
}

function releasedRevision(state: ErpState, itemId: string) {
  const item = getItem(state, itemId)
  return state.productRevisions.find(entry => entry.id === item.currentRevisionId)?.code ?? item.revision
}

/** O pedido nasce no Thalamus aguardando análise. Com o Omie ligado e a fonte decidida, segue também para lá. */
function acceptProposal(state: ErpState, proposal: Proposal, actor: string) {
  // O vínculo é único: aceitar de novo nunca cria outro pedido nem outro contrato.
  if (proposal.salesOrderId || proposal.rentalContractId) return
  const target = state.opportunities.find(entry => entry.id === proposal.opportunityId)
  if (target && funnelOf(target) === 'Soluções') return acceptSolutionProposal(state, proposal, target, actor)
  if (target?.dealType === 'Locação') return acceptRentalProposal(state, proposal, target, actor)
  const productLines = proposal.lines.filter(line => line.itemId)
  if (!productLines.length) throw new DomainError('A proposta precisa de ao menos um produto')
  for (const line of productLines) assertUsable(getItem(state, line.itemId!), 'venda')
  const orderLines = explodeKitLines(state, productLines.map(line => ({ itemId: line.itemId!, quantity: line.quantity, unitPrice: line.unitPrice })))
  for (const line of orderLines) {
    if (line.itemId) assertUsable(getItem(state, line.itemId), 'venda')
    else if (line.serviceId) assertServiceActive(state, line.serviceId)
  }
  const customer = ensureCustomer(state, proposal.partnerId, proposal.companyId)
  proposal.status = 'Aceita'
  const opportunity = state.opportunities.find(entry => entry.id === proposal.opportunityId)
  const total = proposalTotal(proposal)
  if (opportunity) {
    opportunity.stage = 'Ganho'
    opportunity.probability = 100
    opportunity.value = Math.round(total)
    opportunity.wonAt = today()
  }
  const products = orderLines.filter(line => line.itemId)
  const first = products.find(line => ['03', '04', '06'].includes(getItem(state, line.itemId!).type)) ?? products[0]
  const orderId = `PV-2026-${String(state.counters.PV = (state.counters.PV ?? 1056) + 1)}`
  state.salesOrders.unshift({
    id: orderId, customerId: customer.id, itemId: first?.itemId ?? productLines[0].itemId!, quantity: first?.quantity ?? productLines[0].quantity,
    lines: orderLines.map(line => line.itemId ? { ...line, revision: releasedRevision(state, line.itemId) } : { ...line }),
    promisedDate: proposal.suggestedDate, priority: 'Normal', value: total, receivedAt: now(), planned: false,
    origin: 'Thalamus', proposalId: proposal.id, opportunityId: proposal.opportunityId, companyId: proposal.companyId ?? opportunity?.companyId, paymentTerms: proposal.paymentTerms,
    channel: proposal.channel ?? opportunity?.channel ?? 'Direto', accountOwnerId: accountOwnerOf(state, proposal.partnerId, opportunity),
    fiscalScenario: proposal.fiscalScenario ?? fiscalScenarioOf(opportunity?.channel),
    transport: proposal.transport ? { ...proposal.transport } : undefined,
    customizations: customizationsOf(state, proposal),
  })
  proposal.salesOrderId = orderId
  log(state, 'Comercial', actor, `${proposal.id} aceita; pedido ${orderId} criado aguardando análise`, orderId)
  if (opportunity) log(state, 'CRM', actor, `Ganha: pedido ${orderId} gerado (${money(total)})`, undefined, opportunity.id)
}

/** Nome do padrão no momento do aceite. Fica no pedido mesmo que o cadastro do cliente mude depois. */
function customizationsOf(state: ErpState, proposal: Proposal) {
  const patterns = state.partners.find(entry => entry.id === proposal.partnerId)?.patterns ?? []
  const list = proposal.lines.flatMap(line => {
    const pattern = line.itemId && line.patternId ? patterns.find(entry => entry.id === line.patternId) : undefined
    return pattern && line.itemId ? [{ itemId: line.itemId, pattern: pattern.name }] : []
  })
  return list.length ? list : undefined
}

/** O dono da conta no momento da venda. Sem dono cadastrado na carteira, o vendedor da oportunidade. */
function accountOwnerOf(state: ErpState, partnerId: string, opportunity?: Opportunity) {
  const partner = state.partners.find(entry => entry.id === partnerId)
  return (partner ? currentOwnerOf(partner) : undefined) ?? opportunity?.ownerId
}

/** Solução Zontec aceita: não gera pedido. A oportunidade fica Conquistada e aguarda responsável e marco de implantação. */
function acceptSolutionProposal(state: ErpState, proposal: Proposal, opportunity: Opportunity, actor: string) {
  if (!proposal.lines.length) throw new DomainError('A proposta precisa de ao menos uma linha')
  ensureCustomer(state, proposal.partnerId, proposal.companyId)
  const setup = Math.round(proposalTotal(proposal))
  proposal.status = 'Aceita'
  Object.assign(opportunity, { stage: 'Conquistado', probability: 100, value: setup, mrr: proposal.mrr ?? opportunity.mrr ?? 0, wonAt: today() })
  log(state, 'Comercial', actor, `${proposal.id} aceita; implantação habilitada`, undefined, proposal.id)
  log(state, 'CRM', actor, `Conquistada: implantação ${money(setup)} e mensalidade ${money(opportunity.mrr ?? 0)}`, undefined, opportunity.id)
}

/** Locação aceita: não gera pedido. Nasce a proposta de locação, que Contratos ativa com aprovação de outra pessoa. */
function acceptRentalProposal(state: ErpState, proposal: Proposal, opportunity: Opportunity, actor: string) {
  if (!proposal.lines.length) throw new DomainError('A proposta precisa de ao menos uma linha')
  const total = Math.round(proposalTotal(proposal))
  const contract = createRental(state, {
    partnerId: proposal.partnerId, opportunityId: opportunity.id, startsOn: proposal.suggestedDate, endsOn: addDays(proposal.suggestedDate, 365),
    amount: total, paymentTerms: proposal.paymentTerms, note: `Origem: ${proposal.id}`,
  }, actor)
  ensureCustomer(state, proposal.partnerId, proposal.companyId)
  proposal.status = 'Aceita'
  proposal.rentalContractId = contract.id
  Object.assign(opportunity, { stage: 'Ganho', probability: 100, value: total, wonAt: today() })
  log(state, 'Comercial', actor, `${proposal.id} aceita; ${contract.id} segue para Contratos de locação`, undefined, proposal.id)
  log(state, 'CRM', actor, `Ganha: ${contract.id} aguarda aprovação em Locação (${money(total)})`, undefined, opportunity.id)
}

/* ---------- Pedidos de venda ---------- */

/**
 * Proposta e pedido de venda são o mesmo documento para quem vende: a proposta enviada vira pedido ao ser aprovada
 * e segue até a nota. Por baixo, a proposta e o pedido continuam dois registros (Produção, Expedição e Omie leem o pedido),
 * mas a etapa, o número e a ficha que a pessoa vê são um só.
 */
export type SalesStage = 'Rascunho' | 'Em aprovação' | 'Enviada' | 'Aprovada' | 'Em planejamento' | 'Em produção' | 'Expedição' | 'Faturada' | 'Recusada' | 'Vencida' | 'Cancelada'
export const SALES_PIPELINE: SalesStage[] = ['Enviada', 'Aprovada', 'Em planejamento', 'Em produção', 'Expedição', 'Faturada']
/** Etapas da ficha, com as duas que antecedem o envio ao cliente. */
export const SALES_STEPS: SalesStage[] = ['Rascunho', 'Em aprovação', ...SALES_PIPELINE]

/** Etapa do pedido: aprovada até a análise, planejamento até as OPs, produção até a expedição, faturada com a nota. */
export function orderSalesStage(state: ErpState, order: SalesOrder): SalesStage {
  if (order.cancelledAt) return 'Cancelada'
  const stage = orderStage(state, order)
  if (stage === 'Faturado') return 'Faturada'
  if (stage === 'Expedição') return 'Expedição'
  if (salesOrderStatus(state, order) === 'Aguardando análise') return 'Aprovada'
  return stage === 'Entrada' ? 'Em planejamento' : 'Em produção'
}

export function proposalSalesStage(state: ErpState, proposal: Proposal): SalesStage {
  const order = proposal.salesOrderId ? state.salesOrders.find(entry => entry.id === proposal.salesOrderId) : undefined
  if (proposal.status === 'Cancelada' || order?.cancelledAt) return 'Cancelada'
  if (proposal.salesStage) return proposal.salesStage
  if (order) return orderSalesStage(state, order)
  return proposal.status === 'Aceita' ? 'Aprovada' : proposal.status
}

/**
 * Avanço automático da etapa pela Operação (planejamento, expedição, nota do Omie). Só anda para a frente,
 * só dentro do funil e grava no histórico da proposta. Devolve true quando mudou.
 */
export function advanceProposalStage(state: ErpState, proposalId: string | undefined, target: SalesStage, actor: string, reason: string): boolean {
  const proposal = proposalId ? state.proposals.find(entry => entry.id === proposalId) : undefined
  if (!proposal) return false
  const current = proposalSalesStage(state, proposal)
  const from = SALES_PIPELINE.indexOf(current)
  const to = SALES_PIPELINE.indexOf(target)
  if (from < 0 || to <= from) return false
  proposal.salesStage = target as Proposal['salesStage']
  log(state, 'Comercial', actor, `Etapa ${target}: ${reason}`, proposal.salesOrderId, proposal.id)
  return true
}

/** Volta automática quando a Operação desfaz o que tinha avançado a etapa (OP cancelada). Só sai da etapa indicada. */
export function revertProposalStage(state: ErpState, proposalId: string | undefined, from: SalesStage, to: SalesStage, actor: string, reason: string): boolean {
  const proposal = proposalId ? state.proposals.find(entry => entry.id === proposalId) : undefined
  if (!proposal || proposalSalesStage(state, proposal) !== from || !proposal.salesStage) return false
  proposal.salesStage = to as Proposal['salesStage']
  log(state, 'Comercial', actor, `Voltou de ${from} para ${to}: ${reason}`, proposal.salesOrderId, proposal.id)
  return true
}

export interface SalesDocument {
  key: string
  number: string
  partnerId: string
  stage: SalesStage
  value: number
  deliveryDate: string
  date: string
  proposal?: Proposal
  order?: SalesOrder
  opportunityId?: string
}

/**
 * Uma linha por documento de venda: proposta (com o pedido, se já nasceu) ou pedido sem proposta, como o importado do Omie.
 * Rascunho e versão substituída ficam na ficha da oportunidade.
 */
export function salesDocuments(state: ErpState): SalesDocument[] {
  const rows: SalesDocument[] = []
  const covered = new Set<string>()
  for (const proposal of state.proposals) {
    const order = proposal.salesOrderId ? state.salesOrders.find(entry => entry.id === proposal.salesOrderId) : undefined
    if (order) covered.add(order.id)
    if (proposal.status === 'Rascunho' || proposal.cancelReason?.startsWith('Substituída')) continue
    rows.push({
      key: proposal.id, number: proposal.id, partnerId: proposal.partnerId, stage: proposalSalesStage(state, proposal),
      value: order ? order.value : Math.round(proposalTotal(proposal) * 100) / 100, deliveryDate: order?.promisedDate ?? proposal.suggestedDate,
      date: order?.receivedAt ?? proposal.createdAt, proposal, order, opportunityId: proposal.opportunityId,
    })
  }
  for (const order of state.salesOrders.filter(entry => !covered.has(entry.id))) {
    rows.push({
      key: order.id, number: order.id, partnerId: order.customerId, stage: orderSalesStage(state, order), value: order.value,
      deliveryDate: order.promisedDate, date: order.receivedAt, order, opportunityId: order.opportunityId,
    })
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date))
}

/**
 * Fecha a análise técnica e comercial. Só o pedido confirmado é planejado.
 * Com o Omie ligado e a fonte decidida, o pedido segue para lá; sem Omie, fica só no Thalamus.
 */
export function confirmSalesOrder(state: ErpState, id: string, actor: string) {
  const order = find(state.salesOrders, id, 'Pedido')
  if (salesOrderStatus(state, order) !== 'Aguardando análise') throw new DomainError('O pedido não está aguardando análise')
  for (const line of order.lines ?? []) {
    if (line.itemId) assertUsable(getItem(state, line.itemId), 'venda')
    else if (line.serviceId) assertServiceActive(state, line.serviceId)
  }
  order.confirmedAt = now()
  order.confirmedBy = actor
  if (!omieBlock(state, 'Pedido de venda', DEFAULT_TENANT, order.companyId)) order.omieId ??= `OM-${String(state.counters.OM = (state.counters.OM ?? 98510) + 1)}`
  const services = (order.lines ?? []).filter(line => line.isService).length
  const serviceNote = services ? `; ${services} linha(s) de serviço seguem como serviço (a NFS-e é emitida no Omie)` : ''
  addSyncLog(state, { entity: 'Pedido de venda', reference: order.id, direction: 'Thalamus → Omie', status: 'sincronizado', message: `Pedido confirmado enviado ao Omie${order.omieId ? ` como ${order.omieId}` : ''}${serviceNote}` }, DEFAULT_TENANT, order.companyId)
  log(state, 'Comercial', actor, `${order.id} confirmado para atendimento`, order.id)
  return order
}

/** Quantidade e preço derivam da proposta; mudar exige motivo e fica registrado. Só antes do planejamento. */
export function changeSalesOrderLine(state: ErpState, id: string, index: number, patch: { quantity?: number; unitPrice?: number }, reason: string, actor: string) {
  const order = find(state.salesOrders, id, 'Pedido')
  if (order.planned || order.cancelledAt || order.shipment) throw new DomainError('Pedido planejado, expedido ou cancelado não muda por aqui')
  if (!reason.trim()) throw new DomainError('Informe o motivo da alteração')
  const line = order.lines?.[index]
  if (!line) throw new DomainError('Linha não encontrada')
  order.changes ??= []
  const gross = (order.lines ?? []).reduce((sum, entry) => sum + entry.quantity * entry.unitPrice, 0)
  const net = gross ? order.value / gross : 1
  for (const field of ['quantity', 'unitPrice'] as const) {
    const value = patch[field]
    if (value === undefined || value === line[field]) continue
    if (field === 'quantity' ? !(value > 0) : !(value >= 0)) throw new DomainError('Valor inválido')
    order.changes.push({ at: now(), actor, line: index, field, from: line[field], to: value, reason: reason.trim() })
    line[field] = value
  }
  const lines = order.lines ?? []
  order.value = Math.round(lines.reduce((sum, entry) => sum + entry.quantity * entry.unitPrice, 0) * net * 100) / 100
  const main = lines.find(entry => entry.itemId === order.itemId)
  if (main) order.quantity = main.quantity
  log(state, 'Comercial', actor, `${order.id}: linha ${index + 1} alterada (${reason.trim()})`, order.id)
  return order
}

export function cancelSalesOrder(state: ErpState, id: string, reason: string, actor: string) {
  const order = find(state.salesOrders, id, 'Pedido')
  if (order.cancelledAt) throw new DomainError('Pedido já cancelado')
  if (order.planned || order.shipment) throw new DomainError('Pedido já planejado: o cancelamento passa pelo PCP')
  if (!reason.trim()) throw new DomainError('Informe o motivo do cancelamento')
  order.cancelledAt = now()
  order.cancelReason = reason.trim()
  log(state, 'Comercial', actor, `${order.id} cancelado: ${reason.trim()}`, order.id)
  return order
}

/* ---------- Assistência técnica ---------- */

export function createTechnicalOrder(
  state: ErpState,
  input: Pick<TechnicalServiceOrder, 'salesOrderId' | 'description'> & Partial<Pick<TechnicalServiceOrder, 'assetSerial' | 'channel' | 'contact'>>,
  actor: string,
) {
  if (!input.description.trim()) throw new DomainError('Descreva o problema relatado')
  const order = state.salesOrders.find(entry => entry.id === input.salesOrderId)
  if (!order) throw new DomainError('Escolha o pedido de origem')
  const coverage = warrantyCoverage(state, order)
  const warranty = coverage.covered
  const op = state.productionOrders.find(entry => entry.salesOrderId === order.id && entry.kind === 'Montagem')
  const technical: TechnicalServiceOrder = {
    id: `AT-${String(state.counters.AT = (state.counters.AT ?? 26018) + 1)}`, partnerId: order.customerId, productionOrderId: op?.id,
    warranty, chargeable: !warranty, status: 'Aberta', usedItemIds: [], parts: [], createdAt: now(), ...input,
  }
  state.technicalServiceOrders.unshift(technical)
  if (warranty && op) {
    const nc = { id: nextId(state, 'NC'), opId: op.id, itemId: op.itemId, quantity: 1, reason: `Reclamação de campo ${technical.id}: ${input.description}`, status: 'Aberta' as const, createdAt: now() }
    state.nonConformities.unshift(nc)
    technical.nonConformityId = nc.id
    log(state, 'Qualidade', actor, `${nc.id} aberta por reclamação de campo (${technical.id})`, order.id)
  }
  log(state, 'Assistência', actor, `${technical.id} aberto${warranty ? ' em garantia' : ' cobrável'} para ${order.id} (${coverage.reason})`, order.id, technical.id)
  return technical
}

export function scheduleTechnicalOrder(state: ErpState, id: string, technicianId: string, date: string, actor: string) {
  const technical = find(state.technicalServiceOrders, id, 'Chamado')
  if (['Concluída', 'Cancelada'].includes(technical.status)) throw new DomainError('Chamado encerrado')
  if (!technicianId || !date) throw new DomainError('Escolha técnico e data')
  technical.technicianId = technicianId
  technical.scheduledFor = date
  if (technical.status === 'Aberta') technical.status = 'Agendada'
  log(state, 'Assistência', actor, `Agendado para ${date.split('-').reverse().join('/')} com ${state.users.find(entry => entry.id === technicianId)?.name}`, undefined, id)
  return technical
}

export function updateTechnicalOrder(state: ErpState, id: string, patch: Partial<Pick<TechnicalServiceOrder, 'diagnosis' | 'report' | 'laborHours' | 'chargeable'>>, actor: string) {
  const technical = find(state.technicalServiceOrders, id, 'Chamado')
  if (['Concluída', 'Cancelada'].includes(technical.status)) throw new DomainError('Chamado encerrado')
  Object.assign(technical, patch)
  log(state, 'Assistência', actor, 'Registro técnico atualizado', undefined, id)
  return technical
}

export function addTechnicalPart(state: ErpState, id: string, itemId: string, quantity: number, actor: string) {
  const technical = find(state.technicalServiceOrders, id, 'Chamado')
  if (['Concluída', 'Cancelada'].includes(technical.status)) throw new DomainError('Chamado encerrado')
  if (quantity <= 0) throw new DomainError('Quantidade inválida')
  const item = getItem(state, itemId)
  assertUsable(item, 'consumo')
  technical.parts ??= []
  if (availableQty(state, itemId) >= quantity) {
    const lots = consumeStock(state, item, quantity)
    state.movements.unshift({ id: nextId(state, 'MV'), itemId, type: 'Saída', quantity: -quantity, reference: technical.id, at: now(), lots })
    technical.parts.push({ itemId, quantity, consumed: true })
    technical.usedItemIds.push(itemId)
    log(state, 'Assistência', actor, `${quantity} ${item.unit} de ${item.name} baixado do estoque`, undefined, id)
  } else {
    technical.parts.push({ itemId, quantity, consumed: false })
    const demand = createDemand(state, {
      kind: 'Material', itemId, description: `${item.name} para ${technical.id}`, quantity, origin: 'Assistência', originId: technical.id,
      neededBy: addDays(today(), 3), priority: 'Alta', assigneeRole: 'Compras',
    }, actor)
    technical.demandIds = [...(technical.demandIds ?? []), demand.id]
    technical.status = 'Aguardando peça'
    log(state, 'Assistência', actor, `Sem saldo de ${item.name}: ${demand.id} aberta para Compras`, undefined, id)
  }
  return technical
}

export function advanceTechnicalOrder(state: ErpState, id: string, actor: string) {
  const technical = find(state.technicalServiceOrders, id, 'Chamado')
  if (technical.status === 'Aberta') {
    technical.technicianId ??= state.users.find(entry => entry.role === 'Assistência')?.id
    technical.scheduledFor ??= addDays(today(), 1)
    technical.status = 'Agendada'
  } else if (technical.status === 'Agendada') {
    technical.status = 'Em execução'
  } else if (technical.status === 'Aguardando peça') {
    if (technical.parts?.some(entry => !entry.consumed)) throw new DomainError('Ainda há peças pendentes. Aguarde o atendimento da demanda.')
    technical.status = 'Em execução'
  } else if (technical.status === 'Em execução') {
    if (technical.parts?.some(entry => !entry.consumed)) throw new DomainError('Há peças pendentes para este chamado')
    technical.report ||= 'Produto testado, reaperto realizado e funcionamento validado.'
    technical.status = 'Concluída'
    if (technical.chargeable) {
      const visit = fieldVisitService(state)
      const parts = (technical.parts ?? []).reduce((sum, part) => sum + getItem(state, part.itemId).cost * part.quantity * 1.3, 0)
      const labor = (technical.laborHours ?? 0) * 120
      technical.chargeAmount = Math.round((visit?.price ?? 480) + parts + labor)
      addSyncLog(state, { entity: 'Cobrança de assistência', reference: technical.id, direction: 'Thalamus → Omie', status: 'pendente', message: `Cobrança de ${money(technical.chargeAmount)} enviada ao Omie para faturar` })
    }
    if (technical.nonConformityId) {
      const nc = state.nonConformities.find(entry => entry.id === technical.nonConformityId)
      if (nc && nc.status === 'Aberta') nc.status = 'Em análise'
    }
  } else throw new DomainError('O chamado não pode avançar')
  log(state, 'Assistência', actor, `${technical.id}: ${technical.status}`, technical.salesOrderId, technical.id)
  return technical
}

export function cancelTechnicalOrder(state: ErpState, id: string, reason: string, actor: string) {
  const technical = find(state.technicalServiceOrders, id, 'Chamado')
  if (!reason.trim()) throw new DomainError('Informe o motivo')
  if (technical.status === 'Concluída') throw new DomainError('Chamado concluído não pode ser cancelado')
  technical.status = 'Cancelada'
  technical.report = reason
  log(state, 'Assistência', actor, `${technical.id} cancelado: ${reason}`, undefined, id)
  return technical
}

/* ---------- Projetos ---------- */

const MILESTONE_TEMPLATES: Record<Project['kind'], string[]> = {
  'Produto novo': ['Requisitos aprovados', 'Desenho e estrutura', 'Protótipo funcional', 'Validação em campo', 'Liberação da revisão'],
  Molde: ['Especificação do molde', 'Aprovação do ferramental', 'Try-out', 'Aprovação de amostras'],
  Melhoria: ['Medição atual', 'Plano de ação', 'Implantação', 'Verificação do resultado'],
  Cliente: ['Kick-off com cliente', 'Amostra aprovada', 'Primeiro lote entregue'],
}

export function createProject(
  state: ErpState,
  input: Pick<Project, 'name' | 'kind' | 'ownerId' | 'startDate' | 'endDate'> & Partial<Pick<Project, 'partnerId' | 'description' | 'itemId' | 'opportunityId' | 'scope' | 'priority'>> & { budget?: number },
  actor: string,
) {
  if (!input.name.trim()) throw new DomainError('Dê um nome ao projeto')
  if (input.endDate < input.startDate) throw new DomainError('A data final deve ser após o início')
  const { budget, ...data } = input
  const titles = MILESTONE_TEMPLATES[input.kind]
  const span = Math.max(1, (new Date(input.endDate).getTime() - new Date(input.startDate).getTime()) / 86400000)
  const project: Project = {
    id: `PRJ-26-${String(state.counters.PRJ = (state.counters.PRJ ?? 14) + 1).padStart(3, '0')}`, status: 'Planejado', memberIds: [input.ownerId], risks: [], ...data,
    milestones: titles.map((title, index) => ({ id: nextId(state, 'MS'), title, dueDate: addDays(input.startDate, Math.round(span * (index + 1) / titles.length)), done: false, ownerId: input.ownerId })),
  }
  state.projects.unshift(project)
  log(state, 'Projetos', actor, `Projeto criado com ${project.milestones.length} marcos`, undefined, project.id)
  if (budget && budget > 0) {
    const owner = state.users.find(entry => entry.id === input.ownerId)
    const sector = state.sectors.find(entry => owner?.sector.includes(entry.name.split(' ')[0]))
    const year = input.startDate.slice(0, 4)
    const period = input.startDate.slice(0, 7)
    const current = budgetDomain.allocationOf(state, 'BC-PD', year)
    const tenantId = budgetDomain.categoryOf(state, 'BC-PD').tenantId
    const allocation = budgetDomain.setBudget(state, tenantId, 'BC-PD', year, (current?.amount ?? 0) + budget, `Projeto ${project.id}`, actor, 'Financeiro')
    project.budgetId = allocation.id
    budgetDomain.upsertForecast(state, {
      categoryId: 'BC-PD', period, amount: budget, sourceModule: 'Projetos', sourceType: project.kind,
      sourceId: project.id, description: project.name, projectId: project.id, sectorId: sector?.id,
    }, actor)
  }
  return project
}

export function addMilestone(state: ErpState, projectId: string, title: string, dueDate: string, actor: string) {
  const project = find(state.projects, projectId, 'Projeto')
  if (!title.trim() || !dueDate) throw new DomainError('Informe título e data do marco')
  project.milestones.push({ id: nextId(state, 'MS'), title, dueDate, done: false, ownerId: project.ownerId })
  project.milestones.sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  if (project.status === 'Concluído') project.status = 'Em andamento'
  log(state, 'Projetos', actor, `Marco adicionado: ${title}`, undefined, projectId)
  return project
}

export function toggleMilestone(state: ErpState, projectId: string, milestoneId: string, actor: string) {
  const project = find(state.projects, projectId, 'Projeto')
  const milestone = find(project.milestones, milestoneId, 'Marco')
  if (project.status === 'Cancelado') throw new DomainError('Projeto cancelado')
  milestone.done = !milestone.done
  milestone.doneAt = milestone.done ? now() : undefined
  if (project.milestones.every(entry => entry.done)) project.status = 'Concluído'
  else project.status = 'Em andamento'
  log(state, 'Projetos', actor, `${milestone.title} ${milestone.done ? 'concluído' : 'reaberto'}`, undefined, project.id)
  if (project.status === 'Concluído' && project.itemId) {
    const draft = state.productRevisions.find(entry => entry.itemId === project.itemId && entry.status === 'Rascunho')
    if (draft) log(state, 'Projetos', actor, `Projeto concluído: revisão ${draft.code} pronta para liberação`, undefined, project.itemId)
  }
  return project
}

export function setProjectStatus(state: ErpState, id: string, status: Project['status'], actor: string) {
  const project = find(state.projects, id, 'Projeto')
  if (status === 'Concluído' && project.milestones.some(entry => !entry.done)) throw new DomainError('Conclua todos os marcos antes de encerrar')
  project.status = status
  log(state, 'Projetos', actor, `Status alterado para ${status}`, undefined, id)
  return project
}

/** Resultado e entregáveis do projeto. No P&D, é o que a Engenharia decidiu sobre o item avaliado. */
export function recordProjectResult(state: ErpState, id: string, result: string, actor: string) {
  const project = find(state.projects, id, 'Projeto')
  if (!result.trim()) throw new DomainError('Descreva o resultado')
  project.result = result.trim()
  log(state, 'Projetos', actor, `Resultado registrado: ${result.trim()}`, undefined, id)
  return project
}

export function addProjectRisk(state: ErpState, id: string, risk: string, actor: string) {
  const project = find(state.projects, id, 'Projeto')
  if (!risk.trim()) throw new DomainError('Descreva o risco')
  project.risks = [...(project.risks ?? []), risk]
  log(state, 'Projetos', actor, `Risco registrado: ${risk}`, undefined, id)
  return project
}

/* ---------- Cadastros ---------- */

const AREA_SECTOR: Record<string, string> = {
  Almoxarifado: 'Suprimentos', Planejamento: 'Operações', Produção: 'Operações', Injeção: 'Operações', Montagem: 'Operações',
  Qualidade: 'Operações', Logística: 'Operações', Manutenção: 'Serviços', 'Assistência técnica': 'Serviços',
}

/** Setor do organograma ao qual a área de trabalho da pessoa pertence. */
export function sectorOf(state: ErpState, user: Pick<User, 'sector'>) {
  const name = AREA_SECTOR[user.sector] ?? user.sector
  return state.sectors.find(entry => entry.name === name)
}

function knownShift(state: ErpState, name: string) {
  if (!name.trim()) return ''
  const found = state.shifts.find(entry => entry.name.trim().toLocaleLowerCase('pt-BR') === name.trim().toLocaleLowerCase('pt-BR'))
  if (!found) throw new DomainError('Cadastre o turno antes de usar')
  return found.name
}

export function createUser(state: ErpState, input: Pick<User, 'name' | 'role' | 'sector' | 'shift'> & Partial<Pick<User, 'email' | 'positionId'>>, actor: string) {
  if (!input.name.trim()) throw new DomainError('Informe o nome')
  if (input.email && state.users.some(entry => entry.email === input.email)) throw new DomainError('E-mail já utilizado')
  const user: User = { id: `u${String(state.counters.U = (state.counters.U ?? 15) + 1)}`, pin: String(1000 + (state.counters.U * 37) % 9000), active: true, ...input, shift: knownShift(state, input.shift) }
  state.users.push(user)
  log(state, 'Pessoas', actor, `${user.name} cadastrado como ${user.role}`, undefined, user.id)
  return user
}

export function updateUser(state: ErpState, id: string, patch: Partial<Pick<User, 'role' | 'sector' | 'shift' | 'positionId' | 'email' | 'active'>>, actor: string) {
  const user = find(state.users, id, 'Pessoa')
  if (patch.shift !== undefined) patch = { ...patch, shift: knownShift(state, patch.shift) }
  const changes = Object.entries(patch).filter(([key, value]) => user[key as keyof User] !== value).map(([key]) => key)
  Object.assign(user, patch)
  if (changes.length) log(state, 'Pessoas', actor, `Cadastro atualizado (${changes.join(', ')})`, undefined, id)
  return user
}

export function createAsset(state: ErpState, input: Omit<Asset, 'id' | 'shots'>, actor: string) {
  if (!input.name.trim()) throw new DomainError('Informe o nome do ativo')
  if (input.resourceId) assertResourceChoice(state, input.resourceId)
  const asset: Asset = { id: `at-${String(state.counters.ATV = (state.counters.ATV ?? 0) + 1)}`, shots: input.kind === 'Molde' ? 0 : undefined, status: 'Operando', ...input }
  state.assets.push(asset)
  log(state, 'Ativos', actor, `${asset.name} cadastrado`, undefined, asset.id)
  return asset
}

export function updateAsset(state: ErpState, id: string, patch: Partial<Omit<Asset, 'id'>>, actor: string) {
  const asset = find(state.assets, id, 'Ativo')
  if (patch.resourceId && patch.resourceId !== asset.resourceId) assertResourceChoice(state, patch.resourceId)
  if (patch.facilityId !== undefined && patch.facilityId !== asset.facilityId) throw new DomainError('A localização muda só por movimentação concluída')
  if (patch.status && patch.status !== asset.status && (['Locado', 'Baixado'].includes(patch.status) || ['Locado', 'Baixado'].includes(asset.status ?? ''))) {
    throw new DomainError('Locado e Baixado mudam pelo contrato de locação ou pela movimentação de baixa')
  }
  Object.assign(asset, patch)
  log(state, 'Ativos', actor, 'Cadastro do ativo atualizado', undefined, id)
  return asset
}

/* ---------- Engenharia ---------- */

/**
 * Libera a versão de estrutura e roteiro junto com a publicação do produto: a anterior ganha fim de vigência
 * e fica guardada; OPs novas passam a usar esta. Quem publica é quem tem a permissão; não há segundo aprovador.
 */
export function releaseRevision(state: ErpState, revisionId: string, actor: string, validFrom = today()) {
  const revision = find(state.productRevisions, revisionId, 'Revisão')
  if (revision.status !== 'Rascunho') throw new DomainError('Só uma versão em rascunho pode ser liberada')
  if (revision.lines && !revision.lines.length) throw new DomainError('A versão precisa ter ao menos um componente')
  const owner = state.items.find(entry => entry.id === revision.itemId)
  if (revision.routing && !revision.routing.length && owner && hasRouting(owner) && owner.type === '04') throw new DomainError('A versão precisa de ao menos uma operação no roteiro')
  if (validFrom < today()) throw new DomainError('A vigência não pode começar no passado')
  if (state.productRevisions.some(entry => entry.itemId === revision.itemId && entry.status === 'Liberada' && (entry.validFrom ?? '') > today())) {
    throw new DomainError('Já existe uma versão programada para vigorar. Aguarde a vigência ou ajuste aquela versão')
  }
  for (const entry of state.productRevisions.filter(entry => entry.itemId === revision.itemId && entry.status === 'Liberada')) entry.validTo = addDays(validFrom, -1)
  revision.status = 'Liberada'
  revision.releasedAt = now()
  revision.releasedBy = actor
  revision.validFrom = validFrom
  const item = getItem(state, revision.itemId)
  applyDueRevisions(state)
  item.status = 'Liberado'
  if (item.catalog) {
    item.catalog.version += 1
    item.catalog.updatedAt = now()
    item.catalog.updatedBy = actor
    item.catalog.audit.unshift({ at: now(), actor, text: `Estrutura versão ${revision.code} liberada, vigente a partir de ${validFrom.split('-').reverse().join('/')}`, version: item.catalog.version, field: 'Estrutura', from: '', to: `Versão ${revision.code} desde ${validFrom}` })
  }
  log(state, 'Engenharia', actor, `${item.code}: revisão ${revision.code} liberada`, undefined, item.id)
  return revision
}

/* ---------- Tarefas ---------- */

/**
 * Tarefa de uma área, derivada do estado. `type` é o tipo da coluna Tipo de Minhas tarefas; `responsible` é a pessoa
 * ou o setor que faz; `source` é o código do registro de origem e `entity`, o cliente ou a entidade ligada a ele.
 */
export interface DerivedTask {
  id: string
  title: string
  detail: string
  to: string
  record?: { kind: string; id: string }
  type: string
  responsible: string
  source: string
  entity: string
  due?: string
  /** Ação que se resolve na própria Minhas tarefas. */
  action?: 'ciente'
}

/**
 * Tarefas de outras áreas para o perfil (Admin e Gestor veem todas). As ações do CRM não entram aqui:
 * Minhas tarefas lê as ações das oportunidades por `taskRows`, com evidência e situação.
 */
export function tasksForRole(state: ErpState, role: Role, userId = '') {
  const tasks: DerivedTask[] = []
  const is = (...roles: Role[]) => hasFullAccess(role) || roles.includes(role)
  const partnerName = (id: string) => state.partners.find(entry => entry.id === id)?.name ?? state.customers.find(entry => entry.id === id)?.name ?? id
  const itemName = (id: string) => state.items.find(entry => entry.id === id)?.name ?? id
  const userName = (id?: string) => state.users.find(entry => entry.id === id)?.name ?? '—'
  const push = (task: DerivedTask) => tasks.push(task)
  if (is('Comercial')) {
    for (const entry of state.proposals.filter(item => item.status === 'Enviada' && item.validUntil <= addDays(today(), 3))) {
      push({ id: entry.id, title: `${entry.rootId ?? entry.id} vence em breve: cobrar retorno do cliente`, detail: 'Cobrar retorno do cliente', to: `/pedidos/proposta/${entry.id}`, record: { kind: 'proposal', id: entry.id }, type: 'Proposta', responsible: 'Comercial', source: entry.rootId ?? entry.id, entity: partnerName(entry.partnerId), due: entry.validUntil })
    }
    for (const entry of state.salesOrders.filter(item => salesOrderStatus(state, item) === 'Aguardando análise')) {
      push({ id: `${entry.id}-analise`, title: `Confirmar ${entry.id}`, detail: 'Pedido do Thalamus aguardando análise técnica e comercial', to: '/pedidos', type: 'Pedido', responsible: 'Comercial', source: entry.id, entity: partnerName(entry.customerId), due: entry.promisedDate })
    }
  }
  if (hasFullAccess(role)) {
    for (const entry of state.proposals.filter(item => item.status === 'Em aprovação')) {
      push({ id: `${entry.id}-desconto`, title: `Aprovar desconto de ${entry.discount}%`, detail: `${entry.discount}% pedido por ${entry.approvalRequestedBy ?? '—'}`, to: `/crm/oportunidade/${entry.opportunityId}`, record: { kind: 'proposal', id: entry.id }, type: 'Aprovação', responsible: 'Gestão', source: entry.rootId ?? entry.id, entity: partnerName(entry.partnerId) })
    }
    for (const entry of state.projectRequests.filter(item => item.status === 'Em análise')) {
      const opportunity = state.opportunities.find(item => item.id === entry.opportunityId)
      push({ id: entry.id, title: `Avaliar projeto: ${entry.title}`, detail: `Pedido por ${entry.requestedBy} em ${entry.opportunityId}`, to: '/projetos', type: 'Aprovação', responsible: 'Gestão', source: entry.id, entity: opportunity ? partnerName(opportunity.partnerId) : entry.opportunityId, due: entry.deadline })
    }
  }
  if (is('PCP')) {
    for (const order of state.salesOrders.filter(entry => !entry.cancelledAt && orderStage(state, entry) === 'Entrada' && salesOrderStatus(state, entry) !== 'Aguardando análise')) {
      push({ id: `plan-${order.id}`, title: `Planejar ${order.id}`, detail: `${order.quantity} ${itemName(order.itemId)}`, to: '/planejamento', type: 'Planejamento', responsible: 'PCP', source: order.id, entity: partnerName(order.customerId), due: order.promisedDate })
    }
  }
  if (is('Compras')) {
    for (const entry of state.demands.filter(item => item.status === 'Aberta' && item.assigneeRole === 'Compras')) push({ id: entry.id, title: `Atender ${entry.description}`, detail: entry.description, to: '/demandas', record: { kind: 'demand', id: entry.id }, type: 'Compra', responsible: 'Compras', source: entry.id, entity: entry.originId ?? entry.origin, due: entry.neededBy })
    for (const entry of state.purchaseOrders.filter(item => item.status === 'Aguardando aprovação')) push({ id: entry.id, title: `Aprovar ${entry.id}`, detail: 'Pedido aguardando alçada', to: '/compras', record: { kind: 'purchase', id: entry.id }, type: 'Aprovação', responsible: 'Gestão', source: entry.id, entity: partnerName(entry.supplierId), due: entry.promisedDate })
    for (const entry of state.receipts.filter(item => item.status === 'Bloqueado')) push({ id: entry.id, title: `Decidir recebimento bloqueado`, detail: `${entry.check}: ${entry.received - entry.accepted} ${getItem(state, entry.itemId).unit} de ${getItem(state, entry.itemId).name} · ${entry.purchaseOrderId}`, to: '/recebimento', type: 'Recebimento', responsible: 'Compras', source: entry.id, entity: partnerName(entry.supplierId) })
    for (const req of state.requisitions.filter(entry => entry.status === 'Solicitada' || entry.status === 'Aprovada')) {
      push({ id: req.id, title: req.status === 'Solicitada' ? `Cotar ${itemName(req.itemId)}` : `Emitir o pedido de ${itemName(req.itemId)} no Omie`, detail: req.origin, to: '/compras', type: 'Compra', responsible: 'Compras', source: req.id, entity: req.origin, due: req.neededBy })
    }
  }
  if (hasFullAccess(role)) {
    for (const req of state.requisitions.filter(entry => entry.status === 'Em cotação')) push({ id: `${req.id}-aprovar`, title: `Aprovar a compra de ${itemName(req.itemId)}`, detail: req.origin, to: '/compras', type: 'Aprovação', responsible: 'Gestão', source: req.id, entity: req.supplier || req.origin, due: req.neededBy })
  }
  if (is('Almoxarifado')) {
    for (const entry of state.demands.filter(item => item.status === 'Aberta' && item.assigneeRole === 'Almoxarifado')) push({ id: entry.id, title: `Separar ${entry.description}`, detail: entry.description, to: '/demandas', record: { kind: 'demand', id: entry.id }, type: 'Separação', responsible: 'Almoxarifado', source: entry.id, entity: entry.originId ?? entry.origin, due: entry.neededBy })
    for (const entry of state.purchaseOrders.filter(item => (item.status === 'Aprovado' || item.status === 'Recebido parcial') && openToReceive(state, item) > 0)) push({ id: `${entry.id}-rec`, title: `Receber ${openToReceive(state, entry)} ${getItem(state, entry.itemId).unit} de ${getItem(state, entry.itemId).name}`, detail: entry.id, to: '/recebimento', type: 'Recebimento', responsible: 'Almoxarifado', source: entry.id, entity: partnerName(entry.supplierId), due: entry.promisedDate })
    for (const op of state.productionOrders.filter(entry => entry.status === 'Planejada')) push({ id: `pick-${op.id}`, title: `Separar o kit de ${itemName(op.itemId)}`, detail: `${op.quantity} un.`, to: '/estoque', type: 'Separação', responsible: 'Almoxarifado', source: op.id, entity: op.salesOrderId ?? '—', due: op.dueDate })
  }
  if (is('Líder de produção')) {
    for (const alert of state.alerts.filter(entry => !entry.resolved)) push({ id: alert.id, title: alert.message, detail: alert.operator, to: '/injecao', type: 'Produção', responsible: 'Líder de produção', source: alert.id, entity: state.resources.find(entry => entry.id === alert.resourceId)?.name ?? alert.resourceId, due: alert.at?.slice(0, 10) })
    for (const op of state.productionOrders) {
      const paused = op.operations.find(operation => operation.status === 'Pausada')
      if (paused) push({ id: `pause-${op.id}`, title: `Operação parada: ${paused.pauseReason}`, detail: paused.name, to: '/injecao', type: 'Produção', responsible: 'Líder de produção', source: op.id, entity: itemName(op.itemId), due: today() })
    }
  }
  if (is('Qualidade')) {
    const initialDone = (opId: string) => state.inspections.some(entry => entry.opId === opId && entry.stage === 'Inicial' && entry.decision !== 'Reprovada')
    for (const op of state.productionOrders.filter(entry => entry.kind === 'Montagem' && entry.status === 'Em produção' && !initialDone(entry.id))) push({ id: `insp-ini-${op.id}`, title: `Inspeção inicial de ${itemName(op.itemId)}`, detail: `${op.quantity} un.`, to: '/qualidade', type: 'Qualidade', responsible: 'Qualidade', source: op.id, entity: op.salesOrderId || 'Produção para estoque', due: today() })
    for (const op of state.productionOrders.filter(entry => entry.status === 'Inspeção')) push({ id: `insp-${op.id}`, title: `Inspeção final de ${itemName(op.itemId)}`, detail: `${op.quantity} un.`, to: '/qualidade', type: 'Qualidade', responsible: 'Qualidade', source: op.id, entity: op.salesOrderId || 'Produção para estoque', due: today() })
    for (const nc of state.nonConformities.filter(entry => entry.status === 'Aberta')) push({ id: nc.id, title: `Analisar ${nc.reason}`, detail: `${nc.quantity} un.`, to: '/qualidade', type: 'Qualidade', responsible: 'Qualidade', source: nc.id, entity: nc.opId })
  }
  if (is('Expedição')) {
    for (const dispatch of state.dispatches.filter(entry => !entry.collectedAt)) {
      push({ id: `coleta-${dispatch.id}`, title: 'Registrar coleta', detail: `${dispatch.id} · ${dispatch.carrier}`, to: '/expedicao', type: 'Expedição', responsible: 'Expedição', source: dispatch.salesOrderId, entity: partnerName(dispatch.partnerId), due: dispatch.collectionForecast })
    }
    for (const order of state.salesOrders.filter(entry => !entry.cancelledAt && entry.shipment?.status === 'Aguardando conferência')) {
      push({ id: `ship-${order.id}`, title: 'Embalar os produtos com saldo', detail: order.proposalId ?? order.id, to: '/expedicao', type: 'Expedição', responsible: 'Expedição', source: order.id, entity: partnerName(order.customerId), due: order.promisedDate })
    }
  }
  if (is('Manutenção')) {
    for (const order of state.maintenanceOrders.filter(entry => entry.status !== 'Concluída')) push({ id: order.id, title: order.description, detail: order.type, to: '/manutencao', type: 'Manutenção', responsible: 'Manutenção', source: order.id, entity: state.assets.find(asset => asset.id === order.assetId)?.name ?? order.assetId })
  }
  if (is('Assistência')) {
    for (const entry of state.technicalServiceOrders.filter(item => !['Concluída', 'Cancelada'].includes(item.status))) push({ id: entry.id, title: entry.description, detail: entry.status, to: '/assistencia', record: { kind: 'technical', id: entry.id }, type: 'Assistência', responsible: entry.technicianId ? userName(entry.technicianId) : 'Assistência', source: entry.id, entity: partnerName(entry.partnerId), due: entry.scheduledFor })
  }
  if (is('Engenharia')) {
    for (const entry of (state.revisionRequests ?? []).filter(item => item.status === 'Em avaliação')) {
      push({ id: `${entry.id}-direcionar`, title: `Direcionar ${entry.id}: ${entry.title}`, detail: `${entry.origin} · ${entry.originCode}`, to: `/revisoes/${entry.id}`, type: 'Revisão', responsible: 'Engenharia', source: entry.id, entity: entry.originCode, due: entry.deadline })
    }
    for (const item of state.items.filter(entry => !entry.catalog?.deletedAt && (entry.catalog?.lifecycle === 'Em criação ou revisão' || entry.draft))) {
      const target = item.draft ?? item
      if (target.catalog?.revisionOrigin?.kind === 'ECO') continue
      push({ id: `${item.id}-publicar`, title: item.draft ? `Publicar a revisão de ${item.name}` : `Concluir o cadastro de ${item.name}`, detail: item.draft ? `Versão v${target.catalog?.publishedVersion ?? 0} em revisão` : 'Produto em criação', to: `/produtos/item/${item.id}`, type: 'Cadastro', responsible: 'Engenharia', source: item.code, entity: item.name })
    }
  }
  for (const entry of (state.revisionRequests ?? []).filter(item => item.status === 'Em andamento')) {
    for (const [index, task] of entry.tasks.entries()) {
      if (task.status === 'Concluído') continue
      if (!hasFullAccess(role) && !(userId && task.responsibleId === userId)) continue
      push({ id: `${entry.id}-${task.id}`, title: `Tarefa ${index + 1}: ${task.description}`, detail: `${entry.title}${task.end && task.end < today() ? ' · atrasada' : ''}`, to: `/revisoes/${entry.id}`, type: 'Revisão', responsible: task.responsibleName ?? '—', source: entry.id, entity: entry.originCode, due: task.end })
    }
  }
  for (const project of state.projects.filter(item => item.status === 'Em andamento' || item.status === 'Planejado')) {
    const owner = state.users.find(entry => entry.id === project.ownerId)
    if (!hasFullAccess(role) && owner?.role !== role) continue
    for (const milestone of project.milestones.filter(item => !item.done && item.dueDate <= addDays(today(), 7))) {
      push({ id: `${project.id}-${milestone.id}`, title: milestone.title, detail: `${project.name} · ${milestone.dueDate < today() ? 'atrasado' : 'esta semana'}`, to: '/projetos', record: { kind: 'project', id: project.id }, type: 'Projeto', responsible: owner?.name ?? 'Projetos', source: project.id, entity: project.partnerId ? partnerName(project.partnerId) : project.name, due: milestone.dueDate })
    }
  }
  for (const alert of state.budgetAlerts.filter(item => item.status === 'Aberto' && (is('Financeiro') || (Boolean(userId) && (item.notifiedUserIds ?? []).includes(userId))))) {
    const allocation = budgetDomain.allocationOf(state, alert.categoryId, alert.period)
    const category = state.budgetCategories.find(entry => entry.id === alert.categoryId)
    push({
      id: alert.id, title: alert.kind === 'Bloqueio' ? 'Lançamento retido por saldo' : `Orçamento em alerta · ${alert.period}`, detail: `${alert.message} O ciente fica em Minhas tarefas e no sino.`, to: '/orcamentos',
      record: allocation ? { kind: 'budget', id: allocation.id } : undefined, type: 'Orçamento', responsible: (alert.notifiedUserIds ?? []).includes(userId) ? userName(userId) : 'Financeiro',
      source: category?.code ?? alert.categoryId, entity: category?.name ?? alert.categoryId, action: alert.kind === 'Alerta' ? 'ciente' : undefined,
    })
  }
  for (const entry of state.budgetExceptions.filter(item => item.status === 'Pendente' && budgetDomain.canDecide(item, role))) {
    const title = entry.kind === 'Saldo excedido' ? `Liberar ${entry.sourceId} acima do saldo` : entry.kind === 'Sem vínculo' ? 'Vincular nota sem origem' : `Pagamento retido · ${entry.kind}`
    const detail = entry.kind === 'Saldo excedido' ? `${entry.description} A decisão fica no sino.` : entry.kind === 'Sem vínculo' ? `${entry.description} O vínculo é feito em Ações.` : entry.description
    push({ id: entry.id, title, detail, to: '/orcamentos', type: 'Aprovação', responsible: 'Financeiro', source: entry.sourceId ?? entry.id, entity: entry.description })
  }
  return tasks
}
