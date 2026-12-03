import { hasFullAccess } from './access'
import { sellable } from './catalog'
import { currentOwnerOf } from './crmEffort'
import type { ErpState } from './engine'
import { DEFAULT_TENANT, DomainError, activeCompanies, assertUsable, getItem, log, now, salesOrderStatus, today } from './engine'
import { createRevisionRequest } from './revisions'
import {
  FISCAL_SCENARIOS, SALES_PIPELINE, addProposalLine, advanceProposal, approveSalesGoal, cancelProposal, cancelSalesOrder, confirmSalesOrder, createDemand, createOpportunity, createProject, createProposal,
  listPrice, opportunityIsOpen, opportunityIsWon, proposalIsLive, proposalSalesStage, reopenWonOpportunity, reviseProposal, salesDocuments, setSalesGoal, tasksForRole, updateProposal,
  type SalesDocument, type SalesStage,
} from './enterprise'
import { missingProfile } from './organization'
import { assertClientOpen, createPartner } from './partners'
import { assignPartnerOwner } from './crmRoutine'
import type { BusinessPartner, CrmActivity, FiscalScenario, Opportunity, ProjectRequest, Proposal, ProposalSalesStage, Role, SalesGoal } from '../types/domain'

/* Comercial: as telas Painel, CRM, Pedidos (propostas comerciais) e Clientes, e a parte comercial de Minhas tarefas.
 * Monta o que essas telas pedem a partir das regras do CRM e das propostas, sem duplicar nenhuma delas. */

/* ---------- Proposta com itens ---------- */

export interface ProposalItemInput { itemId?: string; serviceId?: string; quantity: number }
export interface ProposalDraftInput {
  lines: ProposalItemInput[]
  paymentTerms: string
  deliveryDate: string
  fiscalScenario: FiscalScenario
  /** `false` salva como rascunho, sem enviar. Ausente ou `true` cria e envia. */
  send?: boolean
}

/** Confere tudo antes de gravar: sem isto, um item recusado deixaria um rascunho pela metade. */
function assertDraft(state: ErpState, input: ProposalDraftInput) {
  if (!input.lines.length) throw new DomainError('Adicione ao menos um item')
  for (const line of input.lines) {
    if (!(line.quantity > 0)) throw new DomainError('Informe a quantidade de cada item')
    if (line.itemId) assertUsable(getItem(state, line.itemId), 'venda')
    else if (!line.serviceId || !state.services.some(entry => entry.id === line.serviceId)) throw new DomainError('Escolha o produto ou o serviço de cada item')
  }
  if (!input.paymentTerms.trim()) throw new DomainError('Escolha a condição de pagamento')
  if (!input.deliveryDate) throw new DomainError('Informe a data de entrega')
  if (input.deliveryDate < today()) throw new DomainError('A entrega não fica antes de hoje')
  if (!FISCAL_SCENARIOS.includes(input.fiscalScenario)) throw new DomainError('Escolha o cenário fiscal')
}

/**
 * Nova proposta da oportunidade: os itens, a condição, a entrega e o cenário fiscal. A validade é de sete dias úteis.
 * Salvar envia ao cliente; desconto acima do limite passaria antes pela aprovação.
 */
export function createProposalWithItems(state: ErpState, opportunityId: string, input: ProposalDraftInput, actor: string) {
  assertDraft(state, input)
  const proposal = createProposal(state, opportunityId, actor)
  proposal.lines = []
  for (const line of input.lines) addProposalLine(state, proposal.id, line, actor)
  updateProposal(state, proposal.id, { paymentTerms: input.paymentTerms, suggestedDate: input.deliveryDate, fiscalScenario: input.fiscalScenario }, actor)
  return input.send === false ? proposal : advanceProposal(state, proposal.id, actor)
}

/**
 * Proposta criada direto em Propostas comerciais. A venda continua tendo oportunidade: ela nasce junto, já na fase Proposta,
 * marcada como proposta direta, para o funil e o painel contarem a venda.
 */
export function createDirectProposal(
  state: ErpState,
  input: ProposalDraftInput & { partnerId: string; ownerId: string; tenantId: string; companyId?: string },
  actor: string,
) {
  if (!input.partnerId) throw new DomainError('Escolha o cliente')
  assertClientOpen(state, input.partnerId)
  assertDraft(state, input)
  const partner = state.partners.find(entry => entry.id === input.partnerId)!
  const opportunity = createOpportunity(state, {
    partnerId: partner.id, title: `Proposta direta · ${partner.name}`, ownerId: input.ownerId, value: 0, expectedClose: input.deliveryDate,
    source: 'Cliente existente', nextAction: 'Acompanhar a proposta', tenantId: input.tenantId, companyId: input.companyId, contact: partner.contact || undefined,
    email: partner.email || undefined, phone: partner.phone, segment: partner.vertical, directProposal: true,
    itemIds: input.lines.flatMap(line => line.itemId ? [line.itemId] : []),
  }, actor)
  log(state, 'CRM', actor, 'Criada diretamente em Propostas comerciais', undefined, opportunity.id)
  return createProposalWithItems(state, opportunity.id, input, actor)
}

/** Etapas em que os itens ainda mudam por nova versão. Depois do planejamento, volte a etapa ou cancele. */
const ITEMS_EDITABLE: SalesStage[] = ['Enviada', 'Aprovada', 'Recusada', 'Vencida']
export const itemsEditable = (state: ErpState, proposal: Proposal) => ITEMS_EDITABLE.includes(proposalSalesStage(state, proposal))

/**
 * Editar os itens gera a versão seguinte, de novo na etapa Enviada. A anterior fica no histórico, substituída.
 * Se a anterior já estava aprovada, o pedido dela é cancelado e a oportunidade volta para a fase Proposta.
 * O preço de um item que continua é mantido; item novo entra pelo preço de tabela.
 */
export function editProposalItems(state: ErpState, id: string, lines: ProposalItemInput[], actor: string) {
  const previous = state.proposals.find(entry => entry.id === id)
  if (!previous) throw new DomainError('Proposta não encontrada')
  const stage = proposalSalesStage(state, previous)
  if (!ITEMS_EDITABLE.includes(stage)) {
    throw new DomainError(stage === 'Cancelada' ? 'Proposta cancelada não muda' : SALES_PIPELINE.includes(stage) ? `A proposta está em ${stage}. Volte a etapa ou cancele para mudar os itens` : 'Envie a proposta antes de mudar os itens')
  }
  const order = previous.salesOrderId ? state.salesOrders.find(entry => entry.id === previous.salesOrderId) : undefined
  if (previous.status === 'Aceita') {
    if (previous.rentalContractId || !order) throw new DomainError('Proposta de locação ou de solução aceita não ganha nova versão')
    if (order.planned || order.shipment) throw new DomainError(`O pedido ${order.id} já foi planejado: o cancelamento passa pelo PCP`)
  }
  assertDraft(state, { lines, paymentTerms: previous.paymentTerms ?? '28 dias', deliveryDate: previous.suggestedDate < today() ? today() : previous.suggestedDate, fiscalScenario: previous.fiscalScenario ?? '1 - Venda direta' })
  if (previous.status === 'Aceita' && order) {
    cancelSalesOrder(state, order.id, 'Substituído por nova versão da proposta', actor)
    previous.status = 'Enviada'
    reopenWonOpportunity(state, previous.opportunityId, actor)
  }
  const kept = new Map(previous.lines.map(line => [line.itemId ?? line.serviceId, line]))
  const next = reviseProposal(state, id, actor)
  next.salesStage = undefined
  next.invoiceNumber = undefined
  next.lines = []
  for (const line of lines) {
    const before = kept.get(line.itemId ?? line.serviceId)
    addProposalLine(state, next.id, { ...line, unitPrice: before?.unitPrice }, actor)
    const added = next.lines.at(-1)!
    if (before?.patternId) added.patternId = before.patternId
  }
  return advanceProposal(state, next.id, actor)
}

/** Número da proposta sem o sufixo da versão. */
export const proposalNumber = (proposal: Pick<Proposal, 'id' | 'rootId'>) => proposal.rootId ?? proposal.id

/**
 * Muda a etapa do documento de venda, para frente ou para trás. Voltar pede justificativa.
 * Aprovada (ou além) aceita a proposta e cria o pedido; Em planejamento (ou além) confirma o pedido para Operações;
 * Faturada sem nota do pedido gera o número da nota. Produção e Expedição só registram a etapa, até a integração com Operações.
 */
export function moveSalesStage(state: ErpState, id: string, target: SalesStage, reason: string, actor: string) {
  const proposal = state.proposals.find(entry => entry.id === id)
  if (!proposal) throw new DomainError('Proposta não encontrada')
  const current = proposalSalesStage(state, proposal)
  if (target === current) return proposal
  if (current === 'Cancelada') throw new DomainError('Proposta cancelada não muda de etapa')
  if (current === 'Recusada' || current === 'Vencida') throw new DomainError(`Proposta ${current.toLowerCase()}: edite os itens para enviar uma nova versão`)
  if (current === 'Rascunho') throw new DomainError('Envie a proposta antes de mudar a etapa')
  if (current === 'Em aprovação') throw new DomainError('O desconto aguarda a aprovação de outra pessoa')
  if (target === 'Cancelada') throw new DomainError('Use Cancelar proposta e informe a justificativa')
  const to = SALES_PIPELINE.indexOf(target)
  const from = SALES_PIPELINE.indexOf(current)
  if (to < 0) throw new DomainError(`${target} não é etapa do documento`)
  const back = to < from
  if (back && reason.trim().length < 3) throw new DomainError('Informe a justificativa do retorno')
  if (!back) {
    if (to >= SALES_PIPELINE.indexOf('Aprovada') && proposal.status === 'Enviada') advanceProposal(state, id, actor)
    const order = proposal.salesOrderId ? state.salesOrders.find(entry => entry.id === proposal.salesOrderId) : undefined
    if (to >= SALES_PIPELINE.indexOf('Em planejamento') && order && salesOrderStatus(state, order) === 'Aguardando análise') confirmSalesOrder(state, order.id, actor)
    if (target === 'Faturada' && !invoiceOf(state, proposal.salesOrderId) && !proposal.invoiceNumber) {
      proposal.invoiceNumber = `NF-SIM-${String(state.counters.NFS = (state.counters.NFS ?? 300) + 1).padStart(4, '0')}`
    }
  }
  proposal.salesStage = target as ProposalSalesStage
  log(state, 'Comercial', actor, back ? `Voltou de ${current} para ${target}: ${reason.trim()}` : `Etapa ${target}`, proposal.salesOrderId, proposal.id)
  return proposal
}

/**
 * Cancelar a proposta, em qualquer etapa, com justificativa. Cancela também o pedido.
 * Pedido já planejado é cancelado do mesmo jeito e o registro avisa que as OPs precisam ser encerradas pelo PCP.
 */
export function cancelSalesDocument(state: ErpState, id: string, reason: string, actor: string) {
  const proposal = state.proposals.find(entry => entry.id === id)
  if (!proposal) throw new DomainError('Proposta não encontrada')
  if (!reason.trim()) throw new DomainError('Informe a justificativa')
  const order = proposal.salesOrderId ? state.salesOrders.find(entry => entry.id === proposal.salesOrderId) : undefined
  if (proposal.status === 'Cancelada' || order?.cancelledAt) throw new DomainError('Proposta já cancelada')
  if (proposalIsLive(proposal)) return cancelProposal(state, id, reason, actor)
  if (proposal.status !== 'Aceita') throw new DomainError(`Proposta ${proposal.status.toLowerCase()} não precisa ser cancelada`)
  if (order && !order.planned && !order.shipment) cancelSalesOrder(state, order.id, reason, actor)
  else if (order) {
    order.cancelledAt = now()
    order.cancelReason = reason.trim()
    log(state, 'Comercial', actor, `${order.id} cancelado já planejado: o PCP precisa encerrar as OPs`, order.id)
  }
  proposal.status = 'Cancelada'
  proposal.cancelReason = reason.trim()
  log(state, 'Comercial', actor, `${proposal.id} cancelada: ${reason.trim()}`, order?.id, proposal.id)
  return proposal
}

/** Nota fiscal do pedido: a do embarque, a nota autorizada do Omie ligada a ele ou a gerada ao marcar Faturada. */
export function invoiceOf(state: ErpState, orderId?: string) {
  if (!orderId) return undefined
  const order = state.salesOrders.find(entry => entry.id === orderId)
  return order?.shipment?.invoice ?? state.saleInvoices.find(entry => entry.salesOrderId === orderId && entry.status === 'Autorizada')?.number
    ?? state.proposals.find(entry => entry.salesOrderId === orderId && entry.salesStage === 'Faturada')?.invoiceNumber
}

/** Nota da proposta: a do pedido ou, sem pedido, a gerada ao marcar Faturada. Só aparece na etapa Faturada ou se o pedido já tem nota. */
export function proposalInvoice(state: ErpState, proposal: Proposal) {
  return invoiceOf(state, proposal.salesOrderId) ?? (proposalSalesStage(state, proposal) === 'Faturada' ? proposal.invoiceNumber : undefined)
}

/** Linha de Propostas comerciais com a empresa do documento (a da proposta, a do pedido ou a padrão). */
export type CommercialRow = SalesDocument & { companyId: string; version: number }

/** Cada versão enviada é uma linha de Propostas comerciais, com o pedido importado do Omie que não tem proposta. */
export function commercialProposals(state: ErpState): CommercialRow[] {
  const fallback = activeCompanies(state).find(entry => entry.isDefault)?.id ?? ''
  const versions = state.proposals.filter(entry => entry.status !== 'Rascunho').map(proposal => {
    const order = proposal.salesOrderId ? state.salesOrders.find(entry => entry.id === proposal.salesOrderId) : undefined
    const stage = proposal.cancelReason?.startsWith('Substituída') ? 'Cancelada' as const : proposalSalesStage(state, proposal)
    const companyId = proposal.companyId ?? order?.companyId ?? state.opportunities.find(entry => entry.id === proposal.opportunityId)?.companyId ?? fallback
    return {
      key: proposal.id, number: proposalNumber(proposal), partnerId: proposal.partnerId, stage, companyId, version: proposal.version ?? 1,
      value: order ? order.value : Math.round(proposal.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0) * (1 - proposal.discount / 100) * 100) / 100,
      deliveryDate: order?.promisedDate ?? proposal.suggestedDate, date: proposal.createdAt, proposal, order, opportunityId: proposal.opportunityId,
    }
  })
  const omieOnly = salesDocuments(state).filter(row => !row.proposal).map(row => ({ ...row, companyId: row.order?.companyId ?? fallback, version: 1 }))
  return [...versions, ...omieOnly].sort((a, b) => b.date.localeCompare(a.date))
}

/* ---------- Painel ---------- */

export type Pendency = 'Ação vencida' | 'Sem próxima ação' | 'Sem responsável' | 'Em dia'
const PENDENCY_ORDER: Pendency[] = ['Ação vencida', 'Sem próxima ação', 'Sem responsável', 'Em dia']

/** O que a oportunidade aberta pede: a ação vencida vem antes da falta de próxima ação, que vem antes da falta de responsável. */
export function pendencyOf(entry: Pick<Opportunity, 'activities' | 'ownerId'>, on = today()): Pendency {
  const open = entry.activities.filter(activity => !activity.done)
  if (open.some(activity => activity.at.slice(0, 10) < on)) return 'Ação vencida'
  if (!open.length) return 'Sem próxima ação'
  if (!entry.ownerId) return 'Sem responsável'
  return 'Em dia'
}

/** Oportunidades abertas, com pendência primeiro e, dentro dela, a previsão mais próxima. */
export function attentionList<T extends Opportunity>(opportunities: T[], on = today()) {
  return opportunities.filter(opportunityIsOpen)
    .map(entry => ({ entry, pendency: pendencyOf(entry, on) }))
    .sort((a, b) => PENDENCY_ORDER.indexOf(a.pendency) - PENDENCY_ORDER.indexOf(b.pendency) || a.entry.expectedClose.localeCompare(b.entry.expectedClose))
}

/** Próxima ação em aberto, pela data. */
export const nextActionOf = (entry: Pick<Opportunity, 'activities'>) => entry.activities.filter(activity => !activity.done).sort((a, b) => a.at.localeCompare(b.at))[0]

/** Quantidade e valor por fase. A largura da barra segue a quantidade. */
export function salesFunnel(opportunities: Opportunity[], stages: Opportunity['stage'][]) {
  return stages.map(stage => {
    const list = opportunities.filter(entry => entry.stage === stage || (stage === 'Ganho' && opportunityIsWon(entry)))
    return { stage, count: list.length, value: list.reduce((sum, entry) => sum + entry.value, 0) }
  })
}

/** Conversão do recorte: ganhas sobre ganhas e perdidas. Sem nenhuma encerrada, a conversão é 0%. */
export function conversionOf(opportunities: Opportunity[]) {
  const won = opportunities.filter(opportunityIsWon).length
  const lost = opportunities.filter(entry => entry.stage === 'Perdido').length
  return { won, lost, rate: won + lost ? won / (won + lost) : 0 }
}

/** Tempo em aberto: conta da primeira proposta ou, sem proposta, da ação mais antiga; sem nenhuma, da criação. */
export function openSince(state: Pick<ErpState, 'proposals'>, entry: Pick<Opportunity, 'id' | 'activities' | 'createdAt'>, on = today()) {
  const proposal = state.proposals.filter(item => item.opportunityId === entry.id).map(item => item.createdAt).sort()[0]
  const action = entry.activities.map(item => item.at).sort()[0]
  const since = (proposal ?? action ?? entry.createdAt ?? on).slice(0, 10)
  return { since, days: Math.max(0, Math.round((new Date(on).getTime() - new Date(since).getTime()) / 86_400_000)), from: proposal ? 'proposta' as const : action ? 'ação' as const : 'criação' as const }
}

/** Meses do ano que já passaram e não mudam mais de meta. */
export function frozenMonths(year: number, on = today()) {
  const [currentYear, currentMonth] = on.split('-').map(Number)
  if (year < currentYear) return 12
  if (year > currentYear) return 0
  return currentMonth - 1
}

/**
 * Rateia a soma do ano pelos meses abertos. Os congelados ficam como estão; o último mês aberto absorve o resto.
 * Nunca recusa nem fica negativo: soma abaixo do que já passou zera os meses abertos.
 */
export function rateGoal(total: number, months: number[], frozen: number) {
  const list = Array.from({ length: 12 }, (_, index) => Math.max(0, Number(months[index]) || 0))
  if (frozen >= 12) return list
  const fixed = list.slice(0, frozen).reduce((sum, value) => sum + value, 0)
  const rest = Math.max(0, Math.round(Number(total) || 0) - fixed)
  const open = 12 - frozen
  const base = Math.floor(rest / open)
  return list.map((value, index) => index < frozen ? value : index === 11 ? rest - base * (open - 1) : base)
}

const monthsOf = (goal?: SalesGoal) => goal?.monthlyAmounts?.length === 12 ? [...goal.monthlyAmounts] : Array.from({ length: 12 }, () => (goal?.amount ?? 0) / 12)

/** Meta do recorte, mês a mês: uma empresa ou a soma das empresas pedidas. */
export function goalOf(state: ErpState, tenantId: string, companyIds: string[], year: number) {
  const goals = state.salesGoals.filter(entry => entry.tenantId === tenantId && entry.year === year && companyIds.includes(entry.companyId))
  const months = Array.from({ length: 12 }, (_, index) => goals.reduce((sum, goal) => sum + monthsOf(goal)[index], 0))
  return { goals, months, total: months.reduce((sum, value) => sum + value, 0), pending: goals.filter(goal => !goal.approvedBy) }
}

/**
 * Grava a meta. Com uma empresa, a meta é dela. Com "Todas as empresas" (companyId vazio), cada mês aberto é dividido
 * igualmente entre as empresas ativas e a meta de "Todas" é a soma. Mês que já passou não muda. A meta segue para aprovação.
 */
export function saveSalesGoal(state: ErpState, tenantId: string, companyId: string, year: number, months: number[], actor: string, on = today()) {
  const frozen = frozenMonths(year, on)
  if (frozen >= 12) throw new DomainError('O ano já passou: a meta fica congelada')
  if (months.length !== 12 || months.some(value => !(value >= 0))) throw new DomainError('Informe a meta dos doze meses')
  if (!(months.reduce((sum, value) => sum + value, 0) > 0)) throw new DomainError('Informe a meta anual')
  const companies = companyId ? [companyId] : activeCompanies(state, tenantId).map(entry => entry.id)
  if (!companies.length) throw new DomainError('Cadastre uma empresa ativa antes de definir a meta')
  const before = goalOf(state, tenantId, companies, year).months
  if (months.slice(0, frozen).some((value, index) => Math.round(value) !== Math.round(before[index] ?? 0))) throw new DomainError('Mês que já passou fica congelado')
  if (companyId) return [setSalesGoal(state, tenantId, companyId, year, months.reduce((sum, value) => sum + value, 0), months, actor)]
  const share = companies.map((id, position) => {
    const own = monthsOf(state.salesGoals.find(entry => entry.tenantId === tenantId && entry.companyId === id && entry.year === year))
    return own.map((value, index) => {
      if (index < frozen) return value
      const base = Math.floor(Math.round(months[index]) / companies.length)
      return position === companies.length - 1 ? Math.round(months[index]) - base * (companies.length - 1) : base
    })
  })
  return companies.flatMap((id, position) => {
    const total = share[position].reduce((sum, value) => sum + value, 0)
    return total > 0 ? [setSalesGoal(state, tenantId, id, year, total, share[position], actor)] : []
  })
}

/** Aprova as metas pendentes do recorte. Quem gravou uma meta não a aprova. */
export function approveSalesGoals(state: ErpState, tenantId: string, companyIds: string[], year: number, actor: string) {
  const { pending } = goalOf(state, tenantId, companyIds, year)
  if (!pending.length) throw new DomainError('Não há meta aguardando aprovação neste recorte')
  if (pending.some(goal => goal.savedBy === actor)) throw new DomainError('Quem gravou a meta não a aprova')
  return pending.map(goal => approveSalesGoal(state, tenantId, goal.companyId, year, actor))
}

/* ---------- Minhas tarefas ---------- */

export type TaskSituation = 'Vencida' | 'Hoje' | 'A vencer' | 'Concluída' | 'Entregue' | 'Devolvida'
export type TaskKind = 'ação' | 'demanda' | 'PAP' | 'projeto'

export interface TaskRow {
  key: string
  kind: TaskKind
  source: string
  opportunity: Opportunity
  activity?: CrmActivity
  title: string
  type: string
  responsible: string
  due: string
  situation: TaskSituation
  returnReason?: string
  effortId?: string
  /** Situação no módulo dono (demanda, PAP, avaliação de projeto). */
  status?: string
}

const byDate = (due: string, on: string): TaskSituation => due < on ? 'Vencida' : due === on ? 'Hoje' : 'A vencer'

/**
 * As ações das oportunidades e o que elas pediram a outros setores (demanda, PAP, projeto).
 * A evidência devolvida pela supervisão aparece como Devolvida até ser corrigida.
 */
export function taskRows(state: ErpState, opportunities: Opportunity[], ownerId: string, on = today()): TaskRow[] {
  const userName = (id?: string) => state.users.find(entry => entry.id === id)?.name ?? '—'
  const returned = new Map(state.effortRecords.filter(entry => entry.review === 'returned' && entry.activityId).map(entry => [entry.activityId!, entry]))
  const rows: TaskRow[] = []
  for (const opportunity of opportunities) {
    for (const activity of opportunity.activities) {
      const owner = activity.assigneeId ?? activity.ownerId ?? opportunity.ownerId
      if (ownerId && owner !== ownerId && opportunity.ownerId !== ownerId) continue
      const effort = returned.get(activity.id)
      const due = activity.at.slice(0, 10)
      rows.push({
        key: activity.id, kind: 'ação', source: opportunity.id, opportunity, activity, title: activity.text, type: activity.type,
        responsible: activity.assigneeName ?? userName(owner), due,
        situation: effort ? 'Devolvida' : activity.done ? 'Concluída' : byDate(due, on),
        returnReason: effort?.reason, effortId: effort?.id,
      })
    }
  }
  for (const row of externalActions(state, opportunities, on)) {
    if (ownerId && row.opportunity.ownerId !== ownerId) continue
    rows.push(row)
  }
  return rows.sort((a, b) => a.due.localeCompare(b.due))
}

/**
 * O que a oportunidade pediu a outro módulo: demanda (Suprimentos), PAP (Engenharia) e avaliação de projeto (Gestão).
 * O código, o prazo e a situação vêm do módulo dono; a oportunidade só acompanha.
 */
export function externalActions(state: ErpState, opportunities: Opportunity[], on = today()): TaskRow[] {
  const ids = new Map(opportunities.map(entry => [entry.id, entry]))
  const rows: TaskRow[] = []
  for (const demand of state.demands.filter(entry => entry.origin === 'Oportunidade' && entry.originId && ids.has(entry.originId) && entry.status !== 'Cancelada')) {
    rows.push({
      key: demand.id, kind: 'demanda', source: demand.id, opportunity: ids.get(demand.originId!)!, title: demand.description, type: 'Demanda', responsible: demand.assigneeRole,
      due: demand.neededBy, situation: demand.status === 'Atendida' ? 'Entregue' : byDate(demand.neededBy, on), status: demand.status,
    })
  }
  for (const pap of (state.revisionRequests ?? []).filter(entry => entry.opportunityId && ids.has(entry.opportunityId))) {
    const change = pap.changeId ? state.engineeringChanges.find(entry => entry.id === pap.changeId) : undefined
    const status = pap.status === 'Recusado' ? `Recusado: ${pap.refusal ?? ''}` : change && pap.status === 'Em andamento' ? `Em andamento · ${change.id} ${change.stage.toLowerCase()}` : pap.status
    rows.push({
      key: pap.id, kind: 'PAP', source: pap.id, opportunity: ids.get(pap.opportunityId!)!, title: pap.title, type: 'PAP', responsible: 'Engenharia', due: pap.deadline,
      situation: pap.status === 'Concluído' ? 'Entregue' : pap.status === 'Recusado' ? 'Concluída' : byDate(pap.deadline, on), status,
    })
  }
  for (const request of state.projectRequests.filter(entry => ids.has(entry.opportunityId) && entry.status !== 'Recusada')) {
    const project = request.projectId ? state.projects.find(entry => entry.id === request.projectId) : undefined
    rows.push({
      key: request.id, kind: 'projeto', source: request.id, opportunity: ids.get(request.opportunityId)!, title: request.title, type: 'Projeto', responsible: 'Gestão', due: request.deadline,
      situation: project?.status === 'Concluído' ? 'Entregue' : byDate(request.deadline, on), status: project ? `${request.status} · ${project.id}` : request.status,
    })
  }
  for (const project of state.projects.filter(entry => entry.opportunityId && ids.has(entry.opportunityId) && entry.status !== 'Cancelado' && !state.projectRequests.some(request => request.projectId === entry.id))) {
    rows.push({
      key: project.id, kind: 'projeto', source: project.id, opportunity: ids.get(project.opportunityId!)!, title: project.name, type: 'Projeto',
      responsible: state.users.find(entry => entry.id === project.ownerId)?.name ?? 'Projetos', due: project.endDate,
      situation: project.status === 'Concluído' ? 'Entregue' : byDate(project.endDate, on), status: project.status,
    })
  }
  return rows
}

/** Uma linha de Minhas tarefas: ação do CRM, pedido a outro módulo ou tarefa de outra área. */
export interface MyTask {
  key: string
  source: string
  entity: string
  title: string
  type: string
  responsible: string
  due: string
  situation: TaskSituation
  /** Ação do CRM em aberto: conclui com evidência. */
  complete?: { opportunityId: string; activityId: string }
  /** Registro devolvido pela supervisão: corrige e reenvia. */
  correct?: { effortId: string; note: string; reason: string }
  /** Ciente de alerta de orçamento. */
  acknowledge?: string
  to?: string
  record?: { kind: string; id: string }
}

export type TaskTab = 'fazer' | 'demandas' | 'concluidas' | 'ajustes'
const CLOSED: TaskSituation[] = ['Concluída', 'Entregue']

/**
 * Minhas tarefas: tudo o que é da pessoa ou do perfil dela, de qualquer área. Admin e Gestor veem todas.
 * As ações do CRM vêm das oportunidades; as das outras áreas, de `tasksForRole`.
 */
export function myTasks(state: ErpState, viewer: { role: Role; userId: string; tenantId: string }, on = today()): MyTask[] {
  const seller = hasFullAccess(viewer.role) ? '' : viewer.userId
  const opportunities = state.opportunities.filter(entry => (entry.tenantId ?? viewer.tenantId) === viewer.tenantId)
  const partner = (id: string) => state.partners.find(entry => entry.id === id)?.name ?? id
  const rows: MyTask[] = []
  const account = state.users.find(entry => entry.id === viewer.userId)
  const person = state.persons.find(entry => entry.id === account?.personId && entry.tenantId === viewer.tenantId)
  const gaps = person ? missingProfile(person) : []
  if (person && gaps.length) {
    rows.push({ key: 'cadastro', source: 'Cadastro', entity: person.fullName, title: `Complete seus dados cadastrais: ${gaps.join(', ')}`, type: 'Cadastro', responsible: account?.name ?? person.fullName, due: on, situation: 'Hoje', to: `/pessoas/pessoa/${person.id}?aba=dados` })
  }
  for (const row of taskRows(state, opportunities, seller, on)) {
    const closed = !opportunityIsOpen(row.opportunity)
    if (row.kind === 'ação' && !row.activity?.done && closed && row.situation !== 'Devolvida') continue
    const record = row.effortId ? state.effortRecords.find(entry => entry.id === row.effortId) : undefined
    rows.push({
      key: row.key, source: row.source, entity: partner(row.opportunity.partnerId), title: row.title, type: row.type, responsible: row.responsible, due: row.due, situation: row.situation,
      to: `/crm/oportunidade/${row.opportunity.id}`,
      complete: row.kind === 'ação' && row.activity && !row.activity.done && row.situation !== 'Devolvida' ? { opportunityId: row.opportunity.id, activityId: row.activity.id } : undefined,
      correct: record && record.ownerId === viewer.userId ? { effortId: record.id, note: record.note, reason: record.reason ?? '' } : undefined,
    })
  }
  for (const entry of opportunities.filter(opportunityIsOpen).filter(item => !seller || item.ownerId === seller)) {
    if (pendencyOf(entry, on) === 'Sem próxima ação') rows.push({ key: `next-${entry.id}`, source: entry.id, entity: partner(entry.partnerId), title: 'Definir a próxima ação', type: 'Tarefa', responsible: state.users.find(user => user.id === entry.ownerId)?.name ?? 'Comercial', due: on, situation: 'Hoje', to: `/crm/oportunidade/${entry.id}` })
  }
  for (const task of tasksForRole(state, viewer.role, viewer.userId)) {
    rows.push({
      key: `area-${task.id}`, source: task.source, entity: task.entity, title: task.title, type: task.type, responsible: task.responsible, due: task.due ?? '',
      situation: task.due ? byDate(task.due, on) : 'A vencer', to: task.to, record: task.record, acknowledge: task.action === 'ciente' ? task.id : undefined,
    })
  }
  return rows.sort((a, b) => !a.due ? 1 : !b.due ? -1 : a.due.localeCompare(b.due))
}

const tabOf = (task: MyTask): TaskTab[] => task.situation === 'Devolvida' ? ['ajustes'] : CLOSED.includes(task.situation) ? ['concluidas'] : task.type === 'Demanda' ? ['fazer', 'demandas'] : ['fazer']

/** Contagem dos cartões e das abas. `pendentes` é o número do botão Minhas tarefas. */
export function taskSummary(tasks: MyTask[]) {
  const open = tasks.filter(task => tabOf(task).includes('fazer'))
  return {
    pendentes: open.length,
    paraHoje: open.filter(task => task.situation === 'Hoje').length,
    vencidas: open.filter(task => task.situation === 'Vencida').length,
    demandas: tasks.filter(task => tabOf(task).includes('demandas')).length,
    concluidas: tasks.filter(task => tabOf(task).includes('concluidas')).length,
    devolvidos: tasks.filter(task => tabOf(task).includes('ajustes')).length,
  }
}

export function filterTasks(tasks: MyTask[], tab: TaskTab, type = 'Todas') {
  return tasks.filter(task => tabOf(task).includes(tab) && (type === 'Todas' || task.type === type))
}

/**
 * PAP pedido numa ação da oportunidade: vira um pedido de revisão Em avaliação na Engenharia (Revisões), com origem
 * "Oportunidade comercial". É o mesmo fluxo de qualquer PAP: aceito, abre a mudança de engenharia. A ação no CRM acompanha.
 */
export function requestPap(state: ErpState, opportunityId: string, input: { title: string; deadline: string }, actor: string) {
  const opportunity = state.opportunities.find(entry => entry.id === opportunityId)
  if (!opportunity) throw new DomainError('Oportunidade não encontrada')
  if (!opportunityIsOpen(opportunity)) throw new DomainError('Oportunidade encerrada não pede revisão')
  if (!input.title.trim()) throw new DomainError('Informe o título do PAP')
  if (!input.deadline || input.deadline < today()) throw new DomainError('Informe um prazo a partir de hoje')
  const pap = createRevisionRequest(state, {
    origin: 'Oportunidade comercial', originCode: opportunity.id, opportunityId: opportunity.id, title: input.title, deadline: input.deadline,
  }, actor, opportunity.tenantId)
  log(state, 'CRM', actor, `${pap.id} pedido a partir da oportunidade`, undefined, opportunityId)
  return pap
}

/**
 * Projeto pedido numa ação da oportunidade: vira uma solicitação de avaliação para a Gestão (PRJ-0001, Em análise).
 * O projeto só nasce em Projetos se a Gestão aprovar.
 */
export function requestProjectEvaluation(state: ErpState, opportunityId: string, input: { title: string; deadline: string }, actor: string) {
  const opportunity = state.opportunities.find(entry => entry.id === opportunityId)
  if (!opportunity) throw new DomainError('Oportunidade não encontrada')
  if (!opportunityIsOpen(opportunity)) throw new DomainError('Oportunidade encerrada')
  if (!input.title.trim()) throw new DomainError('Informe o título do projeto')
  if (!input.deadline || input.deadline < today()) throw new DomainError('Informe um prazo a partir de hoje')
  const request: ProjectRequest = {
    id: `PRJ-${String(state.counters.PRJA = (state.counters.PRJA ?? 0) + 1).padStart(4, '0')}`, tenantId: opportunity.tenantId ?? DEFAULT_TENANT,
    opportunityId, title: input.title.trim(), deadline: input.deadline, status: 'Em análise', requestedBy: actor, requestedAt: now(),
  }
  state.projectRequests.unshift(request)
  log(state, 'CRM', actor, `Avaliação de projeto solicitada à Gestão: ${request.id} · ${request.title}`, undefined, opportunityId)
  log(state, 'Projetos', actor, `${request.id} aguardando avaliação: ${request.title} (${opportunityId})`, undefined, request.id)
  return request
}

/** A Gestão decide a avaliação. Aprovar cria o projeto ligado à oportunidade; recusar pede o motivo. Quem pediu não decide. */
export function decideProjectRequest(state: ErpState, id: string, decision: 'Aprovada' | 'Recusada', note: string, ownerId: string, actor: string) {
  const request = state.projectRequests.find(entry => entry.id === id)
  if (!request) throw new DomainError('Solicitação não encontrada')
  if (request.status !== 'Em análise') throw new DomainError('A solicitação já foi decidida')
  if (request.requestedBy === actor) throw new DomainError('Quem pediu a avaliação não decide sobre ela')
  if (decision === 'Recusada' && note.trim().length < 3) throw new DomainError('Informe o motivo da recusa')
  Object.assign(request, { status: decision, decidedBy: actor, decidedAt: now(), decisionNote: note.trim() || undefined })
  if (decision === 'Aprovada') {
    const opportunity = state.opportunities.find(entry => entry.id === request.opportunityId)
    const project = createProject(state, {
      name: request.title, kind: 'Cliente', ownerId, startDate: today(), endDate: request.deadline < today() ? today() : request.deadline,
      partnerId: opportunity?.partnerId, opportunityId: request.opportunityId, description: `Aprovado pela Gestão a partir de ${request.id}.`,
    }, actor)
    request.projectId = project.id
  }
  log(state, 'Projetos', actor, `${request.id} ${decision.toLowerCase()}${note.trim() ? `: ${note.trim()}` : ''}`, undefined, request.id)
  return request
}

/** Itens do catálogo de venda (produto vendável com preço ou serviço vendável) para a Demanda da oportunidade. */
export function demandCatalog(state: ErpState) {
  const products = state.items.filter(item => sellable(item)).map(item => ({ key: `item:${item.id}`, itemId: item.id, serviceId: undefined as string | undefined, label: `${item.code} · ${item.name}`, unit: item.unit, price: listPrice(item) }))
  const services = state.services.filter(entry => entry.sellable && entry.status === 'Ativo').map(service => ({ key: `service:${service.id}`, itemId: undefined as string | undefined, serviceId: service.id, label: `${service.code} · ${service.name}`, unit: service.unit, price: service.price }))
  return [...products, ...services].filter(entry => entry.price > 0)
}

/** Demanda pedida na oportunidade: produto ou serviço do catálogo de venda, quantidade e entrega. Vai a Suprimentos. */
export function requestOpportunityDemand(state: ErpState, opportunityId: string, input: { key: string; quantity: number; deadline: string; notes?: string }, actor: string) {
  const opportunity = state.opportunities.find(entry => entry.id === opportunityId)
  if (!opportunity) throw new DomainError('Oportunidade não encontrada')
  if (!opportunityIsOpen(opportunity)) throw new DomainError('Oportunidade encerrada')
  const choice = demandCatalog(state).find(entry => entry.key === input.key)
  if (!choice) throw new DomainError('Escolha um produto ou serviço do catálogo de venda')
  if (!(input.quantity >= 1)) throw new DomainError('Informe a quantidade')
  if (!input.deadline || input.deadline < today()) throw new DomainError('Informe a entrega a partir de hoje')
  return createDemand(state, {
    kind: choice.itemId ? 'Material' : 'Serviço', itemId: choice.itemId, serviceId: choice.serviceId, description: choice.label.split(' · ').slice(1).join(' · ') || choice.label,
    quantity: input.quantity, origin: 'Oportunidade', originId: opportunityId, neededBy: input.deadline, priority: 'Normal', assigneeRole: 'Compras',
    notes: input.notes?.trim() || undefined, unitPrice: choice.price,
  }, actor)
}

/** CAC da oportunidade: soma de quantidade × preço unitário das demandas pedidas nela. */
export function opportunityCac(state: ErpState, opportunityId: string) {
  const demands = state.demands.filter(entry => entry.origin === 'Oportunidade' && entry.originId === opportunityId && entry.status !== 'Cancelada')
  return { total: demands.reduce((sum, entry) => sum + entry.quantity * (entry.unitPrice ?? 0), 0), count: demands.length }
}

/* ---------- Clientes ---------- */

const VERTICAL_HINTS: [RegExp, string][] = [
  [/miner|extra[çc][ãa]o de min/i, 'Mineração'],
  [/sider|a[çc]o|metalurg/i, 'Siderurgia'],
  [/celulose|papel/i, 'Papel e celulose'],
  [/florest|madeira|silvic/i, 'Florestal'],
  [/sa[úu]de|hospital|m[ée]dic|farmac/i, 'Saúde'],
  [/transporte|log[íi]stic|armazen/i, 'Logística'],
  [/agr[íi]c|agro|pecu[áa]r|cultivo|cria[çc][ãa]o de/i, 'Agronegócio'],
  [/fabrica[çc][ãa]o|ind[úu]stria/i, 'Indústria'],
]

/** Segmento sugerido pela atividade principal da Receita. Sem palavra conhecida, fica em branco para a pessoa escolher. */
export const suggestVertical = (activity?: string) => VERTICAL_HINTS.find(([pattern]) => pattern.test(activity ?? ''))?.[1] ?? ''

const APPROVED_STAGES: SalesStage[] = ['Aprovada', 'Em planejamento', 'Em produção', 'Expedição', 'Faturada']

/**
 * Relação do cliente: as propostas (cada versão enviada) e os pedidos, que são as propostas já aprovadas (Aprovada em diante),
 * com a nota vinculada. Pedido do Omie sem proposta entra entre os pedidos.
 */
export function clientRelation(state: ErpState, partnerId: string) {
  const rows = commercialProposals(state).filter(row => row.partnerId === partnerId)
  const proposals = rows.filter(row => row.proposal)
  const orders = rows.filter(row => APPROVED_STAGES.includes(row.stage)).map(row => ({ ...row, invoice: row.proposal ? proposalInvoice(state, row.proposal) : invoiceOf(state, row.order?.id) }))
  return { proposals, orders }
}

/** Ticket médio: média das propostas aprovadas do cliente que já têm nota fiscal. Sem nota, não há ticket. */
export function averageTicket(state: ErpState, partnerId: string) {
  const invoiced = clientRelation(state, partnerId).orders.filter(row => !!row.invoice)
  return { value: invoiced.length ? invoiced.reduce((sum, row) => sum + row.value, 0) / invoiced.length : null, count: invoiced.length }
}

export const opportunityLife = (entry: Pick<Opportunity, 'stage'>) => opportunityIsWon(entry) ? 'Ganho' : entry.stage === 'Perdido' ? 'Perdido' : 'Em andamento'
export const documentLife = (stage: SalesStage) => stage === 'Faturada' ? 'Faturado' : ['Cancelada', 'Recusada', 'Vencida'].includes(stage) ? 'Cancelado' : 'Em andamento'

export interface NewClientInput {
  personType: 'Física' | 'Jurídica'
  document: string
  legalName: string
  tradeName?: string
  contactName: string
  email: string
  phone: string
  /** Empresa do cadastro interno que atende o cliente (Parceria). */
  companyId: string
  vertical?: string
  address?: { line: string; number?: string; district?: string; zip?: string; city: string; state: string }
  forceDuplicate?: boolean
}

/**
 * Novo cliente pelo Comercial: tipo, documento, nome e contato principal. A consulta do CNPJ só preenche;
 * sem retorno, a pessoa jurídica é salva com o nome digitado. Quem cadastra fica como vendedor da carteira, se tiver vínculo comercial.
 */
export function createClient(state: ErpState, input: NewClientInput, ownerId: string, actor: string, on = today()): BusinessPartner {
  const digits = input.document.replace(/\D/g, '')
  if (digits.length !== (input.personType === 'Física' ? 11 : 14)) throw new DomainError(input.personType === 'Física' ? 'Informe o CPF' : 'Informe o CNPJ')
  if (!input.legalName.trim()) throw new DomainError(input.personType === 'Física' ? 'Informe o nome' : 'Informe a razão social')
  if (!input.contactName.trim()) throw new DomainError('Informe o contato principal')
  const email = input.email.trim()
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  if (!emailOk && input.phone.replace(/\D/g, '').length < 10) throw new DomainError('Informe um e-mail válido ou um telefone com DDD')
  if (!activeCompanies(state).some(entry => entry.id === input.companyId)) throw new DomainError('Escolha a parceria')
  const partner = createPartner(state, {
    personType: input.personType, legalName: input.legalName, tradeName: input.tradeName ?? '', document: input.document, roles: ['Cliente'],
    contacts: [{ name: input.contactName, duty: 'Contato principal', email: emailOk ? email : '', phone: input.phone.trim() }],
    addresses: input.address ? [{ purpose: 'Sede', ...input.address }] : [], vertical: input.vertical, forceDuplicate: input.forceDuplicate,
  }, actor)
  partner.companyId = input.companyId
  partner.origin = 'Comercial'
  if (state.sellerLinks.some(entry => entry.userId === ownerId) && !currentOwnerOf(partner)) assignPartnerOwner(state, partner.id, ownerId, on, actor)
  return partner
}
