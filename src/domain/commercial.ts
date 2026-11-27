import { currentOwnerOf } from './crmEffort'
import type { ErpState } from './engine'
import { DomainError, assertUsable, getItem, log, now, salesOrderStatus, today } from './engine'
import { requestChangeForOpportunity } from './engineering'
import {
  FISCAL_SCENARIOS, SALES_PIPELINE, addProposalLine, advanceProposal, cancelProposal, cancelSalesOrder, confirmSalesOrder, createOpportunity, createProposal,
  opportunityIsOpen, opportunityIsWon, proposalIsLive, proposalSalesStage, reopenWonOpportunity, reviseProposal, salesDocuments, setSalesGoal, updateProposal, type SalesDocument, type SalesStage,
} from './enterprise'
import { assertClientOpen, createPartner } from './partners'
import { assignPartnerOwner } from './crmRoutine'
import type { BusinessPartner, CrmActivity, FiscalScenario, Opportunity, Proposal, ProposalSalesStage } from '../types/domain'

/* Comercial: as telas Painel, CRM, Pedidos (propostas comerciais) e Clientes, e a parte comercial de Minhas tarefas.
 * Monta o que essas telas pedem a partir das regras do CRM e das propostas, sem duplicar nenhuma delas. */

/* ---------- Proposta com itens ---------- */

export interface ProposalItemInput { itemId?: string; serviceId?: string; quantity: number }
export interface ProposalDraftInput {
  lines: ProposalItemInput[]
  paymentTerms: string
  deliveryDate: string
  fiscalScenario: FiscalScenario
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
  return advanceProposal(state, proposal.id, actor)
}

/**
 * Proposta criada direto em Propostas comerciais. A venda continua tendo oportunidade: ela nasce junto, já na fase Proposta,
 * marcada como proposta direta, para o funil e o painel contarem a venda.
 */
export function createDirectProposal(
  state: ErpState,
  input: ProposalDraftInput & { partnerId: string; ownerId: string; tenantId: string },
  actor: string,
) {
  if (!input.partnerId) throw new DomainError('Escolha o cliente')
  assertClientOpen(state, input.partnerId)
  assertDraft(state, input)
  const partner = state.partners.find(entry => entry.id === input.partnerId)!
  const opportunity = createOpportunity(state, {
    partnerId: partner.id, title: `Proposta direta · ${partner.name}`, ownerId: input.ownerId, value: 0, expectedClose: input.deliveryDate,
    source: 'Cliente existente', nextAction: 'Acompanhar a proposta', tenantId: input.tenantId, contact: partner.contact || undefined,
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

/** Cada versão enviada é uma linha de Propostas comerciais, com o pedido importado do Omie que não tem proposta. */
export function commercialProposals(state: ErpState): SalesDocument[] {
  const versions = state.proposals.filter(entry => entry.status !== 'Rascunho').map(proposal => {
    const order = proposal.salesOrderId ? state.salesOrders.find(entry => entry.id === proposal.salesOrderId) : undefined
    const stage = proposal.cancelReason?.startsWith('Substituída') ? 'Cancelada' as const : proposalSalesStage(state, proposal)
    return {
      key: proposal.id, number: proposalNumber(proposal), partnerId: proposal.partnerId, stage,
      value: order ? order.value : Math.round(proposal.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0) * (1 - proposal.discount / 100) * 100) / 100,
      deliveryDate: order?.promisedDate ?? proposal.suggestedDate, date: proposal.createdAt, proposal, order, opportunityId: proposal.opportunityId,
    }
  })
  const omieOnly = salesDocuments(state).filter(row => !row.proposal)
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

/** Conversão do recorte: ganhas sobre ganhas e perdidas. Sem nenhuma encerrada, não há conversão. */
export function conversionOf(opportunities: Opportunity[]) {
  const won = opportunities.filter(opportunityIsWon).length
  const lost = opportunities.filter(entry => entry.stage === 'Perdido').length
  return { won, lost, rate: won + lost ? won / (won + lost) : null }
}

/** Meses do ano que já passaram e não mudam mais de meta. */
export function frozenMonths(year: number, on = today()) {
  const [currentYear, currentMonth] = on.split('-').map(Number)
  if (year < currentYear) return 12
  if (year > currentYear) return 0
  return currentMonth - 1
}

/** Rateia a soma do ano pelos meses abertos. Os congelados ficam como estão; o último mês aberto absorve o resto. */
export function rateGoal(total: number, months: number[], frozen: number) {
  if (months.length !== 12) throw new DomainError('Informe os doze meses')
  if (frozen >= 12) throw new DomainError('Todos os meses do ano já passaram')
  const fixed = months.slice(0, frozen).reduce((sum, value) => sum + value, 0)
  const rest = Math.round(total) - fixed
  if (rest < 0) throw new DomainError('A soma do ano fica abaixo do que já está nos meses passados')
  const open = 12 - frozen
  const base = Math.floor(rest / open)
  return months.map((value, index) => index < frozen ? value : index === 11 ? rest - base * (open - 1) : base)
}

/** Grava a meta da empresa. Mês que já passou não muda: ele vale como estava. A meta segue para aprovação. */
export function saveSalesGoal(state: ErpState, tenantId: string, year: number, months: number[], actor: string, on = today()) {
  const frozen = frozenMonths(year, on)
  if (frozen >= 12) throw new DomainError('O ano já passou: a meta fica congelada')
  const current = state.salesGoals.find(entry => entry.tenantId === tenantId && entry.year === year)
  const before = current?.monthlyAmounts ?? (current ? Array.from({ length: 12 }, () => current.amount / 12) : Array.from({ length: 12 }, () => 0))
  if (months.slice(0, frozen).some((value, index) => Math.round(value) !== Math.round(before[index] ?? 0))) throw new DomainError('Mês que já passou fica congelado')
  return setSalesGoal(state, tenantId, year, months.reduce((sum, value) => sum + value, 0), months, actor)
}

/* ---------- Minhas tarefas ---------- */

export type TaskSituation = 'Vencida' | 'Hoje' | 'A vencer' | 'Concluída' | 'Entregue' | 'Devolvida' | 'Em andamento'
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
  const ids = new Map(opportunities.map(entry => [entry.id, entry]))
  for (const demand of state.demands.filter(entry => entry.origin === 'Oportunidade' && entry.originId && ids.has(entry.originId) && entry.status !== 'Cancelada')) {
    const opportunity = ids.get(demand.originId!)!
    if (ownerId && opportunity.ownerId !== ownerId) continue
    rows.push({
      key: demand.id, kind: 'demanda', source: demand.id, opportunity, title: demand.description, type: 'Demanda', responsible: demand.assigneeRole,
      due: demand.neededBy, situation: demand.status === 'Atendida' ? 'Entregue' : demand.status === 'Em atendimento' ? 'Em andamento' : byDate(demand.neededBy, on),
    })
  }
  for (const change of state.engineeringChanges.filter(entry => entry.opportunityId && ids.has(entry.opportunityId) && entry.stage !== 'Recusada')) {
    const opportunity = ids.get(change.opportunityId!)!
    if (ownerId && opportunity.ownerId !== ownerId) continue
    rows.push({
      key: change.id, kind: 'PAP', source: change.id, opportunity, title: change.title, type: 'PAP', responsible: 'Engenharia', due: change.effectiveDate,
      situation: change.stage === 'Implementada' ? 'Entregue' : 'Em andamento',
    })
  }
  for (const project of state.projects.filter(entry => entry.opportunityId && ids.has(entry.opportunityId) && entry.status !== 'Cancelado')) {
    const opportunity = ids.get(project.opportunityId!)!
    if (ownerId && opportunity.ownerId !== ownerId) continue
    rows.push({
      key: project.id, kind: 'projeto', source: project.id, opportunity, title: project.name, type: 'Projeto', responsible: userName(project.ownerId), due: project.endDate,
      situation: project.status === 'Concluído' ? 'Entregue' : 'Em andamento',
    })
  }
  return rows.sort((a, b) => a.due.localeCompare(b.due))
}

/** PAP pedido numa ação da oportunidade: título e prazo próprios. A Engenharia conduz a mudança. */
export function requestPap(state: ErpState, opportunityId: string, input: { title: string; deadline: string }, actor: string) {
  if (input.title.trim().length < 5) throw new DomainError('Dê um título ao PAP, com ao menos 5 letras')
  if (!input.deadline || input.deadline < today()) throw new DomainError('Informe um prazo a partir de hoje')
  const change = requestChangeForOpportunity(state, opportunityId, actor)
  change.title = input.title.trim()
  change.effectiveDate = input.deadline
  return change
}

/* ---------- Clientes ---------- */

const VERTICAL_HINTS: [RegExp, string][] = [
  [/miner|extra[çc][ãa]o de min/i, 'Mineração'],
  [/transporte|log[íi]stic|armazen/i, 'Logística'],
  [/ve[íi]cul|automot|autope[çc]/i, 'Automotivo'],
  [/farmac|medicament/i, 'Farmacêutico'],
  [/energia|el[ée]tric/i, 'Energia'],
  [/agr[íi]c|agro|pecu[áa]r|cultivo|cria[çc][ãa]o de/i, 'Agro'],
  [/varejista|supermercado/i, 'Varejo'],
  [/fabrica[çc][ãa]o|ind[úu]stria/i, 'Indústria'],
]

/** Segmento sugerido pela atividade principal da Receita. Sem palavra conhecida, fica em branco para a pessoa escolher. */
export const suggestVertical = (activity?: string) => VERTICAL_HINTS.find(([pattern]) => pattern.test(activity ?? ''))?.[1] ?? ''

/** Ticket médio: média dos pedidos do cliente que já têm nota fiscal. Sem nota, não há ticket. */
export function averageTicket(state: ErpState, partnerId: string) {
  const invoiced = state.salesOrders.filter(order => order.customerId === partnerId && !order.cancelledAt && !!invoiceOf(state, order.id))
  return invoiced.length ? invoiced.reduce((sum, order) => sum + order.value, 0) / invoiced.length : null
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
  partnershipTenantId: string
  vertical?: string
  address?: { line: string; number?: string; district?: string; zip?: string; city: string; state: string }
  forceDuplicate?: boolean
}

/** Novo cliente pelo Comercial: tipo, documento e contato principal. Quem cadastra fica como vendedor da carteira, se tiver vínculo comercial. */
export function createClient(state: ErpState, input: NewClientInput, ownerId: string, actor: string, on = today()): BusinessPartner {
  const digits = input.document.replace(/\D/g, '')
  if (digits.length !== (input.personType === 'Física' ? 11 : 14)) throw new DomainError(input.personType === 'Física' ? 'Informe o CPF' : 'Informe o CNPJ')
  if (!input.legalName.trim()) throw new DomainError(input.personType === 'Física' ? 'Informe o nome' : 'Consulte o CNPJ para trazer a razão social')
  if (!input.contactName.trim()) throw new DomainError('Informe o contato principal')
  const email = input.email.trim()
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  if (!emailOk && input.phone.replace(/\D/g, '').length < 10) throw new DomainError('Informe um e-mail válido ou um telefone com DDD')
  if (!state.tenants.some(entry => entry.id === input.partnershipTenantId)) throw new DomainError('Escolha a parceria')
  const partner = createPartner(state, {
    personType: input.personType, legalName: input.legalName, tradeName: input.tradeName ?? '', document: input.document, roles: ['Cliente'],
    contacts: [{ name: input.contactName, duty: 'Contato principal', email: emailOk ? email : '', phone: input.phone.trim() }],
    addresses: input.address ? [{ purpose: 'Sede', ...input.address }] : [], vertical: input.vertical, forceDuplicate: input.forceDuplicate,
  }, actor)
  partner.partnershipTenantId = input.partnershipTenantId
  partner.origin = 'Comercial'
  if (state.sellerLinks.some(entry => entry.userId === ownerId) && !currentOwnerOf(partner)) assignPartnerOwner(state, partner.id, ownerId, on, actor)
  return partner
}
