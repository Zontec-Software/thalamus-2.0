export type SyncStatus = 'sincronizado' | 'pendente' | 'erro' | 'ignorado'

/** PA acabado, SE semiacabado injetado, MP matéria-prima, CP componente, EM embalagem, SV serviço, KF kit físico, KT kit virtual, IM imobilizado */
/** Tipo do item no padrão da escrituração: 00 revenda, 01 matéria-prima, 02 embalagem, 03 em processo, 04 acabado, 06 intermediário, 07 uso e consumo, 08 imobilizado. */
export type ItemType = '00' | '01' | '02' | '03' | '04' | '06' | '07' | '08'

/** Situação do produto: só três. A revisão de um produto publicado é um rascunho do cadastro inteiro. */
export type ItemLifecycle = 'Em criação ou revisão' | 'Ativo' | 'Inativo'
export type ItemNature = 'Bem' | 'Serviço' | 'Kit virtual' | 'Imobilizado'
export type UnitContext = 'Compra' | 'Produção' | 'Estoque' | 'Venda'
export type CatalogLayer = 'nucleo' | 'estoque' | 'unidades' | 'manufatura' | 'ferramental' | 'comercial' | 'fiscal' | 'midia' | 'projetos' | 'ciclo'

export type BarcodeKind = 'EAN-13' | 'EAN-8' | 'DUN-14' | 'UPC-A'

export interface Barcode {
  code: string
  kind: BarcodeKind
  unit: string
  main: boolean
}

export interface PriceTable {
  id: string
  name: string
  currency: 'BRL' | 'USD'
  channel: string
}

export interface ItemPrice {
  id: string
  tableId: string
  unit: string
  value: number
  validFrom: string
  validTo?: string
  createdBy: string
}

export interface StandardCost {
  value: number
  validFrom: string
  createdBy: string
  reason: string
}

export type MediaKind = 'Foto' | 'Desenho' | 'Ficha técnica' | 'Instrução de trabalho'

export interface ItemMedia {
  id: string
  kind: MediaKind
  name: string
  dataUrl?: string
  size: number
  order: number
  main: boolean
  uploadedBy: string
  uploadedAt: string
  /** Versão de engenharia a que o documento pertence; sem versão vale para o item todo. */
  revisionCode?: string
  /** Vai junto com a ordem de produção (desenho, instrução de montagem). */
  sendToOp?: boolean
}

export interface ProjectLink {
  projectId: string
  milestoneId?: string
  note: string
  linkedBy: string
  linkedAt: string
}

export interface FiscalBenefit {
  id: string
  uf: string
  kind: string
  legalBasis: string
  validTo?: string
}

/** Camada da reforma tributária com vigência própria; a entrada vigente alimenta cClassTrib. */
export interface ReformEntry {
  id: string
  cClassTrib: string
  ibsReduction: number
  cbsReduction: number
  validFrom: string
  createdBy: string
}

/** Grade: cada combinação de eixos é um item real com código próprio. */
export interface ItemModel {
  id: string
  name: string
  templateId: string
  axes: { name: string; values: string[] }[]
  createdBy: string
  createdAt: string
}

export type FiscalOperation = 'Venda' | 'Transferência' | 'Remessa para conserto'

/** Espelho da matriz fiscal do Omie: o item só sugere, quem decide a tributação é a operação. */
export interface FiscalRule {
  id: string
  operation: FiscalOperation
  originUf: string
  destUf: string
  ncmPrefix: string
  cfop: string
  cst: string
  icms: number
  ipi: number
  pis: number
  cofins: number
}

export interface UnitConversion {
  unit: string
  factor: number
  context: UnitContext
}

export interface CatalogAudit {
  at: string
  actor: string
  text: string
  version: number
  field?: string
  from?: string
  to?: string
  reason?: string
}

/** Linha do histórico do produto: cada publicação e cada inativação, com o campo antes e depois. */
export interface ProductHistoryEntry {
  id: string
  at: string
  actor: string
  /** Versão publicada por esta entrada. A inativação não cria versão. */
  version?: number
  events: { label: string; before: string; after: string }[]
}

/** De onde veio a revisão aberta: pedido de revisão (PAP) ou mudança de engenharia. */
export interface RevisionOrigin {
  kind: 'PAP' | 'ECO'
  id: string
}

/** Leitura do submódulo de homologação. Só matéria-prima, por fornecedor, e não se edita aqui. */
export interface HomologationPortrait {
  supplier: string
  status: string
  reference: string
  validUntil?: string
  tests: string
}

export interface BranchStock {
  branch: string
  enabled: boolean
  location: string
  minimum: number
}

export interface StockLot {
  code: string
  quantity: number
  expiry?: string
  receivedAt: string
}

/** Nó da árvore de classificação; a profundidade não tem limite. */
export interface ItemClass {
  id: string
  name: string
  /** O que a classe reúne. Aparece no cartão da Estruturação › Campos. */
  description?: string
  parentId?: string
  /** Atributos definidos neste nó; os filhos herdam e podem acrescentar. */
  attributes?: AttributeDef[]
}

/** Lista é a "Seleção" da Estruturação. Booleano grava Sim ou Não. */
export type AttributeKind = 'Texto' | 'Número' | 'Lista' | 'Booleano'

export interface AttributeDef {
  key: string
  label: string
  kind: AttributeKind
  options?: string[]
  unit?: string
  /** Sem valor, o produto não é publicado. */
  required: boolean
  /** Pode virar eixo da grade de variantes. */
  variantAxis?: boolean
}

export type ToolKind = 'Molde' | 'Gabarito' | 'Dispositivo'

/** Ferramental é item do catálogo; a manutenção acompanha o mesmo ativo pelo contador de golpes. */
export interface Tooling {
  kind: ToolKind
  cavities: number
  activeCavities: number
  cycleSeconds: number
  shotWeightG: number
  compatibleResourceIds: string[]
  owner: 'Roboflex' | 'Cliente'
  ownerName?: string
  assetId?: string
  lifeShots: number
  value: number
}

export type PackagingLevelName = 'Unidade' | 'Caixa' | 'Palete'

export interface PackagingLevel {
  level: PackagingLevelName
  /** Quantas unidades base cabem neste nível. */
  units: number
  packageItemId?: string
  gtin?: string
  weightKg: number
  lengthCm: number
  widthCm: number
  heightCm: number
}

export type FiscalSyncStatus = 'Sincronizado' | 'Enviar ao Omie' | 'Conflito'

export interface FiscalSnapshot {
  ncm: string
  cest: string
  origin: string
  exTipi: string
  cClassTrib: string
}

/** Fiscal é editável dos dois lados; a divergência simultânea vira conflito para alguém decidir. */
export interface FiscalSync {
  status: FiscalSyncStatus
  at: string
  by: string
  remote?: FiscalSnapshot
}

/** Camadas de extensão do item. O núcleo (código, tipo, unidade, status) continua em Item. */
export interface ItemCatalog {
  nature: ItemNature
  classId: string
  lifecycle: ItemLifecycle
  version: number
  createdAt: string
  createdBy: string
  updatedAt: string
  updatedBy: string
  ncm: string
  cest: string
  origin: string
  cClassTrib: string
  exTipi: string
  benefits: FiscalBenefit[]
  reform: ReformEntry[]
  /** Espelha o código de barras principal. */
  gtin: string
  gtinTax: string
  barcodes: Barcode[]
  commercialName: string
  brand: string
  productLine: string
  categories: string[]
  prices: ItemPrice[]
  lot: boolean
  expiry: boolean
  serial: boolean
  allowNegative: boolean
  /** Peso líquido. */
  weightKg: number
  grossWeightKg: number
  /** Profundidade. */
  lengthCm: number
  widthCm: number
  heightCm: number
  /** Categoria de orçamento (suprimentos). */
  budgetCategory: string
  patrimonial: boolean
  /** Para onde o produto vai ao entrar: almoxarifado, expedição ou produção. */
  entryLocation: string
  /** Parâmetros de inspeção: passos com texto e imagens, lidos pela Qualidade. */
  inspectionSteps: InstructionStep[]
  /** Versões publicadas do cadastro inteiro. Zero: nunca publicado (em criação). */
  publishedVersion: number
  history: ProductHistoryEntry[]
  revisionOrigin?: RevisionOrigin
  minLot: number
  lotMultiple: number
  productionLeadDays: number
  costs: StandardCost[]
  media: ItemMedia[]
  projectLinks: ProjectLink[]
  modelId?: string
  attributes: Record<string, string>
  branches: BranchStock[]
  conversions: UnitConversion[]
  /** Retrato consultivo. Presente só em matéria-prima. */
  homologation?: HomologationPortrait
  audit: CatalogAudit[]
  deletedAt?: string
  deletedBy?: string
  tooling?: Tooling
  packaging?: PackagingLevel[]
  fiscalSync?: FiscalSync
}

export type Role = 'Admin' | 'Gestor' | 'Comercial' | 'Supervisão comercial' | 'Engenharia' | 'PCP' | 'Compras' | 'Almoxarifado' | 'Líder de produção' | 'Operador' | 'Qualidade' | 'Expedição' | 'Manutenção' | 'Assistência' | 'Financeiro'

/** Identificador estável de uma ação de negócio autorizável, por exemplo `orcamentos.ler`. */
export type FunctionalityId = string

export interface Functionality {
  id: FunctionalityId
  module: string
  action: string
  label: string
  description: string
}

/** Empresa do produto. O dado operacional continua no tenant; o grupo só consolida. */
export interface Tenant {
  id: string
  legalName: string
  tradeName: string
  document: string
  state?: string
  city: string
  status: 'Ativa' | 'Inativa'
}

/**
 * Empresa do cadastro interno (por exemplo Roboflex e Zontec). Não é tenant: os dados continuam num só tenant
 * e a empresa só entra onde o registro precisa dela, como a escolha da conta Omie que recebe o documento.
 */
export interface Company {
  id: string
  tenantId: string
  legalName: string
  tradeName: string
  document: string
  state?: string
  city: string
  status: 'Ativa' | 'Inativa'
  /** Empresa usada quando o registro não informa a empresa. Exatamente uma entre as ativas. */
  isDefault: boolean
}

/** Domínio Google da empresa. O segredo de administrador fica no cofre, nunca aqui. */
export interface WorkspaceConnection {
  tenantId: string
  provider: 'Google'
  domain: string
  secretDefined: boolean
  status: 'Simulada'
}

/** Conta de diretório da pessoa. Não há senha, PIN nem segredo. */
export interface DirectoryAccount {
  id: string
  tenantId: string
  personId: string
  provider: 'Google'
  email: string
  externalId?: string
  status: 'Ativa' | 'Suspensa' | 'Falha'
  /** O que tentar de novo quando a última chamada falhou. */
  pendingAction?: 'Criar' | 'Suspender'
  failure?: string
  requestedBy: string
  requestedAt: string
  suspendedAt?: string
}

/** Vínculo da empresa com uma conta Omie. O segredo não é persistido no navegador. */
/** Uma chave do Omie por empresa. Quem decide para qual Omie um documento vai é a empresa dele. */
export interface OmieConnection {
  id: string
  tenantId: string
  companyId: string
  appKey: string
  secretDefined: boolean
  status: 'Não configurada' | 'Simulada'
  accountLabel: string
}

/** Perfil reutilizável dentro de uma empresa. Apenas o Admin é perfil de sistema imutável. */
export interface AccessProfile {
  id: string
  tenantId: string
  code: string
  name: string
  description: string
  system: boolean
  functionalityIds: FunctionalityId[]
  /** Mantém a demonstração e a transição do mockup baseado em papéis. Não existe como regra na API real. */
  simulatedRole?: Role
}

/** Um usuário pode receber mais de um perfil na mesma empresa; as permissões se somam. */
export interface UserProfileAssignment {
  id: string
  userId: string
  tenantId: string
  profileId: string
}

export type FlowStage = 'Entrada' | 'Materiais' | 'Injeção' | 'Montagem' | 'Qualidade' | 'Expedição' | 'Faturado'

export interface Customer {
  id: string
  name: string
  city: string
  omieCode: string
}

export interface BomLine {
  itemId: string
  quantity: number
  /** Perda prevista em %, somada à necessidade no planejamento. */
  loss?: number
}

/** Serviço do banco de serviços na composição de um kit virtual. Não tem estoque, perda nem OP. */
export interface KitServiceLine {
  serviceId: string
  quantity: number
}

export interface RouteStep {
  id: string
  name: string
  resourceId: string
  minutesPerUnit: number
  instructions: string[]
  /** Preparação por lote: troca de molde, regulagem, primeira peça. */
  setupMinutes?: number
  /** Ferramental (item FE). Com molde, o tempo por peça vem do ciclo ÷ cavidades ativas. */
  toolId?: string
  /** Pessoas na operação; multiplica a mão de obra. */
  crew?: number
  /** Exige liberação da primeira peça pela qualidade. */
  firstPiece?: boolean
  /** Serviço do catálogo usado nesta operação. A revisão guarda a versão da instrução. */
  serviceId?: string
  serviceInstructionVersion?: number
}

export interface Item {
  id: string
  code: string
  name: string
  type: ItemType
  unit: string
  stock: number
  minimum: number
  location: string
  cost: number
  status?: 'Rascunho' | 'Liberado' | 'Em revisão' | 'Obsoleto'
  behaviors?: {
    sellable: boolean
    purchasable: boolean
    stockable: boolean
    manufacturable: boolean
    assetizable: boolean
  }
  currentRevisionId?: string
  leadTimeDays?: number
  supplier?: string
  /**
   * Criticidade da matéria-prima. Os critérios objetivos ainda não foram definidos;
   * o valor é informado, não calculado. Só C1 exige homologação na compra.
   */
  criticality?: 'C1' | 'C2' | 'C3'
  /** PA */
  family?: 'Lite' | 'Hard'
  variant?: string
  revision?: string
  bom?: BomLine[]
  /** Serviços da composição vigente do kit virtual. Só o kit virtual tem. */
  kitServices?: KitServiceLine[]
  routing?: RouteStep[]
  /** Peça fabricada na injetora. O planejamento em falta abre OP de injeção. */
  moldId?: string
  cycleSeconds?: number
  cavities?: number
  catalog?: ItemCatalog
  lots?: StockLot[]
  /** Empresa do produto: decide para qual Omie ele vai. Os outros módulos enxergam todos os produtos. */
  companyId?: string
  /**
   * Revisão aberta de um produto publicado: cópia do cadastro inteiro em "Em criação ou revisão".
   * A versão publicada (este item) continua valendo em compra, produção e venda até a próxima publicação.
   */
  draft?: Item
}

export interface Resource {
  id: string
  tenantId: string
  name: string
  kind: 'Injetora' | 'Montagem' | 'Almoxarifado' | 'Qualidade' | 'Expedição'
  status: 'Ativo' | 'Inativo'
  dailyMinutes: number
  /** Custo-hora do posto (máquina, energia, depreciação), sem a mão de obra. */
  hourlyRate?: number
}

export type MachineState = 'Produzindo' | 'Parada' | 'Livre' | 'Manutenção'

export interface Asset {
  id: string
  name: string
  kind: 'Injetora' | 'Molde' | 'Equipamento'
  resourceId?: string
  shots?: number
  serial?: string
  location?: string
  responsibleId?: string
  status?: 'Operando' | 'Parado' | 'Em manutenção' | 'Locado' | 'Baixado'
  patrimonyCode?: string
  /** Instalação onde o bem está. Só a movimentação concluída muda este campo. */
  facilityId?: string
  condition?: AssetCondition
  costCenter?: string
  /** Pode ser locado ao cliente (unidade de demonstração). */
  rentable?: boolean
  residualValue?: number
  depreciationMethod?: 'Linear'
  preventiveLimit?: number
  nextPreventive: string
  manufacturer?: string
  acquiredAt?: string
  value?: number
  /** Valor de aquisição usado na depreciação estimada do DRE. */
  acquisitionValue?: number
  /** Vida útil em anos. Sem isto, a estimativa usa 10 anos para máquina e 5 para molde. */
  usefulLifeYears?: number
  criticality?: 'A' | 'B' | 'C'
}

export type SalesOrderPriority = 'Normal' | 'Alta' | 'Urgente'

export type SalesOrderStatus = 'Aguardando análise' | 'Confirmado' | 'Em atendimento' | 'Parcialmente expedido' | 'Expedido' | 'Concluído' | 'Cancelado'

export interface SalesOrderLine {
  /** Produto da linha. Ausente na linha de serviço. */
  itemId?: string
  /** Serviço do banco de serviços. Hoje só chega pela explosão de um kit virtual. */
  serviceId?: string
  /** Linha de serviço: não gera OP, reserva nem embarque; no Omie vai como serviço (NFS-e). */
  isService?: boolean
  quantity: number
  unitPrice: number
  /** kitId marca a linha que veio da explosão de um kit virtual. */
  kitId?: string
  /** Revisão liberada do produto quando a linha entrou no pedido. */
  revision?: string
}

export interface SalesOrderChange {
  at: string
  actor: string
  line: number
  field: 'quantity' | 'unitPrice'
  from: number
  to: number
  reason: string
}

export interface SalesOrder {
  id: string
  /** Ausente quando o pedido nasceu no Thalamus e a empresa não envia ao Omie. */
  omieId?: string
  customerId: string
  itemId: string
  quantity: number
  lines?: SalesOrderLine[]
  promisedDate: string
  priority: SalesOrderPriority
  value: number
  receivedAt: string
  planned: boolean
  shipment?: Shipment
  /** Onde o pedido nasceu. Sem isto, é pedido importado do Omie. */
  origin?: 'Thalamus' | 'Omie'
  proposalId?: string
  opportunityId?: string
  /** Empresa herdada da proposta. O pedido vai ao Omie desta empresa; sem ela, ao da empresa padrão. */
  companyId?: string
  paymentTerms?: string
  /** Pedido do Thalamus nasce aguardando análise; o do Omie já chega confirmado. */
  confirmedAt?: string
  confirmedBy?: string
  cancelledAt?: string
  cancelReason?: string
  changes?: SalesOrderChange[]
  /** Canal de venda. Sem isto, Direto. */
  channel?: SalesChannel
  /** Chave do pedido no canal (por exemplo, o pedido do marketplace). */
  externalKey?: string
  /** Dono da conta no momento da venda. A venda por canal não troca o dono. */
  accountOwnerId?: string
  fiscalScenario?: FiscalScenario
  transport?: ProposalTransport
  /** Personalização do cliente por produto, copiada da proposta no aceite. */
  customizations?: { itemId: string; pattern: string }[]
}

export interface Shipment {
  status: 'Aguardando conferência' | 'Conferido' | 'Expedido' | 'Faturado' | 'Entregue'
  volumes: number
  carrier: string
  invoice?: string
  shippedAt?: string
  tracking?: string
  deliveredAt?: string
  deliveredTo?: string
}

export interface OpMaterial {
  itemId: string
  required: number
  reserved: number
  picked: boolean
  lots?: string
}

export type OperationStatus = 'Aguardando' | 'Disponível' | 'Em execução' | 'Pausada' | 'Concluída'

export interface Operation {
  id: string
  name: string
  resourceId: string
  minutesPerUnit: number
  instructions: string[]
  status: OperationStatus
  good: number
  scrap: number
  startedAt?: string
  accumulatedMs: number
  operator?: string
  pauseReason?: string
  setupMinutes?: number
  toolId?: string
  /** Só segue além da 1ª peça boa depois da liberação por outra pessoa. */
  firstPiece?: boolean
  firstPieceBy?: string
  firstPieceAt?: string
  /** Cópia do serviço e da instrução vigentes quando a ordem foi criada. */
  serviceId?: string
  serviceInstructionVersion?: number
}

export type OpStatus = 'Aguardando material' | 'Planejada' | 'Liberada' | 'Em produção' | 'Inspeção' | 'Concluída'

export interface ProductionOrder {
  id: string
  kind: 'Injeção' | 'Montagem'
  salesOrderId: string
  itemId: string
  revisionId?: string
  quantity: number
  dueDate: string
  scheduledDate: string
  resourceId: string
  status: OpStatus
  materials: OpMaterial[]
  operations: Operation[]
  createdAt: string
  /** Início da primeira operação. Com a conclusão, alimenta o tempo real dos serviços. */
  startedAt?: string
  completedAt?: string
  budgetCategoryId?: string
  budgetPeriod?: string
  estimatedCost?: number
  /** OP gerada pelo planejador na tela Planejamento. Sem isto, é OP antiga, gerada pelo pedido. */
  origin?: 'Planejamento'
  /** Linhas de proposta (ou de produção para estoque) que a OP consolidou. */
  planLines?: OpPlanLine[]
  /** Todos os pedidos atendidos. `salesOrderId` fica com o primeiro, vazio na OP só de estoque. */
  salesOrderIds?: string[]
  /** Janela da OP no calendário da fábrica. */
  startDate?: string
  endDate?: string
  /** Mudanças de início e fim depois da programação. */
  history?: OpDateChange[]
  /** Empresa herdada do pedido ou da proposta. */
  companyId?: string
}

export type StockProductionReason = 'Estoque' | 'Lote piloto' | 'Produção assistida'

export interface OpPlanLine {
  lineId: string
  /** Proposta, pedido ou "Estoque". */
  document: string
  salesOrderId?: string
  proposalId?: string
  partnerId?: string
  quantity: number
  /** Quantidade que a OP fabrica para a linha: a quantidade menos a reserva. */
  produce: number
  patternId?: string
  reason?: StockProductionReason
}

export interface OpDateChange {
  field: 'Início' | 'Fim'
  from: string
  to: string
  actor: string
  at: string
}

/** OP cancelada no planejamento. Sai da lista de OPs; o registro fica para o histórico e o número não volta. */
export interface CancelledProductionOrder {
  id: string
  itemId: string
  quantity: number
  lineIds: string[]
  companyId?: string
  startDate?: string
  endDate?: string
  cancelledAt: string
  cancelledBy: string
}

/** Reserva do produto acabado em estoque para uma linha em planejamento. Reduz o que a OP precisa fabricar. */
export interface PlanningReservation {
  lineId: string
  itemId: string
  quantity: number
  salesOrderId?: string
  at: string
  actor: string
}

/** Produção sem proposta: Nova produção, com motivo, ou componente em processo que faltou numa estrutura. */
export interface StockProductionRequest {
  id: string
  tenantId: string
  itemId: string
  quantity: number
  reason: StockProductionReason
  /** Linha que pediu o componente, quando nasce do tratamento da estrutura. */
  sourceLineId?: string
  /** Datas sugeridas: as do planejamento de quem pediu o componente. */
  startDate?: string
  endDate?: string
  createdAt: string
  createdBy: string
}

/**
 * Área de produção: um subsetor de produção da Estruturação com as pessoas de Pessoas alocadas nele.
 * O nome é o do subsetor; a capacidade é pessoas com vínculo ativo × horas por dia.
 */
export interface ProductionArea {
  id: string
  tenantId: string
  subsectorId: string
  personIds: string[]
  createdAt: string
  createdBy: string
}

export type RequisitionStatus = 'Solicitada' | 'Em cotação' | 'Aprovada' | 'Pedido emitido' | 'Recebida'

export interface Requisition {
  id: string
  itemId: string
  quantity: number
  origin: string
  neededBy: string
  status: RequisitionStatus
  supplier: string
  unitPrice: number
  omiePo?: string
  createdAt: string
}

export interface StockMovement {
  id: string
  itemId: string
  type: 'Entrada' | 'Saída' | 'Produção' | 'Ajuste'
  quantity: number
  reference: string
  at: string
  lots?: string
}

export interface Downtime {
  id: string
  resourceId: string
  opId: string
  reason: string
  start: string
  end?: string
}

export interface NonConformity {
  id: string
  opId: string
  itemId: string
  quantity: number
  reason: string
  status: 'Aberta' | 'Em análise' | 'Encerrada'
  action?: string
  createdAt: string
}

export type InspectionStage = 'Inicial' | 'Final'
/** OK: checklist sem ressalva. Extraordinária: liberada com ressalva e motivo. Reprovada: a final abre não conformidade e retrabalho. */
export type InspectionDecision = 'OK' | 'Extraordinária' | 'Reprovada'

export interface InspectionCheck {
  item: string
  ok: boolean
}

/** Inspeção inicial ou final da OP de montagem, com o checklist dos parâmetros de inspeção do produto. */
export interface InspectionRecord {
  id: string
  tenantId: string
  /** Herdada da OP. */
  companyId?: string
  opId: string
  itemId: string
  stage: InspectionStage
  decision: InspectionDecision
  checks: InspectionCheck[]
  /** Versão do produto de onde saiu o checklist; ausente quando foi o checklist padrão. */
  productVersion?: number
  reason?: string
  /** Quantidade e defeito da reprovação final. */
  rejectQuantity?: number
  defect?: string
  ncId?: string
  /** Evidência fotográfica: só o nome do arquivo no mockup. */
  evidence?: string
  operator: string
  at: string
}

export interface DispatchLine {
  /** Linha do pedido: `${pedido}#${posição}`. */
  lineId: string
  itemId: string
  quantity: number
  /** OPs que produziram a linha. */
  opIds: string[]
  /** Parte veio do estoque reservado no planejamento. */
  fromStock: boolean
  lot?: string
}

/**
 * Embarque da Expedição: as linhas prontas de um pedido, embaladas juntas e coletadas pela transportadora.
 * O pedido com linha ainda sem saldo embarca em parcial; o restante continua em Para embalagem.
 */
export interface Dispatch {
  id: string
  tenantId: string
  /** Herdada do pedido. Decide o Omie que fatura. */
  companyId?: string
  salesOrderId: string
  proposalId?: string
  partnerId: string
  lines: DispatchLine[]
  partial: boolean
  carrier: string
  packedAt: string
  packedBy: string
  /** Previsão de coleta: dia útil seguinte à embalagem, ou a entrega prometida se for depois. */
  collectionForecast: string
  weightKg?: number
  collectedAt?: string
  collectedBy?: string
  /** Nota fiscal devolvida pelo Omie depois da coleta. */
  invoice?: string
  invoiceAt?: string
}

export interface MaintenanceOrder {
  id: string
  assetId: string
  type: 'Corretiva' | 'Preventiva'
  description: string
  status: 'Aberta' | 'Em execução' | 'Concluída'
  createdAt: string
  origin: string
  budgetCategoryId?: string
  budgetPeriod?: string
  estimatedCost?: number
}

export interface FlowEvent {
  id: string
  at: string
  orderId?: string
  /** Registro a que o evento pertence (oportunidade, demanda, projeto...) */
  ref?: string
  module: string
  actor: string
  text: string
}

export interface SyncLog {
  id: string
  entity: string
  reference: string
  direction: 'Omie → Thalamus' | 'Thalamus → Omie'
  status: SyncStatus
  at: string
  message: string
}

export interface User {
  id: string
  name: string
  role: Role
  sector: string
  shift: string
  pin: string
  email?: string
  /** Posição organizacional vigente. O cargo fica no catálogo, ligado a essa posição. */
  positionId?: string
  /** Pessoa da empresa de origem. Ausente no mestre da plataforma e no acesso sem vínculo. */
  personId?: string
  /** Empresa do vínculo principal. O acesso a outra empresa não muda este campo. */
  homeTenantId?: string
  active?: boolean
  /** Identidade da plataforma, fora de qualquer empresa. Cadastra tenants, grupos e o vínculo Omie. */
  platformMaster?: boolean
}

export type JobOpeningStatus = 'Aberta' | 'Pausada' | 'Encerrada'
export type ApplicationStage = 'Triagem' | 'Entrevista' | 'Selecionado' | 'Efetivado' | 'Encerrado'
export type PeopleChecklistKind = 'geral' | 'ativo' | 'acesso' | 'confirmacao'
export type PeopleChecklistStatus = 'Pendente' | 'Concluído' | 'Falha'
export type PeopleProcess = 'admissao' | 'efetivacao' | 'desligamento' | 'movimentacao'

/** Vaga da empresa. Sem fluxo de aprovação: nenhum foi definido. */
export interface JobOpening {
  id: string
  tenantId: string
  title: string
  sectorId?: string
  requesterId?: string
  description: string
  requirements: string[]
  ownerId?: string
  status: JobOpeningStatus
  openedOn: string
  targetOn?: string
}

/** Pessoa externa em seleção. personId só existe depois da efetivação, no mesmo cadastro. */
export interface Candidate {
  id: string
  tenantId: string
  name: string
  email?: string
  phone?: string
  /** Nome de arquivo de demonstração. O arquivo em si não é guardado. */
  resumeName?: string
  /** Texto usado pelo assistente. É simulado: não há leitura de arquivo. */
  resumeText: string
  personId?: string
}

export interface ApplicationEvent {
  at: string
  actor: string
  text: string
}

export interface Application {
  id: string
  tenantId: string
  candidateId: string
  jobId: string
  stage: ApplicationStage
  history: ApplicationEvent[]
}

export interface Interview {
  id: string
  applicationId: string
  at: string
  place: string
  interviewerIds: string[]
  confirmed: boolean
  notes: string
}

export interface SelectionReview {
  id: string
  applicationId: string
  origin: string
  notes: string
  actor: string
  at: string
}

export interface PeopleChecklistItem {
  id: string
  label: string
  owner: string
  status: PeopleChecklistStatus
  dueOn?: string
  evidence?: string
  kind: PeopleChecklistKind
  required: boolean
}

export interface PeopleChecklist {
  id: string
  tenantId: string
  process: PeopleProcess
  refId: string
  items: PeopleChecklistItem[]
}

/** Leitura assistida. Não rejeita, não ordena por nota e não contrata. */
export interface CandidateBriefing {
  id: string
  applicationId: string
  version: string
  criteria: string[]
  evidence: string[]
  gaps: string[]
  questions: string[]
  summary: string
  suggested: boolean
  at: string
  humanDecision?: 'Seguir' | 'Não seguir'
  humanNote?: string
  decidedBy?: string
  decidedAt?: string
}

/** Vigência de cargo e setor. A anterior permanece. */
export interface Assignment {
  id: string
  userId: string
  sector: string
  positionId?: string
  validFrom: string
  validTo?: string
  actor: string
}

/** Nota individual. A escala é um rótulo; escalas diferentes não se comparam. */
export interface PerformanceReview {
  id: string
  userId: string
  scoreLabel: string
  scale: string
  period: string
  origin: string
  at: string
  actor: string
}

export type OffboardingStatus = 'Em andamento' | 'Concluído'

export interface Offboarding {
  id: string
  tenantId: string
  userId: string
  effectiveOn: string
  reason: string
  status: OffboardingStatus
  startedAt: string
  startedBy: string
  closedAt?: string
  closedBy?: string
}

/** Execução da revogação. Não há campo de senha, PIN ou segredo. */
export interface AccessRevocation {
  id: string
  offboardingId: string
  systems: string[]
  at: string
  result: 'Concluído' | 'Falha'
  actor: string
  failure?: string
  /** Referência da rotação no cofre, quando houver conta técnica. O segredo fica fora daqui. */
  vaultReference?: string
}

export interface ShopAlert {
  id: string
  resourceId: string
  operator: string
  message: string
  at: string
  resolved: boolean
}

export type EntityStatus = 'Ativo' | 'Inativo'
export type Priority = 'Baixa' | 'Normal' | 'Alta' | 'Urgente'

export interface Sector {
  id: string
  tenantId: string
  name: string
  /** Posição de liderança. A hierarquia do setor aponta para a vaga, não para a pessoa. */
  managerPositionId?: string
  /** Conta do ocupante vigente da posição de liderança. Serve ao alerta e à tela; a fonte é a posição. */
  managerId?: string
  parentId?: string
}

/** Nível de cargo da empresa. A ordem é a hierarquia: 1 é o mais alto. */
export interface JobLevel {
  id: string
  tenantId: string
  name: string
  rank: number
}

/** Turno da empresa. Não tem hierarquia. */
export interface WorkShift {
  id: string
  tenantId: string
  name: string
}

/** Catálogo de trabalho da empresa. Não forma hierarquia. */
export interface JobCatalog {
  id: string
  tenantId: string
  name: string
  level: string
  cbo: string
  mission: string
  requirements: string[]
  /** Valor do cargo. Quem ocupa uma posição deste cargo recebe este salário. */
  salary?: number
  status: EntityStatus
}

/** Vaga organizacional. A hierarquia fica aqui e no setor. */
export interface JobPosition {
  id: string
  tenantId: string
  name: string
  sectorId: string
  jobId: string
  description: string
  parentPositionId?: string
  headcount: number
  status: EntityStatus
}

export interface PersonAddress {
  street: string
  number: string
  district: string
  complement?: string
  zip: string
  state: string
  city: string
}

export interface PersonEducation {
  institution: string
  course: string
  level: string
}

export interface PersonRelative {
  name: string
  bond: string
}

export interface PersonEmergency {
  name: string
  phone: string
  bond: string
}

export interface PersonBank {
  bank: string
  agency: string
  account: string
  kind: string
}

/** Cadastro da pessoa na empresa. Dados sensíveis não atravessam o grupo. */
export interface Person {
  id: string
  tenantId: string
  fullName: string
  /** Retrato da pessoa. Data URL nesta demonstração; o arquivo real fica no armazenamento. */
  photo?: string
  birthDate?: string
  sex?: string
  gender?: string
  cpf?: string
  rg?: string
  cnh?: string
  cnhCategory?: string
  personalEmail?: string
  corporateEmail?: string
  phone?: string
  extension?: string
  maritalStatus?: string
  educationLevel?: string
  race?: string
  pcd?: string
  height?: string
  shoeSize?: string
  shirtSize?: string
  drugAllergy?: string
  foodAllergy?: string
  controlledMedicine?: string
  notes?: string
  address?: PersonAddress
  education: PersonEducation[]
  family: PersonRelative[]
  emergencies: PersonEmergency[]
  banks: PersonBank[]
  /** Trajeto e benefícios ficam como registro, sem processo de pagamento. */
  commute?: string
}

/** Vínculo trabalhista daquela empresa. */
export interface Employment {
  id: string
  tenantId: string
  personId: string
  contractType: string
  startedOn: string
  endedOn?: string
  status: 'Ativo' | 'Encerrado'
  workplace?: string
  cbo?: string
}

/** Ligação confirmada por uma pessoa, entre dois cadastros. CPF ou e-mail só sugerem. */
export type PartnerRoleName = 'Cliente' | 'Fornecedor' | 'Transportadora'
export type PartnerRoleStatus = 'Em cadastro' | 'Ativo' | 'Inativo'
export type AddressPurpose = 'Sede' | 'Cobrança' | 'Entrega' | 'Correspondência' | 'Pedido' | 'Recebimento' | 'Faturamento'

export interface PartnerContact {
  name: string
  duty: string
  phone: string
  email: string
}

export interface PartnerAddress {
  purpose: AddressPurpose
  /** Rua ou avenida. */
  line: string
  number?: string
  district?: string
  zip?: string
  city: string
  state: string
}

export interface AbcSuggestion {
  id: string
  year: string
  billing: number
  /** Vazio enquanto os limites A/B/C não existem. Nenhuma letra é inventada. */
  suggestedClass?: 'A' | 'B' | 'C'
  status: 'Pendente' | 'Aprovada' | 'Recusada'
  createdAt: string
  decidedBy?: string
  decidedAt?: string
  note: string
}

/** Retrato da homologação de matéria-prima. O processo vive em outro submódulo; aqui só se lê. */
export interface SupplierHomologation {
  id: string
  partnerId: string
  itemId: string
  status: 'Homologado' | 'Em análise' | 'Reprovado'
  reference: string
  tests?: string
  validUntil?: string
}

/**
 * Cadastro mestre de parceiro. No Omie, cliente e fornecedor são o mesmo registro;
 * Cliente e Fornecedor são papéis deste registro, não cadastros separados.
 */
export type CommercialClass = 'A' | 'B' | 'C'

export interface PartnerOwnership {
  ownerId: string
  since: string
  until?: string
  by?: string
}

export interface PartnerPatternFile {
  id: string
  name: string
  size: number
  mime?: string
  at: string
  /** Conteúdo só nesta demonstração, e só abaixo do limite. */
  dataUrl?: string
}

/** Arte ou padrão de personalização do cliente (logotipo, cor, gravação). A proposta escolhe um por linha. */
export interface PartnerPattern {
  id: string
  /** Nome curto escolhido na proposta. Nasce como "Padrão 1", "Padrão 2". */
  name: string
  files: PartnerPatternFile[]
  /** Dados da empresa que o padrão atende: CNPJ, nome e responsável. */
  cnpj?: string
  companyName?: string
  responsible?: string
}

export interface BusinessPartner {
  id: string
  personType: 'Física' | 'Jurídica'
  legalName: string
  tradeName: string
  name: string
  document: string
  /** Brasil quando ausente. */
  country?: string
  roles: PartnerRoleName[]
  roleStatus: Partial<Record<PartnerRoleName, PartnerRoleStatus>>
  contacts: PartnerContact[]
  addresses: PartnerAddress[]
  city: string
  /** Vertical do papel Cliente. A oportunidade lê daqui. */
  vertical?: string
  contact: string
  email: string
  /** Telefone do contato principal, espelhado como o e-mail. */
  phone?: string
  /** Empresa do cadastro interno que atende o cliente (Parceria). A oportunidade do cliente nasce nesta empresa. */
  companyId?: string
  status: EntityStatus
  origin: string
  createdAt: string
  createdBy: string
  audit: { at: string; actor: string; text: string; before?: string; after?: string }[]
  /** Classe de cobertura da carteira comercial. Define a cadência de contato. */
  commercialClass?: CommercialClass
  /** Responsável comercial por vigência. A última sem until é a vigente. */
  ownerHistory?: PartnerOwnership[]
  abcClass?: 'A' | 'B' | 'C'
  abcDecidedBy?: string
  abcDecidedAt?: string
  abcSuggestions: AbcSuggestion[]
  /** Padrões de personalização do papel Cliente. */
  patterns?: PartnerPattern[]
}

export interface ProductRevision {
  id: string
  itemId: string
  code: string
  /** O rascunho é liberado junto com a publicação do produto. */
  status: 'Rascunho' | 'Liberada' | 'Substituída'
  createdAt: string
  createdBy?: string
  releasedAt?: string
  releasedBy?: string
  /** Projeto de P&D que originou a versão. */
  projectId?: string
  notes: string
  /** Estrutura desta versão; a liberada copia para o item. */
  lines?: BomLine[]
  /** Serviços desta versão, só no kit virtual. A liberada copia para o item. */
  kitServices?: KitServiceLine[]
  /** Roteiro desta versão; estrutura e roteiro são liberados juntos. */
  routing?: RouteStep[]
  /** Mudança de engenharia que originou a versão. */
  changeId?: string
  validFrom?: string
  validTo?: string
}

export type ChangeStage = 'Solicitada' | 'Em análise' | 'Implementada' | 'Recusada'
export type ChangeDisposition = 'Usar até acabar' | 'Retrabalhar' | 'Sucatear' | 'Sem estoque'

/** Mudança de engenharia (ECO): analisa impacto, abre as revisões dos produtos e publica todas juntas. */
export interface EngineeringChange {
  id: string
  title: string
  reason: string
  priority: 'Normal' | 'Urgente'
  stage: ChangeStage
  itemIds: string[]
  disposition: ChangeDisposition
  effectiveDate: string
  requestedBy: string
  requestedAt: string
  implementedAt?: string
  history: { at: string; actor: string; text: string }[]
  /** Oportunidade comercial que pediu a mudança (pelo PAP). */
  opportunityId?: string
  /** Pedido de revisão (PAP) aceito que abriu esta mudança. */
  papId?: string
}

export type PapOrigin = 'Ordem de produção' | 'Oportunidade comercial' | 'Projeto de gestão' | 'Criação direta da área'
export type PapStatus = 'Em avaliação' | 'Em andamento' | 'Concluído' | 'Recusado'

export interface PapTask {
  id: string
  description: string
  responsibleId?: string
  responsibleName?: string
  start?: string
  end?: string
  status: 'Em andamento' | 'Concluído'
}

/** Pedido de revisão (PAP): porta de entrada da Engenharia. Aceito, vira registro de revisão e abre a mudança. */
export interface RevisionRequest {
  id: string
  tenantId: string
  title: string
  origin: PapOrigin
  /** Documento de origem (OP, oportunidade, projeto) ou "Direto do sistema". */
  originCode: string
  opportunityId?: string
  /** Produtos indicados no pedido. No aceite, entram no escopo da mudança junto com os da oportunidade. */
  itemIds?: string[]
  requestedBy: string
  createdAt: string
  deadline: string
  scope: string
  status: PapStatus
  refusal?: string
  decidedBy?: string
  decidedAt?: string
  concludedBy?: string
  concludedAt?: string
  changeId?: string
  tasks: PapTask[]
  history: { at: string; actor: string; text: string }[]
}

export type ServicePlace = 'Roboflex' | 'Cliente' | 'Outro'
export type ServiceExecutor = 'Própria' | 'Terceirizado'

/** Imagem de um passo da instrução. No mockup o arquivo fica no próprio estado (simulação do armazenamento). */
export interface InstructionImage {
  id: string
  name: string
  /** Conteúdo simulado. Sem ele, a tela mostra só o nome do arquivo. */
  dataUrl?: string
}

export interface InstructionStep {
  id: string
  text: string
  images: InstructionImage[]
}

/** Instrução técnica versionada. A versão antiga permanece para consulta. */
export interface ServiceInstruction {
  version: number
  /** Os passos em texto corrido, um por linha. É o que o tablet e a OP copiam. */
  text: string
  /** Passos numerados com imagens. A versão antiga, só de texto, não tem. */
  steps?: InstructionStep[]
  author: string
  createdAt: string
  origin: string
}

/** Histórico automático do serviço, em texto por campo. */
export interface ServiceHistoryEntry {
  id: string
  at: string
  actor: string
  text: string
}

/** Setor de produção da Engenharia (Manufatura, Produção). Não é o setor de Pessoas nem o posto. */
export interface ProductionSector {
  id: string
  tenantId: string
  name: string
}

/**
 * Subsetor de produção. Pertence a um setor só (ou a nenhum, quando o setor o retira).
 * Id estável e nome único: é a base das áreas de produção com pessoas da fase de Operações.
 */
export interface ProductionSubsector {
  id: string
  tenantId: string
  sectorId?: string
  name: string
}

/** Etapa de produção. É global: não depende de subsetor. */
export interface ProductionStage {
  id: string
  tenantId: string
  name: string
}

/**
 * Cadastro mestre de serviço, o banco de serviços da Engenharia › Estruturação.
 * Usos, local e executor são independentes. Serviço de produção leva Setor › Subsetor › Etapa › Operação;
 * serviço só de venda, OS ou terceirizado pode ficar sem essa cadeia.
 */
export interface ServiceCatalogItem {
  id: string
  tenantId: string
  code: string
  name: string
  description?: string
  unit: 'hora' | 'un' | 'visita'
  status: EntityStatus
  sellable: boolean
  usableInServiceOrder: boolean
  usableInRouting: boolean
  place: ServicePlace
  executor: ServiceExecutor
  sectorId?: string
  teamLabel?: string
  productionSectorId?: string
  productionSubsectorId?: string
  productionStageId?: string
  /** O que é feito no serviço. No banco de serviços é a coluna Operação. */
  operation?: string
  instructions: ServiceInstruction[]
  /** Tempo padrão por unidade, em segundos. Onde o sistema usa minutos (roteiro, custo, OP), deriva daqui. */
  standardSeconds?: number
  history?: ServiceHistoryEntry[]
  /** Excluído do banco. O registro fica para as revisões e documentos que já o citam. */
  deletedAt?: string
  datasheetName?: string
  supplierId?: string
  cost: number
  price: number
  /** Texto livre. Não há classificação nem cálculo fiscal neste cadastro. */
  fiscalNote?: string
}

export interface Demand {
  id: string
  kind: 'Material' | 'Serviço' | 'Ativo'
  itemId?: string
  serviceId?: string
  description: string
  quantity: number
  origin: 'OP' | 'Estoque mínimo' | 'Manutenção' | 'Assistência' | 'Projeto' | 'Oportunidade' | 'Manual'
  originId?: string
  neededBy: string
  priority: Priority
  status: 'Aberta' | 'Em atendimento' | 'Atendida' | 'Cancelada'
  assigneeRole: Role
  createdAt: string
  requester?: string
  /** Pessoa que pediu, quando o pedido nasce de um colaborador. A conta continua no alerta. */
  requesterPersonId?: string
  projectId?: string
  purchaseOrderId?: string
  supplierId?: string
  estimatedCost?: number
  /** Preço de venda unitário da demanda pedida na oportunidade. Compõe o CAC. */
  unitPrice?: number
  budgetCategoryId?: string
  budgetPeriod?: string
  notes?: string
  resolution?: string
}

export interface SupplierQuote {
  supplierId: string
  unitPrice: number
  leadDays: number
  selected: boolean
}

export interface PurchaseOrder {
  id: string
  supplierId: string
  demandIds: string[]
  itemId: string
  quantity: number
  received: number
  unitPrice: number
  promisedDate: string
  status: 'Rascunho' | 'Aguardando aprovação' | 'Aprovado' | 'Recebido parcial' | 'Recebido' | 'Cancelado'
  quotes: SupplierQuote[]
  projectId?: string
  budgetId?: string
  createdAt: string
}

export interface ActivityAttachment {
  id: string
  name: string
  kind: 'arquivo' | 'transcrição' | 'gravação'
  source: 'usuário' | 'google'
  mime?: string
  size: number
  at: string
  /** Conteúdo só nesta demonstração, e só abaixo do limite. */
  dataUrl?: string
}

export interface ActivityGuest {
  name: string
  email?: string
  role: 'contato' | 'vendedor'
}

/** Evento na agenda Google de quem criou a ação. Neste mockup o Google não é chamado. */
export interface ActivityCalendar {
  ownerUserId: string
  ownerName: string
  externalId: string
  guests: ActivityGuest[]
}

export interface CrmActivity {
  id: string
  at: string
  type: 'Ligação' | 'E-mail' | 'Reunião' | 'Tarefa' | 'Visita' | 'Recompra'
  text: string
  done: boolean
  /** Quando aconteceu, se já foi concluída. A data da interação define a semana de esforço. */
  completedAt?: string
  /** Quem trouxe o registro. Sem isto, foi digitado na ficha. */
  origin?: ActivityOrigin
  /** Resumo e resultado da interação. */
  summary?: string
  participants?: string
  /** Dia em que o registro entrou no Thalamus; pode ser depois de completedAt. */
  registeredAt?: string
  /** Fontes que sustentam o registro (evento da agenda, transcrição). */
  references?: ActivityReference[]
  /** Próxima ação combinada na mesma gravação. */
  nextActivityId?: string
  /** Repetir a gravação com a mesma chave devolve este registro. */
  idempotencyKey?: string
  ownerId?: string
  /** Pauta da reunião. */
  details?: string
  /** Setor que recebe a tarefa. */
  sector?: string
  /** Pessoa que faz a tarefa. Sem isto, o vendedor da oportunidade. */
  assigneeId?: string
  assigneeName?: string
  attachments?: ActivityAttachment[]
  calendar?: ActivityCalendar
  createdBy?: string
}

export interface NewActivityFile {
  name: string
  mime?: string
  size: number
  dataUrl?: string
}

export interface NewActivityInput {
  type: CrmActivity['type']
  text: string
  at: string
  details?: string
  sector?: string
  assigneeId?: string
  attachments?: NewActivityFile[]
}

export type OpportunityStage = 'Novo contato' | 'Levantamento' | 'Qualificação' | 'Proposta' | 'Ganho' | 'Perdido'
  | 'Prospecção' | 'Discovery' | 'Cálculo de custo' | 'Demonstração' | 'Conquistado' | 'Implantação'
/** Cada trilha tem as suas fases. Produtos Roboflex e Soluções Zontec. */
export type OpportunityFunnel = 'Produtos' | 'Soluções'
export type SalesChannel = 'Direto' | 'Integrador' | 'Revenda' | 'Mercado Livre' | 'Representante'
export type ActivityOrigin = 'manual' | 'mcp'
export type ActivityProvider = 'agenda' | 'meet'

export interface ActivityReference {
  provider: ActivityProvider
  /** Identificador do evento ou da transcrição no provedor. */
  externalId: string
  title: string
  content: string
}

/** Diagnóstico compartilhado com a pré-venda técnica. */
export interface OpportunityDiscovery {
  pain?: string
  decider?: string
  fit?: 'A avaliar' | 'Tier 1' | 'Tier 2' | 'Fora do perfil'
  baseline?: string
  scope?: string
  success?: string
  risks?: string
  pilot?: string
  review?: string
}

export interface OpportunityImplementation {
  startedAt: string
  responsibleId: string
  responsibleName: string
  milestone: string
}
export type OpportunityTemperature = 'Quente' | 'Morno' | 'Frio'
export type OpportunityDeal = 'Venda' | 'Locação' | 'Recorrente'

/** Meta comercial de uma empresa do cadastro interno. "Todas as empresas" só soma as metas; cada empresa tem a sua. */
export interface SalesGoal {
  tenantId: string
  companyId: string
  year: number
  amount: number
  /** Janeiro a dezembro. Sem isto, cada mês vale um doze avos. */
  monthlyAmounts?: number[]
  /** Quem gravou a última versão. Não aprova a própria meta. */
  savedBy?: string
  /** Versão aprovada pela gestão. Sem aprovação, a meta é de trabalho e não vale para o faturamento. */
  approvedBy?: string
  approvedAt?: string
  /** Dia do mês depois do qual a competência deixa de receber nota. Sem isto, o mês inteiro. */
  cutoffDay?: number
}

export interface Opportunity {
  id: string
  partnerId: string
  title: string
  ownerId: string
  /** Tenant dono do lançamento. Ausente só em dado antigo. */
  tenantId?: string
  /** Empresa do cadastro interno. Nasce da empresa do cliente; sem ela, a empresa padrão. */
  companyId?: string
  stage: OpportunityStage
  /** Valor do negócio (ticket). A proposta atualiza este número. */
  value: number
  /** Receita recorrente mensal usada no painel. */
  mrr?: number
  temperature?: OpportunityTemperature
  /** Texto livre do vendedor. Não substitui a fase. */
  statusNote?: string
  phone?: string
  email?: string
  dealType?: OpportunityDeal
  probability: number
  nextAction: string
  expectedClose: string
  source: string
  activities: CrmActivity[]
  contact?: string
  segment?: string
  itemIds?: string[]
  quantity?: number
  /** Texto curto da motivação, na aba Dados. */
  notes?: string
  /** Texto livre formatado, na aba Observações. */
  observation?: string
  lossReason?: string
  createdAt?: string
  wonAt?: string
  /** Trilha comercial. Ausente em dado antigo: Produtos. */
  funnel?: OpportunityFunnel
  /** Soluções Zontec do catálogo. A primeira é a principal. Obrigatória na trilha Soluções. */
  solutionIds?: string[]
  discovery?: OpportunityDiscovery
  implementation?: OpportunityImplementation
  channel?: SalesChannel
  /** Solução proposta ao cliente, em texto, ao lado da motivação. */
  solution?: string
  /** Nasceu de uma proposta criada direto em Propostas comerciais, sem oportunidade antes. */
  directProposal?: boolean
}

export interface ProposalLine {
  itemId?: string
  serviceId?: string
  description: string
  quantity: number
  unitPrice: number
  /** Padrão de personalização do cliente aplicado à linha. Sem isto, a linha segue sem personalização. */
  patternId?: string
}

export type FiscalScenario = '1 - Venda direta' | '2 - Venda indireta'
export type FreightType = '1 - Contratação' | '3 - Transporte próprio' | '9 - Sem ocorrência'

/** Transporte combinado na proposta. Segue para o pedido e para a expedição. */
export interface ProposalTransport {
  carrier?: string
  freightType?: FreightType
  packaging?: string
  grossWeightKg?: number
  netWeightKg?: number
  volumes?: number
}

export interface Proposal {
  id: string
  opportunityId: string
  partnerId: string
  /** Empresa herdada da oportunidade. Segue para o pedido e decide o Omie que o recebe. */
  companyId?: string
  lines: ProposalLine[]
  discount: number
  validUntil: string
  suggestedDate: string
  status: ProposalStatus
  createdAt: string
  paymentTerms?: string
  salesOrderId?: string
  rejectionReason?: string
  /** Começa em 1. A nova versão nasce em rascunho e cancela a anterior. */
  version?: number
  /** Primeira versão da proposta; ausente na própria primeira. */
  rootId?: string
  createdBy?: string
  /** Desconto acima do limite passa por aprovação de outra pessoa. */
  approvalRequestedBy?: string
  approvedBy?: string
  approvedAt?: string
  cancelReason?: string
  /** Mensalidade (R$/mês) da proposta de solução. O total das linhas é a implantação. */
  mrr?: number
  /** Contrato de locação criado no aceite de uma oportunidade de locação. */
  rentalContractId?: string
  /** Cenário fiscal da venda. A nota sai no Omie; aqui só se informa. */
  fiscalScenario?: FiscalScenario
  transport?: ProposalTransport
  /** Previsão de faturamento combinada. A nota sai no Omie. */
  billingForecast?: string
  /** Canal da venda. Sem isto, o da oportunidade. */
  channel?: SalesChannel
  /** Etapa escolhida na página da proposta. Sem isto, a etapa vem do pedido. */
  salesStage?: ProposalSalesStage
  /** Nota gerada ao marcar Faturada, quando o pedido ainda não tem nota. Simulação até a integração com o Omie. */
  invoiceNumber?: string
}

export type ProposalSalesStage = 'Enviada' | 'Aprovada' | 'Em planejamento' | 'Em produção' | 'Expedição' | 'Faturada'

export type ProposalStatus = 'Rascunho' | 'Em aprovação' | 'Enviada' | 'Aceita' | 'Recusada' | 'Vencida' | 'Cancelada'

export interface TechnicalServiceOrder {
  id: string
  partnerId: string
  salesOrderId: string
  productionOrderId?: string
  assetSerial?: string
  description: string
  warranty: boolean
  chargeable: boolean
  technicianId?: string
  scheduledFor?: string
  status: 'Aberta' | 'Agendada' | 'Em execução' | 'Aguardando peça' | 'Concluída' | 'Cancelada'
  usedItemIds: string[]
  report?: string
  createdAt: string
  channel?: 'Telefone' | 'E-mail' | 'Portal' | 'Comercial'
  contact?: string
  diagnosis?: string
  parts?: { itemId: string; quantity: number; consumed: boolean }[]
  laborHours?: number
  chargeAmount?: number
  nonConformityId?: string
  demandIds?: string[]
}

export interface ProjectMilestone {
  id: string
  title: string
  dueDate: string
  done: boolean
  ownerId?: string
  doneAt?: string
}

/**
 * Pedido de avaliação de projeto feito numa ação da oportunidade. A Gestão analisa e decide;
 * o projeto só nasce depois da aprovação, em Projetos.
 */
export interface ProjectRequest {
  id: string
  tenantId: string
  opportunityId: string
  title: string
  deadline: string
  status: 'Em análise' | 'Aprovada' | 'Recusada'
  requestedBy: string
  requestedAt: string
  decidedBy?: string
  decidedAt?: string
  decisionNote?: string
  projectId?: string
}

export interface Project {
  id: string
  name: string
  kind: 'Produto novo' | 'Molde' | 'Melhoria' | 'Cliente'
  ownerId: string
  partnerId?: string
  status: 'Planejado' | 'Em andamento' | 'Concluído' | 'Cancelado'
  startDate: string
  endDate: string
  budgetId?: string
  milestones: ProjectMilestone[]
  description?: string
  itemId?: string
  opportunityId?: string
  memberIds?: string[]
  risks?: string[]
  /** P&D fica na Engenharia; corporativo fica em Gestão. Ausente vale corporativo. */
  scope?: 'P&D' | 'Corporativo'
  priority?: Priority
  /** Resultado e entregáveis, registrados ao concluir. */
  result?: string
}

export type BudgetCategoryStatus = 'Ativa' | 'Inativa'
export type BudgetEntryKind = 'Previsão' | 'Realizado pago' | 'Realizado recebido'
export type BudgetEntryStatus = 'Ativo' | 'Parcial' | 'Liquidado' | 'Cancelado' | 'Estornado' | 'Retido'
export type BudgetExceptionStatus = 'Pendente' | 'Autorizada' | 'Rejeitada' | 'Resolvida'
/** Receita soma para a meta de faturamento; despesa é o que o orçamento sempre controlou. */
export type BudgetCategoryNature = 'Receita' | 'Despesa'

export interface BudgetAlert {
  id: string
  tenantId: string
  categoryId: string
  period: string
  kind: 'Alerta' | 'Bloqueio'
  threshold: number
  use: number
  message: string
  notifiedRoles: Role[]
  /** Usuário responsável pela categoria no momento do aviso. */
  notifiedUserIds?: string[]
  status: 'Aberto' | 'Ciente' | 'Encerrado'
  at: string
  sourceId?: string
  acknowledgedBy?: string
  acknowledgedAt?: string
}

export interface BudgetAudit {
  id: string
  at: string
  actor: string
  field: string
  from: string
  to: string
  reason: string
}

export interface BudgetCategory {
  id: string
  tenantId: string
  code: string
  name: string
  group: string
  parentId?: string
  status: BudgetCategoryStatus
  audit: BudgetAudit[]
  /** Pessoa que responde pela conta e vê o saldo excedido. */
  responsibleUserId?: string
  /** Setor que recebe a demanda desta conta. Pode ser outro que os setores que usam o valor. */
  executorSectorId?: string
  /** Identificador da mesma categoria no Omie. A conciliação é dos dois lados. */
  omieId?: string
  /** Receita soma para a meta de faturamento; sem isto a categoria é despesa, como sempre foi. */
  nature?: BudgetCategoryNature
  /** Investimento (CAPEX): aparece em grupo próprio, fora do acompanhamento normal de custo/despesa. */
  isCapex?: boolean
}

/** Valor informado, sem workflow, para a chave obrigatória categoria + mês. */
export interface Budget {
  id: string
  tenantId: string
  categoryId: string
  period: string
  amount: number
  alertThreshold: number
  blockOnOverrun: boolean
  audit: BudgetAudit[]
  /** Distribuição mês a mês do valor anual. Sem isto, a fatia do mês é 1/12 igual para todos. */
  monthlyAmounts?: number[]
  /** Valor destinado a cada setor utilizador. A soma pode ficar abaixo do valor da categoria; o que falta não libera demanda. Não pode passar do valor. */
  sectorAllocations?: { sectorId: string; amount: number }[]
}

/** Categoria mãe criada pela empresa, no formato 06. Nome. Os grupos 01 a 05 e 09 continuam fixos. */
export interface BudgetGroupDef {
  id: string
  tenantId: string
  code: string
  name: string
}

export interface BudgetEntryEvent {
  id: string
  at: string
  actor: string
  type: 'Criação' | 'Alteração' | 'Cancelamento' | 'Pagamento' | 'Estorno' | 'Conciliação'
  amount: number
  note: string
}

/** Documento do Thalamus ao qual uma nota do Omie pode apontar. */
export type InvoiceLinkModule = 'Compras' | 'Projetos' | 'Manutenção' | 'Demandas' | 'Assistência' | 'Produção'

export interface BudgetEntry {
  id: string
  tenantId: string
  kind: BudgetEntryKind
  categoryId: string
  period: string
  amount: number
  openAmount: number
  status: BudgetEntryStatus
  sourceModule: 'Demandas' | 'Produção' | 'Manutenção' | 'Assistência' | 'Projetos' | 'Compras' | 'Omie' | 'Financeiro'
  sourceType: string
  sourceId: string
  externalId?: string
  /** Número da nota que originou o custo. A nota do Omie é a fonte do realizado. */
  invoiceNumber?: string
  linkModule?: InvoiceLinkModule
  linkId?: string
  /** Preenchido quando alguém liga a nota na mão. O automático chega com os módulos de origem. */
  linkMode?: 'manual'
  projectId?: string
  /** Setor utilizador deste lançamento. Sem isto, o gasto fica sem utilizador. */
  sectorId?: string
  description: string
  createdAt: string
  events: BudgetEntryEvent[]
  /** Valor solicitado acima do saldo, aguardando liberação do Gestor. */
  heldAmount?: number
}

/** Retrato do plano de um ano, guardado para ser usado depois. Não altera o orçamento até ser aplicado. */
export interface BudgetSimulation {
  id: string
  tenantId: string
  year: string
  lines: { categoryId: string; growthPct: number; amount: number }[]
  savedAt: string
  savedBy: string
}

export interface BudgetException {
  id: string
  tenantId: string
  kind: 'Sem categoria' | 'Múltiplas categorias' | 'Duplicidade' | 'Erro de sincronização' | 'Saldo excedido' | 'Sem vínculo'
  status: BudgetExceptionStatus
  sourceModule: string
  sourceId: string
  description: string
  amount: number
  categoryIds: string[]
  period: string
  createdAt: string
  decidedAt?: string
  decidedBy?: string
  decisionNote?: string
}

/** Categoria financeira como o Omie a enxerga. O código do Omie é a chave da conciliação. */
export interface OmieCategory {
  omieId: string
  code: string
  name: string
  group: string
  parentCode?: string
  inactive?: boolean
}

export interface OmiePayment {
  id: string
  sourceId: string
  /** Número da NF. Quando falta, a nota entra no custo e fica sem vínculo até alguém apontar o documento. */
  invoiceNumber?: string
  description?: string
  link?: { module: InvoiceLinkModule; id: string }
  amount: number
  paidAt: string
  categoryIds: string[]
  event: 'Pagamento' | 'Estorno'
  /** Pagar (custo, padrão) ou Receber (realizado de receita). Sem isto, é Pagar — compatível com o que já existia. */
  flow?: 'Pagar' | 'Receber'
  error?: string
}

/* ---------- Recebimento ---------- */

export type ReceiptCheck = 'Conforme' | 'Divergência' | 'Avaria' | 'Incompleto'
export type ReceiptStatus = 'Bloqueado' | 'Concluído'

/** Conferência do que chegou. Só a quantidade aceita entra no saldo. */
export interface Receipt {
  id: string
  tenantId: string
  purchaseOrderId: string
  supplierId: string
  itemId: string
  expected: number
  received: number
  accepted: number
  check: ReceiptCheck
  note?: string
  receivedBy: string
  receivedAt: string
  status: ReceiptStatus
  /** Decisão sobre o que ficou bloqueado. */
  decision?: 'Aceitar' | 'Devolver'
  decidedBy?: string
  decidedAt?: string
  decisionNote?: string
}

/* ---------- Garantia ---------- */

/** Regra da empresa. Enquanto não aprovada, a garantia nasce Pendente e a cobertura é só sugerida. */
export interface WarrantyPolicy {
  tenantId: string
  months: number
  terms: string
  approvedBy?: string
  approvedAt?: string
}

export type WarrantyStatus = 'Pendente' | 'Ativa' | 'Vencida' | 'Suspensa' | 'Encerrada'

export interface Warranty {
  id: string
  tenantId: string
  partnerId: string
  salesOrderId: string
  itemId: string
  startsOn: string
  endsOn: string
  terms: string
  /** Vencida é calculada pela data; não é gravada. */
  status: Exclude<WarrantyStatus, 'Vencida'>
  createdAt: string
  note?: string
}

/* ---------- Locação ---------- */

export type RentalBilling = 'Mensal' | 'Semanal' | 'Diária' | 'Valor fixo'
export type AssetCondition = 'Bom' | 'Com avaria' | 'Indisponível para uso'
export type RentalStatus = 'Proposta' | 'Ativo' | 'Encerrado' | 'Atrasado' | 'Cancelado'

/** Nasce como proposta. Só fica ativo com bem disponível, condições definidas e aprovação registrada. */
export interface RentalContract {
  id: string
  tenantId: string
  partnerId: string
  opportunityId?: string
  salesOrderId?: string
  assetId?: string
  startsOn: string
  endsOn: string
  amount?: number
  billing?: RentalBilling
  paymentTerms?: string
  departureOn?: string
  expectedReturnOn: string
  returnedOn?: string
  conditionOut?: AssetCondition
  conditionIn?: AssetCondition
  /** Atrasado é calculado pela data prevista de retorno. */
  status: Exclude<RentalStatus, 'Atrasado'>
  createdBy: string
  createdAt: string
  approvedBy?: string
  approvedAt?: string
  cancelReason?: string
  note?: string
}

/* ---------- Treinamentos ---------- */

export type TrainingKind = 'Segurança' | 'Operação' | 'Qualidade' | 'Sistema' | 'Outro'
export type TrainingResult = 'Aprovado' | 'Reprovado' | 'Pendente'
export type TrainingStatus = 'Válido' | 'Vencido' | 'Pendente'

/** Registro e validade. Não bloqueia operação enquanto não houver treinamento obrigatório por função. */
export interface Training {
  id: string
  tenantId: string
  personId: string
  name: string
  kind: TrainingKind
  completedOn?: string
  validUntil?: string
  result: TrainingResult
  /** Nome do certificado; o arquivo real fica no armazenamento. */
  evidence?: string
  createdBy: string
  createdAt: string
}

/* ---------- Patrimônio ---------- */

export interface Facility {
  id: string
  tenantId: string
  code: string
  name: string
  kind: 'Área produtiva' | 'Depósito' | 'Escritório' | 'Utilidade' | 'Outro'
  address?: string
  responsibleId?: string
  status: 'Ativo' | 'Indisponível' | 'Em manutenção' | 'Inativo'
}

export type AssetMovementReason = 'Transferência' | 'Manutenção' | 'Locação' | 'Devolução' | 'Baixa' | 'Outro'

export interface AssetMovement {
  id: string
  tenantId: string
  assetId: string
  fromFacilityId?: string
  toFacilityId?: string
  reason: AssetMovementReason
  status: 'Solicitada' | 'Aprovada' | 'Concluída' | 'Cancelada'
  requestedBy: string
  requestedAt: string
  approvedBy?: string
  approvedAt?: string
  completedAt?: string
  note?: string
  /** Contrato de locação que pediu a saída ou o retorno. */
  rentalId?: string
}

export interface AssetInventoryLine {
  assetId: string
  expectedFacilityId?: string
  expectedCondition?: AssetCondition
  /** Ausente até a contagem do bem. */
  found?: boolean
  condition?: AssetCondition
  resolution?: string
}

export interface AssetInventory {
  id: string
  tenantId: string
  facilityId: string
  date: string
  responsible: string
  status: 'Planejado' | 'Em contagem' | 'Pendente' | 'Conciliado'
  lines: AssetInventoryLine[]
}

/* ---------- Cadastros gerais ---------- */

export type RegistryKind = 'Unidade' | 'Moeda' | 'Condição de pagamento' | 'Origem de oportunidade' | 'Motivo de perda' | 'Motivo de recusa' | 'Solução Zontec'

/** Lista compartilhada. Uma opção existe uma vez por empresa e tipo. */
export interface RegistryEntry {
  id: string
  tenantId: string
  kind: RegistryKind
  code: string
  description: string
  status: EntityStatus
}

/* ---------- Integração Omie ---------- */

export type OmieEntity = 'Cliente' | 'Fornecedor' | 'Pedido de venda' | 'Pedido de compra' | 'Produto' | 'Categoria financeira' | 'Centro de custo' | 'Faturamento'

/** Fonte oficial por entidade. Pendente bloqueia a sincronização daquela entidade. */
export interface OmieEntitySource {
  tenantId: string
  entity: OmieEntity
  source: 'Thalamus' | 'Omie' | 'Pendente'
  direction: 'Enviar' | 'Receber' | 'Bidirecional'
  decidedBy?: string
  decidedAt?: string
}
/* ---------- CRM: rotina por perfil, faturamento por competência e canais ---------- */

export type EffortProfile = 'carteira' | 'abertura' | 'canais'
export type EffortKind = 'contact' | 'meeting' | 'visit' | 'proposal' | 'repurchase'
export type EffortReview = 'recorded' | 'pending' | 'approved' | 'returned'

/** Vínculo comercial: qual régua de esforço vale para a conta, a equipe e desde quando. */
export interface SellerLink {
  id: string
  tenantId: string
  userId: string
  profile: EffortProfile
  /** Equipe de comercial acompanhada pela supervisão. Fora dela é canal externo. */
  team: boolean
  since: string
}

export interface EffortIndicatorRule {
  id: string
  label: string
  description: string
  /** Meta numérica. Percentual vai de 0 a 1. */
  target: number
  unit: 'quantidade' | 'percentual'
}

/** Régua de esforço por perfil e vigência. A vigente é a mais recente com início até a semana. */
export interface EffortRule {
  id: string
  tenantId: string
  profile: EffortProfile
  since: string
  indicators: EffortIndicatorRule[]
  /** Quantos indicadores cumpridos fazem a semana verde. */
  greenAt: number
  /** Dias de cobertura da carteira por classe comercial. */
  coverageDays: Partial<Record<CommercialClass, number>>
}

export interface EffortReviewStep {
  at: string
  actor: string
  from: EffortReview
  to: EffortReview
  reason?: string
}

/** Evidência de esforço. Só conta no placar quando está registrada ou validada. */
export interface EffortRecord {
  id: string
  tenantId: string
  ownerId: string
  kind: EffortKind
  /** Dia da interação. Define a semana. */
  date: string
  note: string
  review: EffortReview
  reason?: string
  partnerId?: string
  opportunityId?: string
  activityId?: string
  proposalId?: string
  /** Conta da lista-alvo, para o perfil de abertura. */
  targetAccount?: boolean
  prospect?: boolean
  history: EffortReviewStep[]
  /** Evita registrar duas vezes a mesma origem. */
  source?: string
}

export type InvoiceUnit = 'MRR' | 'Implantação' | 'Venda avulsa'

/** Nota fiscal de saída que o Omie devolve. Simulada: o Omie é dono da nota. */
export interface SaleInvoice {
  id: string
  tenantId: string
  /** Empresa que emitiu a nota no Omie dela. Sem isto, a empresa padrão. */
  companyId?: string
  /** Identidade fiscal. A mesma chave na mesma empresa é a mesma nota. */
  fiscalKey: string
  number: string
  partnerId: string
  issuedAt: string
  amount: number
  status: 'Autorizada' | 'Cancelada' | 'Devolvida'
  intercompany: boolean
  /** Conciliada com cliente e pedido. Sem conciliação, a nota não entra. */
  reconciled: boolean
  unit: InvoiceUnit
  ownerId?: string
  salesOrderId?: string
  opportunityId?: string
}

export type LegacyImportIssueKind = 'owner_missing' | 'owner_unknown'

/**
 * Pendência da importação do CRM anterior: a oportunidade entrou sem vendedor porque o arquivo não o informava
 * ou o vendedor não existe no diretório. Some da lista quando a oportunidade ganha vendedor.
 */
export interface LegacyImportIssue {
  id: string
  tenantId: string
  companyId?: string
  /** Código do registro no CRM anterior. Uma pendência por código e empresa. */
  legacyId: string
  opportunityId: string
  kind: LegacyImportIssueKind
  givenOwnerId?: string
  givenOwnerName?: string
  detail: string
  createdAt: string
  resolvedAt?: string
  resolvedBy?: string
}

/** Atendimento de canal (marketplace, integrador, revenda), ligado ao cliente e ao pedido. */
export interface ChannelCase {
  id: string
  tenantId: string
  channel: Exclude<SalesChannel, 'Direto'>
  partnerId: string
  externalId: string
  subject: string
  handlerId: string
  arrivedAt: string
  deadline: string
  answer?: string
  answeredAt?: string
  salesOrderId?: string
}