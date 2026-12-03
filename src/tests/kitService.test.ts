import { describe, expect, it } from 'vitest'
import { catalogOf, currentPrice, openItemRevision, removeKitService, setKitService } from '../domain/catalog'
import { kitExplosion } from '../domain/catalogExtensions'
import { moveSalesStage } from '../domain/commercial'
import { assignLegacyIssueOwner, openLegacyImportIssues } from '../domain/crmRoutine'
import { revisionDiff } from '../domain/engineering'
import { advanceProposal, confirmSalesOrder, createOpportunity, createProposal, proposalOrderPreview } from '../domain/enterprise'
import type { ErpState } from '../domain/engine'
import { addAddress, addressLines, createPartner } from '../domain/partners'
import { planningLines } from '../domain/planning'
import { publishProduct } from '../domain/productRecord'
import { shippingLines } from '../domain/shipping'
import { createSeedState } from '../mocks/seed'

const round2 = (value: number) => Math.round(value * 100) / 100
const item = (state: ErpState, id: string) => state.items.find(entry => entry.id === id)!
const service = (state: ErpState, id: string) => state.services.find(entry => entry.id === id)!

/** Kit vitrine publicado e uma proposta de 2 kits a R$ 470, ainda em rascunho. */
function kitProposal(state: ErpState) {
  publishProduct(state, 'kt-vitrine', 'Eduardo', 'Engenharia')
  const opportunity = createOpportunity(state, {
    partnerId: 'c4', title: 'Vitrine', ownerId: 'u12', value: 0, expectedClose: '2026-11-30', source: 'Site', nextAction: 'Ligar', itemIds: ['kt-vitrine'], quantity: 2,
  }, 'Comercial')
  return createProposal(state, opportunity.id, 'Comercial')
}

describe('kit virtual com serviço do banco de serviços', () => {
  it('a prévia da proposta mostra o que o aceite grava: serviço como linha de serviço, quantidade multiplicada e preço rateado', () => {
    const state = createSeedState()
    const proposal = kitProposal(state)
    const preview = proposalOrderPreview(state, proposal)
    expect(preview.track).toBe('Produtos')
    expect(preview.hasKit).toBe(true)
    expect(preview.issues).toEqual([])

    const impact = currentPrice(item(state, 'pa-a11-imp'))!.value
    const base = impact * 1 + 24 * 2 + 60 * 1
    expect(preview.lines.map(line => [line.itemId ?? line.serviceId, line.code, line.unit, line.quantity, line.isService, line.unitPrice])).toEqual([
      ['pa-a11-imp', item(state, 'pa-a11-imp').code, 'un', 2, false, round2(470 * impact / base)],
      ['cp-pelic', 'CP-VID-09', item(state, 'cp-pelic').unit, 4, false, round2(470 * 24 / base)],
      ['sv-inst', 'SV-AST-005', 'un', 2, true, round2(470 * 60 / base)],
    ])

    advanceProposal(state, proposal.id, 'Comercial')
    advanceProposal(state, proposal.id, 'Comercial')
    const order = state.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
    expect(order.lines!.map(line => [line.itemId ?? line.serviceId, line.quantity, line.unitPrice, !!line.isService]))
      .toEqual(preview.lines.map(line => [line.itemId ?? line.serviceId, line.quantity, line.unitPrice, line.isService]))
    const serviceLine = order.lines!.find(line => line.isService)!
    expect(serviceLine.itemId).toBeUndefined()
    expect(serviceLine.revision).toBeUndefined()
    expect(order.itemId).toBe('pa-a11-imp')
  })

  it('serviço sem preço recusa o aceite e nada é gravado', () => {
    const state = createSeedState()
    const proposal = kitProposal(state)
    service(state, 'sv-inst').price = 0
    expect(proposalOrderPreview(state, proposal).issues).toEqual([
      expect.objectContaining({ code: 'kit_component_without_price', kitId: 'kt-vitrine', message: expect.stringContaining('SV-AST-005') }),
    ])
    const orders = state.salesOrders.length
    advanceProposal(state, proposal.id, 'Comercial')
    expect(() => advanceProposal(state, proposal.id, 'Comercial')).toThrow(/SV-AST-005.*não tem preço/)
    expect(state.proposals.find(entry => entry.id === proposal.id)!.status).toBe('Enviada')
    expect(proposal.salesOrderId).toBeUndefined()
    expect(state.salesOrders).toHaveLength(orders)
  })

  it('serviço inativo recusa o aceite', () => {
    const state = createSeedState()
    const proposal = kitProposal(state)
    service(state, 'sv-inst').status = 'Inativo'
    expect(proposalOrderPreview(state, proposal).issues.map(issue => issue.code)).toEqual(['kit_component_inactive'])
    advanceProposal(state, proposal.id, 'Comercial')
    expect(() => advanceProposal(state, proposal.id, 'Comercial')).toThrow(/SV-AST-005.*não está ativo/)
    expect(proposal.salesOrderId).toBeUndefined()
  })

  it('componente sem preço de tabela recusa: o rateio não usa custo como preço', () => {
    const state = createSeedState()
    const proposal = kitProposal(state)
    catalogOf(item(state, 'cp-pelic')).prices = []
    expect(proposalOrderPreview(state, proposal).issues).toEqual([
      expect.objectContaining({ code: 'kit_component_without_price', message: expect.stringContaining('CP-VID-09') }),
    ])
  })

  it('kit sem composição e componente sem quantidade aparecem como motivo de recusa', () => {
    const state = createSeedState()
    publishProduct(state, 'kt-vitrine', 'Eduardo', 'Engenharia')
    const kit = item(state, 'kt-vitrine')
    const saved = { bom: kit.bom, kitServices: kit.kitServices }
    kit.bom = [{ itemId: 'pa-a11-imp', quantity: 0 }]
    expect(kitExplosion(state, [{ itemId: kit.id, quantity: 1, unitPrice: 470 }]).issues.map(issue => issue.code)).toContain('kit_component_quantity')
    kit.bom = []
    kit.kitServices = undefined
    const empty = kitExplosion(state, [{ itemId: kit.id, quantity: 1, unitPrice: 470 }])
    expect(empty.lines).toEqual([])
    expect(empty.issues).toEqual([expect.objectContaining({ code: 'kit_without_components', message: expect.stringContaining('sem composição') })])
    Object.assign(kit, saved)
  })

  it('a linha de serviço não entra no planejamento nem na expedição e vai ao Omie como serviço', () => {
    const state = createSeedState()
    const proposal = kitProposal(state)
    advanceProposal(state, proposal.id, 'Comercial')
    advanceProposal(state, proposal.id, 'Comercial')
    const order = state.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
    const serviceIndex = order.lines!.findIndex(line => line.isService)
    expect(serviceIndex).toBe(2)

    confirmSalesOrder(state, order.id, 'Comercial')
    const sync = state.syncLogs.find(entry => entry.entity === 'Pedido de venda' && entry.reference === order.id)!
    expect(sync.message).toMatch(/1 linha\(s\) de serviço seguem como serviço \(a NFS-e é emitida no Omie\)/)

    moveSalesStage(state, proposal.id, 'Em planejamento', '', 'Comercial')
    const planned = planningLines(state).filter(line => line.salesOrderId === order.id).map(line => line.id)
    expect(planned).toContain(`${order.id}#0`)
    expect(planned).not.toContain(`${order.id}#${serviceIndex}`)
    const shipping = shippingLines(state, order).map(line => line.lineId)
    expect(shipping).toEqual([`${order.id}#0`, `${order.id}#1`])
  })

  it('confirmar o pedido recusa quando o serviço do kit foi inativado depois do aceite', () => {
    const state = createSeedState()
    const proposal = kitProposal(state)
    advanceProposal(state, proposal.id, 'Comercial')
    advanceProposal(state, proposal.id, 'Comercial')
    service(state, 'sv-inst').status = 'Inativo'
    expect(() => confirmSalesOrder(state, proposal.salesOrderId!, 'Comercial')).toThrow(/SV-AST-005 não está ativo/)
  })

  it('a Engenharia monta os serviços do kit na revisão; só kit virtual, serviço ativo e liberado para venda', () => {
    const state = createSeedState()
    publishProduct(state, 'kt-vitrine', 'Eduardo', 'Engenharia')
    const kit = item(state, 'kt-vitrine')
    expect(kit.kitServices).toEqual([{ serviceId: 'sv-inst', quantity: 1 }])

    openItemRevision(state, kit.id, 'Eduardo', 'Engenharia')
    const draft = state.productRevisions.find(entry => entry.itemId === kit.id && entry.status === 'Rascunho')!
    expect(draft.kitServices).toEqual([{ serviceId: 'sv-inst', quantity: 1 }])
    expect(() => setKitService(state, draft.id, 'sv-mont', 1, 'Eduardo', 'Engenharia')).toThrow(/liberado para venda/)
    expect(() => setKitService(state, draft.id, 'sv-lab', 0, 'Eduardo', 'Engenharia')).toThrow(/maior que zero/)
    service(state, 'sv-campo').status = 'Inativo'
    expect(() => setKitService(state, draft.id, 'sv-campo', 1, 'Eduardo', 'Engenharia')).toThrow(/inativo/)

    setKitService(state, draft.id, 'sv-lab', 1, 'Eduardo', 'Engenharia')
    removeKitService(state, draft.id, 'sv-inst', 'Eduardo', 'Engenharia')
    expect(revisionDiff(state, draft).services).toEqual([
      { serviceId: 'sv-lab', kind: 'novo', detail: '1' },
      { serviceId: 'sv-inst', kind: 'removido', detail: '1' },
    ])
    publishProduct(state, kit.id, 'Eduardo', 'Engenharia')
    expect(kit.kitServices).toEqual([{ serviceId: 'sv-lab', quantity: 1 }])
    expect(catalogOf(kit).history[0].events.map(event => event.label)).toContain('Serviços do kit')

    openItemRevision(state, 'pa-a11-ext', 'Eduardo', 'Engenharia')
    const other = state.productRevisions.find(entry => entry.itemId === 'pa-a11-ext' && entry.status === 'Rascunho')!
    expect(() => setKitService(state, other.id, 'sv-lab', 1, 'Eduardo', 'Engenharia')).toThrow(/só entra na composição de kit virtual/)
  })
})

describe('pendências da importação do CRM anterior', () => {
  it('o seed traz uma oportunidade sem vendedor no arquivo e outra com vendedor fora do diretório', () => {
    const state = createSeedState()
    expect(openLegacyImportIssues(state).map(issue => [issue.opportunityId, issue.kind])).toEqual([
      ['OPP-26060', 'owner_missing'],
      ['OPP-26061', 'owner_unknown'],
    ])
    expect(openLegacyImportIssues(state, 'EMP-2')).toEqual([])
  })

  it('atribuir vendedor exige vínculo comercial, grava o dono na oportunidade e encerra a pendência', () => {
    const state = createSeedState()
    expect(() => assignLegacyIssueOwner(state, 'LII-1', '', 'Roberto')).toThrow(/Escolha o vendedor/)
    expect(() => assignLegacyIssueOwner(state, 'LII-1', 'u13', 'Roberto')).toThrow(/vínculo comercial/)
    assignLegacyIssueOwner(state, 'LII-1', 'u21', 'Roberto')
    expect(state.opportunities.find(entry => entry.id === 'OPP-26060')!.ownerId).toBe('u21')
    expect(state.legacyImportIssues.find(entry => entry.id === 'LII-1')).toMatchObject({ resolvedBy: 'Roberto' })
    expect(openLegacyImportIssues(state).map(issue => issue.id)).toEqual(['LII-2'])
    expect(() => assignLegacyIssueOwner(state, 'LII-1', 'u21', 'Roberto')).toThrow(/já resolvida/)
  })

  it('a pendência some quando a oportunidade ganha vendedor por fora da triagem', () => {
    const state = createSeedState()
    state.opportunities.find(entry => entry.id === 'OPP-26061')!.ownerId = 'u12'
    expect(openLegacyImportIssues(state).map(issue => issue.id)).toEqual(['LII-1'])
  })
})

describe('endereço do parceiro com número, bairro e CEP', () => {
  it('cadastro e inclusão guardam número, bairro e CEP; em branco não é gravado', () => {
    const state = createSeedState()
    const partner = createPartner(state, {
      personType: 'Jurídica', legalName: 'Oficina Sul Ltda', tradeName: 'Oficina Sul', document: '', country: 'Brasil', roles: ['Fornecedor'], contacts: [],
      addresses: [{ purpose: 'Sede', line: ' Rua das Flores ', number: ' 120 ', district: ' Centro ', zip: ' 30110-000 ', city: 'Belo Horizonte', state: 'mg' }],
    }, 'Camila')
    expect(partner.addresses[0]).toEqual({ purpose: 'Sede', line: 'Rua das Flores', number: '120', district: 'Centro', zip: '30110-000', city: 'Belo Horizonte', state: 'MG' })
    addAddress(state, partner.id, { purpose: 'Entrega', line: 'Av. Amazonas', number: '', district: '', zip: '', city: 'Contagem', state: 'MG' }, 'Camila')
    expect(partner.addresses[1]).toEqual({ purpose: 'Entrega', line: 'Av. Amazonas', number: undefined, district: undefined, zip: undefined, city: 'Contagem', state: 'MG' })
    expect(addressLines(partner.addresses[0])).toEqual({ street: 'Rua das Flores, 120 · Centro', place: 'Belo Horizonte · MG · CEP 30110-000' })
    expect(addressLines(partner.addresses[1])).toEqual({ street: 'Av. Amazonas', place: 'Contagem · MG' })
  })
})
