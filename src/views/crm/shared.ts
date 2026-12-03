import { computed, reactive, watch } from 'vue'
import { DEFAULT_TENANT, activeCompanies, companyIdOf } from '../../domain/engine'
import { funnelOf, opportunityIsOpen, opportunityIsWon } from '../../domain/enterprise'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import { registryOptions } from '../../domain/registry'
import type { Opportunity, OpportunityFunnel, Proposal, RegistryKind } from '../../types/domain'

/** Ano e mês do relógio da demonstração (29/10/2026). */
export const CRM_YEAR = 2026
export const CRM_MONTH = '2026-10'

/** Valores de partida. A lista em uso vem de Cadastros gerais (`useCrmLists`). */
export const CRM_SOURCES = ['Site', 'Feira', 'Indicação', 'Prospecção']
export { CLIENT_VERTICALS as CRM_VERTICALS } from '../../domain/partners'
export const LOSS_REASONS = ['Preço', 'Prazo', 'Solução', 'Concorrente', 'Cancelamento', 'Outro']
export const REFUSAL_REASONS = ['Preço', 'Prazo', 'Solução', 'Concorrente', 'Outro']

/** Origem, motivo de perda e motivo de recusa mantidos em Cadastros gerais. */
export function useCrmLists() {
  const store = useErpStore()
  const ui = useUiStore()
  const from = (kind: RegistryKind, fallback: string[]) => computed(() => {
    const list = registryOptions(store.state, kind, ui.activeTenantId)
    return list.length ? list : fallback
  })
  return {
    sources: from('Origem de oportunidade', CRM_SOURCES),
    lossReasons: from('Motivo de perda', LOSS_REASONS),
    refusalReasons: from('Motivo de recusa', REFUSAL_REASONS),
  }
}

/** Vendedor, funil e solução valem para todas as abas do CRM. */
export const crmScope = reactive({ owner: '', funnel: '' as '' | OpportunityFunnel, solution: '' })

export const lifeOf = (entry: Opportunity) => opportunityIsWon(entry) ? 'won' as const : entry.stage === 'Perdido' ? 'lost' as const : 'open' as const

export const DEAL_TYPES = ['Venda', 'Locação', 'Recorrente'] as const

export type OpportunityColumn = 'id' | 'client' | 'stage' | 'owner' | 'temperature' | 'source' | 'segment' | 'close' | 'created' | 'tenant'
export const OPPORTUNITY_COLUMNS: { id: OpportunityColumn; label: string }[] = [
  { id: 'id', label: 'Código da oportunidade' },
  { id: 'client', label: 'Cliente' },
  { id: 'stage', label: 'Fase' },
  { id: 'owner', label: 'Vendedor' },
  { id: 'temperature', label: 'Temperatura' },
  { id: 'source', label: 'Origem' },
  { id: 'segment', label: 'Vertical' },
  { id: 'close', label: 'Previsão' },
  { id: 'created', label: 'Criação' },
  { id: 'tenant', label: 'Empresa' },
]

const COLUMNS_KEY = 'thalamus-crm-colunas-v3'
const savedColumns = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(COLUMNS_KEY) ?? 'null')
    return Array.isArray(raw) ? raw.filter((id): id is OpportunityColumn => OPPORTUNITY_COLUMNS.some(column => column.id === id)) : undefined
  } catch {
    return undefined
  }
})()

export const ATTENTION_SIGNALS = ['Sem status', 'Sem próxima ação', 'Fechamento vencido'] as const
export const opportunityList = reactive({
  query: '',
  sort: 'close' as 'id' | 'close' | 'created' | 'value',
  desc: false,
  columns: savedColumns ?? OPPORTUNITY_COLUMNS.map(column => column.id),
})
watch(() => [...opportunityList.columns], columns => localStorage.setItem(COLUMNS_KEY, JSON.stringify(columns)))

export function proposalSituation(status: Proposal['status']) {
  if (status === 'Aceita') return 'Aprovada'
  if (status === 'Recusada' || status === 'Vencida' || status === 'Cancelada') return 'Encerrada'
  if (status === 'Em aprovação') return 'Aguardando aprovação'
  return 'Em análise'
}

export function monthSlice(amount: number, monthly: number[] | undefined, monthIndex: number) {
  if (monthly && monthly.length === 12) return monthly[monthIndex] ?? 0
  return amount / 12
}

/** Sinais de gestão à vista de uma oportunidade em aberto. */
export function attentionOf(entry: Opportunity, today: string) {
  if (!opportunityIsOpen(entry)) return []
  const signals: string[] = []
  if (!entry.statusNote?.trim()) signals.push(ATTENTION_SIGNALS[0])
  if (!entry.activities.some(activity => !activity.done)) signals.push(ATTENTION_SIGNALS[1])
  if (entry.expectedClose < today) signals.push(ATTENTION_SIGNALS[2])
  return signals
}

/** Oportunidades e propostas do tenant ativo e do vendedor escolhido. */
export function useCrmScope() {
  const store = useErpStore()
  const ui = useUiStore()
  const tenantIds = computed(() => [ui.activeTenantId])
  const inScope = (tenantId?: string) => !tenantId || tenantIds.value.includes(tenantId)
  /** Sem a chave da equipe, o vendedor enxerga só o que é dele. */
  const canTeam = computed(() => store.can('crm.equipe.consultar'))
  const owner = computed(() => canTeam.value ? crmScope.owner : ui.sessionUserId)
  const opportunities = computed(() => store.state.opportunities.filter(entry => inScope(entry.tenantId) && (!owner.value || entry.ownerId === owner.value)
    && (!crmScope.funnel || funnelOf(entry) === crmScope.funnel) && (!crmScope.solution || !!entry.solutionIds?.includes(crmScope.solution))))
  const opportunityIds = computed(() => new Set(opportunities.value.map(entry => entry.id)))
  const proposals = computed(() => store.state.proposals.filter(entry => opportunityIds.value.has(entry.opportunityId)))
  const sellers = computed(() => [...new Map(store.state.users
    .filter(entry => !entry.platformMaster && (entry.role === 'Comercial' || entry.role === 'Supervisão comercial' || entry.role === 'Gestor' || entry.role === 'Admin') && (canTeam.value || entry.id === ui.sessionUserId))
    .map(entry => [entry.id, entry])).values()])
  const tenantName = (id?: string) => store.state.tenants.find(entry => entry.id === (id ?? ui.activeTenantId))?.tradeName ?? '—'
  return { canTeam, owner, tenantIds, inScope, opportunities, proposals, sellers, tenantName, ...useCompanies() }
}

/** Empresas do cadastro interno (Roboflex, Zontec...). A padrão vem primeiro. */
export function useCompanies() {
  const store = useErpStore()
  const ui = useUiStore()
  const tenant = () => ui.activeTenantId || DEFAULT_TENANT
  const companies = computed(() => activeCompanies(store.state, tenant()))
  const defaultCompanyId = computed(() => companies.value.find(entry => entry.isDefault)?.id ?? companies.value[0]?.id ?? '')
  const companyName = (id?: string) => store.state.companies.find(entry => entry.id === id)?.tradeName ?? '—'
  /** Empresa do registro: a dele ou, sem empresa, a padrão. */
  const companyOfRecord = (record?: { companyId?: string }) => companyIdOf(store.state, record, tenant())
  return { companies, defaultCompanyId, companyName, companyOfRecord }
}
