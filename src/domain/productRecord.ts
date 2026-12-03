import {
  catalogOf, classLabel, commit, companyLabel, currentPrice, editable, editTarget, findItem, FISCAL_ORIGINS, guard, ITEM_TYPE_LABEL, publicationIssues, situationLabel,
} from './catalog'
import type { ErpState } from './engine'
import { DomainError, log, nextId, now, today } from './engine'
import { releaseRevision } from './enterprise'
import { cleanInstructionSteps, type InstructionStepInput } from './services'
import type { InstructionStep, Item, ProductHistoryEntry, ProductRevision, Role } from '../types/domain'

type HistoryEvent = ProductHistoryEntry['events'][number]

const text = (value: unknown) => {
  if (value === true) return 'Sim'
  if (value === false) return 'Não'
  if (value === null || value === undefined || value === '' || value === 0) return '—'
  return String(value)
}

const money = (value?: number) => value === undefined ? '—' : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Campos com rótulo comparados entre a versão publicada e a revisão. */
function labeledFields(state: ErpState, item: Item): [string, string][] {
  const catalog = catalogOf(item)
  const origin = FISCAL_ORIGINS.find(entry => entry.code === catalog.origin)
  return [
    ['Descrição', item.name],
    ['Tipo do produto', ITEM_TYPE_LABEL[item.type]],
    ['Empresa', companyLabel(state, item.companyId)],
    ['Família', classLabel(state, catalog.classId)],
    ['Unidade', item.unit],
    ['Preço de venda', money(currentPrice(item)?.value)],
    ['NCM', text(catalog.ncm)],
    ['Origem fiscal', origin ? `${origin.code} - ${origin.label}` : text(catalog.origin)],
    ['CEST', text(catalog.cest)],
    ['Peso líquido', text(catalog.weightKg)],
    ['Peso bruto', text(catalog.grossWeightKg)],
    ['Altura', text(catalog.heightCm)],
    ['Largura', text(catalog.widthCm)],
    ['Profundidade', text(catalog.lengthCm)],
    ['Seriável', text(catalog.serial)],
    ['Categoria de orçamento', text(catalog.budgetCategory)],
    ['Produto patrimoniado', text(catalog.patrimonial)],
    ['Local de estoque de entrada', text(catalog.entryLocation)],
    ['Descrição comercial', text(catalog.commercialName)],
    ['EAN principal', text(catalog.gtin)],
  ]
}

const collections = (item: Item): [string, number][] => {
  const catalog = catalogOf(item)
  return [
    ['Imagens', catalog.media.filter(entry => entry.kind === 'Foto').length],
    ['Documentos', catalog.media.filter(entry => entry.kind !== 'Foto').length],
    ['Parâmetros de inspeção', catalog.inspectionSteps.length],
    ['Códigos de barras', catalog.barcodes.length],
    ['Preços programados', catalog.prices.length],
    ['Conversões de unidade', catalog.conversions.length],
  ]
}

const VOLATILE = new Set(['audit', 'version', 'updatedAt', 'updatedBy', 'lifecycle', 'revisionOrigin', 'history', 'publishedVersion', 'fiscalSync'])
const ITEM_VOLATILE = new Set(['catalog', 'draft', 'stock', 'lots', 'bom', 'routing', 'currentRevisionId', 'revision', 'status'])

const fingerprint = (item: Item) => JSON.stringify({
  item: Object.fromEntries(Object.entries(item).filter(([key]) => !ITEM_VOLATILE.has(key)).sort(([a], [b]) => a.localeCompare(b))),
  catalog: Object.fromEntries(Object.entries(catalogOf(item)).filter(([key]) => !VOLATILE.has(key)).sort(([a], [b]) => a.localeCompare(b))),
})

/** Diferença entre a versão publicada e a revisão: campo antes e depois, coleções pela quantidade, estrutura e roteiro. */
export function productDiff(state: ErpState, published: Item, revision: Item, structure?: ProductRevision): HistoryEvent[] {
  const events: HistoryEvent[] = []
  const before = labeledFields(state, published)
  const after = labeledFields(state, revision)
  before.forEach(([label, value], index) => {
    if (value !== after[index][1]) events.push({ label, before: value, after: after[index][1] })
  })
  const beforeCount = collections(published)
  collections(revision).forEach(([label, count], index) => {
    const was = beforeCount[index][1]
    if (was !== count) events.push({ label, before: `${was} item(ns)`, after: `${count} item(ns)` })
    else if (label === 'Parâmetros de inspeção' && JSON.stringify(catalogOf(published).inspectionSteps) !== JSON.stringify(catalogOf(revision).inspectionSteps)) {
      events.push({ label, before: `${was} passo(s)`, after: `${count} passo(s) revisados` })
    }
  })
  const filled = (item: Item) => Object.values(catalogOf(item).attributes).filter(value => value?.trim()).length
  if (filled(published) !== filled(revision)) events.push({ label: 'Atributos da família', before: `${filled(published)} preenchido(s)`, after: `${filled(revision)} preenchido(s)` })
  if (structure) {
    const lines = structure.lines ?? []
    if (JSON.stringify(lines) !== JSON.stringify(published.bom ?? [])) events.push({ label: 'Estrutura', before: `${(published.bom ?? []).length} item(ns)`, after: `${lines.length} item(ns) · versão ${structure.code}` })
    const services = structure.kitServices ?? []
    if (JSON.stringify(services) !== JSON.stringify(published.kitServices ?? [])) events.push({ label: 'Serviços do kit', before: `${(published.kitServices ?? []).length} serviço(s)`, after: `${services.length} serviço(s) · versão ${structure.code}` })
    if (structure.routing && JSON.stringify(structure.routing) !== JSON.stringify(published.routing ?? [])) {
      events.push({ label: 'Roteiro de produção', before: `${(published.routing ?? []).length} operação(ões)`, after: `${structure.routing.length} operação(ões) · versão ${structure.code}` })
    }
  }
  if (!events.length && fingerprint(published) !== fingerprint(revision)) events.push({ label: 'Outros campos do cadastro', before: 'versão publicada', after: 'alterados' })
  return events
}

const draftStructure = (state: ErpState, itemId: string) => state.productRevisions.find(entry => entry.itemId === itemId && entry.status === 'Rascunho')

/** Recusa a publicação quando falta campo obrigatório ou quando a revisão não mudou nada. */
export function publicationGate(state: ErpState, itemId: string) {
  const item = findItem(state, itemId)
  const target = item.draft ?? item
  if (catalogOf(target).lifecycle !== 'Em criação ou revisão') throw new DomainError(`${item.code} não tem cadastro em criação ou revisão para publicar`)
  const missing = publicationIssues(state, target)
  if (missing.length) throw new DomainError(`${item.code}: preencha antes de publicar · ${missing.join(', ')}`)
  const events = item.draft ? productDiff(state, item, item.draft, draftStructure(state, itemId)) : []
  if (item.draft && !events.length) throw new DomainError('Nenhuma alteração em relação à versão publicada: altere algum campo antes de publicar.')
  return events
}

const KEPT_ON_ITEM = new Set(['id', 'code', 'draft', 'catalog', 'stock', 'lots', 'bom', 'routing', 'currentRevisionId', 'revision', 'status'])

/** Troca o cadastro publicado pelo da revisão. Saldo, lotes e a estrutura vigente seguem do item; a estrutura nova entra pela liberação. */
function applyDraft(item: Item, draft: Item) {
  const record = item as unknown as Record<string, unknown>
  for (const key of Object.keys(record)) if (!KEPT_ON_ITEM.has(key) && !(key in draft)) delete record[key]
  for (const [key, value] of Object.entries(draft)) if (!KEPT_ON_ITEM.has(key)) record[key] = value
  const live = catalogOf(item)
  const next = draft.catalog!
  const known = new Set(next.audit.map(entry => `${entry.at}|${entry.text}`))
  next.audit = [...next.audit, ...live.audit.filter(entry => !known.has(`${entry.at}|${entry.text}`))].sort((a, b) => b.at.localeCompare(a.at))
  next.fiscalSync = live.fiscalSync
  item.catalog = next
  item.draft = undefined
}

/**
 * Publica o cadastro: cria a próxima versão do cadastro inteiro, registra no histórico o que mudou e deixa o produto Ativo.
 * Quem tem `produtos.ciclo.gerir` publica; não há segundo aprovador nem homologação por área.
 * A estrutura em rascunho é liberada junto, com vigência na data informada.
 */
export function publishProduct(state: ErpState, itemId: string, actor: string, role: Role = 'Gestor', validFrom = today(), fromChange = false) {
  const item = findItem(state, itemId)
  guard(item, role, 'ciclo')
  const linked = catalogOf(item.draft ?? item).revisionOrigin
  if (linked?.kind === 'ECO' && !fromChange) throw new DomainError(`${item.code}: a revisão é da mudança ${linked.id} e é publicada quando ela for implementada`)
  const events = publicationGate(state, itemId)
  const previous = catalogOf(item).publishedVersion
  const wasInactive = !!item.draft && catalogOf(item).lifecycle === 'Inativo'
  const previousLabel = situationLabel(item)
  const fiscalBefore = item.draft ? JSON.stringify(fiscalOf(item)) : ''
  const moldBefore = moldMinutes(item)
  const origin = catalogOf(item.draft ?? item).revisionOrigin
  if (item.draft) applyDraft(item, item.draft)
  const catalog = catalogOf(item)
  const version = previous + 1
  if (origin) events.unshift({ label: 'Origem da revisão', before: '—', after: origin.id })
  if (wasInactive) events.unshift({ label: 'Status', before: 'Inativo', after: 'Ativo' })
  events.unshift({ label: 'Versão', before: previous ? `v${previous}` : '—', after: `v${version}` })
  catalog.lifecycle = 'Ativo'
  catalog.publishedVersion = version
  catalog.revisionOrigin = undefined
  catalog.history.unshift({ id: nextId(state, 'PH'), at: now(), actor, version, events })
  const structure = draftStructure(state, itemId)
  if (structure) releaseRevision(state, structure.id, actor, validFrom)
  const moldAfter = moldMinutes(item)
  if (moldAfter !== undefined && moldAfter !== moldBefore) {
    const drafts = state.productRevisions.filter(entry => entry.status === 'Rascunho').flatMap(entry => entry.routing ?? [])
    for (const step of [...state.items.flatMap(entry => entry.routing ?? []), ...drafts]) {
      if (step.toolId === item.id) step.minutesPerUnit = moldAfter
    }
  }
  const physical = catalog.nature === 'Bem' || catalog.nature === 'Kit virtual'
  if (physical && (previous === 0 || fiscalBefore !== JSON.stringify(fiscalOf(item)))) {
    catalog.fiscalSync = { ...catalog.fiscalSync, status: catalog.fiscalSync?.status === 'Conflito' ? 'Conflito' : 'Enviar ao Omie', at: now(), by: actor }
  }
  commit(catalog, actor, [{ field: 'Situação', from: previousLabel, to: 'Ativo', reason: `Versão v${version} publicada` }])
  log(state, 'Produtos', actor, `${item.code}: versão v${version} publicada`, undefined, item.id)
  return { item, version }
}

/** Tempo por peça do molde (ciclo ÷ cavidades ativas), em minutos. Só muda os roteiros quando a versão do molde é publicada. */
const moldMinutes = (item: Item) => {
  const tooling = catalogOf(item).tooling
  if (tooling?.kind !== 'Molde') return undefined
  return Math.round(tooling.cycleSeconds / Math.max(1, tooling.activeCavities) / 60 * 10000) / 10000
}

const fiscalOf = (item: Item) => {
  const catalog = catalogOf(item)
  return { ncm: catalog.ncm, cest: catalog.cest, origin: catalog.origin, exTipi: catalog.exTipi, cClassTrib: catalog.cClassTrib }
}

/** Inativação oficial: só de produto Ativo, com justificativa no histórico e sem criar versão. O que já estava aberto segue. */
export function inactivateProduct(state: ErpState, itemId: string, justification: string, actor: string, role: Role = 'Gestor') {
  const item = findItem(state, itemId)
  const catalog = guard(item, role, 'ciclo')
  if (catalog.lifecycle !== 'Ativo') throw new DomainError('Só produto Ativo é inativado')
  if (item.draft) throw new DomainError('Há uma revisão aberta. Publique ou descarte antes de inativar')
  const reason = justification.trim()
  if (!reason) throw new DomainError('Informe a justificativa da inativação')
  catalog.lifecycle = 'Inativo'
  catalog.history.unshift({
    id: nextId(state, 'PH'), at: now(), actor,
    events: [{ label: 'Status', before: 'Ativo', after: 'Inativo' }, { label: 'Justificativa da inativação', before: '—', after: reason }],
  })
  commit(catalog, actor, [{ field: 'Situação', from: 'Ativo', to: 'Inativo', reason }])
  log(state, 'Produtos', actor, `${item.code}: inativado (${reason})`, undefined, item.id)
  return item
}

/* ---------- Parâmetros de inspeção ---------- */

/** Passos de inspeção com texto e imagens, como a instrução do serviço. O arquivo fica no estado (simulação do armazenamento). */
export function saveInspectionSteps(state: ErpState, itemId: string, steps: InstructionStepInput[], actor: string, role: Role = 'Gestor') {
  const item = editTarget(state, itemId)
  const catalog = editable(item, role, 'manufatura')
  const cleaned = cleanInstructionSteps(`insp-${item.id}`, steps)
  const signature = (list: InstructionStep[]) => list.map(step => `${step.text}#${step.images.map(image => image.name).join(',')}`).join('|')
  if (signature(cleaned) === signature(catalog.inspectionSteps)) throw new DomainError('Nada mudou nos parâmetros de inspeção')
  const before = catalog.inspectionSteps.length
  catalog.inspectionSteps = cleaned
  commit(catalog, actor, [{ field: 'Parâmetros de inspeção', from: `${before} passo(s)`, to: `${cleaned.length} passo(s)` }])
  return cleaned
}

/** Leitura para a Qualidade: os parâmetros da versão publicada (a revisão aberta só vale depois de publicada). */
export function inspectionParameters(state: ErpState, itemId: string) {
  const item = findItem(state, itemId)
  const catalog = catalogOf(item)
  return {
    itemId: item.id,
    code: item.code,
    name: item.name,
    version: catalog.publishedVersion,
    steps: catalog.lifecycle === 'Ativo' ? catalog.inspectionSteps : [],
  }
}
