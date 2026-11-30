import { FUNCTIONALITIES, profileCode } from './access'
import { DomainError, nextId, type ErpState } from './engine'
import { ensurePerson } from './organization'
import type { Company, OmieConnection, Tenant } from '../types/domain'

export interface NewTenantInput {
  legalName: string
  tradeName: string
  document: string
  state?: string
  city: string
  adminName: string
  adminEmail: string
}

const digitsOf = (value: string) => value.replace(/\D/g, '')

/**
 * Instalação nova de um sistema sem cenário de demonstração: o tenant, o Admin com o catálogo inteiro e a
 * primeira empresa, que nasce padrão. Na prática o sistema tem um tenant só; as demais empresas
 * (Roboflex, Zontec…) são cadastradas depois em Administração do sistema.
 */
export function provisionTenant(state: ErpState, input: NewTenantInput) {
  const legalName = input.legalName.trim()
  const tradeName = input.tradeName.trim() || legalName
  const document = input.document.trim()
  const adminName = input.adminName.trim()
  const adminEmail = input.adminEmail.trim()
  if (!legalName || !document || !adminName || !adminEmail) throw new DomainError('Informe a empresa, o documento e o primeiro administrador')
  if (state.tenants.some(entry => entry.document === document)) throw new DomainError('Já existe um tenant com este documento')
  const tenantId = `tenant-${state.tenants.length + 1}`
  const stateCode = input.state?.trim().toUpperCase()
  const city = input.city.trim() || 'Não informada'
  const tenant: Tenant = { id: tenantId, legalName, tradeName, document, city, status: 'Ativa', ...(stateCode ? { state: stateCode } : {}) }
  state.tenants.push(tenant)
  state.companies.push({ id: nextId(state, 'EMP'), tenantId, legalName, tradeName, document, city, status: 'Ativa', isDefault: true, ...(stateCode ? { state: stateCode } : {}) })
  const profileId = `profile-${tenantId}-administrador`
  state.accessProfiles.push({
    id: profileId,
    tenantId,
    code: profileCode('Admin'),
    name: 'Admin',
    description: 'Perfil do sistema deste tenant, com todas as funcionalidades.',
    system: true,
    functionalityIds: FUNCTIONALITIES.map(entry => entry.id),
    simulatedRole: 'Admin',
  })
  const userId = `u-${tenantId}-admin`
  const admin = {
    id: userId,
    name: adminName,
    role: 'Admin' as const,
    sector: 'Administração',
    shift: 'Administrativo' as const,
    pin: '0000',
    email: adminEmail,
    active: true,
  }
  state.users.push(admin)
  ensurePerson(state, admin, tenantId, adminName)
  state.userProfileAssignments.push({ id: `UP-${tenantId}-admin`, userId, tenantId, profileId })
  return { tenantId, userId, profileId }
}

export interface CompanyInput {
  id?: string
  legalName: string
  tradeName: string
  document: string
  state?: string
  city: string
  isDefault?: boolean
}

/**
 * Cadastro de empresa do tenant. O documento é único no tenant e há sempre uma empresa padrão ativa.
 * A primeira empresa nasce padrão; marcar outra como padrão tira a marca da anterior.
 */
export function saveCompany(state: ErpState, tenantId: string, input: CompanyInput): Company {
  const legalName = input.legalName.trim()
  const tradeName = input.tradeName.trim() || legalName
  const document = input.document.trim()
  if (!legalName || !document) throw new DomainError('Informe a razão social e o CNPJ da empresa')
  const siblings = state.companies.filter(entry => entry.tenantId === tenantId)
  const current = input.id ? siblings.find(entry => entry.id === input.id) : undefined
  if (input.id && !current) throw new DomainError('Empresa não encontrada')
  if (current?.isDefault && input.isDefault === false) throw new DomainError('Marque outra empresa como padrão antes de tirar a marca desta')
  if (siblings.some(entry => entry.id !== current?.id && digitsOf(entry.document) === digitsOf(document))) throw new DomainError('Já existe uma empresa com este CNPJ')
  const stateCode = input.state?.trim().toUpperCase()
  const city = input.city.trim() || 'Não informada'
  const company: Company = current ?? { id: nextId(state, 'EMP'), tenantId, legalName, tradeName, document, city, status: 'Ativa', isDefault: false }
  Object.assign(company, { legalName, tradeName, document, city })
  if (stateCode) company.state = stateCode
  else delete company.state
  if (!current) state.companies.push(company)
  const wantsDefault = input.isDefault ?? (!current && !siblings.some(entry => entry.isDefault && entry.status === 'Ativa'))
  if (wantsDefault) {
    if (company.status === 'Inativa') throw new DomainError('Uma empresa inativa não pode ser a padrão')
    for (const entry of siblings) if (entry.id !== company.id) entry.isDefault = false
    company.isDefault = true
  }
  return company
}

export function setCompanyStatus(state: ErpState, tenantId: string, companyId: string, status: Company['status']) {
  const company = state.companies.find(entry => entry.tenantId === tenantId && entry.id === companyId)
  if (!company) throw new DomainError('Empresa não encontrada')
  if (status === 'Inativa' && company.isDefault) throw new DomainError('A empresa padrão não pode ser inativada. Marque outra como padrão antes')
  company.status = status
  return company
}

export interface OmieConnectionInput {
  id?: string
  companyId: string
  appKey: string
  accountLabel: string
  secretProvided: boolean
}

/**
 * Chave Omie de uma empresa. Cada empresa tem no máximo uma chave, e a mesma chave não vale para duas
 * empresas: o documento da empresa vai para a conta Omie dela.
 */
export function saveOmieConnection(state: ErpState, tenantId: string, input: OmieConnectionInput): OmieConnection {
  const company = state.companies.find(entry => entry.tenantId === tenantId && entry.id === input.companyId)
  if (!company) throw new DomainError('Empresa não encontrada')
  const appKey = input.appKey.trim()
  const current = input.id ? state.omieConnections.find(entry => entry.tenantId === tenantId && entry.id === input.id) : undefined
  if (input.id && !current) throw new DomainError('Chave Omie não encontrada')
  const sameCompany = state.omieConnections.find(entry => entry.tenantId === tenantId && entry.companyId === company.id && entry.id !== current?.id)
  if (sameCompany) throw new DomainError(`${company.tradeName} já tem uma chave Omie. Edite a existente`)
  const sameKey = appKey ? state.omieConnections.find(entry => entry.tenantId === tenantId && entry.appKey === appKey && entry.id !== current?.id) : undefined
  if (sameKey) {
    const owner = state.companies.find(entry => entry.id === sameKey.companyId)
    throw new DomainError(`Esta chave já está ligada a ${owner?.tradeName ?? 'outra empresa'}`)
  }
  const connection: OmieConnection = current ?? { id: nextId(state, 'OMIE'), tenantId, companyId: company.id, appKey: '', secretDefined: false, status: 'Não configurada', accountLabel: '' }
  if (!current) state.omieConnections.push(connection)
  const changedKey = connection.appKey !== appKey
  connection.companyId = company.id
  connection.appKey = appKey
  connection.accountLabel = input.accountLabel.trim()
  if (input.secretProvided) connection.secretDefined = true
  else if (changedKey) connection.secretDefined = false
  connection.status = connection.appKey && connection.secretDefined ? 'Simulada' : 'Não configurada'
  return connection
}

export function removeOmieConnection(state: ErpState, tenantId: string, connectionId: string) {
  const index = state.omieConnections.findIndex(entry => entry.tenantId === tenantId && entry.id === connectionId)
  if (index < 0) throw new DomainError('Chave Omie não encontrada')
  state.omieConnections.splice(index, 1)
}
