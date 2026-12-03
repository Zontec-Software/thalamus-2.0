import { describe, expect, it } from 'vitest'
import { createDirectProposal, moveSalesStage } from '../domain/commercial'
import { addBusinessDays, salesOrderStatus, today } from '../domain/engine'
import { proposalSalesStage } from '../domain/enterprise'
import { cancelPlannedOrder, generatePlannedOrder, opOrdersLabel, reservePlanningStock } from '../domain/planning'
import { DEFAULT_CHECKLIST, inspectionAllowed, inspectionChecklist, qualityRows, QUALITY_STATUSES, registerInspection } from '../domain/quality'
import { collectDispatch, invoiceDispatch, packShipment, planningComplete, shippingCards, shippingLines, shippingSummary } from '../domain/shipping'
import { createSeedState } from '../mocks/seed'
import { AREAS } from '../navigation'
import type { ProductionOrder, SalesOrder } from '../types/domain'

const TENANT = 'tenant-roboflex'
const ACTOR = 'Paulo Mendes'
type State = ReturnType<typeof createSeedState>
const workday = (offset: number) => addBusinessDays(today(), offset)
const lineOf = (order: SalesOrder, index: number) => `${order.id}#${index}`

/** Proposta nova em "Em planejamento" com as linhas pedidas. */
function propose(state: State, lines: { itemId: string; quantity: number }[], delivery = 6) {
  const proposal = createDirectProposal(state, {
    partnerId: 'c1', ownerId: 'u12', tenantId: TENANT, companyId: 'EMP-1', lines, paymentTerms: '28 dias',
    deliveryDate: workday(delivery), fiscalScenario: '1 - Venda direta',
  }, 'Camila Nunes')
  moveSalesStage(state, proposal.id, 'Em planejamento', '', 'Camila Nunes')
  const order = state.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
  order.transport = { ...order.transport, carrier: 'Rodonaves' }
  return { proposal, order }
}
const stageOf = (state: State, proposalId: string) => proposalSalesStage(state, state.proposals.find(entry => entry.id === proposalId)!)
const addStock = (state: State, itemId: string, quantity: number) => { state.items.find(item => item.id === itemId)!.stock += quantity }

/** Atalho do teste: a OP chega à inspeção final, produzida por outra pessoa. */
function toFinalInspection(op: ProductionOrder) {
  op.status = 'Inspeção'
  op.operations.forEach(operation => { operation.status = 'Concluída'; operation.good = op.quantity; operation.operator = 'Operador da célula' })
}
const allOk = (state: State, itemId: string) => inspectionChecklist(state, itemId).items.map(item => ({ item, ok: true }))

describe('Operações: menu', () => {
  it('o menu de Operações é Painel, Planejamento, Qualidade e Expedição; as outras telas seguem no mapa da área', () => {
    const operations = AREAS.find(area => area.id === 'operacoes')!
    const items = operations.groups.flatMap(group => group.items)
    expect(items.filter(item => item.bar !== false).map(item => item.label)).toEqual(['Painel', 'Planejamento', 'Qualidade', 'Expedição'])
    expect(items.map(item => item.to)).toEqual(expect.arrayContaining(['/ordens', '/injecao', '/montagem', '/tablet', '/manutencao', '/fluxo', '/necessidades']))
    expect(items.some(item => item.to === '/programacao' || item.to === '/capacidade')).toBe(false)
    expect(items.find(item => item.label === 'Planejamento')!.also).toContain('/capacidade')
  })

  it('OP para estoque mostra "Produção para estoque" no lugar do pedido', () => {
    expect(opOrdersLabel({ salesOrderId: '', salesOrderIds: [] })).toBe('Produção para estoque')
    expect(opOrdersLabel({ salesOrderId: 'PV-1', salesOrderIds: ['PV-1', 'PV-2'] })).toBe('PV-1, PV-2')
  })
})

describe('Operações: avanço automático da proposta', () => {
  it('vai para Em produção quando todas as linhas têm OP ou estoque reservado, com registro no histórico, e volta se a OP é cancelada', () => {
    const state = createSeedState()
    addStock(state, 'pa-a11-ext', 30)
    const { proposal, order } = propose(state, [{ itemId: 'pa-a11-ext', quantity: 4 }, { itemId: 'pa-lite-ipad', quantity: 2 }])
    expect(stageOf(state, proposal.id)).toBe('Em planejamento')

    reservePlanningStock(state, lineOf(order, 0), 4, ACTOR)
    expect(planningComplete(state, order)).toBe(false)
    expect(stageOf(state, proposal.id)).toBe('Em planejamento')

    const op = generatePlannedOrder(state, { lineIds: [lineOf(order, 1)], startDate: today(), endDate: workday(3) }, ACTOR)
    expect(planningComplete(state, order)).toBe(true)
    expect(stageOf(state, proposal.id)).toBe('Em produção')
    expect(state.events.some(entry => entry.ref === proposal.id && /Etapa Em produção: .*automático/.test(entry.text))).toBe(true)

    cancelPlannedOrder(state, op.id, ACTOR)
    expect(stageOf(state, proposal.id)).toBe('Em planejamento')
    expect(state.events.some(entry => entry.ref === proposal.id && /Voltou de Em produção para Em planejamento/.test(entry.text))).toBe(true)
  })

  it('a reserva sozinha que cobre a linha inteira também avança', () => {
    const state = createSeedState()
    addStock(state, 'pa-a11-imp', 30)
    const { proposal, order } = propose(state, [{ itemId: 'pa-a11-imp', quantity: 3 }])
    reservePlanningStock(state, lineOf(order, 0), 2, ACTOR)
    expect(stageOf(state, proposal.id)).toBe('Em planejamento')
    reservePlanningStock(state, lineOf(order, 0), 3, ACTOR)
    expect(stageOf(state, proposal.id)).toBe('Em produção')
  })
})

describe('Operações: qualidade', () => {
  it('o checklist vem dos parâmetros de inspeção do produto; sem parâmetros vale o padrão', () => {
    const state = createSeedState()
    const own = inspectionChecklist(state, 'pa-a11-ext')
    expect(own.standard).toBe(false)
    expect(own.items.length).toBeGreaterThan(0)
    expect(own.version).toBeDefined()
    const product = state.items.find(item => item.catalog && !inspectionChecklist(state, item.id).items.some(entry => own.items.includes(entry)) && inspectionChecklist(state, item.id).standard)
    if (product) expect(inspectionChecklist(state, product.id).items).toEqual(DEFAULT_CHECKLIST)
  })

  it('a tabela agrupa não iniciou, em andamento e concluída, e o seed mostra OK, extraordinária e reprovada', () => {
    const state = createSeedState()
    const rows = qualityRows(state)
    const order = rows.map(row => QUALITY_STATUSES.indexOf(row.status))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    const decisions = new Set(state.inspections.map(entry => entry.decision))
    expect(decisions).toEqual(new Set(['OK', 'Extraordinária', 'Reprovada']))
  })

  it('inspeção inicial uma vez; ressalva só libera como extraordinária com motivo; quem produziu não faz a final', () => {
    const state = createSeedState()
    addStock(state, 'pa-a11-ext', 30)
    const { order } = propose(state, [{ itemId: 'pa-lite-ipad', quantity: 2 }])
    const op = generatePlannedOrder(state, { lineIds: [lineOf(order, 0)], startDate: today(), endDate: workday(3) }, ACTOR)
    expect(inspectionAllowed(state, op, 'Inicial')).toBe(false)
    op.status = 'Em produção'
    const checks = allOk(state, op.itemId)
    const withNote = checks.map((check, index) => index === 0 ? { ...check, ok: false } : check)
    expect(() => registerInspection(state, { opId: op.id, stage: 'Inicial', decision: 'OK', checks: withNote }, 'Inspetora')).toThrow(/extraordinária/)
    expect(() => registerInspection(state, { opId: op.id, stage: 'Inicial', decision: 'Extraordinária', checks: withNote }, 'Inspetora')).toThrow(/motivo/)
    expect(() => registerInspection(state, { opId: op.id, stage: 'Inicial', decision: 'OK', checks: checks.slice(1) }, 'Inspetora')).toThrow(/todos os itens/)
    const record = registerInspection(state, { opId: op.id, stage: 'Inicial', decision: 'Extraordinária', checks: withNote, reason: 'Risco leve aceito pelo cliente' }, 'Inspetora')
    expect(record.companyId).toBe(op.companyId)
    expect(inspectionAllowed(state, op, 'Inicial')).toBe(false)
    expect(() => registerInspection(state, { opId: op.id, stage: 'Final', decision: 'OK', checks }, 'Inspetora')).toThrow(/aguardando inspeção final/)

    toFinalInspection(op)
    expect(() => registerInspection(state, { opId: op.id, stage: 'Final', decision: 'OK', checks }, 'Operador da célula')).toThrow(/próprio lote/)
    const rejected = registerInspection(state, { opId: op.id, stage: 'Final', decision: 'Reprovada', checks, rejectQuantity: 1, defect: 'Risco / mancha' }, 'Inspetora')
    expect(rejected.ncId).toBe(state.nonConformities[0].id)
    expect(op.status).toBe('Em produção')
  })
})

describe('Operações: expedição', () => {
  it('embarque parcial: só as linhas prontas saem; o restante fica em Para embalagem e o pedido fica parcialmente expedido', () => {
    const state = createSeedState()
    addStock(state, 'pa-a11-ext', 30)
    const { proposal, order } = propose(state, [{ itemId: 'pa-a11-ext', quantity: 4 }, { itemId: 'pa-lite-ipad', quantity: 2 }])
    reservePlanningStock(state, lineOf(order, 0), 4, ACTOR)
    const op = generatePlannedOrder(state, { lineIds: [lineOf(order, 1)], startDate: today(), endDate: workday(3) }, ACTOR)

    const lines = shippingLines(state, order)
    expect(lines.map(line => line.ready)).toEqual([true, false])
    const pendingCard = shippingCards(state).find(card => card.key === `pendente:${order.id}`)!
    expect(pendingCard.tone).toBe('pendente')

    const first = packShipment(state, order.id, {}, 'Rafael Souza')
    expect(first.partial).toBe(true)
    expect(first.lines.map(line => line.itemId)).toEqual(['pa-a11-ext'])
    expect(stageOf(state, proposal.id)).toBe('Expedição')
    const opportunity = state.opportunities.find(entry => entry.activities.some(activity => activity.idempotencyKey === `expedicao:${first.id}`))
    if (proposal.opportunityId) expect(opportunity?.activities[0].text).toMatch(/embalada e pronta para coleta/)
    expect(() => packShipment(state, order.id, {}, 'Rafael Souza')).toThrow(/Nenhum produto com saldo/)

    const cards = shippingCards(state).filter(card => card.salesOrderId === order.id)
    expect(cards.map(card => card.status).sort()).toEqual(['Aguardando coleta', 'Para embalagem'])
    expect(shippingSummary(cards).map(entry => entry.cards.length)).toEqual([0, 1, 1])

    const log = collectDispatch(state, first.id, 'Rafael Souza')
    expect(salesOrderStatus(state, order)).toBe('Parcialmente expedido')
    if (log.status === 'pendente') invoiceDispatch(state, first.id, log.id)
    expect(stageOf(state, proposal.id)).toBe('Expedição')

    toFinalInspection(op)
    registerInspection(state, { opId: op.id, stage: 'Final', decision: 'OK', checks: allOk(state, op.itemId) }, 'Inspetora')
    expect(shippingLines(state, order).find(line => line.lineId === lineOf(order, 1))!.ready).toBe(true)
    const second = packShipment(state, order.id, {}, 'Rafael Souza')
    expect(second.partial).toBe(false)
    expect(second.lines[0].opIds).toContain(op.id)
    const secondLog = collectDispatch(state, second.id, 'Rafael Souza')
    expect(order.shipment?.status).toBe('Expedido')
    if (secondLog.status === 'pendente') {
      invoiceDispatch(state, second.id, secondLog.id)
      expect(order.shipment?.status).toBe('Faturado')
      expect(stageOf(state, proposal.id)).toBe('Faturada')
    }
  })

  it('pedido ainda no planejamento não entra na expedição', () => {
    const state = createSeedState()
    const { order } = propose(state, [{ itemId: 'pa-lite-ipad', quantity: 2 }])
    expect(shippingCards(state).some(card => card.salesOrderId === order.id)).toBe(false)
    expect(() => packShipment(state, order.id, {}, 'Rafael Souza')).toThrow(/planejamento/)
  })

  it('o seed traz um embarque coletado, um parcial e um aguardando coleta', () => {
    const state = createSeedState()
    const cards = shippingCards(state)
    expect(cards.some(card => card.status === 'Coletada' && card.invoice)).toBe(true)
    expect(cards.some(card => card.partial && card.status === 'Coletada')).toBe(true)
    expect(cards.some(card => card.status === 'Aguardando coleta')).toBe(true)
    expect(cards.some(card => card.status === 'Para embalagem' && card.partial)).toBe(true)
    expect(new Set(cards.map(card => card.companyId))).toContain('EMP-2')
  })
})
