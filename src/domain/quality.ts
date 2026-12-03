import type { InspectionCheck, InspectionDecision, InspectionRecord, InspectionStage, ProductionOrder } from '../types/domain'
import {
  DEFAULT_TENANT, DomainError, approveInspection, getItem, getOp, log, nextId, now, rejectInspection, type ErpState,
} from './engine'
import { opWindow } from './planning'
import { inspectionParameters } from './productRecord'
import { syncOrderShipment } from './shipping'

/*
 * Qualidade (Operações).
 * Toda OP de montagem tem duas inspeções: a inicial, quando a produção começa, e a final, que libera o lote.
 * O checklist são os parâmetros de inspeção do produto (versão publicada); sem parâmetros vale o checklist padrão.
 * A ressalva libera só como extraordinária, com motivo. A reprovação final abre não conformidade e retrabalho.
 */

export const DEFAULT_CHECKLIST = ['Laterais', 'Fundo', 'Acabamento', 'Etiqueta']
export type OpQualityStatus = 'Não iniciou' | 'Em andamento' | 'Concluída'
export const QUALITY_STATUSES: OpQualityStatus[] = ['Não iniciou', 'Em andamento', 'Concluída']

/** Situação da inspeção na tabela: sem registro é Pendente. */
export type InspectionSituation = 'Pendente' | InspectionDecision

export function inspectionChecklist(state: ErpState, itemId: string) {
  const item = getItem(state, itemId)
  const steps = item.catalog ? inspectionParameters(state, itemId).steps : []
  const items = steps.map(step => step.text.trim()).filter(Boolean)
  return items.length
    ? { items, standard: false, version: item.catalog?.publishedVersion }
    : { items: DEFAULT_CHECKLIST, standard: true, version: undefined }
}

/** Última inspeção de cada etapa. A reprovada continua visível até a nova inspeção. */
export function opInspections(state: ErpState, opId: string) {
  const own = state.inspections.filter(entry => entry.opId === opId).sort((a, b) => b.at.localeCompare(a.at))
  return {
    initial: own.find(entry => entry.stage === 'Inicial'),
    final: own.find(entry => entry.stage === 'Final'),
    history: own,
  }
}

export const situationOf = (record?: InspectionRecord): InspectionSituation => record?.decision ?? 'Pendente'
const valid = (record?: InspectionRecord) => Boolean(record && record.decision !== 'Reprovada')

/** Concluída com a OP encerrada; em andamento com a produção começada ou a inspeção inicial feita; senão não iniciou. */
export function opQualityStatus(state: ErpState, op: ProductionOrder): OpQualityStatus {
  if (op.status === 'Concluída') return 'Concluída'
  if (op.status === 'Em produção' || op.status === 'Inspeção') return 'Em andamento'
  if (op.status === 'Liberada' && opInspections(state, op.id).initial) return 'Em andamento'
  return 'Não iniciou'
}

export interface QualityRow {
  op: ProductionOrder
  status: OpQualityStatus
  initial?: InspectionRecord
  final?: InspectionRecord
  start: string
  end: string
}

/** Todas as OPs de montagem, em blocos fixos: não iniciou, em andamento e concluída; dentro do bloco, por início. */
export function qualityRows(state: ErpState): QualityRow[] {
  const rows = state.productionOrders.filter(op => op.kind === 'Montagem').map(op => {
    const { initial, final } = opInspections(state, op.id)
    const window = opWindow(op)
    return { op, status: opQualityStatus(state, op), initial, final, start: window.start, end: window.end }
  })
  return rows.sort((a, b) => QUALITY_STATUSES.indexOf(a.status) - QUALITY_STATUSES.indexOf(b.status) || a.start.localeCompare(b.start) || a.op.id.localeCompare(b.op.id))
}

/** O que a pessoa pode registrar agora na OP. */
export function inspectionAllowed(state: ErpState, op: ProductionOrder, stage: InspectionStage) {
  if (op.kind !== 'Montagem') return false
  const { initial } = opInspections(state, op.id)
  if (stage === 'Inicial') return ['Liberada', 'Em produção', 'Inspeção'].includes(op.status) && !valid(initial)
  return op.status === 'Inspeção'
}

export interface InspectionInput {
  opId: string
  stage: InspectionStage
  checks: InspectionCheck[]
  decision: InspectionDecision
  reason?: string
  rejectQuantity?: number
  defect?: string
  evidence?: string
}

const producers = (op: ProductionOrder) => new Set(op.operations.map(operation => operation.operator).filter(Boolean))

/**
 * Registra a inspeção. OK exige o checklist inteiro sem ressalva; extraordinária exige ressalva e motivo.
 * A final aprovada dá entrada no estoque, reserva para os pedidos e abre a expedição; a final reprovada abre NC e retrabalho.
 */
export function registerInspection(state: ErpState, input: InspectionInput, actor: string): InspectionRecord {
  const op = getOp(state, input.opId)
  if (op.kind !== 'Montagem') throw new DomainError('Só OP de montagem passa pela inspeção da Qualidade')
  if (input.stage === 'Inicial' && !inspectionAllowed(state, op, 'Inicial')) {
    throw new DomainError(valid(opInspections(state, op.id).initial) ? `${op.id} já tem inspeção inicial` : `${op.id} ainda não começou: a inspeção inicial é feita com o kit no posto`)
  }
  if (input.stage === 'Final' && op.status !== 'Inspeção') throw new DomainError(`${op.id} não está aguardando inspeção final`)
  if (input.stage === 'Final' && producers(op).has(actor)) throw new DomainError('Quem produziu não inspeciona o próprio lote')

  const checklist = inspectionChecklist(state, op.itemId)
  const answered = new Map(input.checks.map(check => [check.item, check.ok]))
  if (checklist.items.some(item => !answered.has(item))) throw new DomainError('Responda todos os itens do checklist')
  const checks = checklist.items.map(item => ({ item, ok: answered.get(item)! }))
  const reservations = checks.filter(check => !check.ok).length
  const reason = input.reason?.trim()
  if (input.decision === 'OK' && reservations) throw new DomainError('Item com ressalva: libere como extraordinária, com motivo, ou reprove')
  if (input.decision === 'Extraordinária') {
    if (!reservations) throw new DomainError('Sem ressalva no checklist: a liberação é OK')
    if (!reason || reason.length < 5) throw new DomainError('Informe o motivo da liberação extraordinária')
  }
  const record: InspectionRecord = {
    id: nextId(state, 'INS'), tenantId: DEFAULT_TENANT, companyId: op.companyId, opId: op.id, itemId: op.itemId, stage: input.stage,
    decision: input.decision, checks, productVersion: checklist.version, reason, operator: actor, at: now(), evidence: input.evidence?.trim() || undefined,
  }
  if (input.decision === 'Reprovada') {
    if (!reason && !input.defect) throw new DomainError('Informe o defeito da reprovação')
    if (input.stage === 'Final') {
      const quantity = Number(input.rejectQuantity)
      const defect = input.defect || reason!
      rejectInspection(state, op.id, quantity, defect, actor)
      Object.assign(record, { rejectQuantity: quantity, defect, ncId: state.nonConformities[0]?.id })
    } else {
      record.defect = input.defect || reason
    }
  }
  state.inspections.unshift(record)
  const label = input.decision === 'OK' ? 'OK' : input.decision === 'Extraordinária' ? `liberação extraordinária (${reason})` : 'reprovada'
  log(state, 'Qualidade', actor, `${op.id}: inspeção ${input.stage.toLowerCase()} ${label}`, op.salesOrderId || undefined, op.id)
  if (input.stage === 'Final' && input.decision !== 'Reprovada') {
    approveInspection(state, op.id, actor)
    const orderIds = new Set([op.salesOrderId, ...(op.salesOrderIds ?? []), ...(op.planLines ?? []).map(line => line.salesOrderId)].filter((id): id is string => Boolean(id)))
    for (const order of state.salesOrders.filter(entry => orderIds.has(entry.id))) syncOrderShipment(state, order)
  }
  return record
}
