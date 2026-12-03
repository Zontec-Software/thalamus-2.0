import { describe, expect, it } from 'vitest'
import { createSeedState } from '../mocks/seed'
import { addBusinessDays, planOrder, today } from '../domain/engine'
import {
  FISCAL_SCENARIOS, PRODUCT_STAGES, PROPOSAL_VALIDITY_BUSINESS_DAYS, advanceProposal, confirmSalesOrder, createProposal, fiscalScenarioOf, moveOpportunity,
  orderSalesStage, proposalSalesStage, reviseProposal, salesDocuments, setProposalPattern, setProposalTransport, transportSuggestion,
} from '../domain/enterprise'
import { addPartnerPattern, addPatternFiles, removePartnerPattern, removePatternFile } from '../domain/partners'

const seedSent = () => {
  const state = createSeedState()
  const proposal = state.proposals.find(entry => entry.id === 'PROP-26042-v2')!
  proposal.validUntil = '2099-12-31'
  return { state, proposal }
}

describe('fases do funil de Produtos', () => {
  it('Levantamento vem antes de Qualificação e não há Negociação', () => {
    expect(PRODUCT_STAGES).toEqual(['Novo contato', 'Levantamento', 'Qualificação', 'Proposta', 'Ganho'])
  })

  it('voltar de fase pede o motivo e ele fica no histórico; avançar não pede', () => {
    const { state } = seedSent()
    const id = 'OPP-26042'
    expect(state.opportunities.find(entry => entry.id === id)!.stage).toBe('Proposta')
    expect(() => moveOpportunity(state, id, 'Levantamento', 'Camila')).toThrow(/motivo/)
    expect(() => moveOpportunity(state, id, 'Levantamento', 'Camila', '   ')).toThrow(/motivo/)
    expect(moveOpportunity(state, id, 'Levantamento', 'Camila', 'Cliente pediu novo escopo').stage).toBe('Levantamento')
    expect(state.events[0].text).toMatch(/Voltou de Proposta para Levantamento: Cliente pediu novo escopo/)
    expect(moveOpportunity(state, id, 'Qualificação', 'Camila').stage).toBe('Qualificação')
  })
})

describe('proposta', () => {
  it('vale sete dias úteis e o cenário fiscal acompanha o canal', () => {
    const state = createSeedState()
    const opportunity = state.opportunities.find(entry => entry.id === 'OPP-26043')!
    state.proposals = state.proposals.filter(entry => entry.opportunityId !== opportunity.id)
    const created = createProposal(state, opportunity.id, 'Camila')
    expect(created.validUntil).toBe(addBusinessDays(today(), PROPOSAL_VALIDITY_BUSINESS_DAYS))
    expect(created.fiscalScenario).toBe('1 - Venda direta')
    expect(fiscalScenarioOf('Integrador')).toBe('2 - Venda indireta')
    expect(fiscalScenarioOf('Revenda')).toBe('2 - Venda indireta')
    expect(fiscalScenarioOf('Mercado Livre')).toBe('1 - Venda direta')
    expect(FISCAL_SCENARIOS).toHaveLength(2)
  })

  it('dia útil não cai em fim de semana', () => {
    expect(addBusinessDays('2026-11-27', 1)).toBe('2026-11-30')
    expect(addBusinessDays('2026-11-27', 7)).toBe('2026-12-08')
  })

  it('aplica só padrão do próprio cliente e muda até o cancelamento', () => {
    const { state, proposal } = seedSent()
    const draft = state.proposals.find(entry => entry.status === 'Rascunho')!
    expect(() => setProposalPattern(state, draft.id, 0, 'PAD-1', 'Camila')).toThrow(/não é do cliente/)
    expect(setProposalPattern(state, draft.id, 0, '', 'Camila').lines[0].patternId).toBeUndefined()
    expect(setProposalPattern(state, proposal.id, 0, '', 'Camila').lines[0].patternId).toBeUndefined()
    setProposalPattern(state, proposal.id, 0, 'PAD-1', 'Camila')
    advanceProposal(state, proposal.id, 'Camila')
    const order = state.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
    setProposalPattern(state, proposal.id, 0, '', 'Camila')
    expect(order.customizations ?? []).toEqual([])
    order.planned = true
    setProposalPattern(state, proposal.id, 0, 'PAD-1', 'Camila')
    expect(order.customizations).toEqual([{ itemId: 'pa-s9-min', pattern: 'Padrão 1' }])
    order.cancelledAt = today()
    expect(() => setProposalPattern(state, proposal.id, 0, '', 'Camila')).toThrow(/cancelada/)
  })

  it('o aceite leva a personalização, o cenário fiscal e o transporte ao pedido', () => {
    const { state, proposal } = seedSent()
    expect(proposal.lines[0].patternId).toBe('PAD-1')
    advanceProposal(state, proposal.id, 'Camila')
    const order = state.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
    expect(order.customizations).toEqual([{ itemId: 'pa-s9-min', pattern: 'Padrão 1' }])
    expect(order.fiscalScenario).toBe('1 - Venda direta')
    expect(order.transport).toMatchObject({ freightType: '1 - Contratação', volumes: 6 })
  })

  it('nova versão renova a validade em dias úteis', () => {
    const { state, proposal } = seedSent()
    const next = reviseProposal(state, proposal.id, 'Camila')
    expect(next.validUntil).toBe(addBusinessDays(today(), PROPOSAL_VALIDITY_BUSINESS_DAYS))
  })
})

describe('transporte da proposta', () => {
  it('valida frete, peso e volumes, e espelha no pedido até o cancelamento', () => {
    const { state, proposal } = seedSent()
    expect(() => setProposalTransport(state, proposal.id, { freightType: '2 - Outro' as never }, 'Camila')).toThrow(/frete/)
    expect(() => setProposalTransport(state, proposal.id, { netWeightKg: -1 }, 'Camila')).toThrow(/negativos/)
    expect(() => setProposalTransport(state, proposal.id, { volumes: 1.5 }, 'Camila')).toThrow(/inteiro/)
    setProposalTransport(state, proposal.id, { volumes: 8, freightType: '3 - Transporte próprio' }, 'Camila')
    expect(proposal.transport).toMatchObject({ volumes: 8, freightType: '3 - Transporte próprio', packaging: 'Caixa de papelão' })
    advanceProposal(state, proposal.id, 'Camila')
    const order = state.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
    setProposalTransport(state, proposal.id, { volumes: 9 }, 'Camila')
    expect(order.transport!.volumes).toBe(9)
    order.shipment = { status: 'Conferido', volumes: 9, carrier: 'Retirada pelo cliente' }
    setProposalTransport(state, proposal.id, { volumes: 10 }, 'Camila')
    expect(order.transport!.volumes).toBe(10)
    order.cancelledAt = today()
    expect(() => setProposalTransport(state, proposal.id, { volumes: 11 }, 'Camila')).toThrow(/cancelada/)
  })

  it('sugere embalagem e pesos a partir do peso cadastrado dos produtos', () => {
    const { state, proposal } = seedSent()
    const suggestion = transportSuggestion(state, proposal)
    expect(suggestion.packaging).toBe('Caixa de papelão')
    expect(suggestion.grossWeightKg).toBeCloseTo(suggestion.netWeightKg * 1.18, 2)
  })
})

describe('proposta e pedido como um documento só', () => {
  it('a etapa acompanha o pedido do aceite até a expedição', () => {
    const { state, proposal } = seedSent()
    expect(proposalSalesStage(state, proposal)).toBe('Enviada')
    advanceProposal(state, proposal.id, 'Camila')
    const order = state.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
    expect(proposalSalesStage(state, proposal)).toBe('Aprovada')
    confirmSalesOrder(state, order.id, 'Camila')
    expect(orderSalesStage(state, order)).toBe('Em planejamento')
    planOrder(state, order.id, 'PCP')
    expect(['Em planejamento', 'Em produção']).toContain(orderSalesStage(state, order))
    order.shipment = { status: 'Expedido', volumes: 1, carrier: 'Retirada pelo cliente' }
    expect(orderSalesStage(state, order)).toBe('Expedição')
    order.shipment.status = 'Faturado'
    expect(proposalSalesStage(state, proposal)).toBe('Faturada')
    order.cancelledAt = new Date().toISOString()
    expect(proposalSalesStage(state, proposal)).toBe('Cancelada')
  })

  it('uma linha por documento: proposta aceita não repete o pedido, rascunho e versão antiga ficam fora', () => {
    const { state, proposal } = seedSent()
    advanceProposal(state, proposal.id, 'Camila')
    const order = state.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
    const rows = salesDocuments(state)
    expect(rows.filter(row => row.order?.id === order.id)).toHaveLength(1)
    expect(rows.find(row => row.order?.id === order.id)!.number).toBe(proposal.id)
    expect(rows.some(row => row.proposal?.status === 'Rascunho')).toBe(false)
  })

  it('versão substituída e rascunho ficam fora da lista', () => {
    const { state, proposal } = seedSent()
    const next = reviseProposal(state, proposal.id, 'Camila')
    const rows = salesDocuments(state)
    expect(rows.some(row => row.proposal?.id === proposal.id)).toBe(false)
    expect(rows.some(row => row.proposal?.id === next.id)).toBe(false)
  })

  it('pedido importado do Omie, sem proposta, aparece com o próprio número', () => {
    const state = createSeedState()
    const imported = state.salesOrders.find(entry => !entry.proposalId)!
    const row = salesDocuments(state).find(entry => entry.order?.id === imported.id)!
    expect(row.number).toBe(imported.id)
    expect(row.proposal).toBeUndefined()
  })
})

describe('padrões de personalização do cliente', () => {
  it('cria com nome em sequência, insere e remove arquivos', () => {
    const state = createSeedState()
    const created = addPartnerPattern(state, 'c1', 'Camila')
    expect(created.name).toBe('Padrão 3')
    addPatternFiles(state, 'c1', created.id, [{ name: 'arte.png', size: 1000, mime: 'image/png', dataUrl: 'data:image/png;base64,AA' }], 'Camila')
    expect(created.files).toHaveLength(1)
    expect(() => addPatternFiles(state, 'c1', created.id, [{ name: 'macro.exe', size: 10 }], 'Camila')).toThrow(/Formato/)
    expect(() => addPatternFiles(state, 'c1', created.id, [{ name: 'grande.pdf', size: 11 * 1024 * 1024 }], 'Camila')).toThrow(/10 MB/)
    removePatternFile(state, 'c1', created.id, created.files[0].id, 'Camila')
    expect(created.files).toHaveLength(0)
  })

  it('só o cliente tem padrão', () => {
    const state = createSeedState()
    const supplier = state.partners.find(entry => !entry.roles.includes('Cliente'))!
    expect(() => addPartnerPattern(state, supplier.id, 'Camila')).toThrow(/Cliente/)
  })

  it('padrão usado em proposta em andamento não é excluído', () => {
    const { state } = seedSent()
    expect(() => removePartnerPattern(state, 'c1', 'PAD-1', 'Camila')).toThrow(/proposta em andamento/)
    removePartnerPattern(state, 'c1', 'PAD-2', 'Camila')
    expect(state.partners.find(entry => entry.id === 'c1')!.patterns!.map(entry => entry.id)).toEqual(['PAD-1'])
  })
})
