import { describe, expect, it } from 'vitest'
import { createSeedState } from '../mocks/seed'
import {
  approveSalesGoals, averageTicket, clientRelation, commercialProposals, conversionOf, createClient, decideProjectRequest, demandCatalog, editProposalItems,
  filterTasks, goalOf, moveSalesStage, myTasks, openSince, opportunityCac, rateGoal, requestOpportunityDemand, requestProjectEvaluation, saveSalesGoal, taskSummary,
} from '../domain/commercial'
import { addDays, today } from '../domain/engine'
import { createOpportunity, loseOpportunity, moveOpportunity, opportunityIsWon } from '../domain/enterprise'
import { clientMissing, clientPendencies, updatePartnerPattern } from '../domain/partners'

const TENANT = 'tenant-roboflex'
const ALL = ['EMP-1', 'EMP-2', 'EMP-3']

describe('meta comercial por empresa', () => {
  it('ratear igualmente nunca recusa nem fica negativo; o último mês aberto absorve o resto', () => {
    expect(rateGoal(1200, [], 0)).toEqual(Array(12).fill(100))
    const odd = rateGoal(1005, [], 0)
    expect(odd.reduce((sum, value) => sum + value, 0)).toBe(1005)
    expect(odd[11]).toBe(92)
    const frozen = [300, 300, ...Array(10).fill(0)]
    expect(rateGoal(1000, frozen, 2)).toEqual([300, 300, ...Array(9).fill(40), 40])
    expect(rateGoal(100, frozen, 2)).toEqual([300, 300, ...Array(10).fill(0)])
    expect(rateGoal(Number.NaN, frozen, 12)).toEqual(frozen)
  })

  it('"Todas as empresas" divide cada mês aberto igualmente entre as empresas ativas; outra pessoa aprova', () => {
    const state = createSeedState()
    const saved = saveSalesGoal(state, TENANT, '', 2027, Array(12).fill(3001), 'Camila Nunes', '2027-01-10')
    expect(saved.map(goal => goal.companyId)).toEqual(ALL)
    expect(saved[0].monthlyAmounts![0]).toBe(1000)
    expect(saved[2].monthlyAmounts![0]).toBe(1001)
    const goal = goalOf(state, TENANT, ALL, 2027)
    expect(goal.total).toBe(3001 * 12)
    expect(goal.pending).toHaveLength(3)
    expect(() => approveSalesGoals(state, TENANT, ALL, 2027, 'Camila Nunes')).toThrow(/gravou/)
    approveSalesGoals(state, TENANT, ALL, 2027, 'Marina Souza')
    expect(goalOf(state, TENANT, ALL, 2027).pending).toHaveLength(0)
  })

  it('mês que já passou fica congelado, ano encerrado não muda e a soma precisa ser positiva', () => {
    const state = createSeedState()
    saveSalesGoal(state, TENANT, 'EMP-1', 2027, Array(12).fill(1000), 'Camila Nunes', '2027-01-10')
    expect(() => saveSalesGoal(state, TENANT, 'EMP-1', 2027, [2000, ...Array(11).fill(1000)], 'Camila Nunes', '2027-03-10')).toThrow(/congelado/)
    const kept = saveSalesGoal(state, TENANT, 'EMP-1', 2027, [1000, 1000, ...Array(10).fill(5000)], 'Camila Nunes', '2027-03-10')
    expect(kept[0].amount).toBe(52_000)
    expect(() => saveSalesGoal(state, TENANT, 'EMP-1', 2025, Array(12).fill(1), 'Camila Nunes', '2026-11-30')).toThrow(/congelada/)
    expect(() => saveSalesGoal(state, TENANT, 'EMP-1', 2028, Array(12).fill(0), 'Camila Nunes', '2027-01-10')).toThrow(/meta anual/)
  })
})

describe('painel', () => {
  it('conversão sem encerradas é 0% e o tempo em aberto conta da proposta, da ação ou da criação', () => {
    expect(conversionOf([]).rate).toBe(0)
    const state = createSeedState()
    const entry = { id: 'OPP-X', createdAt: '2026-10-01T10:00:00.000Z', activities: [{ at: '2026-11-01T09:00:00.000Z' }] } as Parameters<typeof openSince>[1]
    expect(openSince(state, entry, '2026-11-11')).toMatchObject({ since: '2026-11-01', days: 10, from: 'ação' })
    expect(openSince(state, { ...entry, activities: [] }, '2026-10-11')).toMatchObject({ days: 10, from: 'criação' })
  })
})

describe('oportunidade encerrada', () => {
  it('ganha não é perdida e perdida não reabre', () => {
    const state = createSeedState()
    const won = state.opportunities.find(opportunityIsWon)!
    expect(() => loseOpportunity(state, won.id, 'Mudou de ideia', 'Camila')).toThrow(/ganha/)
    loseOpportunity(state, 'OPP-26044', 'Preço', 'Camila')
    expect(() => moveOpportunity(state, 'OPP-26044', 'Proposta', 'Camila')).toThrow(/encerrada/)
  })
})

describe('ações externas da oportunidade', () => {
  it('a demanda usa o preço do catálogo de venda e soma no CAC', () => {
    const state = createSeedState()
    const choice = demandCatalog(state)[0]
    const before = opportunityCac(state, 'OPP-26044')
    expect(() => requestOpportunityDemand(state, 'OPP-26044', { key: 'item:nao-existe', quantity: 1, deadline: addDays(today(), 3) }, 'Camila')).toThrow(/catálogo/)
    const demand = requestOpportunityDemand(state, 'OPP-26044', { key: choice.key, quantity: 3, deadline: addDays(today(), 3) }, 'Camila')
    expect(demand).toMatchObject({ origin: 'Oportunidade', originId: 'OPP-26044', unitPrice: choice.price, assigneeRole: 'Compras' })
    expect(opportunityCac(state, 'OPP-26044')).toEqual({ total: before.total + 3 * choice.price, count: before.count + 1 })
  })

  it('projeto vira pedido de avaliação para a Gestão; quem pediu não decide e aprovar cria o projeto', () => {
    const state = createSeedState()
    const request = requestProjectEvaluation(state, 'OPP-26044', { title: 'Garra para bobina', deadline: addDays(today(), 20) }, 'Camila Nunes')
    expect(request).toMatchObject({ id: 'PRJ-0002', status: 'Em análise' })
    expect(() => decideProjectRequest(state, request.id, 'Aprovada', '', 'u1', 'Camila Nunes')).toThrow(/Quem pediu/)
    expect(() => decideProjectRequest(state, request.id, 'Recusada', 'no', 'u1', 'Marina Souza')).toThrow(/motivo/)
    decideProjectRequest(state, request.id, 'Aprovada', '', 'u1', 'Marina Souza')
    const project = state.projects.find(entry => entry.id === request.projectId)!
    expect(project).toMatchObject({ opportunityId: 'OPP-26044', name: 'Garra para bobina' })
    expect(() => decideProjectRequest(state, request.id, 'Recusada', 'Sem verba', 'u1', 'Marina Souza')).toThrow(/decidida/)
  })
})

describe('versões da proposta', () => {
  it('editar os itens gera a versão seguinte do mesmo número; a anterior fica substituída', () => {
    const state = createSeedState()
    const proposal = state.proposals.find(entry => entry.id === 'PROP-26042-v2')!
    proposal.validUntil = '2099-12-31'
    const next = editProposalItems(state, proposal.id, proposal.lines.map(line => ({ itemId: line.itemId, serviceId: line.serviceId, quantity: line.quantity + 1 })), 'Camila')
    expect(next).toMatchObject({ id: 'PROP-26042-v3', version: 3, rootId: 'PROP-26042' })
    const rows = commercialProposals(state).filter(row => row.number === 'PROP-26042')
    expect(rows.map(row => row.version).sort()).toEqual([1, 2, 3])
    expect(rows.find(row => row.version === 2)!.stage).toBe('Cancelada')
    expect(proposal.cancelReason).toBe('Substituída pela versão 3')
  })
})

describe('clientes', () => {
  it('a relação separa propostas e pedidos; o ticket médio só conta pedido com nota', () => {
    const state = createSeedState()
    const proposal = state.proposals.find(entry => entry.id === 'PROP-26042-v2')!
    proposal.validUntil = '2099-12-31'
    const before = averageTicket(state, proposal.partnerId)
    moveSalesStage(state, proposal.id, 'Faturada', '', 'Camila')
    const relation = clientRelation(state, proposal.partnerId)
    expect(relation.proposals.some(row => row.key === proposal.id)).toBe(true)
    const order = relation.orders.find(row => row.key === proposal.id)!
    expect(order.invoice).toMatch(/^NF-SIM-/)
    const ticket = averageTicket(state, proposal.partnerId)
    expect(ticket.count).toBe(before.count + 1)
    const invoiced = relation.orders.filter(row => row.invoice)
    expect(ticket.value).toBeCloseTo(invoiced.reduce((sum, row) => sum + row.value, 0) / invoiced.length)
  })

  it('pessoa jurídica é salva sem consulta; a parceria é a empresa e passa para a oportunidade', () => {
    const state = createSeedState()
    const base = { personType: 'Jurídica' as const, document: '11.222.333/0001-81', legalName: 'Nova Cliente Ltda', contactName: 'Ana', email: 'ana@nova.com.br', phone: '', companyId: 'EMP-2' }
    expect(() => createClient(state, { ...base, companyId: 'EMP-9' }, 'u12', 'Camila')).toThrow(/parceria/)
    expect(() => createClient(state, { ...base, legalName: ' ' }, 'u12', 'Camila')).toThrow(/razão social/)
    const partner = createClient(state, base, 'u12', 'Camila')
    expect(partner.companyId).toBe('EMP-2')
    const opportunity = createOpportunity(state, { partnerId: partner.id, title: 'Primeira compra', ownerId: 'u12', value: 0, expectedClose: addDays(today(), 30), source: 'Site', nextAction: 'Ligar' }, 'Camila')
    expect(opportunity.companyId).toBe('EMP-2')
    expect(clientPendencies(partner, 'u12')).toEqual(expect.arrayContaining(['cidade', 'estado', 'segmento', 'classe']))
    expect(clientMissing(partner)).toEqual(['cidade', 'estado'])
  })

  it('o padrão guarda CNPJ, nome da empresa e responsável', () => {
    const state = createSeedState()
    expect(() => updatePartnerPattern(state, 'c1', 'PAD-1', { cnpj: '123', companyName: 'X', responsible: 'Y' }, 'Camila')).toThrow(/14 dígitos/)
    const audits = state.partners.find(entry => entry.id === 'c1')!.audit.length
    const pattern = updatePartnerPattern(state, 'c1', 'PAD-1', { cnpj: '12.345.678/0001-10', companyName: '', responsible: 'Paula Rocha' }, 'Camila')
    expect(pattern).toMatchObject({ responsible: 'Paula Rocha', companyName: undefined })
    expect(state.partners.find(entry => entry.id === 'c1')!.audit.length).toBe(audits + 1)
  })
})

describe('minhas tarefas', () => {
  it('reúne as ações do CRM, as demandas e as aprovações; cartões e abas batem com os filtros', () => {
    const state = createSeedState()
    const tasks = myTasks(state, { role: 'Gestor', userId: 'u1', tenantId: TENANT })
    const summary = taskSummary(tasks)
    expect(filterTasks(tasks, 'fazer')).toHaveLength(summary.pendentes)
    expect(filterTasks(tasks, 'demandas').some(task => task.source === 'DM-108')).toBe(true)
    expect(tasks.some(task => task.source === 'PRJ-0001' && task.type === 'Aprovação')).toBe(true)
    expect(filterTasks(tasks, 'fazer').filter(task => task.situation === 'Vencida')).toHaveLength(summary.vencidas)
    const types = new Set(filterTasks(tasks, 'fazer').map(task => task.type))
    for (const type of types) expect(filterTasks(tasks, 'fazer', type).every(task => task.type === type)).toBe(true)
    const seller = myTasks(state, { role: 'Comercial', userId: 'u12', tenantId: TENANT })
    expect(seller.some(task => task.type === 'Aprovação')).toBe(false)
    expect(seller.filter(task => task.complete).every(task => task.situation !== 'Concluída')).toBe(true)
  })
})
