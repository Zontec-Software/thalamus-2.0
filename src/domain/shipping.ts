import type { Dispatch, DispatchLine, Item, ProductionOrder, Proposal, SalesOrder, Shipment, SyncLog } from '../types/domain'
import {
  DEFAULT_TENANT, DomainError, addBusinessDays, addMovement, addSyncLog, consumeStock, getItem, getOrder, log, nextId, now, omieBlock, today,
  type ErpState,
} from './engine'
import { advanceProposalStage } from './enterprise'
import { assertShipmentCarrier } from './partners'

/*
 * Expedição (Operações).
 * O pedido entra na Expedição quando o planejamento cobriu todas as linhas (OP ou estoque reservado).
 * A linha fica pronta quando o saldo reservado para ela (planejamento ou OP aprovada na qualidade) chega à quantidade.
 * Embalar junta as linhas prontas num embarque; o pedido com linha ainda sem saldo embarca em parcial
 * e o restante continua em Para embalagem. A coleta baixa o estoque e pede a nota ao Omie, que é dono dela.
 */

export type ShippingStatus = 'Para embalagem' | 'Aguardando coleta' | 'Coletada'
export const SHIPPING_STATUSES: ShippingStatus[] = ['Coletada', 'Aguardando coleta', 'Para embalagem']

const round = (value: number) => Math.round(value * 1000) / 1000

/** Linha que sai fisicamente: serviço e kit virtual não embarcam (o kit já veio explodido em componentes). */
export const shippable = (item: Item) => !item.catalog || (item.catalog.nature !== 'Serviço' && item.catalog.nature !== 'Kit virtual')

export interface ShippingLine {
  lineId: string
  itemId: string
  quantity: number
  /** Saldo segurado para a linha: reserva do planejamento mais o que a qualidade aprovou das OPs dela. */
  reserved: number
  opIds: string[]
  fromStock: boolean
  /** Coberta pelo planejamento: tem OP ou reserva que basta. */
  covered: boolean
  ready: boolean
  dispatchId?: string
  collected: boolean
}

function orderLines(order: SalesOrder) {
  return order.lines?.length ? order.lines : [{ itemId: order.itemId, quantity: order.quantity, unitPrice: 0 }]
}

/** OPs da linha: as do planejamento que a juntaram ou, na OP antiga, a montagem do pedido com o mesmo produto. */
function lineOps(state: ErpState, order: SalesOrder, lineId: string, itemId: string): ProductionOrder[] {
  return state.productionOrders.filter(op => op.planLines?.length
    ? op.planLines.some(line => line.lineId === lineId)
    : op.kind === 'Montagem' && op.itemId === itemId && (op.salesOrderId === order.id || op.salesOrderIds?.includes(order.id)))
}

/** Quanto a OP fabrica para a linha. */
function opShare(op: ProductionOrder, lineId: string) {
  return op.planLines?.find(line => line.lineId === lineId)?.produce ?? op.quantity
}

export function dispatchOfLine(state: ErpState, lineId: string): Dispatch | undefined {
  return state.dispatches.find(dispatch => dispatch.lines.some(line => line.lineId === lineId))
}

/** Linhas do pedido que embarcam, com a cobertura e a prontidão de cada uma. */
export function shippingLines(state: ErpState, order: SalesOrder): ShippingLine[] {
  const rows: ShippingLine[] = []
  orderLines(order).forEach((line, index) => {
    // Linha de serviço não embarca: vai ao Omie como serviço e a NFS-e é dele.
    if ('isService' in line && line.isService) return
    const item = state.items.find(entry => entry.id === line.itemId)
    if (!item || !shippable(item)) return
    const lineId = `${order.id}#${index}`
    const reserved = state.planningReservations.find(entry => entry.lineId === lineId)?.quantity ?? 0
    const ops = lineOps(state, order, lineId, item.id)
    const planned = ops.reduce((sum, op) => sum + opShare(op, lineId), 0)
    const dispatch = dispatchOfLine(state, lineId)
    rows.push({
      lineId, itemId: item.id, quantity: line.quantity, reserved, opIds: ops.map(op => op.id),
      fromStock: planned < line.quantity, covered: ops.length > 0 || reserved >= line.quantity,
      ready: reserved >= line.quantity, dispatchId: dispatch?.id, collected: Boolean(dispatch?.collectedAt),
    })
  })
  return rows
}

/** Todas as linhas do pedido viraram OP ou têm estoque reservado: o planejamento terminou. */
export function planningComplete(state: ErpState, order: SalesOrder): boolean {
  const lines = shippingLines(state, order)
  return lines.length > 0 && lines.every(line => line.covered)
}

const proposalOf = (state: ErpState, order: SalesOrder): Proposal | undefined =>
  state.proposals.find(entry => entry.id === order.proposalId) ?? state.proposals.find(entry => entry.salesOrderId === order.id && entry.status !== 'Cancelada')

/** O pedido está na Expedição: planejamento completo ou embarque já feito, e não cancelado. */
export function inShipping(state: ErpState, order: SalesOrder): boolean {
  if (order.cancelledAt) return false
  return state.dispatches.some(dispatch => dispatch.salesOrderId === order.id) || planningComplete(state, order)
}

/**
 * Resumo do embarque no pedido, lido pelo fluxo, pelo Comercial e pela garantia.
 * Abre quando há embarque ou quando tudo o que falta embarcar está pronto; Entregue não volta.
 */
export function syncOrderShipment(state: ErpState, order: SalesOrder) {
  const lines = shippingLines(state, order)
  const dispatches = state.dispatches.filter(dispatch => dispatch.salesOrderId === order.id)
  if (order.shipment?.status === 'Entregue') {
    const invoices = dispatches.map(dispatch => dispatch.invoice).filter(Boolean)
    if (invoices.length) order.shipment.invoice = invoices.join(', ')
    return
  }
  const pending = lines.filter(line => !line.dispatchId)
  if (!dispatches.length && (!lines.length || pending.some(line => !line.ready))) return
  const carrier = dispatches[0]?.carrier ?? order.transport?.carrier ?? 'A definir'
  const quantity = lines.reduce((sum, line) => sum + line.quantity, 0)
  const base: Shipment = { ...(order.shipment ?? { volumes: Math.max(1, Math.ceil(quantity / 12)) }), carrier, status: 'Aguardando conferência' }
  const allCollected = !pending.length && dispatches.every(dispatch => dispatch.collectedAt)
  if (pending.length) base.status = 'Aguardando conferência'
  else if (!allCollected) base.status = 'Conferido'
  else if (dispatches.every(dispatch => dispatch.invoice)) base.status = 'Faturado'
  else base.status = 'Expedido'
  const collected = dispatches.map(dispatch => dispatch.collectedAt).filter((value): value is string => Boolean(value)).sort()
  if (allCollected) base.shippedAt = collected.at(-1)
  const invoices = dispatches.map(dispatch => dispatch.invoice).filter((value): value is string => Boolean(value))
  if (invoices.length) base.invoice = invoices.join(', ')
  order.shipment = base
}

/* ---------- Cartões da tela ---------- */

export interface ShippingCardItem {
  lineId: string
  itemId: string
  quantity: number
  ready: boolean
  opIds: string[]
  fromStock: boolean
  lot?: string
}

export type ShippingTone = 'embalada' | 'completa' | 'pendente'

export interface ShippingCard {
  /** Id do embarque, ou `pendente:<pedido>` para as linhas ainda não embaladas. */
  key: string
  dispatchId?: string
  salesOrderId: string
  proposalId?: string
  /** Número que a tela mostra: a proposta ou, sem proposta, o pedido. */
  number: string
  partnerId: string
  companyId?: string
  status: ShippingStatus
  items: ShippingCardItem[]
  carrier: string
  /** Dia da saída no quadro: coleta feita, prevista ou estimada (dia útil). */
  departure: string
  /** Saída prevista já passou sem coleta: o cartão fica no dia de hoje. */
  late: boolean
  partial: boolean
  packedAt?: string
  collectionForecast?: string
  collectedAt?: string
  invoice?: string
  invoiceAt?: string
  weightKg?: number
  /** Soma do peso unitário dos produtos do cartão (kg), do cadastro. */
  unitWeightKg: number
  /** Volume do cadastro (m³) × quantidade. */
  volumeM3: number
  tone: ShippingTone
}

/** Sábado e domingo vão para a sexta anterior. */
export function previousWeekday(date: string) {
  const value = new Date(`${date}T12:00:00`)
  while (value.getDay() === 0 || value.getDay() === 6) value.setDate(value.getDate() - 1)
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

function measures(state: ErpState, items: { itemId: string; quantity: number }[]) {
  let unitWeightKg = 0
  let volumeM3 = 0
  for (const entry of items) {
    const catalog = state.items.find(item => item.id === entry.itemId)?.catalog
    if (!catalog) continue
    unitWeightKg += catalog.grossWeightKg || catalog.weightKg || 0
    volumeM3 += (catalog.lengthCm * catalog.widthCm * catalog.heightCm) / 1_000_000 * entry.quantity
  }
  return { unitWeightKg: round(unitWeightKg), volumeM3: round(volumeM3) }
}

/** Cartões do quadro: um por embarque e um por pedido com linhas ainda não embaladas. */
export function shippingCards(state: ErpState, reference = today()): ShippingCard[] {
  const cards: ShippingCard[] = []
  for (const order of state.salesOrders) {
    if (!inShipping(state, order)) continue
    const proposal = proposalOf(state, order)
    const common = {
      salesOrderId: order.id, proposalId: proposal?.id, number: proposal?.id ?? order.id, partnerId: order.customerId,
      companyId: proposal?.companyId ?? order.companyId,
    }
    for (const dispatch of state.dispatches.filter(entry => entry.salesOrderId === order.id)) {
      const items = dispatch.lines.map(line => ({ lineId: line.lineId, itemId: line.itemId, quantity: line.quantity, ready: true, opIds: line.opIds, fromStock: line.fromStock, lot: line.lot }))
      const planned = dispatch.collectedAt ? dispatch.collectedAt.slice(0, 10) : previousWeekday(dispatch.collectionForecast)
      const late = !dispatch.collectedAt && planned < reference
      cards.push({
        ...common, key: dispatch.id, dispatchId: dispatch.id, status: dispatch.collectedAt ? 'Coletada' : 'Aguardando coleta', items,
        carrier: dispatch.carrier, departure: late ? reference : planned, late, partial: dispatch.partial,
        packedAt: dispatch.packedAt, collectionForecast: dispatch.collectionForecast, collectedAt: dispatch.collectedAt,
        invoice: dispatch.invoice, invoiceAt: dispatch.invoiceAt, weightKg: dispatch.weightKg, ...measures(state, items), tone: 'embalada',
      })
    }
    const pending = shippingLines(state, order).filter(line => !line.dispatchId)
    if (!pending.length) continue
    const items = pending.map(line => ({ lineId: line.lineId, itemId: line.itemId, quantity: line.quantity, ready: line.ready, opIds: line.opIds, fromStock: line.fromStock }))
    const planned = previousWeekday(order.promisedDate)
    const late = planned < reference
    cards.push({
      ...common, key: `pendente:${order.id}`, status: 'Para embalagem', items, carrier: order.transport?.carrier || 'A definir',
      departure: late ? reference : planned, late, partial: state.dispatches.some(dispatch => dispatch.salesOrderId === order.id),
      collectionForecast: planned, ...measures(state, items), tone: items.every(item => item.ready) ? 'completa' : 'pendente',
    })
  }
  return cards.sort((a, b) => a.departure.localeCompare(b.departure) || a.number.localeCompare(b.number))
}

/** Resumo acima do quadro: quantos e quais cartões em cada situação. */
export function shippingSummary(cards: ShippingCard[]) {
  return SHIPPING_STATUSES.map(status => ({ status, cards: cards.filter(card => card.status === status) }))
}

/* ---------- Embalar, pesar, coletar e faturar ---------- */

function producedLots(state: ErpState, line: ShippingLine) {
  const lots = state.movements.filter(entry => entry.type === 'Produção' && line.opIds.includes(entry.reference) && entry.lots).map(entry => entry.lots!)
  return lots.length ? [...new Set(lots)].join(', ') : undefined
}

/**
 * Embala as linhas prontas do pedido num embarque. Linha sem saldo fica para depois (embarque parcial).
 * A proposta vai para Expedição e o vendedor recebe a tarefa de avisar o cliente.
 */
export function packShipment(state: ErpState, orderId: string, input: { carrier?: string }, actor: string): Dispatch {
  const order = getOrder(state, orderId)
  if (order.cancelledAt) throw new DomainError('Pedido cancelado não embarca')
  if (!inShipping(state, order)) throw new DomainError('O pedido ainda está no planejamento: todas as linhas precisam de OP ou estoque reservado')
  const pending = shippingLines(state, order).filter(line => !line.dispatchId)
  if (!pending.length) throw new DomainError('Todas as linhas do pedido já foram embaladas')
  const ready = pending.filter(line => line.ready)
  if (!ready.length) throw new DomainError('Nenhum produto com saldo para embalar: aguarde a qualidade aprovar a OP ou reserve o estoque')
  const carrier = (input.carrier || order.transport?.carrier || '').trim()
  if (!carrier) throw new DomainError('Escolha a transportadora')
  assertShipmentCarrier(state, carrier)
  for (const line of ready) {
    const item = getItem(state, line.itemId)
    if (round(item.stock - line.quantity) < 0 && !item.catalog?.allowNegative) throw new DomainError(`${item.code} sem saldo físico para embalar ${line.quantity} ${item.unit}`)
  }
  const proposal = proposalOf(state, order)
  const partial = ready.length < pending.length
  const lines: DispatchLine[] = ready.map(line => ({ lineId: line.lineId, itemId: line.itemId, quantity: line.quantity, opIds: line.opIds, fromStock: line.fromStock, lot: producedLots(state, line) }))
  const dispatch: Dispatch = {
    id: nextId(state, 'EMB'), tenantId: DEFAULT_TENANT, companyId: proposal?.companyId ?? order.companyId, salesOrderId: order.id, proposalId: proposal?.id,
    partnerId: order.customerId, lines, partial, carrier, packedAt: now(), packedBy: actor, collectionForecast: addBusinessDays(today(), 1),
  }
  state.dispatches.push(dispatch)
  const number = proposal?.id ?? order.id
  const rest = pending.length - ready.length
  log(state, 'Expedição', actor, `${dispatch.id}: ${number} embalada${partial ? ` em parcial (${ready.length} de ${pending.length} produtos; ${rest} aguardando saldo)` : ''} · ${carrier}`, order.id, dispatch.id)
  syncOrderShipment(state, order)
  advanceProposalStage(state, proposal?.id, 'Expedição', 'Expedição', `${number} embalada`)
  notifySeller(state, order, proposal, dispatch, actor)
  return dispatch
}

/** Tarefa do vendedor na oportunidade: avisar o cliente que a carga está pronta. Uma por embarque. */
function notifySeller(state: ErpState, order: SalesOrder, proposal: Proposal | undefined, dispatch: Dispatch, actor: string) {
  const opportunity = state.opportunities.find(entry => entry.id === (proposal?.opportunityId ?? order.opportunityId))
  if (!opportunity) return
  const key = `expedicao:${dispatch.id}`
  if (opportunity.activities.some(activity => activity.idempotencyKey === key)) return
  const client = state.partners.find(entry => entry.id === order.customerId)?.name ?? order.customerId
  opportunity.activities.unshift({
    id: nextId(state, 'ACT'), at: now(), type: 'Tarefa', done: false, idempotencyKey: key, sector: 'Expedição', createdBy: actor,
    text: `Avisar ${client} que a proposta ${proposal?.id ?? order.id} está embalada e pronta para coleta`,
    registeredAt: today(), ownerId: opportunity.ownerId,
  })
  log(state, 'CRM', 'Expedição', `Tarefa para o vendedor: avisar ${client} da carga pronta (${dispatch.id})`, order.id, opportunity.id)
}

export function setDispatchWeight(state: ErpState, dispatchId: string, weightKg: number | undefined, actor: string) {
  const dispatch = state.dispatches.find(entry => entry.id === dispatchId)
  if (!dispatch) throw new DomainError('Embarque não encontrado')
  if (weightKg !== undefined && (!Number.isFinite(weightKg) || weightKg <= 0)) throw new DomainError('Informe um peso válido')
  dispatch.weightKg = weightKg === undefined ? undefined : round(weightKg)
  log(state, 'Expedição', actor, weightKg === undefined ? `${dispatch.id}: peso total apagado` : `${dispatch.id}: peso total ${dispatch.weightKg} kg`, dispatch.salesOrderId, dispatch.id)
  return dispatch
}

/** Troca a transportadora antes da coleta. */
export function setDispatchCarrier(state: ErpState, dispatchId: string, carrier: string, actor: string) {
  const dispatch = state.dispatches.find(entry => entry.id === dispatchId)
  if (!dispatch) throw new DomainError('Embarque não encontrado')
  if (dispatch.collectedAt) throw new DomainError('Embarque já coletado')
  assertShipmentCarrier(state, carrier)
  dispatch.carrier = carrier
  log(state, 'Expedição', actor, `${dispatch.id}: transportadora ${carrier}`, dispatch.salesOrderId, dispatch.id)
  syncOrderShipment(state, getOrder(state, dispatch.salesOrderId))
  return dispatch
}

/**
 * Registra a coleta: baixa o estoque de cada linha (respeitando saldo negativo e lotes), solta a reserva
 * e pede a nota ao Omie da empresa do pedido. Empresa sem Omie fica com a nota emitida fora do Thalamus.
 */
export function collectDispatch(state: ErpState, dispatchId: string, actor: string): SyncLog {
  const dispatch = state.dispatches.find(entry => entry.id === dispatchId)
  if (!dispatch) throw new DomainError('Embarque não encontrado')
  if (dispatch.collectedAt) throw new DomainError('Embarque já coletado')
  const order = getOrder(state, dispatch.salesOrderId)
  if (order.cancelledAt) throw new DomainError('Pedido cancelado não embarca')
  for (const line of dispatch.lines) {
    const item = getItem(state, line.itemId)
    const lots = consumeStock(state, item, line.quantity)
    if (lots) line.lot = lots
    addMovement(state, item.id, 'Saída', line.quantity, dispatch.id, lots)
  }
  dispatch.collectedAt = now()
  dispatch.collectedBy = actor
  const withoutOmie = omieBlock(state, 'Faturamento', dispatch.tenantId, dispatch.companyId)
  log(state, 'Expedição', actor, `${dispatch.id} coletada por ${dispatch.carrier}. ${withoutOmie ? 'A nota fiscal é emitida fora do Thalamus' : 'Faturamento pedido ao Omie'}`, order.id, dispatch.id)
  syncOrderShipment(state, order)
  return addSyncLog(state, { entity: 'Faturamento', reference: dispatch.id, direction: 'Thalamus → Omie', status: 'pendente', message: `Aguardando emissão da NF-e no Omie (${order.id})` }, dispatch.tenantId, dispatch.companyId)
}

/** Nota que o Omie devolveu para o embarque. Com o pedido todo coletado e faturado, a proposta vai para Faturada. */
export function invoiceDispatch(state: ErpState, dispatchId: string, syncLogId?: string, invoice?: string) {
  const dispatch = state.dispatches.find(entry => entry.id === dispatchId)
  if (!dispatch?.collectedAt || dispatch.invoice) return dispatch
  state.counters.NF = (state.counters.NF ?? 18420) + 1
  dispatch.invoice = invoice ?? `NF-e ${state.counters.NF}`
  dispatch.invoiceAt = now()
  const pending = state.syncLogs.find(entry => entry.id === syncLogId)
  if (pending) {
    pending.status = 'sincronizado'
    pending.message = `${dispatch.invoice} emitida e autorizada`
  }
  const order = getOrder(state, dispatch.salesOrderId)
  log(state, 'Faturamento', 'Integração Omie', `${dispatch.invoice} emitida no Omie (${dispatch.id})`, order.id, dispatch.id)
  syncOrderShipment(state, order)
  if (order.shipment?.status === 'Faturado') advanceProposalStage(state, dispatch.proposalId, 'Faturada', 'Integração Omie', `${order.shipment.invoice} emitida no Omie`)
  return dispatch
}

/** Pedidos com algo coletado e algo ainda por embarcar. */
export function partiallyShipped(state: ErpState, order: SalesOrder) {
  const lines = shippingLines(state, order)
  return lines.some(line => line.collected) && lines.some(line => !line.collected)
}
