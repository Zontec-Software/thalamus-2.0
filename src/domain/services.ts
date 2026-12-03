import { guard, hasRouting, isInjected, openBomVersion, openItemRevision } from './catalog'
import type { ErpState } from './engine'
import { DomainError, getItem, log, nextId, now, today } from './engine'
import { resourceIsOpen } from './resources'
import type {
  InstructionStep, Item, ProductRevision, Role, RouteStep, ServiceCatalogItem, ServiceExecutor, ServiceInstruction, ServicePlace,
} from '../types/domain'

export const SERVICE_PLACES: ServicePlace[] = ['Roboflex', 'Cliente', 'Outro']
export const SERVICE_EXECUTORS: ServiceExecutor[] = ['Própria', 'Terceirizado']
export const SERVICE_UNITS = ['hora', 'un', 'visita'] as const

/** Variação máxima, em segundos, entre o tempo real e o tempo padrão sem alerta. */
export const REAL_TIME_TOLERANCE_SECONDS = 10
/** Um dia útil de fábrica no cálculo do tempo real. */
export const WORKDAY_SECONDS = 8 * 3600
/** Limite de cada imagem da instrução no mockup, que guarda o arquivo no próprio estado. */
export const INSTRUCTION_IMAGE_LIMIT = 1_500_000

export const PLACE_LABEL: Record<ServicePlace, string> = {
  Roboflex: 'Instalações da Roboflex',
  Cliente: 'Instalações do cliente',
  Outro: 'Outro local',
}

export interface ServiceChain {
  productionSectorId?: string
  productionSubsectorId?: string
  productionStageId?: string
  operation?: string
}

export interface ServiceInput extends ServiceChain {
  tenantId: string
  name: string
  description?: string
  unit: ServiceCatalogItem['unit']
  place: ServicePlace
  executor: ServiceExecutor
  sellable: boolean
  usableInServiceOrder: boolean
  usableInRouting: boolean
  sectorId?: string
  teamLabel?: string
  instruction?: string
  standardSeconds?: number
  datasheetName?: string
  supplierId?: string
  cost: number
  price: number
  fiscalNote?: string
}

export interface ServiceRoutingUse {
  itemId: string
  itemCode: string
  itemName: string
  revisionId?: string
  revisionCode: string
  revisionStatus: string
  stepId: string
  stepName: string
  instructionVersion?: number
}

const findService = (state: ErpState, id: string) => {
  const service = state.services.find(entry => entry.id === id)
  if (!service) throw new DomainError('Serviço não encontrado')
  return service
}

const normalized = (value: string | undefined) => (value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

export function currentInstruction(service: ServiceCatalogItem): ServiceInstruction | undefined {
  return service.instructions.at(-1)
}

/** Nome que o banco de serviços mostra: a operação; sem ela, o nome do cadastro. */
export function serviceLabel(service: ServiceCatalogItem) {
  return service.operation?.trim() || service.name
}

/** Passos da instrução vigente. A instrução antiga, só de texto, vira um passo por linha. */
export function instructionSteps(service: ServiceCatalogItem): InstructionStep[] {
  const latest = currentInstruction(service)
  if (!latest) return []
  if (latest.steps) return latest.steps
  return latest.text.split('\n').map(line => line.trim()).filter(Boolean).map((text, index) => ({ id: `legado-${index + 1}`, text, images: [] }))
}

/** O que a operação do roteiro copia da instrução: um texto por passo. */
export function instructionLines(service: ServiceCatalogItem) {
  return instructionSteps(service).map(step => step.text)
}

export function fieldVisitService(state: ErpState) {
  return state.services.find(entry => !entry.deletedAt && entry.status === 'Ativo' && entry.sellable && entry.usableInServiceOrder && entry.place === 'Cliente' && entry.executor === 'Própria')
}

function moneyField(value: number, label: string) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new DomainError(`${label} não pode ser negativo`)
  return Math.round(value * 100) / 100
}

/** Segundos inteiros e positivos; vazio fica sem tempo padrão. */
export function secondsOf(value: number | undefined | null) {
  if (value === undefined || value === null || Number.isNaN(value)) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new DomainError('O tempo padrão não pode ser negativo')
  if (value === 0) return undefined
  return Math.max(1, Math.round(value))
}

/** Minutos por unidade que o roteiro, a OP e o custo usam. */
export const minutesFromSeconds = (seconds: number) => Math.round(seconds / 60 * 10000) / 10000

/** Setor › subsetor › etapa: os três juntos, com o subsetor dentro do setor escolhido. */
export function assertServiceChain(state: ErpState, chain: ServiceChain, required: boolean) {
  const ids = [chain.productionSectorId, chain.productionSubsectorId, chain.productionStageId]
  const filled = ids.filter(Boolean).length
  if (required && (filled < 3 || !chain.operation?.trim())) throw new DomainError('Serviço de produção precisa de setor, subsetor, etapa e operação')
  if (!filled) return
  if (filled < 3) throw new DomainError('Preencha setor, subsetor e etapa juntos')
  if (!state.productionSectors.some(entry => entry.id === chain.productionSectorId)) throw new DomainError('Setor de produção não encontrado')
  const subsector = state.productionSubsectors.find(entry => entry.id === chain.productionSubsectorId)
  if (!subsector) throw new DomainError('Subsetor não encontrado')
  if (subsector.sectorId !== chain.productionSectorId) throw new DomainError(`${subsector.name} não pertence ao setor escolhido`)
  if (!state.productionStages.some(entry => entry.id === chain.productionStageId)) throw new DomainError('Etapa não encontrada')
}

function checked(input: ServiceInput, state: ErpState) {
  const name = input.name.trim() || input.operation?.trim() || ''
  if (!name) throw new DomainError('Informe o nome do serviço')
  if (!input.tenantId) throw new DomainError('Informe a empresa do serviço')
  if (!SERVICE_UNITS.includes(input.unit)) throw new DomainError('Escolha a unidade')
  if (!SERVICE_PLACES.includes(input.place)) throw new DomainError('Escolha o local habitual')
  if (!SERVICE_EXECUTORS.includes(input.executor)) throw new DomainError('Escolha quem executa')
  if (input.executor === 'Terceirizado' && !input.datasheetName?.trim()) throw new DomainError('Serviço terceirizado exige o datasheet anexado')
  assertServiceChain(state, input, input.usableInRouting)
  if (input.sectorId && !state.sectors.some(entry => entry.id === input.sectorId)) throw new DomainError('Setor não encontrado')
  if (input.supplierId && !state.partners.some(entry => entry.id === input.supplierId && entry.roles.includes('Fornecedor'))) throw new DomainError('Fornecedor não encontrado')
  return name
}

function appendInstruction(service: ServiceCatalogItem, text: string | undefined, actor: string, origin: string) {
  const trimmed = text?.trim() ?? ''
  if (!trimmed) return
  const latest = currentInstruction(service)
  if (latest?.text === trimmed) return
  service.instructions.push({
    version: (latest?.version ?? 0) + 1,
    text: trimmed,
    author: actor,
    createdAt: now(),
    origin,
  })
}

function addHistory(service: ServiceCatalogItem, texts: string[], actor: string) {
  const at = now()
  service.history ??= []
  for (const text of texts.filter(Boolean)) service.history.push({ id: `hist-${service.id}-${service.history.length + 1}`, at, actor, text })
}

function applyFields(service: ServiceCatalogItem, input: ServiceInput, name: string) {
  service.name = name
  service.description = input.description?.trim() || undefined
  service.unit = input.unit
  service.place = input.place
  service.executor = input.executor
  service.sellable = input.sellable
  service.usableInServiceOrder = input.usableInServiceOrder
  service.usableInRouting = input.usableInRouting
  service.sectorId = input.executor === 'Própria' ? input.sectorId || undefined : undefined
  service.teamLabel = input.executor === 'Própria' ? input.teamLabel?.trim() || undefined : undefined
  service.productionSectorId = input.productionSectorId || undefined
  service.productionSubsectorId = input.productionSubsectorId || undefined
  service.productionStageId = input.productionStageId || undefined
  service.operation = input.operation?.trim() || undefined
  service.standardSeconds = secondsOf(input.standardSeconds)
  service.datasheetName = input.executor === 'Terceirizado' ? input.datasheetName?.trim() : undefined
  service.supplierId = input.executor === 'Terceirizado' ? input.supplierId || undefined : undefined
  service.cost = moneyField(input.cost, 'O custo')
  service.price = moneyField(input.price, 'O preço')
  service.fiscalNote = (input.sellable || input.usableInServiceOrder) ? input.fiscalNote?.trim() || undefined : undefined
}

export function createService(state: ErpState, input: ServiceInput, actor: string, historyText = 'Serviço criado') {
  const name = checked(input, state)
  const number = state.counters.SV = (state.counters.SV ?? 4) + 1
  const service: ServiceCatalogItem = {
    id: `sv-${number}`,
    tenantId: input.tenantId,
    code: `SV-${String(number).padStart(3, '0')}`,
    name,
    unit: input.unit,
    status: 'Ativo',
    sellable: false,
    usableInServiceOrder: false,
    usableInRouting: false,
    place: input.place,
    executor: input.executor,
    instructions: [],
    cost: 0,
    price: 0,
  }
  applyFields(service, input, name)
  appendInstruction(service, input.instruction, actor, 'Cadastro')
  addHistory(service, [historyText], actor)
  state.services.push(service)
  log(state, 'Serviços', actor, `${service.code} criado: ${service.name}`, undefined, service.id)
  return service
}

/**
 * Cadastro completo (aba Cadastro). Setor, subsetor, etapa, operação e tempo padrão que não vierem
 * ficam como estão: no serviço de produção eles mudam por "Editar serviço", que cuida dos roteiros.
 */
export function updateService(state: ErpState, id: string, input: Omit<ServiceInput, 'tenantId'>, actor: string) {
  const service = findService(state, id)
  if (service.deletedAt) throw new DomainError('Serviço excluído não pode ser alterado')
  const merged: ServiceInput = {
    ...input,
    tenantId: service.tenantId,
    productionSectorId: input.productionSectorId ?? service.productionSectorId,
    productionSubsectorId: input.productionSubsectorId ?? service.productionSubsectorId,
    productionStageId: input.productionStageId ?? service.productionStageId,
    operation: input.operation ?? service.operation,
    standardSeconds: 'standardSeconds' in input ? input.standardSeconds : service.standardSeconds,
  }
  const name = checked(merged, state)
  const before = snapshotOf(state, service)
  applyFields(service, merged, name)
  appendInstruction(service, input.instruction, actor, 'Alteração do cadastro')
  addHistory(service, describeServiceChanges(state, before, snapshotOf(state, service)), actor)
  log(state, 'Serviços', actor, `${service.code} atualizado`, undefined, service.id)
  return service
}

export function setServiceStatus(state: ErpState, id: string, status: ServiceCatalogItem['status'], actor: string) {
  const service = findService(state, id)
  if (service.deletedAt) throw new DomainError('Serviço excluído não muda de situação')
  if (service.status === status) return service
  service.status = status
  addHistory(service, [status === 'Ativo' ? 'Serviço reativado' : 'Serviço inativado'], actor)
  log(state, 'Serviços', actor, `${service.code} ${status === 'Ativo' ? 'reativado' : 'inativado'}`, undefined, service.id)
  return service
}

/** Serviço de roteiro. Manter o já gravado na operação continua válido, mesmo inativo. */
export function assertRoutingService(state: ErpState, serviceId: string | undefined, currentId?: string) {
  if (!serviceId) return undefined
  const service = findService(state, serviceId)
  if (!service.usableInRouting) throw new DomainError('Este serviço não está marcado para uso em roteiro')
  if (service.deletedAt && service.id !== currentId) throw new DomainError(`${serviceLabel(service)} foi excluído do banco de serviços`)
  if (service.status !== 'Ativo' && service.id !== currentId) throw new DomainError(`${service.name} está inativo. Escolha um serviço ativo.`)
  return service
}

export function serviceRoutingUses(state: ErpState, serviceId: string): ServiceRoutingUse[] {
  const rows: ServiceRoutingUse[] = []
  const seen = new Set<string>()
  for (const revision of state.productRevisions) {
    const item = state.items.find(entry => entry.id === revision.itemId)
    if (!item) continue
    for (const step of revision.routing ?? []) {
      if (step.serviceId !== serviceId) continue
      const key = `${revision.id}:${step.id}`
      if (seen.has(key)) continue
      seen.add(key)
      rows.push({
        itemId: item.id, itemCode: item.code, itemName: item.name, revisionId: revision.id, revisionCode: revision.code,
        revisionStatus: revision.status, stepId: step.id, stepName: step.name, instructionVersion: step.serviceInstructionVersion,
      })
    }
  }
  for (const item of state.items) {
    if (state.productRevisions.some(entry => entry.itemId === item.id && (entry.routing ?? []).some(step => step.serviceId === serviceId))) continue
    for (const step of item.routing ?? []) {
      if (step.serviceId !== serviceId) continue
      rows.push({
        itemId: item.id, itemCode: item.code, itemName: item.name, revisionCode: item.revision ?? 'vigente',
        revisionStatus: 'Vigente no item', stepId: step.id, stepName: step.name, instructionVersion: step.serviceInstructionVersion,
      })
    }
  }
  return rows
}

/* ---------- Banco de serviços: produtos, tempo real e pendências ---------- */

export interface ServiceUse {
  itemId: string
  itemCode: string
  itemName: string
  /** Está no roteiro vigente do produto. */
  inVigente: boolean
  /** Está na versão em rascunho do produto. */
  inDraft: boolean
  draftRevisionId?: string
  /** Está no roteiro em trabalho: o rascunho, quando existe; senão, o vigente. */
  current: boolean
}

const draftOf = (state: ErpState, itemId: string) => state.productRevisions.find(entry => entry.itemId === itemId && entry.status === 'Rascunho')

/** Produtos que usam o serviço no roteiro vigente ou no rascunho aberto. */
export function serviceUsage(state: ErpState, serviceId: string): ServiceUse[] {
  const rows: ServiceUse[] = []
  for (const item of state.items) {
    if (item.catalog?.deletedAt) continue
    const inVigente = (item.routing ?? []).some(step => step.serviceId === serviceId)
    const draft = draftOf(state, item.id)
    const inDraft = !!draft?.routing?.some(step => step.serviceId === serviceId)
    if (!inVigente && !inDraft) continue
    rows.push({ itemId: item.id, itemCode: item.code, itemName: item.name, inVigente, inDraft, draftRevisionId: draft?.id, current: draft?.routing ? inDraft : inVigente })
  }
  return rows.sort((a, b) => a.itemCode.localeCompare(b.itemCode))
}

/** Os produtos marcados na edição do serviço: os que o têm no roteiro em trabalho. */
export function serviceProductIds(state: ErpState, serviceId: string) {
  return serviceUsage(state, serviceId).filter(entry => entry.current).map(entry => entry.itemId)
}

/** Documentos que citam o serviço e impedem apagá-lo de vez: revisões antigas, propostas, demandas e OPs. */
export function serviceReferences(state: ErpState, serviceId: string) {
  const refs: string[] = []
  for (const revision of state.productRevisions) {
    if (revision.status === 'Rascunho') continue
    if ((revision.routing ?? []).some(step => step.serviceId === serviceId)) refs.push(`revisão ${revision.code} de ${state.items.find(entry => entry.id === revision.itemId)?.code ?? revision.itemId}`)
  }
  for (const proposal of state.proposals) if (proposal.lines.some(line => line.serviceId === serviceId)) refs.push(`proposta ${proposal.id}`)
  for (const demand of state.demands) if (demand.serviceId === serviceId) refs.push(`demanda ${demand.id}`)
  for (const order of state.productionOrders) if (order.operations.some(operation => operation.serviceId === serviceId)) refs.push(`OP ${order.id}`)
  return refs
}

/** Dias úteis (segunda a sexta) entre duas datas, contando as duas pontas. */
export function businessDaysBetween(start: string, end: string) {
  const first = new Date(`${start.slice(0, 10)}T12:00:00`)
  const last = new Date(`${end.slice(0, 10)}T12:00:00`)
  if (Number.isNaN(first.getTime()) || Number.isNaN(last.getTime()) || last < first) return 0
  let days = 0
  for (const cursor = new Date(first); cursor <= last; cursor.setDate(cursor.getDate() + 1)) {
    const weekday = cursor.getDay()
    if (weekday !== 0 && weekday !== 6) days += 1
  }
  return days
}

/**
 * Tempo real por unidade, em segundos: média das OPs concluídas dos produtos que usam o serviço no roteiro vigente.
 * Cada OP vale dias úteis × 8 h, divididos pela quantidade e pelo número de serviços do roteiro do produto,
 * com peso pela quantidade. Sem OP concluída, não há tempo real.
 */
export function serviceRealSeconds(state: ErpState, serviceId: string, reference = today()) {
  const products = state.items.filter(item => (item.routing ?? []).some(step => step.serviceId === serviceId))
  if (!products.length) return undefined
  let weight = 0
  let total = 0
  for (const order of state.productionOrders) {
    const product = products.find(item => item.id === order.itemId)
    if (!product || order.status !== 'Concluída' || !order.startedAt || !order.completedAt) continue
    if (order.completedAt.slice(0, 10) > reference || !(order.quantity > 0)) continue
    const days = Math.max(1, businessDaysBetween(order.startedAt, order.completedAt))
    const services = new Set((product.routing ?? []).map(step => step.serviceId).filter(Boolean)).size || 1
    const perUnit = days * WORKDAY_SECONDS / (order.quantity * services)
    total += perUnit * order.quantity
    weight += order.quantity
  }
  return weight ? total / weight : undefined
}

export type ServicePendency = 'sem-instrucao' | 'sem-tempo' | 'divergente' | 'completo' | 'fora-producao'

export const PENDENCY_LABEL: Record<ServicePendency, string> = {
  'sem-instrucao': 'Sem instrução técnica',
  'sem-tempo': 'Sem tempo padrão',
  divergente: 'Divergente do tempo padrão',
  completo: 'Completo',
  'fora-producao': 'Fora da produção',
}

export function isDivergent(standardSeconds: number | undefined, realSeconds: number | undefined) {
  return !!standardSeconds && realSeconds !== undefined && Math.abs(Math.round(realSeconds) - Math.round(standardSeconds)) > REAL_TIME_TOLERANCE_SECONDS
}

/** Pendência do serviço de produção, na ordem da lista: sem instrução, sem tempo, divergente, completo. */
export function servicePendency(service: ServiceCatalogItem, realSeconds?: number): ServicePendency {
  if (!service.usableInRouting) return 'fora-producao'
  if (!instructionSteps(service).length) return 'sem-instrucao'
  if (!service.standardSeconds) return 'sem-tempo'
  if (isDivergent(service.standardSeconds, realSeconds)) return 'divergente'
  return 'completo'
}

export const PENDENCY_ORDER: ServicePendency[] = ['sem-instrucao', 'sem-tempo', 'divergente', 'completo', 'fora-producao']

/** Serviços com a mesma cadeia e operação parecida (igual ou contida). Sem operação digitada, todos da cadeia. */
export function similarServices(state: ErpState, tenantId: string, chain: ServiceChain, exceptId?: string) {
  if (!chain.productionSectorId || !chain.productionSubsectorId || !chain.productionStageId) return []
  const typed = normalized(chain.operation)
  return state.services.filter(entry => {
    if (entry.deletedAt || entry.id === exceptId || entry.tenantId !== tenantId) return false
    if (entry.productionSectorId !== chain.productionSectorId || entry.productionSubsectorId !== chain.productionSubsectorId || entry.productionStageId !== chain.productionStageId) return false
    if (!typed) return true
    const existing = normalized(entry.operation)
    return !!existing && (existing === typed || existing.includes(typed) || typed.includes(existing))
  }).slice(0, 3)
}

/* ---------- Histórico automático ---------- */

export interface ServiceSnapshot extends ServiceChain {
  name: string
  standardSeconds?: number
  products: string[]
  instruction: string
  steps: number
}

export function snapshotOf(state: ErpState, service: ServiceCatalogItem, products = serviceProductIds(state, service.id)): ServiceSnapshot {
  const steps = instructionSteps(service)
  return {
    name: service.name,
    productionSectorId: service.productionSectorId, productionSubsectorId: service.productionSubsectorId, productionStageId: service.productionStageId,
    operation: service.operation, standardSeconds: service.standardSeconds, products: [...products],
    instruction: steps.map(step => `${step.text.trim()}#${step.images.length}`).join('|'), steps: steps.length,
  }
}

/** O que mudou, em texto, como no histórico do serviço. */
export function describeServiceChanges(state: ErpState, before: ServiceSnapshot, after: ServiceSnapshot) {
  const texts: string[] = []
  const nameIn = (list: { id: string; name: string }[], id?: string) => list.find(entry => entry.id === id)?.name ?? '—'
  const chain: [keyof ServiceChain, string, { id: string; name: string }[]][] = [
    ['productionSectorId', 'Setor', state.productionSectors],
    ['productionSubsectorId', 'Subsetor', state.productionSubsectors],
    ['productionStageId', 'Etapa', state.productionStages],
  ]
  for (const [field, label, list] of chain) {
    if ((before[field] ?? '') !== (after[field] ?? '')) texts.push(`${label} alterado de ${nameIn(list, before[field])} para ${nameIn(list, after[field])}`)
  }
  const operationBefore = before.operation?.trim() ?? ''
  const operationAfter = after.operation?.trim() ?? ''
  if (operationBefore !== operationAfter) texts.push(operationBefore ? `Operação alterada de "${operationBefore}" para "${operationAfter}"` : `Operação definida como "${operationAfter}"`)
  if (before.name !== after.name && after.name !== operationAfter) texts.push(`Nome alterado de "${before.name}" para "${after.name}"`)
  if ((before.standardSeconds ?? 0) !== (after.standardSeconds ?? 0)) {
    texts.push(after.standardSeconds ? `Tempo padrão alterado de ${before.standardSeconds ? `${before.standardSeconds} s` : 'não definido'} para ${after.standardSeconds} s` : 'Tempo padrão removido')
  }
  const productName = (id: string) => {
    const item = state.items.find(entry => entry.id === id)
    return item ? `${item.name} (${item.code})` : id
  }
  for (const id of after.products.filter(entry => !before.products.includes(entry))) texts.push(`Produto vinculado: ${productName(id)}`)
  for (const id of before.products.filter(entry => !after.products.includes(entry))) texts.push(`Produto desvinculado: ${productName(id)}`)
  if (before.instruction !== after.instruction) {
    if (!before.steps) texts.push(`Instrução técnica incluída (${after.steps} ${after.steps === 1 ? 'passo' : 'passos'})`)
    else if (!after.steps) texts.push('Instrução técnica removida')
    else texts.push(`Instrução técnica atualizada (${before.steps} → ${after.steps} passos)`)
  }
  return texts
}

/* ---------- Roteiros dos produtos que usam o serviço ---------- */

/** Rascunho do produto para receber a mudança do serviço: usa o aberto ou abre um novo a partir do vigente. */
function draftFor(state: ErpState, item: Item, notes: string, actor: string, role: Role) {
  const existing = draftOf(state, item.id)
  if (existing) {
    existing.routing ??= (item.routing ?? []).map(step => ({ ...step, instructions: [...step.instructions] }))
    return existing
  }
  if (item.catalog?.lifecycle !== 'Em criação ou revisão') openItemRevision(state, item.id, actor, role, undefined, 'manufatura')
  return draftOf(state, item.id) ?? openBomVersion(state, item.id, notes, actor, role)
}

function assertRoutingItem(state: ErpState, itemId: string, role: Role) {
  const item = getItem(state, itemId)
  if (!hasRouting(item)) throw new DomainError(`${item.code} não tem roteiro de produção`)
  guard(item, role, 'manufatura')
  return item
}

/** Posto padrão da operação nova: montagem aberta da empresa (injetora no item injetado). O posto pode ser trocado no roteiro. */
export function defaultRoutingResourceId(state: ErpState, item: Item, tenantId: string) {
  const kind = isInjected(item) ? 'Injetora' : 'Montagem'
  const resource = state.resources.find(entry => entry.tenantId === tenantId && resourceIsOpen(entry) && entry.kind === kind)
    ?? state.resources.find(entry => resourceIsOpen(entry) && entry.kind === kind)
  if (!resource) throw new DomainError(`Não há posto de ${kind.toLowerCase()} ativo para a operação`)
  return resource.id
}

/** Copia o serviço para a operação: nome, tempo (menos com molde, que manda no tempo), instrução e versão. */
function syncStep(state: ErpState, step: RouteStep, service: ServiceCatalogItem) {
  step.serviceId = service.id
  step.name = serviceLabel(service)
  const mold = step.toolId && state.items.find(entry => entry.id === step.toolId)?.catalog?.tooling?.kind === 'Molde'
  if (service.standardSeconds && !mold) step.minutesPerUnit = minutesFromSeconds(service.standardSeconds)
  const lines = instructionLines(service)
  if (lines.length) step.instructions = lines
  step.serviceInstructionVersion = currentInstruction(service)?.version
}

function appendServiceStep(state: ErpState, revision: ProductRevision, item: Item, service: ServiceCatalogItem) {
  if (!service.standardSeconds) throw new DomainError(`Defina o tempo padrão de ${serviceLabel(service)} antes de vinculá-lo a um produto: o roteiro usa esse tempo no planejamento e no custo`)
  revision.routing ??= []
  const step: RouteStep = {
    id: nextId(state, 'ST').toLowerCase(), name: serviceLabel(service), resourceId: defaultRoutingResourceId(state, item, service.tenantId),
    minutesPerUnit: minutesFromSeconds(service.standardSeconds), crew: 1, instructions: [],
  }
  syncStep(state, step, service)
  revision.routing.push(step)
}

export interface ProductionServiceInput {
  productionSectorId: string
  productionSubsectorId: string
  productionStageId: string
  operation: string
}

/** Serviço novo do banco: nasce de produção, sem tempo e sem produtos. Os dois entram na edição. */
export function createProductionService(state: ErpState, tenantId: string, input: ProductionServiceInput, actor: string) {
  assertServiceChain(state, input, true)
  return createService(state, {
    tenantId, name: input.operation, unit: 'un', place: 'Roboflex', executor: 'Própria',
    sellable: false, usableInServiceOrder: false, usableInRouting: true, cost: 0, price: 0, ...input,
  }, actor)
}

export interface ProductionServiceEdit extends ProductionServiceInput {
  standardSeconds?: number
  itemIds: string[]
}

/** O que fazer com o produto desmarcado: tirar o serviço do roteiro dele, ou gerar um serviço novo e deixá-lo com o atual. */
export type RemovedProductChoice = 'excluir' | 'novo'

export const chainChanged = (service: ServiceCatalogItem, input: ProductionServiceInput) =>
  normalized(service.operation) !== normalized(input.operation)
  || (service.productionSectorId ?? '') !== input.productionSectorId
  || (service.productionSubsectorId ?? '') !== input.productionSubsectorId
  || (service.productionStageId ?? '') !== input.productionStageId

/**
 * Edição do banco de serviços. A revisão liberada não é reescrita: cada produto afetado recebe a mudança
 * na versão em rascunho (a aberta ou uma nova), que vale depois da liberação. Ordem já criada não muda.
 */
export function updateProductionService(state: ErpState, id: string, input: ProductionServiceEdit, choice: RemovedProductChoice | undefined, actor: string, role: Role = 'Gestor') {
  const service = findService(state, id)
  if (service.deletedAt) throw new DomainError('Serviço excluído não pode ser alterado')
  assertServiceChain(state, input, true)
  const seconds = secondsOf(input.standardSeconds)
  const current = serviceProductIds(state, id)
  const wanted = [...new Set(input.itemIds)]
  const added = wanted.filter(itemId => !current.includes(itemId))
  const removed = current.filter(itemId => !wanted.includes(itemId))
  const continuing = current.filter(itemId => wanted.includes(itemId))
  if (removed.length && !choice) throw new DomainError('Escolha o que fazer com o produto retirado')
  const reason = `Alteração do serviço ${service.code} no banco de serviços. A revisão liberada permanece.`
  const revisionIds = new Set<string>()

  if (removed.length && choice === 'novo') {
    if (!chainChanged(service, input)) throw new DomainError('Para gerar um novo serviço, altere a operação, o setor, o subsetor ou a etapa')
    if (added.length) throw new DomainError('Gere o serviço novo primeiro. Depois, com o tempo padrão definido, vincule a ele os produtos novos')
    continuing.forEach(itemId => assertRoutingItem(state, itemId, role))
    const target = createService(state, {
      tenantId: service.tenantId, name: input.operation, description: service.description, unit: service.unit, place: service.place, executor: service.executor,
      sellable: service.sellable, usableInServiceOrder: service.usableInServiceOrder, usableInRouting: true, sectorId: service.sectorId, teamLabel: service.teamLabel,
      datasheetName: service.datasheetName, supplierId: service.supplierId, cost: service.cost, price: service.price, fiscalNote: service.fiscalNote,
      productionSectorId: input.productionSectorId, productionSubsectorId: input.productionSubsectorId, productionStageId: input.productionStageId, operation: input.operation,
    }, actor, `Serviço criado a partir da edição de "${serviceLabel(service)}"`)
    for (const itemId of continuing) {
      const item = getItem(state, itemId)
      const revision = draftFor(state, item, `Serviço ${target.code} no lugar de ${service.code}. Origem: banco de serviços. A revisão anterior permanece.`, actor, role)
      for (const step of revision.routing ?? []) {
        if (step.serviceId !== service.id) continue
        step.serviceId = target.id
        step.name = serviceLabel(target)
        step.serviceInstructionVersion = undefined
      }
      revisionIds.add(revision.id)
    }
    addHistory(service, continuing.map(itemId => `Produto passou para o serviço novo ${target.code}: ${getItem(state, itemId).name} (${getItem(state, itemId).code})`), actor)
    addHistory(target, continuing.map(itemId => `Produto vinculado: ${getItem(state, itemId).name} (${getItem(state, itemId).code})`), actor)
    log(state, 'Serviços', actor, `${target.code} criado a partir de ${service.code}; ${service.code} continua em ${removed.length} produto(s) retirado(s)`, undefined, target.id)
    return { serviceId: service.id, newServiceId: target.id, revisionIds: [...revisionIds] }
  }

  const operationChanged = normalized(service.operation) !== normalized(input.operation)
  const timeChanged = (service.standardSeconds ?? 0) !== (seconds ?? 0)
  const syncContinuing = operationChanged || timeChanged
  if (added.length && !seconds) throw new DomainError(`Defina o tempo padrão de ${input.operation.trim() || serviceLabel(service)} antes de vinculá-lo a um produto: o roteiro usa esse tempo no planejamento e no custo`)
  for (const itemId of [...added, ...removed, ...(syncContinuing ? continuing : [])]) assertRoutingItem(state, itemId, role)

  const before = snapshotOf(state, service, current)
  const previousOperation = service.operation
  service.productionSectorId = input.productionSectorId
  service.productionSubsectorId = input.productionSubsectorId
  service.productionStageId = input.productionStageId
  service.operation = input.operation.trim()
  if (!service.name.trim() || normalized(service.name) === normalized(previousOperation)) service.name = service.operation
  service.standardSeconds = seconds

  for (const itemId of removed) {
    const item = getItem(state, itemId)
    const revision = draftFor(state, item, reason, actor, role)
    revision.routing = (revision.routing ?? []).filter(step => step.serviceId !== service.id)
    revisionIds.add(revision.id)
  }
  for (const itemId of added) {
    const item = getItem(state, itemId)
    const revision = draftFor(state, item, reason, actor, role)
    appendServiceStep(state, revision, item, service)
    revisionIds.add(revision.id)
  }
  if (syncContinuing) {
    for (const itemId of continuing) {
      const item = getItem(state, itemId)
      const revision = draftFor(state, item, reason, actor, role)
      for (const step of revision.routing ?? []) if (step.serviceId === service.id) syncStep(state, step, service)
      revisionIds.add(revision.id)
    }
  }
  const texts = describeServiceChanges(state, before, snapshotOf(state, service, wanted))
  addHistory(service, texts, actor)
  log(state, 'Serviços', actor, `${service.code} alterado${revisionIds.size ? `: rascunho de versão em ${revisionIds.size} produto(s)` : ''}`, undefined, service.id)
  return { serviceId: service.id, newServiceId: undefined as string | undefined, revisionIds: [...revisionIds] }
}

/**
 * Exclui o serviço do banco: sai do roteiro em trabalho dos produtos (pelo rascunho) e some da lista.
 * Se uma revisão liberada, proposta, demanda ou OP o cita, o registro fica guardado como excluído.
 */
export function removeService(state: ErpState, id: string, actor: string, role: Role = 'Gestor') {
  const service = findService(state, id)
  if (service.deletedAt) throw new DomainError('Serviço já excluído')
  const products = serviceProductIds(state, id)
  products.forEach(itemId => assertRoutingItem(state, itemId, role))
  const revisionIds: string[] = []
  for (const itemId of products) {
    const item = getItem(state, itemId)
    const revision = draftFor(state, item, `Serviço ${service.code} excluído do banco de serviços. A revisão liberada permanece.`, actor, role)
    revision.routing = (revision.routing ?? []).filter(step => step.serviceId !== id)
    revisionIds.push(revision.id)
  }
  const kept = serviceReferences(state, id).length > 0 || serviceUsage(state, id).length > 0
  if (kept) {
    service.deletedAt = now()
    service.status = 'Inativo'
    addHistory(service, ['Serviço excluído do banco de serviços'], actor)
  } else state.services = state.services.filter(entry => entry.id !== id)
  log(state, 'Serviços', actor, `${service.code} excluído${products.length ? ` e retirado do roteiro de ${products.length} produto(s) pela versão em rascunho` : ''}`, undefined, service.id)
  return { kept, revisionIds }
}

export interface InstructionStepInput {
  text: string
  images: { id?: string; name: string; dataUrl?: string }[]
}

/** Passos com texto e imagens: etapa vazia sai, etapa só com imagem é recusada, imagem passa pelo limite da demonstração. */
export function cleanInstructionSteps(prefix: string, steps: InstructionStepInput[]): InstructionStep[] {
  const cleaned: InstructionStep[] = []
  steps.forEach((step, index) => {
    const text = step.text.trim()
    const images = step.images.filter(image => image.name.trim())
    if (!text && !images.length) return
    if (!text) throw new DomainError(`Escreva o texto da etapa ${index + 1}`)
    for (const image of images) {
      if (image.dataUrl && image.dataUrl.length > INSTRUCTION_IMAGE_LIMIT) throw new DomainError(`A imagem ${image.name} passa do limite de 1 MB da demonstração`)
      if (image.dataUrl && !image.dataUrl.startsWith('data:image/')) throw new DomainError(`${image.name} não é uma imagem`)
    }
    cleaned.push({ id: `${prefix}-p${cleaned.length + 1}`, text, images: images.map((image, position) => ({ id: image.id ?? `${prefix}-p${cleaned.length + 1}-i${position + 1}`, name: image.name.trim(), dataUrl: image.dataUrl })) })
  })
  return cleaned
}

/**
 * Instrução em passos numerados. Cada gravação é uma versão nova; a antiga fica para consulta.
 * Os produtos que usam o serviço recebem a versão nova pelo rascunho, como qualquer mudança de roteiro.
 */
export function saveServiceInstructionSteps(state: ErpState, id: string, steps: InstructionStepInput[], actor: string, role: Role = 'Gestor') {
  const service = findService(state, id)
  if (service.deletedAt) throw new DomainError('Serviço excluído não pode ser alterado')
  const cleaned = cleanInstructionSteps(service.id, steps)
  const products = serviceProductIds(state, id)
  const before = snapshotOf(state, service, products)
  const signature = cleaned.map(step => `${step.text}#${step.images.map(image => image.name).join(',')}`).join('|')
  const previous = instructionSteps(service).map(step => `${step.text}#${step.images.map(image => image.name).join(',')}`).join('|')
  if (signature === previous) throw new DomainError('Nada mudou na instrução')
  if (service.usableInRouting) products.forEach(itemId => assertRoutingItem(state, itemId, role))
  const latest = currentInstruction(service)
  service.instructions.push({
    version: (latest?.version ?? 0) + 1,
    text: cleaned.map((step, index) => `${index + 1}. ${step.text}`).join('\n'),
    steps: cleaned,
    author: actor,
    createdAt: now(),
    origin: 'Instrução técnica',
  })
  const revisionIds: string[] = []
  if (service.usableInRouting) {
    for (const itemId of products) {
      const item = getItem(state, itemId)
      const revision = draftFor(state, item, `Instrução de ${service.code} na versão ${service.instructions.at(-1)!.version}. A revisão liberada permanece.`, actor, role)
      for (const step of revision.routing ?? []) if (step.serviceId === id) syncStep(state, step, service)
      revisionIds.push(revision.id)
    }
  }
  addHistory(service, describeServiceChanges(state, before, snapshotOf(state, service, products)), actor)
  log(state, 'Serviços', actor, `${service.code}: instrução técnica v${service.instructions.at(-1)!.version}`, undefined, service.id)
  return { version: service.instructions.at(-1)!.version, revisionIds }
}

/* ---------- Uso: abrir versão nos produtos escolhidos ---------- */

function itemsUsing(state: ErpState, serviceId: string, itemIds: string[]) {
  if (!itemIds.length) throw new DomainError('Escolha ao menos um produto')
  const uses = serviceRoutingUses(state, serviceId)
  return itemIds.map(itemId => {
    if (!uses.some(entry => entry.itemId === itemId)) throw new DomainError('O produto escolhido não usa este serviço')
    const item = getItem(state, itemId)
    if (!(item.routing ?? []).some(step => step.serviceId === serviceId)) {
      throw new DomainError(`${item.code} não usa este serviço no roteiro vigente. A revisão antiga permanece como está.`)
    }
    if (state.productRevisions.some(entry => entry.itemId === itemId && entry.status === 'Rascunho')) {
      throw new DomainError(`Já existe uma versão em rascunho de ${item.code}. Conclua ou descarte antes`)
    }
    return item
  })
}

/**
 * Abre rascunho de versão nos produtos escolhidos. Não publica e não troca ordem já criada:
 * o mapa de situações "em andamento" e "criada sem início" ainda não foi definido.
 */
export function openServiceRoutingChange(state: ErpState, serviceId: string, itemIds: string[], mode: 'mesmos' | 'novo', actor: string, role: Role = 'Gestor') {
  const service = findService(state, serviceId)
  itemsUsing(state, serviceId, itemIds)
  let target = service
  if (mode === 'novo') {
    const latest = currentInstruction(service)
    target = createService(state, {
      tenantId: service.tenantId,
      name: service.name,
      description: service.description,
      unit: service.unit,
      place: service.place,
      executor: service.executor,
      sellable: service.sellable,
      usableInServiceOrder: service.usableInServiceOrder,
      usableInRouting: service.usableInRouting,
      sectorId: service.sectorId,
      teamLabel: service.teamLabel,
      productionSectorId: service.productionSectorId,
      productionSubsectorId: service.productionSubsectorId,
      productionStageId: service.productionStageId,
      operation: service.operation,
      instruction: latest?.text,
      standardSeconds: service.standardSeconds,
      datasheetName: service.datasheetName,
      supplierId: service.supplierId,
      cost: service.cost,
      price: service.price,
      fiscalNote: service.fiscalNote,
    }, actor, `Serviço criado a partir de ${service.code} para parte dos produtos`)
    if (latest?.steps) target.instructions[target.instructions.length - 1].steps = latest.steps.map(step => ({ ...step, images: step.images.map(image => ({ ...image })) }))
    log(state, 'Serviços', actor, `${target.code} criado a partir de ${service.code} para parte dos produtos`, undefined, service.id)
  }
  const version = currentInstruction(target)?.version
  const revisionIds: string[] = []
  for (const itemId of itemIds) {
    const revision = openBomVersion(state, itemId, mode === 'novo'
      ? `Serviço ${target.code} no lugar de ${service.code}. Origem: cadastro de serviços.`
      : `Alteração do serviço ${service.code}. Origem: cadastro de serviços. A revisão anterior permanece.`, actor, role)
    for (const step of revision.routing ?? []) {
      if (step.serviceId !== serviceId) continue
      if (mode === 'novo') step.serviceId = target.id
      step.serviceInstructionVersion = version
    }
    revisionIds.push(revision.id)
  }
  log(state, 'Serviços', actor, `${target.code}: rascunho de versão aberto em ${itemIds.length} produto(s). Ordens já criadas não foram trocadas.`, undefined, target.id)
  return { serviceId: target.id, revisionIds }
}
