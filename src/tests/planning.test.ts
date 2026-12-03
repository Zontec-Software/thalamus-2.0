import { describe, expect, it } from 'vitest'
import { createDirectProposal, moveSalesStage } from '../domain/commercial'
import { addBusinessDays, addDays, opsOf, reservedQty, today } from '../domain/engine'
import {
  areaCapacity, areaPeople, cancelPlannedOrder, capacityWeek, cardStatus, createProductionArea, createStockProduction, dayStatus,
  demandPlanningComponent, distributeSteps, factoryCards, generatePlannedOrder, isMadeInHouse, MINUTES_PER_PERSON_DAY, planningGroups,
  planningLines, productionEstimate, removeProductionArea, reschedulePlannedOrder, reservePlanningStock, setAreaPeople,
  setStockProductionQuantity, suggestedWindow, weekLabel, workdaysBetween,
} from '../domain/planning'
import { removeProductionDefinition } from '../domain/productionDefinitions'
import { moduleOf } from '../navigation'
import { createSeedState } from '../mocks/seed'

const TENANT = 'tenant-roboflex'
const ACTOR = 'Paulo Mendes'
type State = ReturnType<typeof createSeedState>
const lineOf = (state: State, document: string, itemId?: string) =>
  planningLines(state).find(line => line.document === document && (!itemId || line.itemId === itemId))!
const workday = (offset: number) => addBusinessDays(today(), offset)

/** Proposta nova em "Em planejamento", com entrega daqui a alguns dias úteis. */
function propose(state: State, companyId: string, itemId: string, quantity: number, delivery = 6) {
  const proposal = createDirectProposal(state, {
    partnerId: 'c1', ownerId: 'u12', tenantId: TENANT, companyId, lines: [{ itemId, quantity }], paymentTerms: '28 dias',
    deliveryDate: workday(delivery), fiscalScenario: '1 - Venda direta',
  }, 'Camila Nunes')
  moveSalesStage(state, proposal.id, 'Em planejamento', '', 'Camila Nunes')
  return lineOf(state, proposal.id)
}

describe('Planejamento: linhas das propostas', () => {
  it('o seed traz linhas de duas empresas, uma OP juntando propostas, uma cancelada, reserva, impedimento e estoque', () => {
    const state = createSeedState()
    const lines = planningLines(state)
    expect(new Set(lines.map(line => line.companyId).filter(Boolean))).toEqual(new Set(['EMP-1', 'EMP-2']))

    const joined = state.productionOrders.find(op => op.origin === 'Planejamento' && (op.planLines?.length ?? 0) > 1)!
    expect(joined.salesOrderIds).toHaveLength(2)
    expect(joined.companyId).toBe('EMP-1')
    expect(joined.quantity).toBe(joined.planLines!.reduce((sum, line) => sum + line.produce, 0))
    expect(lines.filter(line => line.opId === joined.id).every(line => line.sent)).toBe(true)

    expect(state.cancelledProductionOrders).toHaveLength(1)
    const cancelled = state.cancelledProductionOrders[0]
    expect(state.productionOrders.some(op => op.id === cancelled.id)).toBe(false)
    expect(lines.find(line => line.id === cancelled.lineIds[0])!.sent).toBe(false)

    expect(lines.some(line => line.reserved > 0 && line.produce === line.quantity - line.reserved)).toBe(true)
    expect(lines.some(line => line.missingMaterial)).toBe(true)
    expect(lines.some(line => line.missingRouting)).toBe(true)
    expect(lines.some(line => line.stockRequestId && line.sent)).toBe(true)
    expect(lines.some(line => line.stockRequestId && !line.sent)).toBe(true)
  })

  it('a linha de serviço não entra e o pedido fora de "Em planejamento" também não', () => {
    const state = createSeedState()
    const lines = planningLines(state)
    expect(lines.every(line => state.items.find(item => item.id === line.itemId)!.catalog?.nature !== 'Serviço')).toBe(true)
    const shipped = state.salesOrders.find(order => order.shipment)
    if (shipped) expect(lines.some(line => line.salesOrderId === shipped.id && !line.sent)).toBe(false)
  })

  it('agrupa por produto: impedimento no topo, enviados no fim, e os vínculos juntam linhas num bloco', () => {
    const state = createSeedState()
    const groups = planningGroups(planningLines(state))
    const firstSent = groups.findIndex(group => group.sent)
    expect(groups.slice(firstSent).every(group => group.sent)).toBe(true)
    const pending = groups.filter(group => !group.sent)
    const firstClear = pending.findIndex(group => !group.alert)
    if (firstClear >= 0) expect(pending.slice(firstClear).every(group => !group.alert)).toBe(true)

    const a = propose(state, 'EMP-1', 'pa-lite-ipad', 2)
    const b = propose(state, 'EMP-1', 'pa-lite-ipad', 3, 8)
    const separate = planningGroups(planningLines(state)).find(group => !group.sent && group.itemId === 'pa-lite-ipad')!
    expect(separate.blocks.length).toBeGreaterThanOrEqual(2)
    const linked = planningGroups(planningLines(state), { [a.id]: true }).find(group => !group.sent && group.itemId === 'pa-lite-ipad')!
    expect(linked.blocks.find(block => block.lines.some(line => line.id === a.id))!.lines.map(line => line.id)).toContain(b.id)
  })

  it('a janela sugerida começa hoje e termina dois dias antes da entrega mais próxima', () => {
    const limit = addDays(today(), 10)
    expect(suggestedWindow([{ deliveryDate: limit }, { deliveryDate: addDays(today(), 20) }])).toEqual({ startDate: today(), endDate: addDays(limit, -2), limit })
    expect(suggestedWindow([{ deliveryDate: addDays(today(), 1) }]).endDate).toBe(today())
    expect(suggestedWindow([{}]).limit).toBeUndefined()
  })
})

describe('Planejamento: gerar, juntar, cancelar e reprogramar a OP', () => {
  it('gera a OP juntando duas propostas do mesmo produto e empresa', () => {
    const state = createSeedState()
    const a = propose(state, 'EMP-1', 'pa-lite-ipad', 2)
    const b = propose(state, 'EMP-1', 'pa-lite-ipad', 3, 8)
    expect(a.blocked || b.blocked).toBe(false)
    const op = generatePlannedOrder(state, { lineIds: [a.id, b.id], startDate: today(), endDate: workday(3) }, ACTOR)
    expect(op).toMatchObject({ origin: 'Planejamento', kind: 'Montagem', quantity: 5, companyId: 'EMP-1', startDate: today(), endDate: workday(3) })
    expect(op.salesOrderIds).toEqual([a.salesOrderId, b.salesOrderId])
    expect(op.planLines!.map(line => line.lineId)).toEqual([a.id, b.id])
    expect(opsOf(state, b.salesOrderId!).map(entry => entry.id)).toContain(op.id)
    expect(state.salesOrders.find(order => order.id === a.salesOrderId)!.planned).toBe(true)
    expect(state.budgetEntries.some(entry => entry.kind === 'Previsão' && entry.sourceId === op.id && entry.sourceModule === 'Produção')).toBe(true)
    expect(planningLines(state).filter(line => line.opId === op.id).every(line => line.sent)).toBe(true)
  })

  it('recusa produtos diferentes, empresas diferentes, linha bloqueada e datas fora do limite', () => {
    const state = createSeedState()
    const lite = propose(state, 'EMP-1', 'pa-lite-ipad', 2)
    const otherCompany = propose(state, 'EMP-2', 'pa-lite-ipad', 2)
    const blocked = planningLines(state).find(line => line.blocked && !line.sent)!
    const window = { startDate: today(), endDate: workday(2) }
    expect(() => generatePlannedOrder(state, { lineIds: [lite.id, blocked.id], ...window }, ACTOR)).toThrow(/produto só/)
    expect(() => generatePlannedOrder(state, { lineIds: [lite.id, otherCompany.id], ...window }, ACTOR)).toThrow('A OP junta só linhas da mesma empresa')
    expect(() => generatePlannedOrder(state, { lineIds: [blocked.id], ...window }, ACTOR)).toThrow(/Envio bloqueado/)
    expect(() => generatePlannedOrder(state, { lineIds: [lite.id], startDate: workday(2), endDate: today() }, ACTOR)).toThrow('A data de fim não pode ser antes do início.')
    expect(() => generatePlannedOrder(state, { lineIds: [lite.id], startDate: today(), endDate: workday(9) }, ACTOR)).toThrow(/A data de fim deve ser até/)
    expect(() => generatePlannedOrder(state, { lineIds: [lite.id], startDate: '', endDate: '' }, ACTOR)).toThrow('Informe as datas de início e fim.')
  })

  it('entrega vencida não limita o fim: a OP sai atrasada', () => {
    const state = createSeedState()
    const line = propose(state, 'EMP-1', 'pa-lite-ipad', 2)
    state.salesOrders.find(order => order.id === line.salesOrderId)!.promisedDate = addDays(today(), -3)
    const op = generatePlannedOrder(state, { lineIds: [line.id], startDate: today(), endDate: workday(4) }, ACTOR)
    expect(op.endDate).toBe(workday(4))
  })

  it('cancela antes da separação: a linha volta, o registro fica e o pedido deixa de estar planejado', () => {
    const state = createSeedState()
    const line = propose(state, 'EMP-1', 'pa-lite-ipad', 2)
    const op = generatePlannedOrder(state, { lineIds: [line.id], startDate: today(), endDate: workday(2) }, ACTOR)
    const record = cancelPlannedOrder(state, op.id, ACTOR)
    expect(record).toMatchObject({ id: op.id, lineIds: [line.id], companyId: 'EMP-1', cancelledBy: ACTOR })
    expect(state.productionOrders.some(entry => entry.id === op.id)).toBe(false)
    expect(planningLines(state).find(entry => entry.id === line.id)!.sent).toBe(false)
    expect(state.salesOrders.find(order => order.id === line.salesOrderId)!.planned).toBe(false)

    const again = generatePlannedOrder(state, { lineIds: [line.id], startDate: today(), endDate: workday(2) }, ACTOR)
    expect(again.id).not.toBe(op.id)
    again.status = 'Liberada'
    expect(() => cancelPlannedOrder(state, again.id, ACTOR)).toThrow(/já foi separada/)
    const legacy = state.productionOrders.find(entry => !entry.origin)!
    expect(() => cancelPlannedOrder(state, legacy.id, ACTOR)).toThrow(/não nasceu no planejamento/)
  })

  it('reprograma as datas com histórico, e o fim nunca fica antes do início', () => {
    const state = createSeedState()
    const op = state.productionOrders.find(entry => entry.origin === 'Planejamento')!
    const end = op.endDate!
    reschedulePlannedOrder(state, op.id, { endDate: addDays(end, 2) }, ACTOR)
    expect(op.history![0]).toMatchObject({ field: 'Fim', from: end, to: addDays(end, 2), actor: ACTOR })
    expect(op.dueDate).toBe(addDays(end, 2))
    reschedulePlannedOrder(state, op.id, { startDate: addDays(op.endDate!, 5) }, ACTOR)
    expect(op.endDate).toBe(op.startDate)
    expect(op.history!.slice(0, 2).map(entry => entry.field).sort()).toEqual(['Fim', 'Início'])
    expect(op.scheduledDate).toBe(op.startDate)
    const before = op.history!.length
    reschedulePlannedOrder(state, op.id, { startDate: op.startDate }, ACTOR)
    expect(op.history!.length).toBe(before)
  })
})

describe('Planejamento: reserva e produção para estoque', () => {
  it('a reserva tem limite, entra no saldo reservado do item e zero a desfaz', () => {
    const state = createSeedState()
    const line = propose(state, 'EMP-1', 'pa-lite-ipad', 4)
    const item = state.items.find(entry => entry.id === line.itemId)!
    item.stock = Math.max(item.stock, 10)
    const fresh = planningLines(state).find(entry => entry.id === line.id)!
    const before = reservedQty(state, item.id)
    reservePlanningStock(state, line.id, 3, ACTOR)
    expect(reservedQty(state, item.id)).toBe(before + 3)
    expect(planningLines(state).find(entry => entry.id === line.id)).toMatchObject({ reserved: 3, produce: 1 })
    expect(() => reservePlanningStock(state, line.id, Math.min(fresh.quantity, fresh.available) + 1, ACTOR)).toThrow(/Máximo disponível/)
    reservePlanningStock(state, line.id, 0, ACTOR)
    expect(reservedQty(state, item.id)).toBe(before)

    reservePlanningStock(state, line.id, 2, ACTOR)
    state.salesOrders.find(order => order.id === line.salesOrderId)!.cancelledAt = new Date().toISOString()
    expect(reservedQty(state, item.id)).toBe(before)
  })

  it('a linha enviada e a de estoque não reservam', () => {
    const state = createSeedState()
    const sent = planningLines(state).find(line => line.sent && !line.stockRequestId)!
    expect(() => reservePlanningStock(state, sent.id, 0, ACTOR)).toThrow(/já está numa OP/)
    const stock = planningLines(state).find(line => line.stockRequestId && !line.sent)!
    expect(() => reservePlanningStock(state, stock.id, 0, ACTOR)).toThrow(/não reserva/)
  })

  it('nova produção exige produto fabricado e quantidade; a quantidade é editável até a OP, com mínimo 1', () => {
    const state = createSeedState()
    expect(() => createStockProduction(state, { tenantId: TENANT, itemId: '', quantity: 1, reason: 'Estoque' }, ACTOR)).toThrow('Selecione o produto.')
    expect(() => createStockProduction(state, { tenantId: TENANT, itemId: 'pa-lite-ipad', quantity: 0, reason: 'Estoque' }, ACTOR)).toThrow('Informe uma quantidade válida.')
    const bought = state.items.find(item => !isMadeInHouse(item) && item.catalog?.lifecycle === 'Ativo')!
    expect(() => createStockProduction(state, { tenantId: TENANT, itemId: bought.id, quantity: 5, reason: 'Estoque' }, ACTOR)).toThrow(/não é produzido/)
    const request = createStockProduction(state, { tenantId: TENANT, itemId: 'pa-lite-ipad', quantity: 7, reason: 'Produção assistida' }, ACTOR)
    expect(planningLines(state).find(line => line.id === request.id)).toMatchObject({ document: 'Estoque', reason: 'Produção assistida', quantity: 7, sent: false })
    setStockProductionQuantity(state, request.id, 0, ACTOR)
    expect(request.quantity).toBe(1)
    const sent = state.stockProductionRequests.find(entry => planningLines(state).some(line => line.id === entry.id && line.sent))!
    expect(() => setStockProductionQuantity(state, sent.id, 9, ACTOR)).toThrow(/já está numa OP/)
  })

  it('o componente comprado em falta vira demanda de compra uma vez só', () => {
    const state = createSeedState()
    const line = planningLines(state).find(entry => entry.missingMaterial && !entry.sent && !entry.stockRequestId
      && state.items.find(item => item.id === entry.itemId)!.bom?.some(bom => !isMadeInHouse(state.items.find(item => item.id === bom.itemId)!)))!
    const product = state.items.find(item => item.id === line.itemId)!
    const component = product.bom!.map(bom => state.items.find(item => item.id === bom.itemId)!).find(item => !isMadeInHouse(item))!
    const demand = demandPlanningComponent(state, line.id, component.id, ACTOR)
    expect(demand).toMatchObject({ kind: 'Material', itemId: component.id, origin: 'OP', notes: 'Planejamento', priority: 'Alta' })
    expect(() => demandPlanningComponent(state, line.id, component.id, ACTOR)).toThrow(/já demandada/)
  })
})

describe('Planejamento: áreas de produção com pessoas', () => {
  it('a área é um subsetor com pessoas de vínculo ativo; a capacidade é pessoas × 8 h', () => {
    const state = createSeedState()
    const mechanic = state.productionAreas.find(area => area.subsectorId === 'psub-mecanica')!
    expect(areaPeople(state, mechanic).map(person => person.id).sort()).toEqual(['p-u6', 'p-u7'])
    expect(areaCapacity(state, mechanic)).toBe(2 * MINUTES_PER_PERSON_DAY)
    expect(() => createProductionArea(state, { tenantId: TENANT, subsectorId: 'psub-mecanica', personIds: [] }, ACTOR)).toThrow('Já existe uma área com esse nome.')
    expect(() => createProductionArea(state, { tenantId: TENANT, subsectorId: '', personIds: [] }, ACTOR)).toThrow('Informe o nome da área.')

    const employment = state.employments.find(entry => entry.personId === 'p-u6')!
    employment.status = 'Desligado' as typeof employment.status
    expect(areaCapacity(state, mechanic)).toBe(MINUTES_PER_PERSON_DAY)
  })

  it('cada pessoa fica numa área só: escolher noutra tira da anterior', () => {
    const state = createSeedState()
    const mechanic = state.productionAreas.find(area => area.subsectorId === 'psub-mecanica')!
    const graphic = state.productionAreas.find(area => area.subsectorId === 'psub-grafica')!
    setAreaPeople(state, graphic.id, ['p-u7'], ACTOR)
    expect(graphic.personIds).toEqual(['p-u7'])
    expect(mechanic.personIds).toEqual(['p-u6'])
    expect(() => setAreaPeople(state, graphic.id, ['nao-existe'], ACTOR)).toThrow(/Pessoa não encontrada/)
  })

  it('o subsetor que é área não é removido da Estruturação até a área sair', () => {
    const state = createSeedState()
    const painting = state.productionAreas.find(area => area.subsectorId === 'psub-pintura')!
    expect(() => removeProductionDefinition(state, 'subsetor', 'psub-pintura', 'Eduardo')).toThrow(/área de produção no Planejamento/)
    removeProductionArea(state, painting.id, ACTOR)
    expect(() => removeProductionDefinition(state, 'subsetor', 'psub-pintura', 'Eduardo')).not.toThrow()
  })
})

describe('Planejamento: agenda da fábrica e capacidade', () => {
  it('cada passo do roteiro ocupa de 1 a 2 dias úteis, em sequência, dentro da janela', () => {
    const state = createSeedState()
    const steps = [
      { id: 'a', name: 'A', minutesPerUnit: 10 },
      { id: 'b', name: 'B', minutesPerUnit: 1 },
      { id: 'c', name: 'C', minutesPerUnit: 30, setupMinutes: 60, crew: 2 },
    ]
    const start = workday(0)
    const end = workday(4)
    const result = distributeSteps(state, steps, 10, start, end)
    const days = workdaysBetween(start, end)
    expect(result.every(step => step.days.length >= 1 && step.days.length <= 2)).toBe(true)
    expect(result.flatMap(step => step.days).every(day => days.includes(day))).toBe(true)
    expect(result[2].minutes).toBe(10 * 30 * 2 + 60)
    expect(days.indexOf(result[1].days[0])).toBeGreaterThan(days.indexOf(result[0].days.at(-1)!))
  })

  it('situação do dia, rótulo da semana e cor do cartão', () => {
    expect(dayStatus(0, 480)).toBe('livre')
    expect(dayStatus(100, 0)).toBe('sobrecarga')
    expect(dayStatus(500, 480)).toBe('sobrecarga')
    expect(dayStatus(400, 480)).toBe('atencao')
    expect(dayStatus(300, 480)).toBe('equilibrado')
    expect(dayStatus(100, 480)).toBe('ocioso')
    expect(weekLabel(['sobrecarga', 'livre', 'sobrecarga', 'ocioso', 'livre'])).toBe('Sobrecarga em 2 dias')
    expect(weekLabel(['livre', 'ocioso', 'livre', 'livre', 'livre'])).toBe('Ocioso')
    expect(weekLabel(['equilibrado', 'ocioso', 'livre', 'livre', 'livre'])).toBe('Equilibrado')
    const reference = '2026-12-02'
    expect(cardStatus('2026-11-20', '2026-11-25', reference)).toBe('concluido')
    expect(cardStatus('2026-12-01', '2026-12-04', reference)).toBe('hoje')
    expect(cardStatus('2026-12-03', '2026-12-04', reference)).toBe('programado')
  })

  it('o painel da semana do seed tem OPs, áreas em sobrecarga e áreas ociosas', () => {
    const state = createSeedState()
    const panel = capacityWeek(state, today(), TENANT)
    expect(panel.areas).toHaveLength(5)
    expect(panel.opCount).toBeGreaterThan(0)
    expect(panel.overloaded).toBeGreaterThan(0)
    expect(panel.idle).toBeGreaterThan(0)
    const empty = panel.areas.find(row => row.people === 0)!
    expect(empty.capacity).toBe(0)
    const cards = factoryCards(state, TENANT)
    expect(Object.values(cards).flatMap(byDay => Object.values(byDay)).flat().length).toBeGreaterThan(0)
  })

  it('a estimativa usa as pessoas das áreas do roteiro e avisa a falta de capacidade', () => {
    const state = createSeedState()
    const tight = productionEstimate(state, 'pa-lite-ipad', 5000, workday(0), workday(0), TENANT)
    expect(tight.people).toBeGreaterThan(0)
    expect(tight.daysNeeded).toBeGreaterThan(1)
    expect(tight.short).toBe(true)
    const easy = productionEstimate(state, 'pa-lite-ipad', 1, workday(0), workday(4), TENANT)
    expect(easy.short).toBe(false)
    expect(easy.selectedDays).toBe(5)
  })

  it('a rota de capacidade fica sob o Planejamento', () => {
    expect(moduleOf('/planejamento')).toBe('Planejamento')
    expect(moduleOf('/planejamento/fabrica')).toBe('Planejamento')
    expect(moduleOf('/capacidade')).toBe('Planejamento')
  })
})
