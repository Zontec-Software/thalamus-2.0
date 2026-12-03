import { computed, reactive, ref, watch, type Ref } from 'vue'
import { catalogOf } from '../../domain/catalog'
import { productFeature } from '../../domain/access'
import { useErpStore } from '../../stores/erp'
import type { CatalogLayer, Item, ItemLifecycle, Role } from '../../types/domain'

const capabilityLayer: Record<CatalogLayer, string> = {
  nucleo: 'nucleo.gerir', estoque: 'estoque.gerir', unidades: 'estoque.gerir', manufatura: 'manufatura.gerir',
  ferramental: 'ferramental.gerir', comercial: 'comercial.gerir', fiscal: 'fiscal.gerir', midia: 'midia.gerir',
  projetos: 'projetos.gerir', ciclo: 'ciclo.gerir',
}

/**
 * Espelha a regra do domínio para travar o formulário antes de o usuário tentar salvar.
 * Recebe o que a tela mostra: a revisão aberta, o produto em criação ou a versão publicada (que só se lê).
 */
export function readOnly(item: Item, role: Role, layer: CatalogLayer) {
  const catalog = catalogOf(item)
  void role
  return !!catalog.deletedAt || catalog.lifecycle !== 'Em criação ou revisão' || !useErpStore().can(productFeature(capabilityLayer[layer]))
}

export const LIFE_TONE: Record<ItemLifecycle, string> = {
  'Em criação ou revisão': 'warning', Ativo: 'success', Inativo: 'neutral',
}

/** Tom da situação exibida: Em criação, Em revisão, Ativo ou Inativo. */
export const SITUATION_TONE: Record<string, string> = { 'Em criação': 'warning', 'Em revisão': 'info', Ativo: 'success', Inativo: 'neutral', Excluído: 'neutral' }

export const FLAG_TONE: Record<string, string> = {
  'Sem NCM': 'danger', 'Sem CEST': 'danger', 'GTIN × NCM divergente': 'danger', 'Revisão aberta': 'info', 'Fiscal em conflito com o Omie': 'danger', Excluído: 'neutral',
}

export const PAGE_SIZES = [25, 50, 100]

/** Paginação local; volta à primeira página quando o conjunto filtrado muda. */
export function usePager<T>(rows: Ref<T[]>, initial = 25, noun = 'produtos') {
  const page = ref(1)
  const size = ref(initial)
  const pages = computed(() => Math.max(1, Math.ceil(rows.value.length / size.value)))
  const slice = computed(() => rows.value.slice((page.value - 1) * size.value, page.value * size.value))
  const range = computed(() => {
    if (!rows.value.length) return `0 ${noun}`
    const start = (page.value - 1) * size.value + 1
    return `${start}–${Math.min(rows.value.length, page.value * size.value)} de ${rows.value.length}`
  })
  watch([() => rows.value.length, size], () => { if (page.value > pages.value) page.value = 1 })
  return { page, size, pages, slice, range }
}

export type HeaderFilterKind = 'text' | 'number' | 'date'
export type HeaderFilterOp = 'starts' | 'ends' | 'contains' | 'not-contains' | 'equals' | 'not-equals' | 'gt' | 'gte' | 'lt' | 'lte' | 'after' | 'before' | 'from' | 'until'
export const HEADER_FILTER_OPS: { id: HeaderFilterOp; label: string }[] = [
  { id: 'starts', label: 'Começa com' },
  { id: 'ends', label: 'Termina com' },
  { id: 'contains', label: 'Contém' },
  { id: 'not-contains', label: 'Não contém' },
  { id: 'equals', label: 'Igual a' },
  { id: 'not-equals', label: 'Diferente de' },
]
const NUMBER_FILTER_OPS: { id: HeaderFilterOp; label: string }[] = [
  { id: 'gt', label: 'Maior que' },
  { id: 'gte', label: 'Maior ou igual a' },
  { id: 'lt', label: 'Menor que' },
  { id: 'lte', label: 'Menor ou igual a' },
  { id: 'equals', label: 'Igual a' },
  { id: 'not-equals', label: 'Diferente de' },
]
const DATE_FILTER_OPS: { id: HeaderFilterOp; label: string }[] = [
  { id: 'after', label: 'Depois de' },
  { id: 'from', label: 'A partir de' },
  { id: 'before', label: 'Antes de' },
  { id: 'until', label: 'Até' },
  { id: 'equals', label: 'Igual a' },
  { id: 'not-equals', label: 'Diferente de' },
]

export function filterOps(kind: HeaderFilterKind = 'text') {
  if (kind === 'number') return NUMBER_FILTER_OPS
  if (kind === 'date') return DATE_FILTER_OPS
  return HEADER_FILTER_OPS
}

/** Condição que vale quando a coluna ainda está na comparação de texto. */
export function activeFilterOp(op: HeaderFilterOp, kind: HeaderFilterKind = 'text'): HeaderFilterOp {
  const ops = filterOps(kind)
  return ops.some(entry => entry.id === op) ? op : ops[0].id
}

export type HeaderFilterColumn = 'code' | 'name' | 'type' | 'class' | 'company' | 'brand' | 'abc' | 'price' | 'model' | 'unit' | 'stock' | 'ncm' | 'gtin' | 'version' | 'updated' | 'lifecycle' | 'flags'

export function blankHeaderFilters(): Record<HeaderFilterColumn, { value: string; op: HeaderFilterOp }> {
  const columns: HeaderFilterColumn[] = ['code', 'name', 'type', 'class', 'company', 'brand', 'abc', 'price', 'model', 'unit', 'stock', 'ncm', 'gtin', 'version', 'updated', 'lifecycle', 'flags']
  return Object.fromEntries(columns.map(id => [id, { value: '', op: 'contains' as HeaderFilterOp }])) as Record<HeaderFilterColumn, { value: string; op: HeaderFilterOp }>
}

/** Compara o texto exibido na célula com a condição escolhida no cabeçalho. */
export function headerFilterMatches(text: string, value: string, op: HeaderFilterOp) {
  const needle = value.trim().toLowerCase()
  if (!needle) return true
  const hay = text.toLowerCase()
  if (op === 'starts') return hay.startsWith(needle)
  if (op === 'ends') return hay.endsWith(needle)
  if (op === 'contains') return hay.includes(needle)
  if (op === 'not-contains') return !hay.includes(needle)
  if (op === 'equals') return hay === needle
  if (op === 'not-equals') return hay !== needle
  return false
}

/** Compara um número da linha com o valor digitado no filtro. */
export function numberFilterMatches(actual: number | null | undefined, value: string, op: HeaderFilterOp) {
  const raw = value.trim().replace(/\s/g, '').replace(',', '.')
  if (!raw) return true
  const needle = Number(raw)
  if (!Number.isFinite(needle) || actual == null || !Number.isFinite(actual)) return false
  const used = activeFilterOp(op, 'number')
  if (used === 'gt') return actual > needle
  if (used === 'gte') return actual >= needle
  if (used === 'lt') return actual < needle
  if (used === 'lte') return actual <= needle
  if (used === 'not-equals') return actual !== needle
  return actual === needle
}

/** Compara uma data ISO (aaaa-mm-dd) com o dia escolhido no filtro. */
export function dateFilterMatches(actual: string | null | undefined, value: string, op: HeaderFilterOp) {
  const needle = value.trim().slice(0, 10)
  if (!needle) return true
  const day = actual?.slice(0, 10) ?? ''
  const used = activeFilterOp(op, 'date')
  if (!day) return used === 'not-equals'
  if (used === 'after') return day > needle
  if (used === 'from') return day >= needle
  if (used === 'before') return day < needle
  if (used === 'until') return day <= needle
  if (used === 'not-equals') return day !== needle
  return day === needle
}

export type ListColumn = 'type' | 'class' | 'company' | 'brand' | 'abc' | 'price' | 'model' | 'unit' | 'stock' | 'ncm' | 'gtin' | 'version' | 'updated' | 'flags'
export const LIST_COLUMNS: { id: ListColumn; label: string }[] = [
  { id: 'class', label: 'Classe (Família)' },
  { id: 'type', label: 'Tipo' },
  { id: 'company', label: 'Empresa' },
  { id: 'brand', label: 'Marca e linha' },
  { id: 'abc', label: 'Curva ABC' },
  { id: 'price', label: 'Preço (tabela padrão)' },
  { id: 'model', label: 'Grade' },
  { id: 'unit', label: 'Unidade' },
  { id: 'stock', label: 'Saldo' },
  { id: 'ncm', label: 'NCM' },
  { id: 'gtin', label: 'EAN' },
  { id: 'version', label: 'Versão publicada' },
  { id: 'updated', label: 'Alterado por' },
  { id: 'flags', label: 'Pendências' },
]

const COLUMNS_KEY = 'thalamus-produtos-colunas-v2'
const savedColumns = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(COLUMNS_KEY) ?? 'null')
    return Array.isArray(raw) ? raw as ListColumn[] : undefined
  } catch {
    return undefined
  }
})()

/** Filtros da lista sobrevivem à ida e volta da página do item. */
export const listState = reactive({
  query: '',
  classId: '',
  flag: '',
  brand: '',
  category: '',
  abc: '' as '' | 'A' | 'B' | 'C',
  showDeleted: false,
  sort: 'code' as 'code' | 'name' | 'lifecycle' | 'stock' | 'updated',
  desc: false,
  columns: savedColumns ?? ['class', 'type', 'company'] as ListColumn[],
  headerFilters: blankHeaderFilters(),
})

watch(() => [...listState.columns], columns => localStorage.setItem(COLUMNS_KEY, JSON.stringify(columns)))
