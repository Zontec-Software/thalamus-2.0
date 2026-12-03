import { describe, expect, it } from 'vitest'
import { createSeedState } from '../mocks/seed'
import { cancelSalesDocument, commercialProposals, editProposalItems, itemsEditable, moveSalesStage, proposalInvoice } from '../domain/commercial'
import { opportunityIsWon, proposalSalesStage } from '../domain/enterprise'

const seedSent = () => {
  const state = createSeedState()
  const proposal = state.proposals.find(entry => entry.id === 'PROP-26042-v2')!
  proposal.validUntil = '2099-12-31'
  return { state, proposal }
}

describe('etapas da proposta comercial', () => {
  it('avançar para Aprovada cria o pedido e para Em planejamento confirma para Operações', () => {
    const { state, proposal } = seedSent()
    moveSalesStage(state, proposal.id, 'Aprovada', '', 'Camila')
    const order = state.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
    expect(order).toBeTruthy()
    expect(order.confirmedAt).toBeUndefined()
    moveSalesStage(state, proposal.id, 'Em planejamento', '', 'Camila')
    expect(order.confirmedAt).toBeTruthy()
    expect(proposalSalesStage(state, proposal)).toBe('Em planejamento')
  })

  it('pular direto para Faturada aprova, confirma e gera a nota', () => {
    const { state, proposal } = seedSent()
    moveSalesStage(state, proposal.id, 'Faturada', '', 'Camila')
    expect(proposal.salesOrderId).toBeTruthy()
    expect(proposalInvoice(state, proposal)).toMatch(/^NF-SIM-\d{4}$/)
    expect(commercialProposals(state).find(row => row.key === proposal.id)!.stage).toBe('Faturada')
  })

  it('voltar de etapa pede justificativa e a nota só aparece em Faturada', () => {
    const { state, proposal } = seedSent()
    moveSalesStage(state, proposal.id, 'Faturada', '', 'Camila')
    expect(() => moveSalesStage(state, proposal.id, 'Expedição', '', 'Camila')).toThrow(/justificativa/)
    moveSalesStage(state, proposal.id, 'Expedição', 'Cliente pediu outro endereço', 'Camila')
    expect(proposalSalesStage(state, proposal)).toBe('Expedição')
    expect(proposalInvoice(state, proposal)).toBeUndefined()
    expect(state.events.some(entry => entry.ref === proposal.id && entry.text.includes('Voltou de Faturada para Expedição'))).toBe(true)
  })

  it('rascunho, desconto em aprovação e proposta cancelada não mudam de etapa', () => {
    const { state, proposal } = seedSent()
    const draft = state.proposals.find(entry => entry.status === 'Rascunho')!
    expect(() => moveSalesStage(state, draft.id, 'Aprovada', '', 'Camila')).toThrow(/Envie/)
    cancelSalesDocument(state, proposal.id, 'Cliente desistiu', 'Camila')
    expect(() => moveSalesStage(state, proposal.id, 'Aprovada', '', 'Camila')).toThrow(/cancelada/)
  })
})

describe('cancelar e editar a proposta', () => {
  it('cancela em qualquer etapa; pedido já planejado é cancelado e o PCP é avisado', () => {
    const { state, proposal } = seedSent()
    moveSalesStage(state, proposal.id, 'Em produção', '', 'Camila')
    const order = state.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
    order.planned = true
    expect(() => cancelSalesDocument(state, proposal.id, ' ', 'Camila')).toThrow(/justificativa/)
    cancelSalesDocument(state, proposal.id, 'Cliente desistiu', 'Camila')
    expect(order.cancelledAt).toBeTruthy()
    expect(proposalSalesStage(state, proposal)).toBe('Cancelada')
    expect(state.events.some(entry => entry.text.includes('o PCP precisa encerrar as OPs'))).toBe(true)
    expect(() => cancelSalesDocument(state, proposal.id, 'De novo', 'Camila')).toThrow(/já cancelada/)
  })

  it('editar a proposta aprovada cancela o pedido, reabre a oportunidade e envia a nova versão', () => {
    const { state, proposal } = seedSent()
    moveSalesStage(state, proposal.id, 'Aprovada', '', 'Camila')
    const order = state.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
    const opportunity = state.opportunities.find(entry => entry.id === proposal.opportunityId)!
    expect(opportunityIsWon(opportunity)).toBe(true)
    const line = proposal.lines[0]
    const next = editProposalItems(state, proposal.id, [{ itemId: line.itemId, quantity: line.quantity + 1 }], 'Camila')
    expect(order.cancelledAt).toBeTruthy()
    expect(opportunity.stage).toBe('Proposta')
    expect(next.status).toBe('Enviada')
    expect(next.salesStage).toBeUndefined()
    expect(next.lines[0].unitPrice).toBe(line.unitPrice)
    expect(proposalSalesStage(state, proposal)).toBe('Cancelada')
  })

  it('depois do planejamento os itens não mudam por nova versão', () => {
    const { state, proposal } = seedSent()
    moveSalesStage(state, proposal.id, 'Em planejamento', '', 'Camila')
    expect(itemsEditable(state, proposal)).toBe(false)
    expect(() => editProposalItems(state, proposal.id, [{ itemId: proposal.lines[0].itemId, quantity: 1 }], 'Camila')).toThrow(/Volte a etapa/)
  })
})
