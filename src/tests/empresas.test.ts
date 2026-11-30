import { describe, expect, it } from 'vitest'
import { companyOf, omieBlock, omieConnectionFor } from '../domain/engine'
import { removeOmieConnection, saveCompany, saveOmieConnection, setCompanyStatus } from '../domain/platform'
import { createSeedState } from '../mocks/seed'

const TENANT = 'tenant-roboflex'
const base = { legalName: 'Nova Empresa Ltda', tradeName: 'Nova', document: '33.333.333/0001-33', city: 'Campinas' }

describe('empresas do tenant', () => {
  it('o cenário tem um tenant só, com Roboflex padrão e Zontec como empresas', () => {
    const state = createSeedState()
    expect(state.tenants.map(entry => entry.id)).toEqual([TENANT])
    const companies = state.companies.filter(entry => entry.tenantId === TENANT)
    expect(companies.map(entry => entry.tradeName)).toEqual(['Roboflex', 'Zontec', 'Locações'])
    expect(companies.filter(entry => entry.isDefault)).toHaveLength(1)
    expect(companyOf(state, TENANT)?.tradeName).toBe('Roboflex')
  })

  it('cadastra empresa com CNPJ único e sem tirar a padrão', () => {
    const state = createSeedState()
    const created = saveCompany(state, TENANT, base)
    expect(created).toMatchObject({ tradeName: 'Nova', status: 'Ativa', isDefault: false })
    expect(companyOf(state, TENANT)?.tradeName).toBe('Roboflex')
    expect(() => saveCompany(state, TENANT, { ...base, tradeName: 'Outra' })).toThrow(/CNPJ/)
    expect(() => saveCompany(state, TENANT, { ...base, document: '', legalName: 'X' })).toThrow(/razão social e o CNPJ/)
  })

  it('marcar outra como padrão tira a marca da anterior e a padrão não se inativa', () => {
    const state = createSeedState()
    const zontec = state.companies.find(entry => entry.tradeName === 'Zontec')!
    expect(() => setCompanyStatus(state, TENANT, 'EMP-1', 'Inativa')).toThrow(/padrão/)
    saveCompany(state, TENANT, { id: zontec.id, legalName: zontec.legalName, tradeName: zontec.tradeName, document: zontec.document, city: zontec.city, isDefault: true })
    expect(state.companies.filter(entry => entry.isDefault).map(entry => entry.tradeName)).toEqual(['Zontec'])
    expect(companyOf(state, TENANT)?.tradeName).toBe('Zontec')
    expect(() => saveCompany(state, TENANT, { id: zontec.id, legalName: zontec.legalName, tradeName: zontec.tradeName, document: zontec.document, city: zontec.city, isDefault: false })).toThrow(/outra empresa como padrão/)
    expect(setCompanyStatus(state, TENANT, 'EMP-1', 'Inativa').status).toBe('Inativa')
  })
})

describe('chaves do Omie por empresa', () => {
  it('cada empresa vai para a própria chave e quem não carrega empresa usa a padrão', () => {
    const state = createSeedState()
    expect(omieConnectionFor(state, TENANT)?.appKey).toBe('demo-roboflex')
    expect(omieConnectionFor(state, TENANT, 'EMP-2')?.appKey).toBe('demo-zontec')
    expect(omieConnectionFor(state, TENANT, 'EMP-3')).toBeUndefined()
  })

  it('empresa sem chave, inativa ou inexistente fica só no Thalamus', () => {
    const state = createSeedState()
    expect(omieBlock(state, 'Pedido de venda', TENANT, 'EMP-2')).toBeUndefined()
    expect(omieBlock(state, 'Pedido de venda', TENANT, 'EMP-3')).toMatch(/Locações sem Omie/)
    expect(omieBlock(state, 'Pedido de venda', TENANT, 'EMP-9')).toMatch(/não cadastrada/)
    setCompanyStatus(state, TENANT, 'EMP-2', 'Inativa')
    expect(omieBlock(state, 'Pedido de venda', TENANT, 'EMP-2')).toMatch(/inativa/)
  })

  it('a empresa padrão sem chave bloqueia o que não carrega empresa', () => {
    const state = createSeedState()
    removeOmieConnection(state, TENANT, 'OMIE-1')
    expect(omieConnectionFor(state, TENANT)).toBeUndefined()
    expect(omieBlock(state, 'Pedido de venda', TENANT)).toMatch(/Roboflex sem Omie/)
  })

  it('uma chave por empresa, e a mesma chave não vale para duas empresas', () => {
    const state = createSeedState()
    expect(() => saveOmieConnection(state, TENANT, { companyId: 'EMP-1', appKey: 'outra', accountLabel: '', secretProvided: true })).toThrow(/já tem uma chave/)
    expect(() => saveOmieConnection(state, TENANT, { companyId: 'EMP-3', appKey: 'demo-zontec', accountLabel: '', secretProvided: true })).toThrow(/já está ligada a Zontec/)
    expect(() => saveOmieConnection(state, TENANT, { companyId: 'EMP-X', appKey: 'x', accountLabel: '', secretProvided: true })).toThrow(/Empresa não encontrada/)
    const created = saveOmieConnection(state, TENANT, { companyId: 'EMP-3', appKey: 'demo-locacoes', accountLabel: 'Locações', secretProvided: true })
    expect(created).toMatchObject({ companyId: 'EMP-3', status: 'Simulada', secretDefined: true })
    expect(omieBlock(state, 'Pedido de venda', TENANT, 'EMP-3')).toBeUndefined()
  })

  it('trocar a chave sem informar o segredo zera o segredo; o segredo nunca fica guardado', () => {
    const state = createSeedState()
    const current = state.omieConnections.find(entry => entry.id === 'OMIE-2')!
    saveOmieConnection(state, TENANT, { id: current.id, companyId: 'EMP-2', appKey: 'demo-zontec', accountLabel: 'Zontec', secretProvided: false })
    expect(state.omieConnections.find(entry => entry.id === 'OMIE-2')).toMatchObject({ secretDefined: true, status: 'Simulada' })
    saveOmieConnection(state, TENANT, { id: current.id, companyId: 'EMP-2', appKey: 'nova-chave', accountLabel: 'Zontec', secretProvided: false })
    expect(state.omieConnections.find(entry => entry.id === 'OMIE-2')).toMatchObject({ secretDefined: false, status: 'Não configurada' })
    expect(JSON.stringify(state.omieConnections)).not.toMatch(/secret"\s*:\s*"/i)
  })
})
