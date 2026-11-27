import { defineStore } from 'pinia'
import { reactive, watch } from 'vue'
import * as catalog from '../domain/catalog'
import * as extensions from '../domain/catalogExtensions'
import * as engine from '../domain/engine'
import * as enterprise from '../domain/enterprise'
import * as crmEffort from '../domain/crmEffort'
import * as crmRoutine from '../domain/crmRoutine'
import * as commercial from '../domain/commercial'
import * as engineering from '../domain/engineering'
import * as budget from '../domain/budget'
import type { BudgetApproachId } from '../domain/budget'
import * as partners from '../domain/partners'
import * as people from '../domain/people'
import * as organization from '../domain/organization'
import * as directory from '../domain/directory'
import * as resources from '../domain/resources'
import * as serviceCatalog from '../domain/services'
import * as aftersales from '../domain/aftersales'
import * as training from '../domain/training'
import * as patrimony from '../domain/patrimony'
import * as registry from '../domain/registry'
import { profileCan, syncAccessCatalog } from '../domain/access'
import { provisionCompany, saveEconomicGroup, saveOmieConnection } from '../domain/platform'
import type { ErpState } from '../domain/engine'
import { createSeedState } from '../mocks/seed'
import type { OmieGateway } from '../services/omie/gateway'
import { MockOmieGateway } from '../services/omie/mockOmieGateway'
import type { AccessProfile, ApprovalRole, FiscalSnapshot, FunctionalityId, MaintenanceOrder, NewActivityFile, NewActivityInput, NonConformity, Opportunity, Proposal, Resource, Role, SalesOrder, UnitConversion } from '../types/domain'
import { useUiStore } from './ui'

const STORAGE_KEY = 'thalamus-erp-v72'

/** Versões anteriores ficam no navegador e estouram a cota. Não há migração: a chave atual é a única que vale. */
function forgetOlderSaves() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('thalamus-erp-v') && key !== STORAGE_KEY) localStorage.removeItem(key)
  }
}

function load(): ErpState {
  forgetOlderSaves()
  const seed = createSeedState()
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved) {
    try {
      const state = JSON.parse(saved) as ErpState
      /** Recarga a quente pode gravar o estado antigo na chave nova; faltando coleção, o seed regenera. */
      if (Object.keys(seed).some(key => !(key in state))) throw new Error('Estado salvo de outra versão')
      engine.applyDueRevisions(state)
      directory.applyDueSuspensions(state)
      enterprise.expireProposals(state)
      return state
    } catch {
      localStorage.removeItem(STORAGE_KEY)
    }
  }
  directory.applyDueSuspensions(seed)
  enterprise.expireProposals(seed)
  return seed
}

export const useErpStore = defineStore('erp', () => {
  const state = reactive<ErpState>(load())
  const ui = useUiStore()
  const omieGateway = new MockOmieGateway(() => state.omieQueue, () => state.omiePayments)
  omieGateway.categoryInbox = () => state.omieCategoryInbox
  const omie: OmieGateway = omieGateway
  let saveTimer: ReturnType<typeof setTimeout> | undefined

  syncAccessCatalog(state)
  watch(state, () => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      forgetOlderSaves()
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) } catch { /* a cota cheia não pode derrubar a tela */ }
    }, 300)
  }, { deep: true })
  budget.absorbOmieCategories(state, ui.activeTenantId)

  /** Executa uma regra de negócio; retorna o resultado (ou true) em caso de sucesso e undefined em caso de erro. */
  function run<T>(action: () => T, success?: string | ((result: T) => string)): Exclude<T, void | undefined> | true | undefined {
    try {
      const result = action()
      if (success) ui.notify('success', typeof success === 'function' ? success(result) : success)
      return (result === undefined ? true : result) as Exclude<T, void | undefined> | true
    } catch (error) {
      ui.notify('error', 'Ação não concluída', error instanceof Error ? error.message : String(error))
      return undefined
    }
  }

  const actor = () => ui.userName
  const activeUser = () => state.users.find(user => user.id === ui.sessionUserId) ?? state.users[0]
  const tenantId = () => ui.activeTenantId
  const actualProfileIds = () => state.userProfileAssignments.filter(entry => entry.userId === activeUser()?.id && entry.tenantId === tenantId()).map(entry => entry.profileId)
  const effectiveProfileIds = () => ui.previewProfileId ? [ui.previewProfileId] : actualProfileIds()
  const effectiveProfiles = () => effectiveProfileIds().map(id => state.accessProfiles.find(profile => profile.id === id)).filter((entry): entry is AccessProfile => !!entry)
  const can = (functionality: FunctionalityId) => effectiveProfiles().some(profile => profileCan(profile, functionality))
  const isAccessAdministrator = () => actualProfileIds().some(id => state.accessProfiles.find(profile => profile.id === id)?.system)
  const isPlatformMaster = () => activeUser()?.platformMaster === true

  function enterPlatform() {
    const master = state.users.find(user => user.platformMaster)
    if (!master) throw new Error('Usuário mestre não encontrado')
    ui.previewProfileId = null
    ui.sessionUserId = master.id
    ui.activeTenantId = ''
    ui.role = 'Admin'
    ui.userName = master.name
  }

  function enterCompany(nextTenantId: string) {
    if (!isPlatformMaster()) throw new Error('Somente o usuário mestre entra numa empresa por esta tela')
    const profile = state.accessProfiles.find(entry => entry.tenantId === nextTenantId && entry.system)
    const assignment = state.userProfileAssignments.find(entry => entry.tenantId === nextTenantId && entry.profileId === profile?.id)
    const user = state.users.find(entry => entry.id === assignment?.userId)
    if (!profile || !user) throw new Error('Esta empresa ainda não tem administrador')
    ui.previewProfileId = null
    ui.sessionUserId = user.id
    ui.activeTenantId = nextTenantId
    ui.role = 'Admin'
    ui.userName = user.name
  }

  function previewProfile(profileId: string | null) {
    if (!isAccessAdministrator()) throw new Error('Somente o Admin pode visualizar outro perfil')
    const profile = profileId ? state.accessProfiles.find(entry => entry.id === profileId) : undefined
    ui.previewProfileId = profileId
    ui.role = profile ? profile.simulatedRole ?? 'Operador' : 'Admin'
    ui.userName = profile ? `Lucas Lima · visualizando ${profile.name}` : activeUser()?.name ?? 'Lucas Lima'
  }

  function saveAccessProfile(input: Pick<AccessProfile, 'id' | 'name' | 'description' | 'functionalityIds'>) {
    if (!can('organizacao.acessos.gerir')) throw new Error('Sem permissão para gerir acessos')
    const existing = state.accessProfiles.find(entry => entry.id === input.id)
    if (!existing) throw new Error('Perfil não encontrado')
    if (existing.system) throw new Error('O perfil Admin é mantido pelo sistema e sempre possui todas as funcionalidades')
    existing.name = input.name.trim() || existing.name
    existing.description = input.description.trim()
    existing.functionalityIds = [...new Set(input.functionalityIds)]
    engine.log(state, 'Organização', actor(), `Perfil ${existing.name} atualizado`)
  }

  function createAccessProfile(name: string, description: string, functionalityIds: FunctionalityId[]) {
    if (!can('organizacao.acessos.gerir')) throw new Error('Sem permissão para gerir acessos')
    const normalized = name.trim()
    if (!normalized) throw new Error('Informe o nome do perfil')
    if (!tenantId()) throw new Error('Selecione a empresa antes de criar um perfil')
    if (state.accessProfiles.some(entry => entry.tenantId === tenantId() && entry.name.toLocaleLowerCase() === normalized.toLocaleLowerCase())) throw new Error('Já existe um perfil com este nome nesta empresa')
    const id = `profile-custom-${state.accessProfiles.length + 1}`
    state.accessProfiles.push({ id, tenantId: tenantId(), code: id, name: normalized, description: description.trim() || 'Perfil personalizado', system: false, functionalityIds: [...new Set(functionalityIds)] })
    engine.log(state, 'Organização', actor(), `Perfil ${normalized} criado`)
    return id
  }

  function assignProfile(userId: string, profileId: string, assigned: boolean) {
    if (!can('organizacao.acessos.gerir')) throw new Error('Sem permissão para gerir acessos')
    if (!tenantId()) throw new Error('Selecione a empresa antes de alterar um perfil')
    try {
      organization.setCompanyProfile(state, tenantId(), userId, profileId, assigned, actor(), can('organizacao.consultar_consolidado'))
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : 'Não foi possível alterar o perfil')
    }
  }

  /* Leituras */
  const customerName = (id: string) => state.customers.find(entry => entry.id === id)?.name ?? id
  const item = (id: string) => engine.getItem(state, id)
  const itemLabel = (id: string) => {
    const entry = state.items.find(candidate => candidate.id === id)
    if (!entry) return id
    return entry.variant ? `${entry.name} · ${entry.variant}` : entry.name
  }
  const resourceName = (id: string) => state.resources.find(entry => entry.id === id)?.name ?? id
  const stage = (order: SalesOrder) => engine.orderStage(state, order)
  const progress = (order: SalesOrder) => engine.orderProgress(state, order)
  const risks = (order: SalesOrder) => engine.orderRisks(state, order)
  const opsOf = (orderId: string) => engine.opsOf(state, orderId)
  const available = (itemId: string) => engine.availableQty(state, itemId)
  const reserved = (itemId: string) => engine.reservedQty(state, itemId)
  const incoming = (itemId: string) => engine.incomingQty(state, itemId)
  const machineState = (resourceId: string) => engine.machineState(state, resourceId)
  const eventsOf = (orderId: string) => state.events.filter(event => event.orderId === orderId)
  const partnerName = (id: string) => state.partners.find(entry => entry.id === id)?.name ?? customerName(id)
  const serviceName = (id: string) => state.services.find(entry => entry.id === id)?.name ?? id
  const tasks = () => enterprise.tasksForRole(state, ui.role, ui.sessionUserId)

  /* Ações */
  function planOrder(orderId: string) {
    return run(() => {
      const result = engine.planOrder(state, orderId, actor())
      for (const id of result.ops) {
        const op = state.productionOrders.find(entry => entry.id === id)
        if (!op?.budgetCategoryId || !op.budgetPeriod) continue
        budget.upsertForecast(state, {
          categoryId: op.budgetCategoryId, period: op.budgetPeriod, amount: op.estimatedCost ?? 0,
          sourceModule: 'Produção', sourceType: `OP ${op.kind}`, sourceId: op.id,
          description: `${op.id} · ${itemLabel(op.itemId)}`,
        }, actor())
      }
      return result
    }, result => `Pedido planejado: ${result.ops.length} OP(s), ${result.requisitions.length} compra(s)`)
  }

  async function syncOmie() {
    const blocked = engine.omieBlock(state, 'Pedido de venda', tenantId())
    if (blocked) {
      ui.notify('info', 'Sincronização com o Omie desligada', blocked)
      return
    }
    ui.notify('info', 'Consultando o Omie…', 'Buscando pedidos aprovados desde a última sincronização')
    const orders = await omie.fetchApprovedOrders()
    run(() => engine.receiveOmieOrders(state, orders), count => count ? `${count} pedido(s) novo(s) importado(s) do Omie` : 'Nenhum pedido novo no Omie')
    const payments = await omie.fetchPaidInvoices()
    const applied = payments.map(payment => budget.applyOmiePayment(state, tenantId(), payment)).filter(Boolean).length
    if (payments.length) ui.notify(applied ? 'success' : 'info', `${applied} pagamento(s) conciliado(s)`, `${payments.length - applied} retido(s) na fila de exceção`)
    const categories = await omie.fetchCategories()
    const received = budget.applyRemoteCategories(state, tenantId(), categories)
    if (received.created || received.updated) ui.notify('success', 'Categorias conciliadas com o Omie', `${received.created} nova(s), ${received.updated} atualizada(s)`)
  }

  const createRequisition = (itemId: string, quantity: number, origin: string) =>
    run(() => engine.createRequisition(state, itemId, quantity, origin, engine.addDays(engine.today(), item(itemId).leadTimeDays ?? 7), actor()), req => `${req.id} criada: ${req.quantity} ${item(itemId).unit}`)
  const advanceRequisition = (id: string, who = actor()) => run(() => engine.advanceRequisition(state, id, who), req => `${req.id}: ${req.status}`)
  const pickOp = (id: string, operator = actor()) => run(() => engine.pickOp(state, id, operator), `${id} separada e liberada para a fábrica`)
  const scheduleOp = (id: string, resourceId: string, date: string) => run(() => engine.scheduleOp(state, id, resourceId, date, actor()), `${id} reprogramada`)
  const adjustStock = (itemId: string, counted: number, reason: string) => run(() => engine.adjustStock(state, itemId, counted, reason, actor()), 'Inventário ajustado e enviado ao Omie')

  const startOperation = (opId: string, operationId: string, operator: string) => run(() => engine.startOperation(state, opId, operationId, operator), 'Operação em andamento')
  const pauseOperation = (opId: string, operationId: string, reason: string, operator: string) => run(() => {
    const before = new Set(state.maintenanceOrders.map(entry => entry.id))
    const result = engine.pauseOperation(state, opId, operationId, reason, operator)
    for (const order of state.maintenanceOrders.filter(entry => !before.has(entry.id) && entry.budgetCategoryId && entry.budgetPeriod)) {
      budget.upsertForecast(state, {
        categoryId: order.budgetCategoryId!, period: order.budgetPeriod!, amount: order.estimatedCost ?? 0,
        sourceModule: 'Manutenção', sourceType: `OS ${order.type}`, sourceId: order.id, description: order.description,
      }, operator)
    }
    return result
  }, reason === 'Quebra de máquina' ? 'Parada registrada e manutenção acionada' : 'Parada registrada')
  const reportProduction = (opId: string, operationId: string, good: number, scrap: number, reason: string, operator: string) => run(() => engine.reportProduction(state, opId, operationId, good, scrap, reason, operator), 'Apontamento registrado')
  const finishOperation = (opId: string, operationId: string, operator: string) => run(() => engine.finishOperation(state, opId, operationId, operator), 'Operação concluída')
  const approveFirstPiece = (opId: string, operationId: string, inspector: string) => run(() => engine.approveFirstPiece(state, opId, operationId, inspector), 'Primeira peça liberada')
  const raiseAlert = (resourceId: string, operator: string, message: string) => run(() => engine.raiseAlert(state, resourceId, operator, message), 'Líder de produção avisado')
  const resolveAlert = (id: string) => run(() => engine.resolveAlert(state, id, actor()), 'Chamado atendido')

  const approveInspection = (opId: string, inspector = actor()) => run(() => engine.approveInspection(state, opId, inspector), `${opId} aprovada`)
  const rejectInspection = (opId: string, quantity: number, reason: string, inspector = actor()) => run(() => engine.rejectInspection(state, opId, quantity, reason, inspector), 'Não conformidade aberta e retrabalho enviado')
  const updateNc = (id: string, status: NonConformity['status'], action: string) => run(() => engine.updateNonConformity(state, id, status, action, actor()), `${id} atualizada`)

  const confirmShipment = (orderId: string, volumes: number, carrier: string, operator = actor()) => run(() => {
    partners.assertShipmentCarrier(state, carrier)
    return engine.confirmShipment(state, orderId, volumes, carrier, operator)
  }, 'Conferência registrada')

  async function shipOrder(orderId: string, operator = actor()) {
    const blocked = engine.omieBlock(state, 'Faturamento', tenantId())
    const pending = run(() => engine.shipOrder(state, orderId, operator), blocked ? `Carga expedida. ${blocked}` : 'Carga expedida. Aguardando NF-e do Omie…')
    if (!pending || pending === true || blocked) return
    const { invoice } = await omie.requestInvoice(engine.getOrder(state, orderId))
    engine.invoiceOrder(state, orderId, pending.id, invoice)
    ui.notify('success', `${invoice} emitida no Omie`, `Pedido ${orderId} faturado`)
  }

  const createMaintenance = (assetId: string, type: MaintenanceOrder['type'], description: string, estimatedCost = 1500, categoryId = 'BC-OPER', period = engine.today().slice(0, 7)) => run(() => {
    const order = engine.createMaintenance(state, assetId, type, description, 'Abertura manual', actor(), estimatedCost, categoryId, period)
    budget.upsertForecast(state, {
      categoryId, period, amount: estimatedCost, sourceModule: 'Manutenção', sourceType: `OS ${type}`,
      sourceId: order.id, description: order.description,
    }, actor())
    return order
  }, 'Ordem de manutenção aberta')
  const advanceMaintenance = (id: string, who = actor()) => run(() => engine.advanceMaintenance(state, id, who), 'Ordem de manutenção atualizada')
  const retrySync = (id: string) => run(() => engine.retrySync(state, id, actor()), 'Integração reprocessada')
  type Args<F> = F extends (state: ErpState, ...args: infer A) => unknown ? A extends [...infer Rest, string] ? Rest : never : never
  /** Liga uma regra de `enterprise` à store, injetando estado e usuário. */
  function bind<F extends (state: ErpState, ...args: never[]) => unknown>(rule: F, success?: string | ((result: ReturnType<F>) => string)) {
    return (...args: Args<F>) => run(() => (rule as unknown as (...all: unknown[]) => ReturnType<F>)(state, ...(args as unknown[]), actor()), success)
  }

  const createDemand = bind(enterprise.createDemand, demand => `${demand.id} criada`)
  const attendDemand = bind(enterprise.attendDemand, demand => `${demand.id}: ${demand.status}`)
  const attendDemandFromStock = bind(enterprise.attendDemandFromStock, demand => `${demand.id} atendida pelo estoque`)
  const contractService = bind(enterprise.contractService, demand => `${demand.id}: serviço contratado`)
  const completeDemand = bind(enterprise.completeDemand, demand => `${demand.id} concluída`)
  const cancelDemand = bind(enterprise.cancelDemand, demand => `${demand.id} cancelada`)
  const createPurchaseOrder = bind(enterprise.createPurchaseOrder, order => `${order.id} criado`)
  const selectQuote = bind(enterprise.selectQuote, 'Cotação escolhida')
  const cancelPurchaseOrder = bind(enterprise.cancelPurchaseOrder, order => `${order.id} cancelado`)
  const advancePurchaseOrder = (id: string, partial = false) =>
    run(() => enterprise.advancePurchaseOrder(state, id, actor(), partial), order => `${order.id}: ${order.status}`)
  const undoPick = bind(enterprise.undoPick, op => `${op.id}: separação desfeita`)
  const createOpportunity = bind(enterprise.createOpportunity, opportunity => `${opportunity.id} criada`)
  const updateOpportunity = bind(enterprise.updateOpportunity, 'Oportunidade atualizada')
  const setSalesGoal = bind(enterprise.setSalesGoal, 'Meta anual gravada')
  const requestOpportunityChange = bind(engineering.requestChangeForOpportunity, change => `${change.id} pedido a partir da oportunidade`)
  const moveOpportunity = (id: string, stage: Opportunity['stage'], reason?: string) =>
    run(() => enterprise.moveOpportunity(state, id, stage, actor(), reason), opportunity => `${opportunity.id}: ${opportunity.stage}`)
  const advanceOpportunity = bind(enterprise.advanceOpportunity, opportunity => `${opportunity.id}: ${opportunity.stage}`)
  const loseOpportunity = bind(enterprise.loseOpportunity, 'Oportunidade marcada como perdida')
  const addActivity = (id: string, input: NewActivityInput) => run(
    () => enterprise.addActivity(state, id, input, actor(), ui.sessionUserId),
    activity => activity.calendar ? `Reunião na agenda de ${activity.calendar.ownerName}. O Google Calendar ainda é simulado.` : 'Atividade registrada',
  )
  const addActivityAttachment = (id: string, activityId: string, file: NewActivityFile) => run(
    () => enterprise.addActivityAttachment(state, id, activityId, file, actor()),
    'Anexo registrado',
  )
  const toggleActivity = (id: string, activityId: string) => run(
    () => enterprise.toggleActivity(state, id, activityId, actor()),
    activity => activity.done && activity.type === 'Reunião' ? 'Reunião concluída. Transcrição e gravação simuladas do Google foram anexadas.' : activity.done ? 'Atividade concluída' : 'Atividade reaberta',
  )
  const createProposal = bind(enterprise.createProposal, proposal => `${proposal.id} criada`)
  const updateProposal = bind(enterprise.updateProposal)
  const setProposalPattern = bind(enterprise.setProposalPattern, 'Personalização da linha atualizada')
  const setProposalTransport = bind(enterprise.setProposalTransport, 'Transporte salvo')
  const addProposalLine = bind(enterprise.addProposalLine, 'Linha adicionada')
  const updateProposalLine = bind(enterprise.updateProposalLine)
  const removeProposalLine = bind(enterprise.removeProposalLine, 'Linha removida')
  const advanceProposal = (id: string) => run(() => {
    if (state.proposals.find(entry => entry.id === id)?.status === 'Em aprovação') requireFeature('crm.desconto.aprovar')
    return enterprise.advanceProposal(state, id, actor())
  }, proposal => proposal.status === 'Aceita' ? (proposal.salesOrderId ? `${proposal.id} aceita: pedido ${proposal.salesOrderId} criado` : proposal.rentalContractId ? `${proposal.id} aceita: ${proposal.rentalContractId} segue para Locação` : `${proposal.id} aceita: implantação habilitada`) : `${proposal.id}: ${proposal.status}`)
  const rejectProposal = (id: string, reason: string) => run(() => {
    if (state.proposals.find(entry => entry.id === id)?.status === 'Em aprovação') requireFeature('crm.desconto.aprovar')
    return enterprise.rejectProposal(state, id, reason, actor())
  }, proposal => proposal.status === 'Rascunho' ? 'Desconto recusado: a proposta voltou para rascunho' : 'Proposta recusada')
  const cancelProposal = bind(enterprise.cancelProposal, 'Proposta cancelada')
  const reviseProposal = bind(enterprise.reviseProposal, proposal => `${proposal.id} aberta em rascunho`)
  const confirmSalesOrder = bind(enterprise.confirmSalesOrder, order => `${order.id} confirmado${order.omieId ? ` e enviado ao Omie (${order.omieId})` : ''}`)
  const changeSalesOrderLine = bind(enterprise.changeSalesOrderLine, 'Linha do pedido alterada')
  const cancelSalesOrder = bind(enterprise.cancelSalesOrder, order => `${order.id} cancelado`)
  const sentMessage = (proposal: Proposal) => proposal.status === 'Em aprovação' ? `${proposal.id} aguarda a aprovação do desconto` : `${proposal.id} enviada ao cliente`
  const createProposalWithItems = bind(commercial.createProposalWithItems, sentMessage)
  const createDirectProposal = (input: commercial.ProposalDraftInput & { partnerId: string }) =>
    run(() => commercial.createDirectProposal(state, { ...input, ownerId: ui.sessionUserId, tenantId: ui.activeTenantId }, actor()), sentMessage)
  const editProposalItems = bind(commercial.editProposalItems, proposal => `Versão ${proposal.version} enviada ao cliente`)
  const setProposalConditions = bind(enterprise.setProposalConditions, 'Proposta atualizada')
  const moveSalesStage = (id: string, target: enterprise.SalesStage, reason = '') => run(() => commercial.moveSalesStage(state, id, target, reason, actor()), proposal => {
    const stage = enterprise.proposalSalesStage(state, proposal)
    if (reason) return `Proposta voltou para ${stage}`
    if (stage === 'Em planejamento') return 'Proposta enviada para o submódulo de Operações'
    if (stage === 'Aprovada') return proposal.salesOrderId ? `Proposta aprovada: pedido ${proposal.salesOrderId} criado` : 'Proposta aprovada'
    if (stage === 'Faturada') return `Proposta faturada: nota ${commercial.proposalInvoice(state, proposal) ?? ''}`.trim()
    return `Proposta em ${stage}`
  })
  const cancelSalesDocument = bind(commercial.cancelSalesDocument, 'Proposta cancelada')
  const saveSalesGoal = (tenant: string, year: number, months: number[]) => run(() => commercial.saveSalesGoal(state, tenant, year, months, actor()), 'Meta gravada. Vale para o faturamento depois da aprovação da gestão')
  const requestPap = bind(commercial.requestPap, change => `${change.id} enviado para Engenharia`)
  const createClient = (input: commercial.NewClientInput) => run(() => commercial.createClient(state, input, ui.sessionUserId, actor()), partner => `${partner.name} cadastrado`)
  const saveClientRegistration = bind(partners.saveClientRegistration, 'Cadastro salvo')

  /* Rotina comercial por perfil. A permissão é conferida aqui e o escopo (próprio, equipe, grupo) também. */
  const crmViewer = (): crmEffort.CrmViewer => ({ userId: ui.sessionUserId, team: can('crm.equipe.consultar'), all: can('crm.equipe.consultar') && (can('crm.consultar_consolidado') || isAccessAdministrator()) })
  const crmSellers = (tenantIds: string[]) => crmEffort.sellersInScope(state, tenantIds, crmViewer())
  const saveDiscovery = bind(enterprise.saveDiscovery, 'Discovery salvo')
  const startImplementation = bind(enterprise.startImplementation, opportunity => `${opportunity.id}: implantação iniciada`)
  const completeActivity = bind(enterprise.completeActivity, 'Atividade concluída com evidência')
  const approveSalesGoal = (tenant: string, year: number) => as(name => enterprise.approveSalesGoal(state, tenant, year, name), 'Meta aprovada: vale para o faturamento', 'crm.meta.aprovar')
  const reviewEffort = (id: string, decision: 'validate' | 'return', reason = '') => run(() => {
    requireFeature('crm.evidencia.revisar')
    const record = state.effortRecords.find(entry => entry.id === id)
    if (record && !crmEffort.canSeeSeller(state, [record.tenantId], crmViewer(), record.ownerId)) throw new Error('Este vendedor não está no seu escopo')
    return crmEffort.reviewEffort(state, id, decision, reason, ui.sessionUserId, actor())
  }, record => record.review === 'approved' ? 'Evidência validada: entra no placar' : 'Evidência devolvida ao vendedor')
  const correctEffort = (id: string, note: string) => run(() => crmEffort.correctEffort(state, id, note, ui.sessionUserId, actor()), 'Evidência corrigida e reenviada para conferência')
  const saveSellerLink = (input: Parameters<typeof crmEffort.saveSellerLink>[1]) => as(name => crmEffort.saveSellerLink(state, input, name), 'Vínculo comercial salvo', 'crm.regua.gerir')
  const saveEffortRule = (input: Parameters<typeof crmEffort.saveEffortRule>[1]) => as(name => crmEffort.saveEffortRule(state, input, name), 'Régua salva com a nova vigência', 'crm.regua.gerir')
  const assignPartnerOwner = (partnerId: string, ownerId: string, since: string) => as(name => crmRoutine.assignPartnerOwner(state, partnerId, ownerId, since, name), 'Responsável da carteira atualizado', 'crm.carteira.gerir')
  const setCommercialClass = (partnerId: string, commercialClass: Parameters<typeof crmRoutine.setCommercialClass>[2]) => as(name => crmRoutine.setCommercialClass(state, partnerId, commercialClass, name), 'Classe comercial atualizada', 'crm.carteira.gerir')
  const createChannelCase = (input: Parameters<typeof crmRoutine.createChannelCase>[1]) => as(name => crmRoutine.createChannelCase(state, input, name), record => `${record.id} registrado`, 'modulo.crm.gerir')
  const answerChannelCase = (id: string, answer: string) => as(name => crmRoutine.answerChannelCase(state, id, answer, name), 'Atendimento respondido', 'modulo.crm.gerir')
  const linkChannelOrder = (caseId: string, orderId: string) => as(name => crmRoutine.linkChannelOrder(state, caseId, orderId, name), 'Atendimento ligado ao pedido', 'modulo.crm.gerir')
  /** O ChatGPT grava no nome do vendedor logado. O vendedor só registra na própria oportunidade; a supervisão, em qualquer da equipe. */
  const registerActivityViaMcp = (input: crmRoutine.McpActivityInput) => run(() => {
    const opportunity = state.opportunities.find(entry => entry.id === input.opportunityId)
    if (opportunity && opportunity.ownerId !== ui.sessionUserId && !can('crm.equipe.consultar')) throw new Error('Você só registra nas suas oportunidades')
    return crmRoutine.registerActivityViaMcp(state, input, actor())
  }, result => result.reused ? 'Este registro já existia: nada foi duplicado' : 'Registro gravado a partir do ChatGPT. Agenda, Meet e MCP ainda são simulados.')
  const confirmDelivery = (orderId: string, receiver: string) => run(() => {
    const order = engine.confirmDelivery(state, orderId, receiver, actor())
    aftersales.openWarranty(state, order, actor())
    return order
  }, order => `Entrega de ${order.id} confirmada: garantia registrada`)
  const receivePurchase = bind(enterprise.receivePurchase, receipt => receipt.status === 'Bloqueado' ? `${receipt.id}: ${receipt.received - receipt.accepted} bloqueado(s) aguardando decisão` : `${receipt.id}: ${receipt.accepted} aceito(s) no saldo`)
  const decideReceipt = (id: string, decision: 'Aceitar' | 'Devolver', note: string) =>
    as(name => enterprise.decideReceipt(state, id, decision, note, name), decision === 'Aceitar' ? 'Bloqueio aceito: entrou no saldo' : 'Devolução registrada', 'recebimento.bloqueio.decidir')
  const setWarrantyPolicy = (input: { months: number; terms: string }) => as(name => aftersales.setWarrantyPolicy(state, input, name), 'Regra salva: aguarda aprovação', 'modulo.garantia.gerir')
  const approveWarrantyPolicy = () => as(name => aftersales.approveWarrantyPolicy(state, name), 'Regra aprovada: garantias pendentes ativadas', 'garantia.regra.aprovar')
  const setWarrantyStatus = (id: string, status: 'Suspensa' | 'Encerrada' | 'Ativa', note: string) => as(name => aftersales.setWarrantyStatus(state, id, status, note, name), warranty => `${warranty.id}: ${warranty.status}`, 'modulo.garantia.gerir')
  const createRental = (input: Parameters<typeof aftersales.createRental>[1]) => as(name => aftersales.createRental(state, input, name), contract => `${contract.id} criado como proposta`, 'modulo.locacao.gerir')
  const updateRental = (id: string, patch: Parameters<typeof aftersales.updateRental>[2]) => as(name => aftersales.updateRental(state, id, patch, name), 'Proposta de locação salva', 'modulo.locacao.gerir')
  const activateRental = (id: string) => as(name => aftersales.activateRental(state, id, name), contract => `${contract.id} ativo`, 'locacao.contrato.aprovar')
  const returnRental = (id: string, condition: Parameters<typeof aftersales.returnRental>[2], note: string) => as(name => aftersales.returnRental(state, id, condition, note, name), contract => `${contract.id} encerrado`, 'modulo.locacao.gerir')
  const cancelRental = (id: string, reason: string) => as(name => aftersales.cancelRental(state, id, reason, name), 'Proposta de locação cancelada', 'modulo.locacao.gerir')
  const recordTraining = (input: Parameters<typeof training.recordTraining>[1]) => as(name => training.recordTraining(state, input, name), 'Treinamento registrado', 'modulo.treinamentos.gerir')
  const updateTraining = (id: string, patch: Parameters<typeof training.updateTraining>[2]) => as(name => training.updateTraining(state, id, patch, name), 'Treinamento atualizado', 'modulo.treinamentos.gerir')
  const saveFacility = (input: Parameters<typeof patrimony.saveFacility>[1]) => as(name => patrimony.saveFacility(state, input, name), facility => `${facility.code} salva`, 'modulo.patrimonio.gerir')
  const requestMovement = (input: Parameters<typeof patrimony.requestMovement>[1]) => as(name => patrimony.requestMovement(state, input, name), movement => `${movement.id} solicitada`, 'modulo.patrimonio.gerir')
  const approveMovement = (id: string) => as(name => patrimony.approveMovement(state, id, name), 'Movimentação aprovada', 'patrimonio.movimentacao.aprovar')
  const completeMovement = (id: string) => as(name => patrimony.completeMovement(state, id, name), 'Movimentação concluída: localização atualizada', 'modulo.patrimonio.gerir')
  const cancelMovement = (id: string, reason: string) => as(name => patrimony.cancelMovement(state, id, reason, name), 'Movimentação cancelada', 'modulo.patrimonio.gerir')
  const openInventory = (facilityId: string) => as(name => patrimony.openInventory(state, facilityId, name), inventory => `${inventory.id} aberto`, 'modulo.patrimonio.gerir')
  const countInventoryLine = (id: string, assetId: string, found: boolean, condition?: Parameters<typeof patrimony.countInventoryLine>[4]) => as(name => patrimony.countInventoryLine(state, id, assetId, found, condition, name), undefined, 'modulo.patrimonio.gerir')
  const closeInventoryCount = (id: string) => as(name => patrimony.closeInventoryCount(state, id, name), inventory => inventory.status === 'Conciliado' ? 'Inventário conciliado' : 'Contagem fechada com divergências', 'modulo.patrimonio.gerir')
  const resolveInventoryLine = (id: string, assetId: string, resolution: string) => as(name => patrimony.resolveInventoryLine(state, id, assetId, resolution, name), inventory => inventory.status === 'Conciliado' ? 'Inventário conciliado' : 'Divergência tratada', 'modulo.patrimonio.gerir')
  const setDepreciation = (assetId: string, input: Parameters<typeof patrimony.setDepreciation>[2]) => as(name => patrimony.setDepreciation(state, assetId, input, name), 'Parâmetros de depreciação salvos', 'modulo.patrimonio.gerir')
  const saveRegistryEntry = (input: Parameters<typeof registry.saveRegistryEntry>[1]) => as(name => registry.saveRegistryEntry(state, input, name), entry => `${entry.code} salvo`, 'modulo.cadastros_gerais.gerir')
  const setRegistryStatus = (id: string, status: 'Ativo' | 'Inativo') => as(name => registry.setRegistryStatus(state, id, status, name), status === 'Ativo' ? 'Opção reativada' : 'Opção inativada', 'modulo.cadastros_gerais.gerir')
  const setOmieSource = (entity: Parameters<typeof registry.setOmieSource>[1], source: Parameters<typeof registry.setOmieSource>[2], direction: Parameters<typeof registry.setOmieSource>[3]) =>
    as(name => registry.setOmieSource(state, entity, source, direction, name, tenantId()), entry => `${entry.entity}: ${entry.source === 'Pendente' ? 'sincronização desligada' : `fonte ${entry.source}`}`, 'integracao.fonte.decidir')
  const createTechnicalOrder = bind(enterprise.createTechnicalOrder, order => `${order.id} aberto${order.warranty ? ' em garantia' : ''}`)
  const scheduleTechnicalOrder = bind(enterprise.scheduleTechnicalOrder, 'Atendimento agendado')
  const updateTechnicalOrder = bind(enterprise.updateTechnicalOrder, 'Registro técnico salvo')
  const addTechnicalPart = bind(enterprise.addTechnicalPart, order => order.status === 'Aguardando peça' ? 'Sem saldo: demanda aberta para Compras' : 'Peça baixada do estoque')
  const advanceTechnicalOrder = bind(enterprise.advanceTechnicalOrder, order => `${order.id}: ${order.status}`)
  const cancelTechnicalOrder = bind(enterprise.cancelTechnicalOrder, 'Chamado cancelado')
  const createProject = bind(enterprise.createProject, project => `${project.id} criado`)
  const addMilestone = bind(enterprise.addMilestone, 'Marco adicionado')
  const toggleMilestone = bind(enterprise.toggleMilestone, 'Marco atualizado')
  const setProjectStatus = bind(enterprise.setProjectStatus, project => `${project.id}: ${project.status}`)
  const addProjectRisk = bind(enterprise.addProjectRisk, 'Risco registrado')
  const recordProjectResult = bind(enterprise.recordProjectResult, 'Resultado registrado')
  const budgetRole = (feature: FunctionalityId): Role => {
    requireFeature(feature)
    return 'Admin'
  }
  const createBudget = (input: { categoryId: string; period: string; amount: number; reason?: string }) =>
    run(() => budget.setBudget(state, tenantId(), input.categoryId, input.period, input.amount, input.reason ?? 'Planejamento inicial', actor(), budgetRole('orcamentos.planejamento.gerir')), 'Orçamento anual informado')
  const distributeGroupBudget = (group: string, period: string, amount: number, reason: string) =>
    run(() => budget.setGroupBudget(state, tenantId(), group, period, amount, reason, actor(), budgetRole('orcamentos.planejamento.gerir')), 'Orçamento anual dividido entre as categorias')
  const setAnnualBudget = (categoryId: string, period: string, amount: number) =>
    run(() => budget.setBudget(state, tenantId(), categoryId, period, amount, 'Ajuste direto', actor(), budgetRole('orcamentos.planejamento.gerir')), 'Orçamento anual informado')
  const adjustBudget = (id: string, amount: number, reason: string) => {
    const entry = state.budgets.find(item => item.id === id)
    return entry ? run(() => budget.setBudget(state, tenantId(), entry.categoryId, entry.period, amount, reason, actor(), budgetRole('orcamentos.planejamento.gerir')), 'Orçamento ajustado') : undefined
  }
  const createBudgetCategory = (input: Parameters<typeof budget.createBudgetCategory>[2]) =>
    run(() => budget.createBudgetCategory(state, tenantId(), input, actor(), budgetRole('orcamentos.categorias.gerir')), 'Categoria criada')
  const updateBudgetCategory = (id: string, patch: Parameters<typeof budget.updateBudgetCategory>[3], reason: string) =>
    run(() => budget.updateBudgetCategory(state, tenantId(), id, patch, reason, actor(), budgetRole('orcamentos.categorias.gerir')), 'Categoria atualizada')
  const configureBudget = (id: string, threshold: number, block: boolean) =>
    run(() => budget.configureBudget(state, tenantId(), id, threshold, block, actor(), budgetRole('orcamentos.categorias.gerir')), 'Regra atualizada')
  const decideBudgetException = (id: string, approve: boolean, note: string, categoryId?: string) =>
    run(() => {
      const exception = state.budgetExceptions.find(entry => entry.id === id)
      const feature = exception?.kind === 'Saldo excedido' ? 'orcamentos.liberar_saldo' : 'orcamentos.excecao.tratar'
      return budget.decideBudgetException(state, tenantId(), id, approve, note, actor(), budgetRole(feature), categoryId)
    }, entry => entry.status === 'Resolvida'
      ? 'Pagamento reclassificado e lançado no realizado' : entry.status === 'Autorizada' ? 'Previsão liberada acima do saldo' : 'Exceção rejeitada')
  const acknowledgeBudgetAlert = (id: string) => run(() => budget.acknowledgeAlert(state, id, ui.sessionUserId, actor(), budgetRole('orcamentos.alerta.reconhecer')), 'Alerta marcado como ciente')
  const linkBudgetInvoice = (exceptionId: string, module: Parameters<typeof budget.linkBudgetInvoice>[3], documentId: string) =>
    run(() => budget.linkBudgetInvoice(state, tenantId(), exceptionId, module, documentId, actor(), budgetRole('orcamentos.excecao.vincular')), 'Nota vinculada ao documento')
  const applyBudgetGrowth = (categoryIds: string[], year: string, growthPct: number, reason = '') =>
    run(() => budget.applyGrowthToCategories(state, tenantId(), categoryIds, year, growthPct, reason, actor(), budgetRole('orcamentos.planejamento.gerir')), applied => `${applied.length} categoria(s) atualizada(s) com ${growthPct}% sobre o realizado`)
  const applyRevenueTarget = (year: string, targetRevenue: number, reason = '') =>
    run(() => budget.applyRevenueTarget(state, tenantId(), year, targetRevenue, reason, actor(), budgetRole('orcamentos.planejamento.gerir')), result => `Meta aplicada: ${result.growthPct >= 0 ? '+' : ''}${result.growthPct}% sobre ${year === '' ? '' : Number(year) - 1}`)
  const applyBudgetApproach = (year: string, approachId: BudgetApproachId) =>
    run(() => budget.applyBudgetApproach(state, tenantId(), year, approachId, actor(), budgetRole('orcamentos.planejamento.gerir')), result => `Abordagem ${result.label} aplicada. Meta de receita ${result.revenueTarget.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`)
  const applyPriorSeasonality = (categoryIds: string[], year: string) =>
    run(() => budget.applyPriorSeasonality(state, tenantId(), categoryIds, year, actor(), budgetRole('orcamentos.planejamento.gerir')), applied => `Sazonalidade de ${Number(year) - 1} aplicada a ${applied.length} conta(s)`)
  const setMonthlyBudget = (categoryId: string, year: string, monthlyAmounts: number[], reason = '') =>
    run(() => budget.setMonthlyBudget(state, tenantId(), categoryId, year, monthlyAmounts, reason, actor(), budgetRole('orcamentos.planejamento.gerir')), 'Distribuição mensal salva')
  const setSectorAllocations = (categoryId: string, year: string, lines: { sectorId: string; amount: number }[]) =>
    run(() => budget.setSectorAllocations(state, tenantId(), categoryId, year, lines, actor(), budgetRole('orcamentos.categorias.gerir')), 'Valores destinados aos setores')
  const setCategoryAssignment = (id: string, responsibleUserId: string, executorSectorId: string) =>
    run(() => budget.setCategoryAssignment(state, tenantId(), id, { responsibleUserId, executorSectorId }, actor(), budgetRole('orcamentos.categorias.gerir')), 'Responsável e executor salvos')
  const createBudgetGroup = (code: string, name: string) =>
    run(() => budget.createBudgetGroup(state, tenantId(), { code, name }, actor(), budgetRole('orcamentos.categorias.gerir')), 'Categoria mãe criada')
  const createPlannedCompany = (input: { legalName: string; tradeName: string; document: string; city: string; adminName: string; adminEmail: string }) =>
    run(() => {
      requireFeature('orcamentos.planejamento.gerir')
      const groupId = state.tenants.find(entry => entry.id === tenantId())?.groupId
      if (!groupId) throw new engine.DomainError('A empresa ativa não está num grupo')
      const created = provisionCompany(state, input)
      const tenant = state.tenants.find(entry => entry.id === created.tenantId)
      if (tenant) tenant.groupId = groupId
      ui.activeTenantId = created.tenantId
      return created
    }, 'Empresa criada no grupo, com orçamento vazio')
  const saveBudgetSimulation = (year: string) =>
    run(() => budget.saveBudgetSimulation(state, tenantId(), year, actor(), budgetRole('orcamentos.planejamento.gerir')), 'Simulação salva')
  const applyBudgetSimulation = (year: string) =>
    run(() => budget.applyBudgetSimulation(state, tenantId(), year, actor(), budgetRole('orcamentos.planejamento.gerir')), 'Simulação aplicada ao orçamento')
  const requireGroupPlanning = () => { requireFeature('orcamentos.consultar_consolidado'); requireFeature('orcamentos.planejamento.gerir') }
  const applyGroupGrowth = (groupId: string, year: string, growthPct: number, reason = '') =>
    run(() => { requireGroupPlanning(); return budget.applyGroupGrowth(state, groupId, year, growthPct, reason, actor(), ui.role) }, perTenant => `Planejamento aplicado a ${perTenant.length} empresa(s) do grupo`)
  const applyGroupRevenueTarget = (groupId: string, year: string, targetRevenue: number, reason = '') =>
    run(() => { requireGroupPlanning(); return budget.applyGroupRevenueTarget(state, groupId, year, targetRevenue, reason, actor(), ui.role) }, result => `Meta do grupo aplicada: ${result.growthPct >= 0 ? '+' : ''}${result.growthPct}% a cada empresa`)
  const createUser = (input: Omit<Parameters<typeof enterprise.createUser>[1], 'role'> & { profileId: string }) => run(() => {
    requireFeature('organizacao.acessos.gerir')
    const profile = state.accessProfiles.find(entry => entry.id === input.profileId && entry.tenantId === tenantId())
    if (!profile) throw new Error('Escolha um perfil desta empresa')
    const user = enterprise.createUser(state, { name: input.name, email: input.email, sector: input.sector, positionId: input.positionId, shift: input.shift, role: profile.simulatedRole ?? 'Operador' }, actor())
    user.homeTenantId = tenantId()
    organization.grantCompanyAccess(state, user.id, tenantId(), profile.id, actor())
    return user
  }, user => `${user.name} cadastrado como conta sem cadastro RH`)
  const linkAccountToPerson = (userId: string, personId: string) => run(() => {
    requireFeature('organizacao.acessos.gerir')
    return organization.linkAccountToPerson(state, userId, personId, tenantId(), actor())
  }, 'Conta vinculada à ficha de RH')
  const updatePerson = bind(organization.updatePerson, 'Ficha atualizada')
  const setPersonPhoto = bind(organization.setPersonPhoto, person => person.photo ? 'Foto atualizada' : 'Foto removida')
  const updateEmployment = bind(organization.updateEmployment, 'Vínculo atualizado')
  const createSector = bind(organization.createSector, sector => `Setor ${sector.name} criado`)
  const createJob = bind(organization.createJob, job => `Cargo ${job.name} no catálogo`)
  const updateJob = bind(organization.updateJob, job => `Cargo ${job.name} atualizado`)
  const createJobLevel = bind(organization.createJobLevel, level => `Nível ${level.name} no catálogo`)
  const renameJobLevel = bind(organization.renameJobLevel, level => `Nível ${level.name} salvo`)
  const moveJobLevel = bind(organization.moveJobLevel, 'Hierarquia dos níveis atualizada')
  const removeJobLevel = bind(organization.removeJobLevel, level => `Nível ${level.name} removido`)
  const createShift = bind(organization.createShift, shift => `Turno ${shift.name} no catálogo`)
  const renameShift = bind(organization.renameShift, shift => `Turno ${shift.name} salvo`)
  const removeShift = bind(organization.removeShift, shift => `Turno ${shift.name} removido`)
  const createPosition = bind(organization.createPosition, position => `Posição ${position.name} aberta`)
  const updatePosition = bind(organization.updatePosition, position => `Posição ${position.name} atualizada`)
  const removePosition = bind(organization.removePosition, position => `Posição ${position.name} removida do organograma`)
  const placeSector = bind(organization.placeSector, 'Lugar do setor atualizado')
  const setSectorLeadership = bind(organization.setSectorLeadership, 'Liderança do setor atualizada')
  const suggestIdentity = bind(organization.suggestIdentity, 'Sugestão registrada. Os cadastros não foram unidos.')
  const confirmIdentity = bind(organization.confirmIdentity, 'Ligação confirmada')
  const refuseIdentity = bind(organization.refuseIdentity, 'Sugestão recusada')
  const addProjectParticipation = bind(organization.addProjectParticipation, 'Participação registrada sem levar dado sensível')
  const grantCompanyAccess = bind(organization.grantCompanyAccess, 'Acesso concedido sem novo vínculo')
  const openLinkedEmployment = bind(organization.openLinkedEmployment, result => `${result.person.fullName} com vínculo na empresa`)
  const resetPin = bind(organization.resetPin, 'PIN redefinido. O valor não é exibido.')
  function provisionDirectoryAccount(personId: string, email: string) {
    try {
      const account = directory.provisionDirectoryAccount(state, tenantId(), personId, email, actor())
      if (account.status === 'Falha') ui.notify('error', 'Conta Google não criada', account.failure)
      else ui.notify('success', `Conta Google ${account.email} criada`)
      return account
    } catch (error) {
      ui.notify('error', 'Ação não concluída', error instanceof Error ? error.message : String(error))
      return undefined
    }
  }
  function retryDirectoryAccount(accountId: string) {
    try {
      const account = directory.retryDirectoryAccount(state, accountId, actor())
      if (account.status === 'Falha') ui.notify('error', 'O Google recusou de novo', account.failure)
      else ui.notify('success', account.status === 'Suspensa' ? `Conta Google ${account.email} suspensa` : `Conta Google ${account.email} criada`)
      return account
    } catch (error) {
      ui.notify('error', 'Ação não concluída', error instanceof Error ? error.message : String(error))
      return undefined
    }
  }
  const updateUser = bind(enterprise.updateUser, 'Cadastro atualizado')
  const createJobOpening = bind(people.createJobOpening, job => `Vaga aberta: ${job.title}`)
  const updateJobOpening = bind(people.updateJobOpening, 'Vaga atualizada')
  const setJobStatus = bind(people.setJobStatus, 'Situação da vaga atualizada')
  const addPeopleChecklistItem = bind(people.addChecklistItem, 'Item incluído no checklist')
  const registerCandidate = bind(people.registerCandidate, result => `${result.candidate.name} entrou na vaga`)
  const noteCandidateView = bind(people.noteCandidateView)
  const prepareBriefing = bind(people.prepareBriefing, 'Leitura assistida pronta para revisão humana')
  const reviewBriefing = bind(people.reviewBriefing, 'Revisão humana registrada')
  const scheduleInterview = bind(people.scheduleInterview, 'Entrevista registrada. Nenhum convite externo é enviado.')
  const setInterviewConfirmation = bind(people.setInterviewConfirmation, 'Confirmação atualizada')
  const recordSelectionResult = bind(people.recordSelectionResult, 'Resultado da etapa registrado')
  const setApplicationStage = bind(people.setApplicationStage, application => `Etapa: ${application.stage}`)
  const setPeopleChecklistItem = bind(people.setChecklistItem, 'Checklist atualizado')
  const hireCandidate = (applicationId: string, input: Omit<Parameters<typeof people.hireCandidate>[2], 'role'> & { profileId: string }) => run(() => {
    const application = state.applications.find(entry => entry.id === applicationId)
    const profile = state.accessProfiles.find(entry => entry.id === input.profileId && entry.tenantId === application?.tenantId)
    if (!profile) throw new Error('Escolha um perfil da empresa da vaga')
    const person = people.hireCandidate(state, applicationId, { sector: input.sector, shift: input.shift, positionId: input.positionId, linkUserId: input.linkUserId, role: profile.simulatedRole ?? 'Operador' }, actor(), created => enterprise.createUser(state, created, actor()))
    if (!state.userProfileAssignments.some(entry => entry.userId === person.id && entry.profileId === profile.id && entry.tenantId === profile.tenantId)) organization.grantCompanyAccess(state, person.id, profile.tenantId, profile.id, actor())
    return person
  }, person => `${person.name} efetivado`)
  const changeAssignment = bind(people.changeAssignment, 'Mudança registrada. O período anterior fica no histórico.')
  const recordReview = bind(people.recordReview, 'Avaliação registrada')
  const startOffboarding = (tenant: string, userId: string, input: { effectiveOn: string; reason: string }) => run(() => {
    const process = people.startOffboarding(state, tenant, userId, input, actor())
    directory.applyDueSuspensions(state)
    return process
  }, 'Desligamento iniciado')
  const revokeAccess = bind(people.revokeAccess, record => record.result === 'Concluído' ? 'Acesso revogado. Nenhuma senha foi registrada.' : 'Falha de revogação registrada')
  const closeOffboarding = bind(people.closeOffboarding, 'Desligamento concluído')
  const createPartner = bind(partners.createPartner, partner => `${partner.name} cadastrado`)
  const updatePartnerMaster = bind(partners.updatePartnerMaster, 'Dados gerais salvos')
  const addPartnerContact = bind(partners.addContact, 'Contato incluído')
  const setPartnerVertical = bind(partners.setPartnerVertical, 'Vertical do cliente salva')
  const addPartnerAddress = bind(partners.addAddress, 'Endereço incluído')
  const addPartnerPattern = bind(partners.addPartnerPattern, pattern => `${pattern.name} incluído`)
  const removePartnerPattern = bind(partners.removePartnerPattern, 'Padrão excluído')
  const addPatternFiles = bind(partners.addPatternFiles, 'Arquivos inseridos')
  const removePatternFile = bind(partners.removePatternFile, 'Arquivo removido')
  const addPartnerRole = bind(partners.addRole, partner => `${partner.name} atualizado`)
  const inactivatePartnerRole = bind(partners.inactivateRole, 'Papel inativado. Novas solicitações deste papel ficam bloqueadas')
  const registerAnnualBilling = bind(partners.registerAnnualBilling, 'Faturamento anual registrado. Nenhuma classe foi sugerida')
  const decideAbcSuggestion = bind(partners.decideAbcSuggestion, 'Decisão da classificação registrada. A classe vigente só muda quando há uma classe sugerida')
  const setItemCriticality = bind(partners.setItemCriticality, 'Criticidade registrada')
  const createService = (input: Omit<serviceCatalog.ServiceInput, 'tenantId'>) =>
    run(() => serviceCatalog.createService(state, { ...input, tenantId: tenantId() }, actor()), service => `${service.code} criado`)
  const updateService = (id: string, input: Omit<serviceCatalog.ServiceInput, 'tenantId'>) =>
    run(() => serviceCatalog.updateService(state, id, input, actor()), 'Serviço atualizado')
  const setServiceStatus = (id: string, status: 'Ativo' | 'Inativo') =>
    run(() => serviceCatalog.setServiceStatus(state, id, status, actor()), status === 'Ativo' ? 'Serviço reativado' : 'Serviço inativado')
  const openServiceRoutingChange = (serviceId: string, itemIds: string[], mode: 'mesmos' | 'novo') =>
    run(() => serviceCatalog.openServiceRoutingChange(state, serviceId, itemIds, mode, actor(), ui.role), result => mode === 'novo' ? 'Serviço novo criado e apontado nos rascunhos escolhidos' : `Rascunho aberto em ${result.revisionIds.length} produto(s)`)
  const createAsset = bind(enterprise.createAsset, asset => `${asset.name} cadastrado`)
  const createResource = (input: { name: string; kind: Resource['kind']; dailyMinutes: number; hourlyRate?: number }) =>
    run(() => resources.createResource(state, { ...input, tenantId: tenantId() }, actor()), resource => `${resource.name} cadastrado`)
  const updateResource = (id: string, input: { name: string; kind: Resource['kind']; dailyMinutes: number; hourlyRate?: number }) =>
    run(() => resources.updateResource(state, id, input, actor()), 'Posto atualizado')
  const inactivateResource = (id: string) => run(() => resources.inactivateResource(state, id, actor()), 'Posto inativado')
  const reactivateResource = (id: string) => run(() => resources.reactivateResource(state, id, actor()), 'Posto reativado')
  const removeResource = (id: string) => run(() => resources.removeResource(state, id, actor()), 'Posto excluído')
  const updateAsset = bind(enterprise.updateAsset, 'Ativo atualizado')
  const eventsFor = (ref: string) => state.events.filter(event => event.ref === ref)
  const userName = (id?: string) => state.users.find(entry => entry.id === id)?.name ?? '—'

  /** Ações do cadastro levam o papel atual: a permissão é conferida na regra, não só na tela. */
  const requireFeature = (feature: FunctionalityId) => {
    if (!can(feature)) throw new Error('Seu perfil não possui esta funcionalidade')
  }
  const as = <T>(action: (actorName: string, role: Role) => T, success?: string | ((result: T) => string), feature?: FunctionalityId) =>
    run(() => {
      if (feature) {
        requireFeature(feature)
        // O domínio legado ainda recebe Role; a autorização real já foi feita
        // pela funcionalidade específica antes de executar a regra.
        return action(actor(), 'Admin')
      }
      return action(actor(), ui.role)
    }, success)
  const releaseRevision = (revisionId: string, validFrom?: string) => as((name) => enterprise.releaseRevision(state, revisionId, name, validFrom), revision => `Versão ${revision.code} liberada`, 'produtos.revisao.liberar')
  const rejectRevision = (revisionId: string, reason: string) => as((name) => enterprise.rejectRevision(state, revisionId, reason, name), revision => `Versão ${revision.code} rejeitada`, 'produtos.revisao.liberar')
  const newRevision = (itemId: string, notes = '') => as((name, role) => catalog.openBomVersion(state, itemId, notes, name, role), revision => `Versão ${revision.code} aberta em rascunho`, 'produtos.manufatura.gerir')
  const toggleRevisionCheck = (revisionId: string, label: string) => as((_name, role) => catalog.toggleRevisionCheck(state, revisionId, label, role), undefined, 'produtos.manufatura.gerir')
  const setBomLine = (revisionId: string, componentId: string, quantity: number, loss?: number) => as((name, role) => catalog.setBomLine(state, revisionId, componentId, quantity, name, role, loss), undefined, 'produtos.manufatura.gerir')
  const removeBomLine = (revisionId: string, componentId: string) => as((name, role) => catalog.removeBomLine(state, revisionId, componentId, name, role), undefined, 'produtos.manufatura.gerir')
  const discardBomVersion = (revisionId: string) => as((name, role) => catalog.discardBomVersion(state, revisionId, name, role), 'Versão descartada', 'produtos.manufatura.gerir')

  const createCatalogItem = (input: catalog.NewItemInput) => as((name, role) => catalog.createItem(state, input, name, role), item => `${item.code} salvo em criação`, 'produtos.nucleo.gerir')
  const updateItemCore = (itemId: string, patch: catalog.CorePatch) => as((name, role) => catalog.updateCore(state, itemId, patch, name, role), 'Núcleo salvo', 'produtos.nucleo.gerir')
  const updateItemCommercial = (itemId: string, patch: Parameters<typeof catalog.updateCommercial>[2]) => as((name, role) => catalog.updateCommercial(state, itemId, patch, name, role), 'Camada comercial salva', 'produtos.comercial.gerir')
  const updateItemFiscal = (itemId: string, patch: Parameters<typeof catalog.updateFiscal>[2]) => as((name, role) => catalog.updateFiscal(state, itemId, patch, name, role), 'Camada fiscal salva', 'produtos.fiscal.gerir')
  const updateItemStock = (itemId: string, patch: catalog.StockPatch) => as((name, role) => catalog.updateStockLayer(state, itemId, patch, name, role), 'Estoque salvo', 'produtos.estoque.gerir')
  const updateItemBranch = (itemId: string, branch: string, patch: Parameters<typeof catalog.updateBranch>[3]) => as((name, role) => catalog.updateBranch(state, itemId, branch, patch, name, role), 'Filial salva', 'produtos.estoque.gerir')
  const addItemConversion = (itemId: string, conversion: UnitConversion) => as((name, role) => catalog.addConversion(state, itemId, conversion, name, role), 'Conversão adicionada', 'produtos.estoque.gerir')
  const removeItemConversion = (itemId: string, index: number) => as((name, role) => catalog.removeConversion(state, itemId, index, name, role), 'Conversão removida', 'produtos.estoque.gerir')
  const requestKeyChange = (itemId: string, field: 'unit' | 'ncm' | 'name' | 'class', to: string, reason: string, origin: { module: string; id: string }) => as((name, role) => catalog.requestKeyChange(state, itemId, field, to, reason, name, role, origin), 'Alteração enviada para aprovação', field === 'ncm' ? 'produtos.fiscal.gerir' : 'produtos.nucleo.gerir')
  const requestInactivation = (itemId: string, reason: string) => as((name, role) => catalog.requestInactivation(state, itemId, reason, name, role), 'Inativação enviada para aprovação', 'produtos.ciclo.gerir')
  const approveInactivation = (itemId: string) => as((name, role) => catalog.approveInactivation(state, itemId, name, role), 'Item inativado. O que já estava aberto segue', 'produtos.ciclo.gerir')
  const rejectInactivation = (itemId: string, reason: string) => as((name, role) => catalog.rejectInactivation(state, itemId, reason, name, role), 'Inativação recusada', 'produtos.ciclo.gerir')
  const setItemUsage = (itemId: string, usage: catalog.ItemUsage) => as((name, role) => catalog.setItemUsage(state, itemId, usage, name, role), 'Indicadores de uso salvos', 'produtos.nucleo.gerir')
  const decideKeyChange = (itemId: string, requestId: string, approve: boolean, note: string) => as((name, role) => catalog.decideKeyChange(state, itemId, requestId, approve, note, name, role), approve ? 'Exceção aprovada e aplicada' : 'Exceção recusada', 'produtos.excecao_campo_chave.decidir')
  const submitItem = (itemId: string) => as((name, role) => catalog.submitItem(state, itemId, name, role), 'Item enviado para homologação', 'produtos.nucleo.gerir')
  const approveItem = (itemId: string, approval: ApprovalRole) => as((name, role) => catalog.approveItem(state, itemId, approval, name, role), result => result === 'Ativo' ? 'Aprovação registrada: item ativado' : 'Aprovação registrada', `produtos.homologar.${approval}` as FunctionalityId)
  const finishActivation = (itemId: string) => as((name, role) => catalog.finishActivation(state, itemId, name, role), 'Item ativado')
  const returnItem = (itemId: string, reason: string) => as((name, role) => catalog.returnItem(state, itemId, reason, name, role), 'Item devolvido para Em criação')
  const blockItem = (itemId: string, reason: string) => as((name, role) => catalog.blockItem(state, itemId, reason, name, role), 'Item bloqueado')
  const reactivateItem = (itemId: string, reason: string) => as((name, role) => catalog.reactivateItem(state, itemId, reason, name, role), 'Item reativado')
  const obsoleteItem = (itemId: string, reason: string) => as((name, role) => catalog.obsoleteItem(state, itemId, reason, name, role), 'Item obsoletado')
  const inactivateItem = (itemId: string, reason: string) => as((name, role) => catalog.inactivateItem(state, itemId, reason, name, role), 'Item inativado')
  const deleteItem = (itemId: string, reason: string) => as((name, role) => catalog.deleteItem(state, itemId, reason, name, role), kind => kind === 'física' ? 'Item apagado: nunca tinha sido usado' : 'Item excluído logicamente: o histórico fica preservado')
  const restoreItem = (itemId: string) => as((name, role) => catalog.restoreItem(state, itemId, name, role), 'Item restaurado')
  const createClass = (nameValue: string, parentId?: string) => as((name, role) => catalog.createClass(state, nameValue, parentId, name, role), node => `${node.name} criado`)
  const renameClass = (classId: string, nameValue: string) => as((name, role) => catalog.renameClass(state, classId, nameValue, name, role), 'Nó renomeado')
  const removeClass = (classId: string) => as((name, role) => catalog.removeClass(state, classId, name, role), 'Nó removido')

  type ExtArgs<F> = F extends (state: ErpState, ...args: infer A) => unknown ? Required<A> extends [...infer Rest, string, Role] ? Rest : never : never
  /** Liga uma regra das camadas estendidas: estado, usuário e papel entram sozinhos. */
  function ext<F extends (state: ErpState, ...args: never[]) => unknown>(rule: F, success?: string | ((result: ReturnType<F>) => string), feature: FunctionalityId = 'produtos.nucleo.gerir') {
    return (...args: ExtArgs<F>) => as((name, role) => (rule as unknown as (...all: unknown[]) => ReturnType<F>)(state, ...(args as unknown[]), name, role), success, feature)
  }
  const addBarcode = ext(extensions.addBarcode, 'Código de barras incluído', 'produtos.nucleo.gerir')
  const removeBarcode = ext(extensions.removeBarcode, 'Código de barras removido', 'produtos.nucleo.gerir')
  const setMainBarcode = ext(extensions.setMainBarcode, 'EAN principal alterado', 'produtos.nucleo.gerir')
  const createPriceTable = ext(extensions.createPriceTable, table => `Tabela ${table.name} criada`, 'produtos.comercial.gerir')
  const setPrice = ext(extensions.setPrice, 'Preço lançado', 'produtos.comercial.gerir')
  const removePrice = ext(extensions.removePrice, 'Preço programado removido', 'produtos.comercial.gerir')
  const setStandardCost = ext(extensions.setStandardCost, 'Custo-padrão lançado', 'produtos.comercial.gerir')
  const updateProductionLead = ext(extensions.updateProductionLead, 'Lead time de produção salvo')
  const saveRoutingStep = ext(extensions.saveRoutingStep, 'Roteiro salvo')
  const removeRoutingStep = ext(extensions.removeRoutingStep, 'Operação removida do roteiro')
  const moveRoutingStep = ext(extensions.moveRoutingStep)
  const addMedia = ext(extensions.addMedia, media => `${media.kind} anexada`)
  const removeMedia = ext(extensions.removeMedia, 'Arquivo removido')
  const moveMedia = ext(extensions.moveMedia)
  const setMainMedia = ext(extensions.setMainMedia, 'Foto principal definida')
  const linkProject = ext(extensions.linkProject, 'Projeto vinculado')
  const unlinkProject = ext(extensions.unlinkProject, 'Vínculo removido')
  const addBenefit = ext(extensions.addBenefit, 'Benefício fiscal incluído')
  const removeBenefit = ext(extensions.removeBenefit, 'Benefício removido')
  const addReformEntry = ext(extensions.addReformEntry, 'Camada da reforma atualizada')
  const removeReformEntry = ext(extensions.removeReformEntry, 'Programação removida')
  const addFiscalRule = ext(extensions.addFiscalRule, 'Regra incluída na matriz fiscal')
  const removeFiscalRule = ext(extensions.removeFiscalRule, 'Regra removida da matriz')
  const createModel = ext(extensions.createModel, model => `Grade ${model.name} criada`)
  const generateVariants = ext(extensions.generateVariants, items => `${items.length} variante(s) criada(s) em criação`)
  const setMediaUsage = ext(extensions.setMediaUsage, 'Uso do documento salvo')
  const saveClassAttribute = ext(catalog.saveClassAttribute, def => `Atributo ${def.label} salvo`)
  const removeClassAttribute = ext(catalog.removeClassAttribute, 'Atributo removido')
  const setItemAttributes = ext(catalog.setItemAttributes, 'Atributos salvos')
  const saveTooling = ext(engineering.saveTooling, 'Ferramental salvo')
  const saveRevisionStep = ext(engineering.saveRevisionStep, 'Operação salva na versão')
  const removeRevisionStep = ext(engineering.removeRevisionStep, 'Operação removida da versão')
  const moveRevisionStep = ext(engineering.moveRevisionStep)
  const copyRoutingFrom = ext(engineering.copyRoutingFrom, steps => `${steps.length} operação(ões) copiada(s)`)
  const savePackaging = ext(engineering.savePackaging, 'Embalagem salva')
  const createChange = ext(engineering.createChange, change => `${change.id} solicitada`)
  const updateChange = ext(engineering.updateChange, 'Mudança atualizada')
  const openChangeRevision = ext(engineering.openChangeRevision, revision => `Versão ${revision.code} vinculada à mudança`)
  const moveChange = ext(engineering.moveChange, change => `${change.id} · ${change.stage}`)
  const resolveFiscalConflict = ext(engineering.resolveFiscalConflict, 'Conflito fiscal resolvido')

  function pushFiscal(itemId: string) {
    const entry = item(itemId)
    return as((name, role) => {
      engineering.pushFiscal(state, itemId, name, role)
      engine.addSyncLog(state, { entity: 'Produto', reference: entry.code, direction: 'Thalamus → Omie', status: 'sincronizado', message: 'Camada fiscal enviada ao Omie' })
    }, 'Fiscal enviado ao Omie')
  }

  /** Simula o webhook do Omie avisando que alguém alterou o fiscal do produto lá. */
  function simulateOmieFiscal(itemId: string, remote: Partial<FiscalSnapshot>) {
    const entry = item(itemId)
    return run(() => {
      const result = engineering.receiveOmieFiscal(state, itemId, remote)
      engine.addSyncLog(state, { entity: 'Produto', reference: entry.code, direction: 'Omie → Thalamus', status: result === 'conflito' ? 'erro' : 'sincronizado', message: result === 'conflito' ? 'Fiscal alterado no Omie com alteração local pendente: conflito' : result === 'aplicado' ? 'Fiscal atualizado a partir do Omie' : 'Sem diferença' })
      return result
    }, result => result === 'conflito' ? 'O Omie mudou o fiscal e há alteração local pendente: conflito aberto' : result === 'aplicado' ? 'Alteração fiscal recebida do Omie' : 'O Omie já estava igual')
  }

  type BulkAction = 'submit' | 'approve' | 'block' | 'obsolete' | 'reclassify'
  /** Executa a mesma ação em vários itens; cada item passa pelas mesmas regras e as recusas voltam com o motivo. */
  function bulkItems(ids: string[], action: BulkAction, payload: { reason?: string; classId?: string } = {}) {
    const done: string[] = []
    const failed: { code: string; reason: string }[] = []
    for (const id of ids) {
      const target = state.items.find(entry => entry.id === id)
      if (!target) continue
      try {
        if (action === 'submit') catalog.submitItem(state, id, actor(), ui.role)
        if (action === 'block') catalog.blockItem(state, id, payload.reason ?? '', actor(), ui.role)
        if (action === 'obsolete') catalog.obsoleteItem(state, id, payload.reason ?? '', actor(), ui.role)
        if (action === 'approve') {
          const pending = catalog.requiredApprovals(target).filter(role => !target.catalog?.approvals[role] && catalog.canApprove(ui.role, role))
          if (!pending.length) throw new Error('Nenhuma aprovação pendente para o seu papel')
          for (const role of pending) catalog.approveItem(state, id, role, actor(), ui.role)
        }
        if (action === 'reclassify') {
          const current = catalog.catalogOf(target)
          catalog.updateCore(state, id, { name: target.name, type: target.type, unit: target.unit, classId: payload.classId ?? current.classId }, actor(), ui.role)
        }
        done.push(target.code)
      } catch (error) {
        failed.push({ code: target.code, reason: error instanceof Error ? error.message : String(error) })
      }
    }
    if (done.length) ui.notify('success', `${done.length} item(ns) atualizados`, failed.length ? `${failed.length} recusado(s): veja o motivo na lista` : undefined)
    else if (failed.length) ui.notify('error', 'Nenhum item atualizado', failed[0].reason)
    return { done, failed }
  }

  function publishItem(itemId: string) {
    const entry = item(itemId)
    const { id } = engine.addSyncLog(state, { entity: 'Produto', reference: entry.code, direction: 'Thalamus → Omie', status: 'pendente', message: 'Enviando cadastro…' })
    ui.notify('info', 'Enviando cadastro ao Omie…')
    setTimeout(() => {
      const sync = state.syncLogs.find(log => log.id === id)
      if (!sync) return
      sync.status = 'sincronizado'
      sync.message = `Cadastro${entry.revision ? ` revisão ${entry.revision}` : ''} atualizado no Omie`
      ui.notify('success', `${entry.code} sincronizado com o Omie`)
    }, 1500)
  }

  function createCompany(input: Parameters<typeof provisionCompany>[1]) {
    return run(() => {
      if (!isPlatformMaster()) throw new Error('Somente o usuário mestre cadastra empresas')
      const created = provisionCompany(state, input)
      engine.log(state, 'Plataforma', actor(), `Empresa ${input.tradeName || input.legalName} cadastrada`)
      return created.tenantId
    })
  }

  function saveGroup(input: Parameters<typeof saveEconomicGroup>[1]) {
    return run(() => {
      if (!isPlatformMaster()) throw new Error('Somente o usuário mestre cadastra grupos econômicos')
      saveEconomicGroup(state, input)
      engine.log(state, 'Plataforma', actor(), `Grupo econômico ${input.name} atualizado`)
    }, 'Grupo econômico salvo')
  }

  function configureOmie(tenant: string, appKey: string, accountLabel: string, secretProvided: boolean) {
    return run(() => {
      if (!isPlatformMaster()) throw new Error('Somente o usuário mestre configura o Omie')
      saveOmieConnection(state, tenant, appKey, accountLabel, secretProvided)
      engine.log(state, 'Plataforma', actor(), `Vínculo Omie da empresa ${tenant} atualizado`)
    }, 'Vínculo Omie registrado. A conexão real ainda é simulação.')
  }

  function resetDemo() {
    Object.assign(state, createSeedState())
    localStorage.removeItem(STORAGE_KEY)
    ui.notify('success', 'Demonstração restaurada', 'Todos os dados voltaram ao cenário inicial')
  }

  return {
    state, customerName, partnerName, serviceName, item, itemLabel, resourceName, stage, progress, risks, opsOf, available, reserved, incoming, tasks,
    machineState, eventsOf, can, isAccessAdministrator, isPlatformMaster, effectiveProfiles, previewProfile, enterPlatform, enterCompany, saveAccessProfile, createAccessProfile, assignProfile,
    createCompany, saveGroup, configureOmie,
    planOrder, syncOmie, advanceRequisition, pickOp, scheduleOp, adjustStock, startOperation,
    pauseOperation, reportProduction, finishOperation, approveFirstPiece, raiseAlert, resolveAlert, approveInspection, rejectInspection,
    updateNc, confirmShipment, shipOrder, createMaintenance, advanceMaintenance, retrySync, resetDemo,
    newRevision, toggleRevisionCheck, publishItem, createRequisition, releaseRevision, undoPick, eventsFor, userName,
    createCatalogItem, updateItemCore, updateItemCommercial, updateItemFiscal, updateItemStock, updateItemBranch, addItemConversion, removeItemConversion,
    requestKeyChange, decideKeyChange, submitItem, approveItem, finishActivation, returnItem, blockItem, reactivateItem, obsoleteItem, requestInactivation, approveInactivation, rejectInactivation, setItemUsage, inactivateItem,
    deleteItem, restoreItem, createClass, renameClass, removeClass, bulkItems, setBomLine, removeBomLine, discardBomVersion,
    addBarcode, removeBarcode, setMainBarcode, createPriceTable, setPrice, removePrice, setStandardCost, updateProductionLead,
    saveRoutingStep, removeRoutingStep, moveRoutingStep, addMedia, removeMedia, moveMedia, setMainMedia, linkProject, unlinkProject,
    addBenefit, removeBenefit, addReformEntry, removeReformEntry, addFiscalRule, removeFiscalRule, createModel, generateVariants,
    setMediaUsage, saveClassAttribute, removeClassAttribute, setItemAttributes, saveTooling, saveRevisionStep, removeRevisionStep, moveRevisionStep, copyRoutingFrom,
    savePackaging, createChange, requestOpportunityChange, updateChange, openChangeRevision, moveChange, resolveFiscalConflict, pushFiscal, simulateOmieFiscal,
    createDemand, attendDemand, attendDemandFromStock, contractService, completeDemand, cancelDemand,
    createPurchaseOrder, selectQuote, cancelPurchaseOrder, advancePurchaseOrder,
    createOpportunity, updateOpportunity, setSalesGoal, saveDiscovery, startImplementation, completeActivity, approveSalesGoal, reviewEffort, correctEffort, saveSellerLink, saveEffortRule, assignPartnerOwner, setCommercialClass, createChannelCase, answerChannelCase, linkChannelOrder, registerActivityViaMcp, crmViewer, crmSellers, moveOpportunity, advanceOpportunity, loseOpportunity, addActivity, addActivityAttachment, toggleActivity,
    createProposal, updateProposal, setProposalPattern, setProposalTransport, addProposalLine, updateProposalLine, removeProposalLine, advanceProposal, rejectProposal,
    cancelProposal, reviseProposal, confirmSalesOrder, changeSalesOrderLine, cancelSalesOrder, confirmDelivery,
    createProposalWithItems, createDirectProposal, editProposalItems, setProposalConditions, moveSalesStage, cancelSalesDocument, saveSalesGoal, requestPap, createClient, saveClientRegistration,
    receivePurchase, decideReceipt, setWarrantyPolicy, approveWarrantyPolicy, setWarrantyStatus,
    createRental, updateRental, activateRental, returnRental, cancelRental, recordTraining, updateTraining,
    saveFacility, requestMovement, approveMovement, completeMovement, cancelMovement, openInventory, countInventoryLine, closeInventoryCount, resolveInventoryLine, setDepreciation,
    saveRegistryEntry, setRegistryStatus, setOmieSource, rejectRevision,
    createTechnicalOrder, scheduleTechnicalOrder, updateTechnicalOrder, addTechnicalPart, advanceTechnicalOrder, cancelTechnicalOrder,
    createProject, addMilestone, toggleMilestone, setProjectStatus, addProjectRisk, recordProjectResult,
    createBudget, distributeGroupBudget, setAnnualBudget, adjustBudget, createBudgetCategory, updateBudgetCategory, configureBudget, decideBudgetException, acknowledgeBudgetAlert, linkBudgetInvoice,
    applyBudgetGrowth, applyRevenueTarget, applyBudgetApproach, applyPriorSeasonality, setMonthlyBudget, setSectorAllocations, setCategoryAssignment, createBudgetGroup, createPlannedCompany, saveBudgetSimulation, applyBudgetSimulation, applyGroupGrowth, applyGroupRevenueTarget,
    createUser, linkAccountToPerson, updateUser, updatePerson, setPersonPhoto, updateEmployment, createSector, createJob, updateJob, createJobLevel, renameJobLevel, moveJobLevel, removeJobLevel, createShift, renameShift, removeShift, createPosition, updatePosition, removePosition, placeSector, setSectorLeadership, suggestIdentity, confirmIdentity, refuseIdentity, addProjectParticipation, grantCompanyAccess, openLinkedEmployment, resetPin, provisionDirectoryAccount, retryDirectoryAccount, createJobOpening, updateJobOpening, setJobStatus, addPeopleChecklistItem, registerCandidate, noteCandidateView, prepareBriefing, reviewBriefing, scheduleInterview, setInterviewConfirmation, recordSelectionResult, setApplicationStage, setPeopleChecklistItem, hireCandidate, changeAssignment, recordReview, startOffboarding, revokeAccess, closeOffboarding, createPartner, updatePartnerMaster, addPartnerContact, setPartnerVertical, addPartnerAddress, addPartnerPattern, removePartnerPattern, addPatternFiles, removePatternFile, addPartnerRole, inactivatePartnerRole, registerAnnualBilling, decideAbcSuggestion, setItemCriticality, createService, updateService, setServiceStatus, openServiceRoutingChange, createAsset, updateAsset, createResource, updateResource, inactivateResource, reactivateResource, removeResource,
  }
})
