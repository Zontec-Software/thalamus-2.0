import type { ErpState } from './engine'
import { DomainError, log, now } from './engine'
import { serviceLabel, serviceReferences, serviceUsage } from './services'
import type { ProductionSector, ProductionStage, ProductionSubsector, ServiceCatalogItem } from '../types/domain'

/**
 * Definições de produção da Engenharia › Estruturação: setor › subsetor › etapa.
 * O setor de produção não é o setor de Pessoas nem o posto de trabalho.
 */

export type DefinitionKind = 'setor' | 'subsetor' | 'etapa'

const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

/** Nome repetido não diferencia acento nem maiúscula. */
export const sameName = (a: string, b: string) => normalized(a) === normalized(b)

const KIND_LABEL: Record<DefinitionKind, string> = { setor: 'setor', subsetor: 'subsetor', etapa: 'etapa' }

function cleanName(state: ErpState, kind: DefinitionKind, tenantId: string, name: string, exceptId?: string) {
  const clean = name.trim()
  if (!clean) throw new DomainError(`Dê um nome ao ${KIND_LABEL[kind]}`)
  const list: { id: string; tenantId: string; name: string }[] = kind === 'setor' ? state.productionSectors : kind === 'subsetor' ? state.productionSubsectors : state.productionStages
  if (list.some(entry => entry.tenantId === tenantId && entry.id !== exceptId && sameName(entry.name, clean))) {
    throw new DomainError(kind === 'etapa' ? 'Já existe uma etapa com este nome' : `Já existe um ${KIND_LABEL[kind]} com este nome`)
  }
  return clean
}

const newId = (state: ErpState, prefix: string) => {
  const key = prefix.toUpperCase()
  const number = state.counters[key] = (state.counters[key] ?? 0) + 1
  return `${prefix}-${number}`
}

function findSector(state: ErpState, id: string) {
  const sector = state.productionSectors.find(entry => entry.id === id)
  if (!sector) throw new DomainError('Setor não encontrado')
  return sector
}
function findSubsector(state: ErpState, id: string) {
  const subsector = state.productionSubsectors.find(entry => entry.id === id)
  if (!subsector) throw new DomainError('Subsetor não encontrado')
  return subsector
}
function findStage(state: ErpState, id: string) {
  const stage = state.productionStages.find(entry => entry.id === id)
  if (!stage) throw new DomainError('Etapa não encontrada')
  return stage
}

const historyEntry = (service: ServiceCatalogItem, text: string, actor: string, at: string) => {
  service.history ??= []
  service.history.push({ id: `hist-${service.id}-${service.history.length + 1}`, at, actor, text })
}

/**
 * O setor escolhe os subsetores. Subsetor marcado passa para este setor (e os serviços dele acompanham);
 * subsetor desmarcado fica sem setor, o que é recusado enquanto houver serviço nele.
 */
function linkSubsectors(state: ErpState, sector: ProductionSector, subsectorIds: string[], actor: string) {
  const at = now()
  for (const id of subsectorIds) findSubsector(state, id)
  const leaving = state.productionSubsectors.filter(entry => entry.sectorId === sector.id && !subsectorIds.includes(entry.id))
  for (const subsector of leaving) {
    const services = state.services.filter(entry => !entry.deletedAt && entry.productionSubsectorId === subsector.id)
    if (services.length) throw new DomainError(`${subsector.name} tem ${services.length} serviço(s). Mova o subsetor para outro setor em vez de deixá-lo sem setor`)
  }
  for (const subsector of leaving) subsector.sectorId = undefined
  for (const id of subsectorIds) {
    const subsector = findSubsector(state, id)
    if (subsector.sectorId === sector.id) continue
    const before = subsector.sectorId ? state.productionSectors.find(entry => entry.id === subsector.sectorId)?.name ?? '—' : 'sem setor'
    subsector.sectorId = sector.id
    for (const service of state.services.filter(entry => entry.productionSubsectorId === subsector.id && entry.productionSectorId !== sector.id)) {
      service.productionSectorId = sector.id
      historyEntry(service, `Setor alterado de ${before} para ${sector.name} (o subsetor ${subsector.name} mudou de setor)`, actor, at)
    }
  }
}

export function createProductionSector(state: ErpState, tenantId: string, name: string, subsectorIds: string[], actor: string) {
  const clean = cleanName(state, 'setor', tenantId, name)
  const sector: ProductionSector = { id: newId(state, 'pset'), tenantId, name: clean }
  state.productionSectors.push(sector)
  linkSubsectors(state, sector, subsectorIds, actor)
  log(state, 'Engenharia', actor, `Setor de produção ${clean} criado`)
  return sector
}

export function updateProductionSector(state: ErpState, id: string, name: string, subsectorIds: string[], actor: string) {
  const sector = findSector(state, id)
  const clean = cleanName(state, 'setor', sector.tenantId, name, id)
  linkSubsectors(state, sector, subsectorIds, actor)
  if (sector.name !== clean) log(state, 'Engenharia', actor, `Setor de produção ${sector.name} renomeado para ${clean}`)
  sector.name = clean
  return sector
}

export function createProductionSubsector(state: ErpState, tenantId: string, name: string, sectorId: string, actor: string) {
  const clean = cleanName(state, 'subsetor', tenantId, name)
  if (!sectorId) throw new DomainError('Escolha o setor do subsetor')
  const sector = findSector(state, sectorId)
  const subsector: ProductionSubsector = { id: newId(state, 'psub'), tenantId, sectorId: sector.id, name: clean }
  state.productionSubsectors.push(subsector)
  log(state, 'Engenharia', actor, `Subsetor de produção ${clean} criado em ${sector.name}`)
  return subsector
}

export function updateProductionSubsector(state: ErpState, id: string, name: string, sectorId: string, actor: string) {
  const subsector = findSubsector(state, id)
  const clean = cleanName(state, 'subsetor', subsector.tenantId, name, id)
  if (!sectorId) throw new DomainError('Escolha o setor do subsetor')
  const sector = findSector(state, sectorId)
  if (subsector.sectorId !== sector.id) {
    const before = state.productionSectors.find(entry => entry.id === subsector.sectorId)?.name ?? 'sem setor'
    const at = now()
    for (const service of state.services.filter(entry => entry.productionSubsectorId === subsector.id)) {
      service.productionSectorId = sector.id
      historyEntry(service, `Setor alterado de ${before} para ${sector.name} (o subsetor ${clean} mudou de setor)`, actor, at)
    }
    subsector.sectorId = sector.id
  }
  if (subsector.name !== clean) log(state, 'Engenharia', actor, `Subsetor de produção ${subsector.name} renomeado para ${clean}`)
  subsector.name = clean
  return subsector
}

export function createProductionStage(state: ErpState, tenantId: string, name: string, actor: string) {
  const clean = cleanName(state, 'etapa', tenantId, name)
  const stage: ProductionStage = { id: newId(state, 'petp'), tenantId, name: clean }
  state.productionStages.push(stage)
  log(state, 'Engenharia', actor, `Etapa de produção ${clean} criada`)
  return stage
}

export function updateProductionStage(state: ErpState, id: string, name: string, actor: string) {
  const stage = findStage(state, id)
  const clean = cleanName(state, 'etapa', stage.tenantId, name, id)
  if (stage.name !== clean) log(state, 'Engenharia', actor, `Etapa de produção ${stage.name} renomeada para ${clean}`)
  stage.name = clean
  return stage
}

export interface RemovalPlan {
  kind: DefinitionKind
  name: string
  subsectors: ProductionSubsector[]
  services: ServiceCatalogItem[]
  /** Serviços que impedem a remoção: em uso por produto ou citados em revisão, proposta, demanda ou OP. */
  blocking: { service: ServiceCatalogItem; reason: string }[]
}

/** O que sai junto com o setor, o subsetor ou a etapa. A etapa é global: nenhum setor leva etapa junto. */
export function definitionRemovalPlan(state: ErpState, kind: DefinitionKind, id: string): RemovalPlan {
  const live = state.services.filter(entry => !entry.deletedAt)
  let name = ''
  let subsectors: ProductionSubsector[] = []
  let services: ServiceCatalogItem[] = []
  if (kind === 'setor') {
    name = findSector(state, id).name
    subsectors = state.productionSubsectors.filter(entry => entry.sectorId === id)
    const subIds = subsectors.map(entry => entry.id)
    services = live.filter(entry => entry.productionSectorId === id || (entry.productionSubsectorId && subIds.includes(entry.productionSubsectorId)))
  } else if (kind === 'subsetor') {
    name = findSubsector(state, id).name
    services = live.filter(entry => entry.productionSubsectorId === id)
  } else {
    name = findStage(state, id).name
    services = live.filter(entry => entry.productionStageId === id)
  }
  const blocking: RemovalPlan['blocking'] = []
  for (const service of services) {
    const products = serviceUsage(state, service.id)
    if (products.length) {
      blocking.push({ service, reason: `em uso em ${products.map(entry => entry.itemCode).join(', ')}` })
      continue
    }
    const references = serviceReferences(state, service.id)
    if (references.length) blocking.push({ service, reason: `citado em ${references.join(', ')}` })
  }
  return { kind, name, subsectors, services, blocking }
}

/**
 * Remove em cascata: setor leva os subsetores e os serviços; subsetor e etapa levam os serviços.
 * Serviço em uso ou citado bloqueia: troque o setor, o subsetor ou a etapa dele antes.
 */
export function removeProductionDefinition(state: ErpState, kind: DefinitionKind, id: string, actor: string) {
  const plan = definitionRemovalPlan(state, kind, id)
  if (plan.blocking.length) {
    const list = plan.blocking.slice(0, 3).map(entry => `${serviceLabel(entry.service)} (${entry.reason})`).join('; ')
    throw new DomainError(`Não dá para remover ${plan.name}: ${plan.blocking.length} serviço(s) seguem em uso. ${list}. Troque ${kind === 'etapa' ? 'a etapa' : `o ${kind}`} desses serviços antes.`)
  }
  const removedSubsectors = kind === 'subsetor' ? [id] : kind === 'setor' ? plan.subsectors.map(entry => entry.id) : []
  if ((state.productionAreas ?? []).some(area => removedSubsectors.includes(area.subsectorId))) {
    throw new DomainError(`Não dá para remover ${plan.name}: é área de produção no Planejamento. Remova a área antes.`)
  }
  const serviceIds = plan.services.map(entry => entry.id)
  state.services = state.services.filter(entry => !serviceIds.includes(entry.id))
  if (kind === 'setor') {
    const subIds = plan.subsectors.map(entry => entry.id)
    state.productionSubsectors = state.productionSubsectors.filter(entry => !subIds.includes(entry.id))
    state.productionSectors = state.productionSectors.filter(entry => entry.id !== id)
  } else if (kind === 'subsetor') {
    state.productionSubsectors = state.productionSubsectors.filter(entry => entry.id !== id)
  } else {
    state.productionStages = state.productionStages.filter(entry => entry.id !== id)
  }
  const extras = [plan.subsectors.length ? `${plan.subsectors.length} subsetor(es)` : '', serviceIds.length ? `${serviceIds.length} serviço(s)` : ''].filter(Boolean).join(' e ')
  log(state, 'Engenharia', actor, `${kind === 'etapa' ? 'Etapa' : kind === 'setor' ? 'Setor' : 'Subsetor'} de produção ${plan.name} removido${extras ? ` com ${extras}` : ''}`)
  return plan
}

/** Nome do setor, subsetor ou etapa; "—" quando não há. */
export function definitionName(state: ErpState, kind: DefinitionKind, id?: string) {
  if (!id) return '—'
  const list: { id: string; name: string }[] = kind === 'setor' ? state.productionSectors : kind === 'subsetor' ? state.productionSubsectors : state.productionStages
  return list.find(entry => entry.id === id)?.name ?? '—'
}
