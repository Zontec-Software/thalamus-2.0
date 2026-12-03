import type { ErpState } from './engine'
import { DEFAULT_TENANT, DomainError, log, nextId, now, today } from './engine'
import { createChange } from './engineering'
import type { PapOrigin, PapStatus, PapTask, RevisionRequest } from '../types/domain'

export const PAP_ORIGINS: PapOrigin[] = ['Ordem de produção', 'Oportunidade comercial', 'Projeto de gestão', 'Criação direta da área']
export const PAP_STATUS: PapStatus[] = ['Em avaliação', 'Em andamento', 'Concluído', 'Recusado']
export const DIRECT_ORIGIN = 'Direto do sistema'

const REGISTER_ORDER: PapStatus[] = ['Em andamento', 'Concluído', 'Recusado']

export function findRevisionRequest(state: ErpState, id: string) {
  const pap = (state.revisionRequests ?? []).find(entry => entry.id === id)
  if (!pap) throw new DomainError('Pedido de revisão não encontrado')
  return pap
}

/** Pedidos aguardando direcionamento (Em avaliação). */
export function revisionRequestsPending(state: ErpState) {
  return (state.revisionRequests ?? []).filter(entry => entry.status === 'Em avaliação')
}

/** Registros: primeiro o que está em andamento, depois o concluído e os recusados ao final. */
export function revisionRecords(state: ErpState) {
  return (state.revisionRequests ?? []).filter(entry => entry.status !== 'Em avaliação')
    .sort((a, b) => REGISTER_ORDER.indexOf(a.status) - REGISTER_ORDER.indexOf(b.status) || b.createdAt.localeCompare(a.createdAt))
}

export function taskLate(task: Pick<PapTask, 'end' | 'status'>, date = today()) {
  return !!task.end && task.end < date && task.status !== 'Concluído'
}

export function papLate(pap: RevisionRequest, date = today()) {
  return (pap.status === 'Em avaliação' || pap.status === 'Em andamento') && pap.deadline < date
}

export interface RevisionRequestInput {
  origin: PapOrigin
  title: string
  deadline: string
  originCode?: string
  opportunityId?: string
  scope?: string
  itemIds?: string[]
}

/** Pedido de revisão (PAP): nasce Em avaliação. Título e fim previsto são obrigatórios; a criação direta leva "Direto do sistema". */
export function createRevisionRequest(state: ErpState, input: RevisionRequestInput, actor: string, tenantId = DEFAULT_TENANT) {
  if (!PAP_ORIGINS.includes(input.origin)) throw new DomainError('Escolha a origem do pedido')
  const title = input.title.trim()
  if (!title || !input.deadline) throw new DomainError('Informe o título e o fim previsto do pedido.')
  if (input.deadline < today()) throw new DomainError('O fim previsto não pode estar no passado')
  const originCode = input.origin === 'Criação direta da área' ? DIRECT_ORIGIN : (input.originCode ?? '').trim()
  if (!originCode) throw new DomainError(`Informe o documento de origem (${input.origin.toLowerCase()})`)
  const itemIds = [...new Set(input.itemIds ?? [])]
  for (const itemId of itemIds) {
    const item = state.items.find(entry => entry.id === itemId)
    if (!item || item.catalog?.deletedAt) throw new DomainError('Produto indicado no pedido não encontrado')
  }
  state.revisionRequests ??= []
  const serial = state.revisionRequests.reduce((max, entry) => Math.max(max, Number(entry.id.replace('PAP-', '')) || 0), 0) + 1
  const at = now()
  const pap: RevisionRequest = {
    id: `PAP-${String(serial).padStart(4, '0')}`, tenantId, title, origin: input.origin, originCode, opportunityId: input.opportunityId, itemIds: itemIds.length ? itemIds : undefined,
    requestedBy: actor, createdAt: at, deadline: input.deadline, scope: (input.scope ?? '').trim(), status: 'Em avaliação', tasks: [],
    history: [{ at, actor, text: `Pedido criado (${input.origin})` }],
  }
  state.revisionRequests.unshift(pap)
  log(state, 'Engenharia', actor, `${pap.id} pedido: ${title}`, undefined, pap.id)
  return pap
}

const assertOpen = (pap: RevisionRequest) => {
  if (pap.status === 'Concluído' || pap.status === 'Recusado') throw new DomainError(`${pap.id} está ${pap.status.toLowerCase()}: não muda mais`)
}

/** Nome e fim previsto são editáveis enquanto o pedido está aberto; o escopo também. */
export function updateRevisionRequest(state: ErpState, id: string, patch: { title?: string; deadline?: string; scope?: string }, actor: string) {
  const pap = findRevisionRequest(state, id)
  assertOpen(pap)
  const changes: string[] = []
  if (patch.title !== undefined) {
    if (!patch.title.trim()) throw new DomainError('O nome do pedido não pode ficar vazio')
    if (patch.title.trim() !== pap.title) changes.push(`Nome: ${pap.title} → ${patch.title.trim()}`)
    pap.title = patch.title.trim()
  }
  if (patch.deadline !== undefined) {
    if (!patch.deadline) throw new DomainError('Informe o fim previsto')
    if (patch.deadline !== pap.deadline) changes.push(`Fim previsto: ${pap.deadline} → ${patch.deadline}`)
    pap.deadline = patch.deadline
  }
  if (patch.scope !== undefined && patch.scope.trim() !== pap.scope) {
    changes.push('Escopo atualizado')
    pap.scope = patch.scope.trim()
  }
  if (!changes.length) throw new DomainError('Nada mudou: altere algum campo antes de salvar')
  pap.history.unshift({ at: now(), actor, text: changes.join(' · ') })
  return pap
}

/** "Compilar com IA" (simulação): monta o escopo com a motivação e a solução registradas na oportunidade. */
export function compileScope(state: ErpState, id: string) {
  const pap = findRevisionRequest(state, id)
  const opportunity = pap.opportunityId ? state.opportunities.find(entry => entry.id === pap.opportunityId) : undefined
  if (!opportunity) throw new DomainError('O escopo é compilado a partir de uma oportunidade comercial')
  const parts = [
    `Pedido da oportunidade ${opportunity.id} (${opportunity.title}).`,
    opportunity.notes?.trim() ? `Motivação do cliente: ${opportunity.notes.trim()}` : '',
    opportunity.solution?.trim() ? `Solução proposta: ${opportunity.solution.trim()}` : '',
    'Entregáveis: revisão do cadastro do produto, estrutura e roteiro, com publicação da nova versão.',
  ]
  return parts.filter(Boolean).join('\n')
}

/**
 * Direciona o pedido. Aceitar: vira registro Em andamento e abre a mudança de engenharia ligada a ele.
 * Recusar: exige o retorno da recusa e encerra o pedido.
 */
export function directRevisionRequest(state: ErpState, id: string, decision: 'Aceitar' | 'Recusar', feedback: string, actor: string) {
  const pap = findRevisionRequest(state, id)
  if (pap.status !== 'Em avaliação') throw new DomainError('Só pedido em avaliação é direcionado')
  const at = now()
  if (decision === 'Recusar') {
    if (!feedback.trim()) throw new DomainError('Informe o retorno da recusa.')
    pap.status = 'Recusado'
    pap.refusal = feedback.trim()
    pap.decidedBy = actor
    pap.decidedAt = at
    pap.history.unshift({ at, actor, text: `Recusado: ${feedback.trim()}` })
    log(state, 'Engenharia', actor, `${pap.id} recusado`, undefined, pap.id)
    return pap
  }
  const opportunity = pap.opportunityId ? state.opportunities.find(entry => entry.id === pap.opportunityId) : undefined
  const itemIds = [...new Set([...(pap.itemIds ?? []), ...(opportunity?.itemIds ?? [])])].filter(itemId => {
    const item = state.items.find(entry => entry.id === itemId)
    return !!item && !item.catalog?.deletedAt
  })
  const reason = (pap.scope || `${pap.title}: revisão pedida por ${pap.origin.toLowerCase()} ${pap.originCode}.`).slice(0, 500)
  const change = createChange(state, {
    title: pap.title.length >= 5 ? pap.title : `${pap.id} · ${pap.title}`,
    reason: reason.length >= 10 ? reason : `${pap.title}: revisão pedida pela área.`,
    priority: 'Normal',
    itemIds,
    disposition: 'Sem estoque',
    effectiveDate: pap.deadline >= today() ? pap.deadline : today(),
  }, actor)
  change.papId = pap.id
  change.opportunityId = pap.opportunityId
  change.history.unshift({ at, actor, text: `Aberta pelo aceite de ${pap.id}` })
  pap.status = 'Em andamento'
  pap.changeId = change.id
  pap.decidedBy = actor
  pap.decidedAt = at
  pap.history.unshift({ at, actor, text: `Aceito: mudança ${change.id} aberta` })
  log(state, 'Engenharia', actor, `${pap.id} aceito: ${change.id}`, undefined, pap.id)
  return pap
}

/**
 * Conclui o registro. A mudança ligada precisa estar encerrada (implementada ou recusada) e todas as tarefas concluídas.
 * Não há volta: o registro concluído fica só para consulta.
 */
export function concludeRevisionRequest(state: ErpState, id: string, actor: string) {
  const pap = findRevisionRequest(state, id)
  if (pap.status !== 'Em andamento') throw new DomainError('Só registro em andamento é concluído')
  const change = pap.changeId ? state.engineeringChanges.find(entry => entry.id === pap.changeId) : undefined
  if (change && change.stage !== 'Implementada' && change.stage !== 'Recusada') throw new DomainError(`Encerre a mudança ${change.id} antes de concluir: ela está ${change.stage.toLowerCase()}`)
  const open = pap.tasks.filter(task => task.status !== 'Concluído')
  if (open.length) throw new DomainError(`Conclua as tarefas antes: ${open.length} em andamento`)
  pap.status = 'Concluído'
  pap.concludedBy = actor
  pap.concludedAt = now()
  pap.history.unshift({ at: pap.concludedAt, actor, text: 'Registro concluído' })
  log(state, 'Engenharia', actor, `${pap.id} concluído`, undefined, pap.id)
  return pap
}

export interface PapTaskInput {
  id?: string
  description: string
  responsibleId?: string
  start?: string
  end?: string
  status?: PapTask['status']
}

/** Tarefas do registro em andamento. Cada uma tem dono e aparece em Minhas tarefas com a fonte PAP-xxxx. */
export function savePapTask(state: ErpState, id: string, input: PapTaskInput, actor: string) {
  const pap = findRevisionRequest(state, id)
  if (pap.status !== 'Em andamento') throw new DomainError('As tarefas entram depois do aceite, com o registro em andamento')
  const description = input.description.trim()
  if (!description) throw new DomainError('Descreva a tarefa')
  if (!input.responsibleId) throw new DomainError('Escolha o responsável pela tarefa')
  const user = state.users.find(entry => entry.id === input.responsibleId)
  if (!user) throw new DomainError('Responsável não encontrado')
  if (input.start && input.end && input.end < input.start) throw new DomainError('O fim previsto da tarefa vem depois do início')
  const existing = input.id ? pap.tasks.find(task => task.id === input.id) : undefined
  if (input.id && !existing) throw new DomainError('Tarefa não encontrada')
  const task: PapTask = {
    id: existing?.id ?? nextId(state, 'PT').toLowerCase(), description, responsibleId: user.id, responsibleName: user.name,
    start: input.start || undefined, end: input.end || undefined, status: input.status ?? existing?.status ?? 'Em andamento',
  }
  if (existing) Object.assign(existing, task)
  else pap.tasks.push(task)
  pap.history.unshift({ at: now(), actor, text: `${existing ? 'Tarefa atualizada' : 'Tarefa incluída'}: ${description} (${user.name})` })
  return task
}

/** O responsável (ou quem conduz a revisão) marca a tarefa como concluída ou a reabre. */
export function setPapTaskStatus(state: ErpState, id: string, taskId: string, status: PapTask['status'], actor: string) {
  const pap = findRevisionRequest(state, id)
  if (pap.status !== 'Em andamento') throw new DomainError('O registro não está em andamento')
  const task = pap.tasks.find(entry => entry.id === taskId)
  if (!task) throw new DomainError('Tarefa não encontrada')
  if (task.status === status) throw new DomainError(`A tarefa já está ${status.toLowerCase()}`)
  task.status = status
  pap.history.unshift({ at: now(), actor, text: `Tarefa ${task.description}: ${status}` })
  return task
}

export function removePapTask(state: ErpState, id: string, taskId: string, actor: string) {
  const pap = findRevisionRequest(state, id)
  if (pap.status !== 'Em andamento') throw new DomainError('O registro não está em andamento')
  const task = pap.tasks.find(entry => entry.id === taskId)
  if (!task) throw new DomainError('Tarefa não encontrada')
  pap.tasks = pap.tasks.filter(entry => entry.id !== taskId)
  pap.history.unshift({ at: now(), actor, text: `Tarefa removida: ${task.description}` })
}
