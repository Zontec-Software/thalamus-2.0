import { hasFullAccess } from './access'
import type { ErpState } from './engine'
import { activeCompanies, addDays, DomainError, log, nextId, now, today } from './engine'
import type {
  AttributeDef, AttributeKind, BranchStock, CatalogLayer, Item, ItemCatalog, ItemClass, ItemLifecycle, ItemNature, ItemType,
  ProductRevision, RevisionOrigin, Role, UnitContext, UnitConversion,
} from '../types/domain'

export const LIFECYCLE: ItemLifecycle[] = ['Em criação ou revisão', 'Ativo', 'Inativo']

/** Nomes do tipo; o código (00 a 08) é o do Omie e da escrituração. */
export const ITEM_TYPE_LABEL: Record<ItemType, string> = {
  '00': 'Revenda',
  '01': 'Matéria-prima',
  '02': 'Embalagem',
  '03': 'Produto em processo',
  '04': 'Produto acabado',
  '06': 'Produto intermediário',
  '07': 'Material de uso e consumo',
  '08': 'Ativo imobilizado',
}

export const ITEM_TYPE_DESCRIPTION: Record<ItemType, string> = {
  '00': 'Comprado pronto e revendido sem passar pela produção.',
  '01': 'Insumo consumido na fabricação dos produtos.',
  '02': 'Material que embala e protege o produto.',
  '03': 'Está em fabricação, ainda dentro de uma etapa.',
  '04': 'Pronto para venda ou expedição.',
  '06': 'Resultado de uma etapa, consumido na etapa seguinte.',
  '07': 'Usado na operação sem compor o produto.',
  '08': 'Bem durável da empresa, como máquina ou ferramenta.',
}

/** Blocos do cadastro que o tipo não usa: ficam travados e não são exigidos na publicação. */
export type ProductBlock = 'peso' | 'suprimentos' | 'comercial' | 'estrutura' | 'roteiro'

export const BLOCK_LABEL: Record<ProductBlock, string> = {
  peso: 'Peso e dimensões', suprimentos: 'Suprimentos', comercial: 'Preço de venda', estrutura: 'Estrutura', roteiro: 'Roteiro de produção',
}

/**
 * Em processo: sem peso, suprimentos e preço. Acabado: sem suprimentos. Os que não passam pela produção: sem peso,
 * preço, estrutura e roteiro. O intermediário (06) mantém estrutura e roteiro: na Roboflex é a peça injetada, feita na casa.
 */
export function lockedBlocks(type: ItemType): ProductBlock[] {
  if (type === '03') return ['peso', 'suprimentos', 'comercial']
  if (type === '04') return ['suprimentos']
  if (type === '06') return ['peso', 'comercial']
  return ['peso', 'comercial', 'estrutura', 'roteiro']
}

export function isBlockLocked(item: Pick<Item, 'type'>, block: ProductBlock) {
  return lockedBlocks(item.type).includes(block)
}

export const BUDGET_CATEGORIES = [
  'Matéria-prima', 'Peças e componentes', 'Embalagem', 'Material de uso e consumo', 'Ferramentas e dispositivos',
  'Ativo imobilizado', 'Serviços de terceiros', 'Manutenção', 'Despesas administrativas',
]

export const ENTRY_LOCATIONS = ['Estoque de almoxarifado', 'Estoque de expedição', 'Estoque de produção']

export const FISCAL_ORIGINS: { code: string; label: string }[] = [
  { code: '0', label: 'Nacional' },
  { code: '1', label: 'Estrangeira, importação direta' },
  { code: '2', label: 'Estrangeira, adquirida no mercado interno' },
  { code: '3', label: 'Nacional, importação entre 40% e 70%' },
  { code: '4', label: 'Nacional, processos produtivos básicos' },
  { code: '5', label: 'Nacional, importação inferior a 40%' },
  { code: '6', label: 'Estrangeira, importação direta sem similar' },
  { code: '7', label: 'Estrangeira, mercado interno sem similar' },
  { code: '8', label: 'Nacional, importação superior a 70%' },
]

export const LAYER_LABEL: Record<CatalogLayer, string> = {
  nucleo: 'Núcleo', estoque: 'Estoque', unidades: 'Unidades', manufatura: 'Estrutura e roteiro', ferramental: 'Ferramental', comercial: 'Comercial', fiscal: 'Fiscal',
  midia: 'Mídia', projetos: 'Projetos', ciclo: 'Ciclo de vida',
}

/** Tabela padrão: base da proposta e da aprovação comercial. */
export const DEFAULT_PRICE_TABLE = 'TP-PADRAO'

/** Consulta simulada ao Cadastro Nacional de Produtos (GS1/CCG): GTIN → NCM declarado pelo dono da marca. */
export const GTIN_REGISTRY: Record<string, string> = {
  [withCheckDigit('789123450001')]: '39269090',
  [withCheckDigit('789123450002')]: '39269090',
  [withCheckDigit('789123450004')]: '94032090',
  [withCheckDigit('789123450006')]: '39269090',
}

export const NCM_TABLE: { code: string; name: string; st: boolean; cest: string }[] = [
  { code: '39269090', name: 'Outras obras de plástico', st: true, cest: '28.061.00' },
  { code: '39033090', name: 'Polímeros de estireno (ABS)', st: false, cest: '' },
  { code: '39095019', name: 'Poliuretanos (TPU)', st: false, cest: '' },
  { code: '39074090', name: 'Policarbonatos', st: false, cest: '' },
  { code: '85444200', name: 'Cabos com conectores', st: true, cest: '12.001.00' },
  { code: '85423190', name: 'Circuitos eletrônicos', st: true, cest: '21.045.00' },
  { code: '70071900', name: 'Vidro temperado', st: false, cest: '' },
  { code: '73181500', name: 'Parafusos e pinos', st: false, cest: '' },
  { code: '63079090', name: 'Artefatos têxteis', st: false, cest: '' },
  { code: '83024200', name: 'Suportes e guarnições', st: false, cest: '' },
  { code: '48191000', name: 'Caixas de papelão', st: false, cest: '' },
  { code: '94032090', name: 'Móveis de metal', st: false, cest: '' },
  { code: '84807100', name: 'Moldes para injeção de plástico', st: false, cest: '' },
]

export const UNIT_CONTEXTS: UnitContext[] = ['Compra', 'Produção', 'Estoque', 'Venda']
export const BRANCHES = ['Filial · Itabira', 'Filial · Vitória']
export const MATRIZ = 'Matriz · Contagem'

/** Quem edita cada camada. Admin e Gestor editam tudo. */
export const EDITORS: Record<CatalogLayer, Role[]> = {
  nucleo: ['Admin', 'Gestor', 'Engenharia'],
  estoque: ['Admin', 'Gestor', 'Almoxarifado', 'Engenharia', 'Compras'],
  unidades: ['Admin', 'Gestor', 'Almoxarifado', 'Engenharia', 'Compras'],
  manufatura: ['Admin', 'Gestor', 'Engenharia', 'PCP'],
  ferramental: ['Admin', 'Gestor', 'Engenharia', 'PCP', 'Manutenção'],
  comercial: ['Admin', 'Gestor', 'Comercial'],
  fiscal: ['Admin', 'Gestor', 'Financeiro'],
  midia: ['Admin', 'Gestor', 'Engenharia', 'Comercial'],
  projetos: ['Admin', 'Gestor', 'Engenharia'],
  ciclo: ['Admin', 'Gestor', 'Engenharia'],
}

export function canEdit(role: Role, layer: CatalogLayer) {
  return EDITORS[layer].includes(role)
}

export function editorsLabel(layer: CatalogLayer) {
  return EDITORS[layer].join(', ')
}

export function catalogOf(item: Item): ItemCatalog {
  return item.catalog ?? defaultCatalog(item)
}

export function ncmInfo(code: string) {
  return NCM_TABLE.find(entry => entry.code === code.replace(/\D/g, ''))
}

export function natureOf(type: ItemType): ItemNature {
  if (type === '08') return 'Imobilizado'
  return 'Bem'
}

export function isKitVirtual(item: Item) {
  return catalogOf(item).nature === 'Kit virtual'
}

/** Molde, gabarito ou dispositivo: o roteiro aponta para este imobilizado. */
export function isTooling(item: Item) {
  return !!catalogOf(item).tooling
}

/** Fabricada na injetora. A falta no planejamento vira OP de injeção, não compra. */
export function isInjected(item: Item) {
  return !!item.moldId
}

export function stockable(item: Item) {
  return catalogOf(item).nature === 'Bem' && !catalogOf(item).deletedAt
}

/** Só produto Ativo entra em estrutura, proposta, compra e produção. */
export function inUse(life: string) {
  return life === 'Ativo'
}

/** Blocos da entrada de Produtos. O produto Ativo com revisão aberta aparece nos dois primeiros. */
export const PRODUCT_BLOCKS = [
  { id: 'revisao', label: 'Em criação ou revisão', description: 'Produtos em cadastro, alteração ou revisão de estrutura' },
  { id: 'ativo', label: 'Ativos', description: 'Produtos liberados para uso no roteiro' },
  { id: 'inativo', label: 'Inativos', description: 'Produtos fora de linha ou substituídos' },
] as const

export type ProductBlockId = (typeof PRODUCT_BLOCKS)[number]['id']

export function productBlocks(item: Item): ProductBlockId[] {
  const life = catalogOf(item).lifecycle
  const blocks: ProductBlockId[] = []
  if (life === 'Em criação ou revisão' || item.draft) blocks.push('revisao')
  if (life === 'Ativo') blocks.push('ativo')
  if (life === 'Inativo') blocks.push('inativo')
  return blocks
}

/** Rótulo da situação: Em criação (nunca publicado), Em revisão, Ativo ou Inativo. */
export function situationLabel(item: Item) {
  const catalog = catalogOf(item)
  if (catalog.lifecycle === 'Em criação ou revisão') return catalog.publishedVersion ? 'Em revisão' : 'Em criação'
  return catalog.lifecycle
}

/** Entra no planejamento de materiais. */
export function plansMaterial(item: Item) {
  const catalog = catalogOf(item)
  return ['00', '01', '02', '03', '06', '07'].includes(item.type) && inUse(catalog.lifecycle) && catalog.nature === 'Bem' && !catalog.deletedAt
}

export function needsStructure(item: Item) {
  return ['03', '04', '06'].includes(item.type) || isKitVirtual(item)
}

/** Acabado, em processo e intermediário têm roteiro. O kit virtual só tem estrutura. */
export function hasRouting(item: Item) {
  return ['03', '04', '06'].includes(item.type) && !isKitVirtual(item)
}

export function sellable(item: Item) {
  return item.type === '00' || item.type === '04'
}

/** Produto acabado estocado precisa de EAN. O kit virtual não. */
export function needsGtin(item: Item) {
  return item.type === '04' && !isKitVirtual(item)
}

export function layersOf(item: Item): CatalogLayer[] {
  const nature = catalogOf(item).nature
  if (isTooling(item)) return ['ferramental', 'fiscal', 'midia', 'projetos']
  if (nature === 'Serviço') return ['comercial', 'fiscal', 'projetos']
  if (nature === 'Imobilizado') return ['fiscal', 'midia']
  if (nature === 'Kit virtual') return ['manufatura', 'comercial', 'fiscal', 'midia', 'projetos']
  const layers: CatalogLayer[] = ['estoque', 'unidades']
  if (needsStructure(item)) layers.push('manufatura')
  if (sellable(item)) layers.push('comercial')
  layers.push('fiscal', 'midia', 'projetos')
  return layers
}

/** Preço da tabela vigente na data, na unidade pedida (padrão: a unidade base). */
export function currentPrice(item: Item, tableId = DEFAULT_PRICE_TABLE, unit = item.unit, date = today()) {
  return catalogOf(item).prices
    .filter(price => price.tableId === tableId && price.unit === unit && price.validFrom <= date && (!price.validTo || price.validTo >= date))
    .sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0]
}

/** NCM declarado no CCG para o GTIN principal, quando ele diverge do NCM do item. */
export function gtinNcmConflict(item: Item) {
  const catalog = catalogOf(item)
  const registered = catalog.gtin ? GTIN_REGISTRY[catalog.gtin] : undefined
  return registered && catalog.ncm && registered !== catalog.ncm ? registered : undefined
}

/**
 * Nenhum produto é publicado com campo obrigatório em branco. Os campos dos blocos travados pelo tipo não são exigidos.
 * O CEST só é exigido quando o NCM está sujeito a substituição tributária.
 */
export function publicationIssues(state: ErpState, item: Item): string[] {
  const catalog = catalogOf(item)
  const issues: string[] = []
  const physical = catalog.nature === 'Bem' || catalog.nature === 'Kit virtual'
  if (item.name.trim().length < 3) issues.push('Descrição')
  if (!state.itemClasses.some(entry => entry.id === catalog.classId)) issues.push('Classe (família)')
  if (!item.companyId) issues.push('Empresa')
  if (!item.unit.trim()) issues.push('Unidade')
  if (catalog.nature === 'Bem' && !isBlockLocked(item, 'peso')) {
    if (!(catalog.weightKg > 0)) issues.push('Peso líquido')
    if (!(catalog.grossWeightKg > 0)) issues.push('Peso bruto')
    if (!(catalog.heightCm > 0)) issues.push('Altura')
    if (!(catalog.widthCm > 0)) issues.push('Largura')
    if (!(catalog.lengthCm > 0)) issues.push('Profundidade')
  }
  if (physical) {
    const ncm = ncmInfo(catalog.ncm)
    if (!ncm) issues.push('NCM')
    else if (ncm.st && !catalog.cest.trim()) issues.push('CEST (o NCM tem substituição tributária)')
    if (!catalog.origin) issues.push('Origem')
  }
  if (!isBlockLocked(item, 'suprimentos') && !catalog.budgetCategory) issues.push('Categoria de orçamento')
  if (!isBlockLocked(item, 'comercial') && sellable(item) && !currentPrice(item)) issues.push('Preço de venda')
  if (needsStructure(item) && !isBlockLocked(item, 'estrutura')) {
    const draft = state.productRevisions.find(entry => entry.itemId === item.id && entry.status === 'Rascunho')
    if (!(draft?.lines ?? item.bom ?? []).length) issues.push('Estrutura')
  }
  if (isTooling(item)) issues.push(...toolingIssues(catalog.tooling))
  issues.push(...missingAttributes(state, item).map(def => `Atributo da família: ${def.label}`))
  return [...new Set(issues)]
}

/** O ferramental só entra em roteiro com os dados que definem o tempo por peça e onde ele roda. */
export function toolingIssues(tooling: ItemCatalog['tooling']): string[] {
  const issues: string[] = []
  if (!tooling) return ['Ferramental sem dados técnicos']
  if (tooling.kind === 'Molde') {
    if (!(tooling.cavities >= 1)) issues.push('Informe as cavidades do molde')
    if (!(tooling.activeCavities >= 1 && tooling.activeCavities <= tooling.cavities)) issues.push('Cavidades ativas ficam entre 1 e as cavidades nominais')
    if (!(tooling.cycleSeconds > 0)) issues.push('Informe o ciclo padrão do molde')
  }
  if (!tooling.compatibleResourceIds.length) issues.push(tooling.kind === 'Molde' ? 'Informe ao menos uma injetora compatível' : 'Informe ao menos um posto compatível')
  if (tooling.owner === 'Cliente' && !tooling.ownerName?.trim()) issues.push('Ferramental de cliente precisa do nome do dono')
  return issues
}

/** Pendências visíveis na lista e nas filas, inclusive de itens já ativos. */
export function itemFlags(state: ErpState, item: Item): string[] {
  const catalog = catalogOf(item)
  const flags: string[] = []
  if (catalog.deletedAt) return ['Excluído']
  if (catalog.nature === 'Bem' || catalog.nature === 'Kit virtual') {
    const ncm = ncmInfo(catalog.ncm)
    if (!ncm) flags.push('Sem NCM')
    else if (ncm.st && !catalog.cest) flags.push('Sem CEST')
  }
  if (needsStructure(item) && !item.bom?.length) flags.push('Sem estrutura')
  if (hasRouting(item) && item.type === '04' && !item.routing?.length) flags.push('Sem roteiro')
  if (needsGtin(item) && !catalog.gtin) flags.push('Sem EAN')
  if (gtinNcmConflict(item)) flags.push('GTIN × NCM divergente')
  if (sellable(item) && !isBlockLocked(item, 'comercial') && catalog.lifecycle === 'Ativo' && !currentPrice(item)) flags.push('Sem preço')
  if (item.draft) flags.push('Revisão aberta')
  if (catalog.lifecycle === 'Inativo' && item.stock > 0) flags.push('Inativo com saldo')
  if (missingAttributes(state, item).length) flags.push('Atributos pendentes')
  if (catalog.fiscalSync?.status === 'Conflito') flags.push('Fiscal em conflito com o Omie')
  if (isTooling(item) && toolingIssues(catalog.tooling).length) flags.push('Ferramental incompleto')
  return flags
}

/* ---------- Atributos por classe ---------- */

/** Atributos que valem para a classe: do nó raiz até ela. O nó mais próximo redefine a mesma chave. */
export function classAttributes(state: ErpState, classId: string): (AttributeDef & { classId: string; inherited: boolean })[] {
  const merged = new Map<string, AttributeDef & { classId: string; inherited: boolean }>()
  for (const node of classPath(state, classId)) {
    for (const def of node.attributes ?? []) merged.set(def.key, { ...def, classId: node.id, inherited: node.id !== classId })
  }
  return [...merged.values()]
}

export function missingAttributes(state: ErpState, item: Item) {
  const values = catalogOf(item).attributes
  return classAttributes(state, catalogOf(item).classId).filter(def => def.required && !values[def.key]?.trim())
}

export interface AttributeInput {
  key?: string
  label: string
  kind: AttributeKind
  options: string[]
  unit: string
  required: boolean
  variantAxis: boolean
}

export const ATTRIBUTE_KINDS: AttributeKind[] = ['Texto', 'Número', 'Lista', 'Booleano']
/** Nome do tipo na tela da Estruturação. */
export const ATTRIBUTE_KIND_LABEL: Record<AttributeKind, string> = { Texto: 'Texto', Número: 'Número', Lista: 'Seleção', Booleano: 'Booleano' }
export const BOOLEAN_VALUES = ['Sim', 'Não']

/** Definição limpa: seleção exige ao menos uma opção; só seleção vira eixo de grade. */
function attributeDef(input: AttributeInput): AttributeDef {
  const label = input.label.trim()
  if (label.length < 2) throw new DomainError('Dê um nome ao atributo')
  if (!ATTRIBUTE_KINDS.includes(input.kind)) throw new DomainError('Escolha o tipo do atributo')
  const options = [...new Set(input.options.map(entry => entry.trim()).filter(Boolean))]
  if (input.kind === 'Lista' && options.length < 1) throw new DomainError('Atributo de seleção precisa de ao menos uma opção')
  if (input.variantAxis && input.kind !== 'Lista') throw new DomainError('Só atributo de seleção vira eixo de grade')
  /** A chave é o próprio rótulo: é ela que a grade usa como nome do eixo. */
  const key = input.key ?? label
  return {
    key, label, kind: input.kind, options: input.kind === 'Lista' ? options : undefined,
    unit: input.kind === 'Booleano' ? undefined : input.unit.trim() || undefined, required: input.required, variantAxis: input.variantAxis || undefined,
  }
}

export function saveClassAttribute(state: ErpState, classId: string, input: AttributeInput, actor: string, role: Role) {
  if (!canEdit(role, 'nucleo')) throw new DomainError('Somente Engenharia e Gestor mantêm os atributos da classificação')
  const node = state.itemClasses.find(entry => entry.id === classId)
  if (!node) throw new DomainError('Nó não encontrado')
  const def = attributeDef(input)
  const { key, label } = def
  node.attributes ??= []
  const existing = node.attributes.find(entry => entry.key === key)
  if (!input.key && classAttributes(state, classId).some(entry => entry.key === key || entry.label.toLowerCase() === label.toLowerCase())) {
    throw new DomainError('Já existe um atributo com esse nome nesta classe ou acima dela')
  }
  if (existing) Object.assign(existing, def)
  else node.attributes.push(def)
  log(state, 'Produtos', actor, `${classLabel(state, classId)}: atributo ${label} ${existing ? 'alterado' : 'criado'}${input.required ? ' (obrigatório)' : ''}`)
  return def
}

export function removeClassAttribute(state: ErpState, classId: string, key: string, actor: string, role: Role) {
  if (!canEdit(role, 'nucleo')) throw new DomainError('Somente Engenharia e Gestor mantêm os atributos da classificação')
  const node = state.itemClasses.find(entry => entry.id === classId)
  const def = node?.attributes?.find(entry => entry.key === key)
  if (!node || !def) throw new DomainError('Atributo não encontrado neste nó. Atributo herdado se remove no nó de origem')
  const users = attributeValueUsers(state, classId, key)
  if (users.length) throw new DomainError(`${users.length} item(ns) já têm valor neste atributo. Limpe os valores antes de remover`)
  node.attributes = node.attributes!.filter(entry => entry.key !== key)
  log(state, 'Produtos', actor, `${classLabel(state, classId)}: atributo ${def.label} removido`)
}

export interface CatalogAttribute extends AttributeDef {
  /** Classes onde o atributo está definido. As de baixo herdam. */
  classIds: string[]
}

/** Todos os atributos da classificação, um por chave, com as classes onde estão definidos. */
export function attributeCatalog(state: ErpState): CatalogAttribute[] {
  const byKey = new Map<string, CatalogAttribute>()
  for (const node of state.itemClasses) {
    for (const def of node.attributes ?? []) {
      const entry = byKey.get(def.key)
      if (entry) entry.classIds.push(node.id)
      else byKey.set(def.key, { ...def, options: def.options ? [...def.options] : undefined, classIds: [node.id] })
    }
  }
  return [...byKey.values()].sort((a, b) => a.label.localeCompare(b.label))
}

function attributeValueUsers(state: ErpState, classId: string, key: string) {
  return state.items.filter(item => !item.catalog?.deletedAt && item.catalog?.attributes[key]?.trim() && classDescendants(state, classId).includes(item.catalog.classId))
}

/**
 * Atributo pela visão da Estruturação: a mesma definição gravada em cada classe marcada.
 * Classe desmarcada perde o atributo, o que é recusado se algum item dela já tem valor.
 */
export function saveAttributeDefinition(state: ErpState, input: AttributeInput & { classIds: string[] }, actor: string, role: Role) {
  if (!canEdit(role, 'nucleo')) throw new DomainError('Somente Engenharia e Gestor mantêm os atributos da classificação')
  const def = attributeDef(input)
  const classIds = [...new Set(input.classIds)]
  if (!classIds.length) throw new DomainError('Marque ao menos uma classe: o atributo vale para os produtos dela')
  for (const id of classIds) if (!state.itemClasses.some(entry => entry.id === id)) throw new DomainError('Classe não encontrada')
  if (!input.key && attributeCatalog(state).some(entry => entry.key === def.key || entry.label.toLowerCase() === def.label.toLowerCase())) {
    throw new DomainError('Já existe um atributo com esse nome')
  }
  const holders = state.itemClasses.filter(node => node.attributes?.some(entry => entry.key === def.key))
  for (const node of holders.filter(entry => !classIds.includes(entry.id))) {
    const users = attributeValueUsers(state, node.id, def.key)
    if (users.length) throw new DomainError(`${classLabel(state, node.id)}: ${users.length} item(ns) já têm valor em ${def.label}. Limpe os valores antes de desvincular`)
  }
  for (const node of holders.filter(entry => !classIds.includes(entry.id))) node.attributes = node.attributes!.filter(entry => entry.key !== def.key)
  for (const id of classIds) {
    const node = state.itemClasses.find(entry => entry.id === id)!
    node.attributes ??= []
    const existing = node.attributes.find(entry => entry.key === def.key)
    if (existing) Object.assign(existing, { ...def, options: def.options ? [...def.options] : undefined })
    else node.attributes.push({ ...def, options: def.options ? [...def.options] : undefined })
  }
  log(state, 'Produtos', actor, `Atributo ${def.label} ${input.key ? 'alterado' : 'criado'} em ${classIds.length} classe(s)`)
  return def
}

/** Remove o atributo de todas as classes. Recusado se algum item já tem valor nele. */
export function removeAttributeDefinition(state: ErpState, key: string, actor: string, role: Role) {
  if (!canEdit(role, 'nucleo')) throw new DomainError('Somente Engenharia e Gestor mantêm os atributos da classificação')
  const holders = state.itemClasses.filter(node => node.attributes?.some(entry => entry.key === key))
  if (!holders.length) throw new DomainError('Atributo não encontrado')
  const label = holders[0].attributes!.find(entry => entry.key === key)!.label
  const users = holders.flatMap(node => attributeValueUsers(state, node.id, key))
  if (users.length) throw new DomainError(`${new Set(users.map(item => item.id)).size} item(ns) já têm valor em ${label}. Limpe os valores antes de remover`)
  for (const node of holders) node.attributes = node.attributes!.filter(entry => entry.key !== key)
  log(state, 'Produtos', actor, `Atributo ${label} removido da classificação`)
}

/** Grava os valores do item contra as definições herdadas da classe. Chave fora da classe é recusada. */
export function setItemAttributes(state: ErpState, itemId: string, values: Record<string, string>, actor: string, role: Role = 'Gestor') {
  const item = editTarget(state, itemId)
  const catalog = editable(item, role, 'nucleo')
  const defs = classAttributes(state, catalog.classId)
  const changes: Change[] = []
  const next = { ...catalog.attributes }
  for (const [key, raw] of Object.entries(values)) {
    const def = defs.find(entry => entry.key === key)
    if (!def) throw new DomainError('Atributo não pertence à classificação do item')
    const value = raw.trim()
    if (value && def.kind === 'Número' && !Number.isFinite(Number(value.replace(',', '.')))) throw new DomainError(`${def.label} aceita apenas número`)
    if (value && def.kind === 'Lista' && !def.options?.includes(value)) throw new DomainError(`${def.label}: escolha uma das opções da lista`)
    if (value && def.kind === 'Booleano' && !BOOLEAN_VALUES.includes(value)) throw new DomainError(`${def.label}: responda Sim ou Não`)
    if (catalog.modelId && def.variantAxis && (catalog.attributes[key] ?? '') !== value) throw new DomainError(`${def.label} é eixo da grade: a variante tem valor fixo`)
    track(changes, `Atributo · ${def.label}`, catalog.attributes[key] ?? '', value)
    if (value) next[key] = value
    else delete next[key]
  }
  if (!changes.length) throw new DomainError('Nada mudou: altere algum campo antes de salvar')
  catalog.attributes = next
  commit(catalog, actor, changes)
}

/* ---------- Classificação ---------- */

export function classPath(state: ErpState, classId: string): ItemClass[] {
  const path: ItemClass[] = []
  let current = state.itemClasses.find(entry => entry.id === classId)
  let guard = 0
  while (current && guard++ < 50) {
    path.unshift(current)
    current = current.parentId ? state.itemClasses.find(entry => entry.id === current!.parentId) : undefined
  }
  return path
}

export function classLabel(state: ErpState, classId: string) {
  return classPath(state, classId).map(entry => entry.name).join(' › ') || 'Sem classificação'
}

export function classDescendants(state: ErpState, classId: string): string[] {
  const ids = [classId]
  for (let index = 0; index < ids.length; index++) {
    for (const child of state.itemClasses.filter(entry => entry.parentId === ids[index])) ids.push(child.id)
  }
  return ids
}

export function classOptions(state: ErpState) {
  return state.itemClasses
    .map(entry => ({ id: entry.id, label: classLabel(state, entry.id), depth: classPath(state, entry.id).length }))
    .sort((a, b) => a.label.localeCompare(b.label))
}

export function ensureClassPath(state: ErpState, names: string[]) {
  let parentId: string | undefined
  for (const name of names) {
    let node = state.itemClasses.find(entry => entry.name === name && entry.parentId === parentId)
    if (!node) {
      node = { id: nextId(state, 'CL'), name, parentId }
      state.itemClasses.push(node)
    }
    parentId = node.id
  }
  return parentId ?? ''
}

export function createClass(state: ErpState, name: string, parentId: string | undefined, actor: string, role: Role) {
  if (!canEdit(role, 'nucleo')) throw new DomainError('Somente Engenharia e Gestor mantêm a classificação')
  const clean = name.trim()
  if (clean.length < 2) throw new DomainError('Dê um nome ao nó')
  if (state.itemClasses.some(entry => entry.parentId === parentId && entry.name.toLowerCase() === clean.toLowerCase())) throw new DomainError('Já existe um nó com esse nome neste nível')
  const node: ItemClass = { id: nextId(state, 'CL'), name: clean, parentId }
  state.itemClasses.push(node)
  log(state, 'Produtos', actor, `Classificação criada: ${classLabel(state, node.id)}`)
  return node
}

export function renameClass(state: ErpState, classId: string, name: string, actor: string, role: Role) {
  if (!canEdit(role, 'nucleo')) throw new DomainError('Somente Engenharia e Gestor mantêm a classificação')
  const node = state.itemClasses.find(entry => entry.id === classId)
  if (!node) throw new DomainError('Nó não encontrado')
  if (name.trim().length < 2) throw new DomainError('Dê um nome ao nó')
  const before = classLabel(state, classId)
  node.name = name.trim()
  log(state, 'Produtos', actor, `Classificação renomeada: ${before} → ${classLabel(state, classId)}`)
}

/** Descrição da classe, que aparece no cartão da Estruturação › Campos. */
export function describeClass(state: ErpState, classId: string, description: string, actor: string, role: Role) {
  if (!canEdit(role, 'nucleo')) throw new DomainError('Somente Engenharia e Gestor mantêm a classificação')
  const node = state.itemClasses.find(entry => entry.id === classId)
  if (!node) throw new DomainError('Nó não encontrado')
  const clean = description.trim()
  if ((node.description ?? '') === clean) throw new DomainError('Nada mudou: altere algum campo antes de salvar')
  node.description = clean || undefined
  log(state, 'Produtos', actor, `Classificação ${classLabel(state, classId)}: descrição ${clean ? 'alterada' : 'removida'}`)
}

export function removeClass(state: ErpState, classId: string, actor: string, role: Role) {
  if (!canEdit(role, 'nucleo')) throw new DomainError('Somente Engenharia e Gestor mantêm a classificação')
  if (state.itemClasses.some(entry => entry.parentId === classId)) throw new DomainError('O nó tem filhos. Remova ou mova os filhos antes')
  if (state.items.some(item => item.catalog?.classId === classId)) throw new DomainError('Há itens classificados neste nó')
  const label = classLabel(state, classId)
  state.itemClasses = state.itemClasses.filter(entry => entry.id !== classId)
  log(state, 'Produtos', actor, `Classificação removida: ${label}`)
}

/* ---------- Duplicidade ---------- */

export function similarItems(state: ErpState, name: string, exceptId?: string) {
  const tokens = normalize(name).split(/\s+/).filter(token => token.length > 2)
  if (!tokens.length) return []
  return state.items.filter(item => {
    if (item.id === exceptId || item.catalog?.deletedAt) return false
    const text = normalize(item.name)
    const hits = tokens.filter(token => text.includes(token)).length
    return tokens.length === 1 ? hits === 1 : hits >= Math.min(2, tokens.length)
  }).slice(0, 5)
}

export function validGtin(code: string) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false
  const digits = code.split('').map(Number)
  const check = digits.pop()!
  const sum = digits.reverse().reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check
}

export function withCheckDigit(base: string) {
  const sum = base.split('').map(Number).reverse().reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 3 : 1), 0)
  return `${base}${(10 - (sum % 10)) % 10}`
}

const usesCode = (catalog: ItemCatalog | undefined, code: string) =>
  !!catalog && (catalog.gtin === code || catalog.gtinTax === code || catalog.barcodes.some(entry => entry.code === code))

export function assertGtin(state: ErpState, item: Item, code: string, label: string) {
  if (!code) return
  if (!validGtin(code)) throw new DomainError(`${label} inválido: confira os dígitos e o dígito verificador`)
  const owner = state.items.find(entry => entry.id !== item.id && !entry.catalog?.deletedAt && (usesCode(entry.catalog, code) || usesCode(entry.draft?.catalog, code)))
  if (owner) throw new DomainError(`${label} já usado por ${owner.code}. O EAN é único no cadastro`)
}

/* ---------- Criação e núcleo ---------- */

export interface NewItemInput {
  name: string
  type: ItemType
  unit: string
  classId: string
  companyId: string
}

function assertCompany(state: ErpState, companyId: string) {
  if (!activeCompanies(state).some(entry => entry.id === companyId)) throw new DomainError('Escolha a empresa do produto: é ela que decide para qual Omie ele vai')
}

export function companyLabel(state: ErpState, companyId: string | undefined) {
  if (!companyId) return '—'
  return state.companies.find(entry => entry.id === companyId)?.tradeName ?? companyId
}

/** O código é sequencial (RF-10001…) e nunca reaproveitado. O produto nasce Em criação e não entra em transação. */
export function createItem(state: ErpState, input: NewItemInput, actor: string, role: Role = 'Gestor') {
  if (!canEdit(role, 'nucleo')) throw new DomainError('Somente Engenharia e Gestor criam itens')
  const name = input.name.trim()
  if (name.length < 3) throw new DomainError('Informe a descrição do item')
  assertCompany(state, input.companyId)
  if (!state.itemClasses.some(entry => entry.id === input.classId)) throw new DomainError('Classifique o item na árvore')
  if (!input.unit.trim()) throw new DomainError('Informe a unidade base')
  const serial = state.items.reduce((max, item) => Math.max(max, Number(item.code.match(/^RF-(\d{5})$/)?.[1] ?? 10000)), 10000) + 1
  const code = `RF-${serial}`
  const nature = natureOf(input.type)
  const at = now()
  const item: Item = {
    id: `it-${code.toLowerCase()}`, code, name, type: input.type, unit: input.unit.trim(), companyId: input.companyId,
    stock: 0, minimum: 0, location: nature === 'Bem' ? 'A definir' : '—', cost: 0,
    catalog: {
      ...blankCatalog(nature),
      ...typedBudget(input.type),
      classId: input.classId, lifecycle: 'Em criação ou revisão',
      createdAt: at, createdBy: actor, updatedAt: at, updatedBy: actor, version: 1,
      audit: [{ at, actor, version: 1, text: 'Produto criado. Não entra em pedido, compra ou produção até ser publicado.' }],
    },
  }
  state.items.unshift(item)
  log(state, 'Produtos', actor, `${code} criado em criação`, undefined, item.id)
  return item
}

export interface CorePatch {
  name: string
  type: ItemType
  unit: string
  classId: string
  companyId?: string
}

/** Na criação e na revisão todos os campos do núcleo mudam; a publicação registra o antes e depois. */
export function updateCore(state: ErpState, itemId: string, patch: CorePatch, actor: string, role: Role = 'Gestor') {
  const item = editTarget(state, itemId)
  const catalog = editable(item, role, 'nucleo')
  if (!patch.name.trim()) throw new DomainError('A descrição não pode ficar vazia')
  if (!state.itemClasses.some(entry => entry.id === patch.classId)) throw new DomainError('Escolha um nó da classificação')
  if (patch.type !== item.type && catalog.publishedVersion > 0) throw new DomainError('O tipo não muda depois da primeira publicação: ele define os blocos do cadastro e o tipo no Omie')
  const companyId = patch.companyId || item.companyId
  if (companyId && companyId !== item.companyId) assertCompany(state, companyId)
  const changes: Change[] = []
  track(changes, 'Descrição', item.name, patch.name.trim())
  track(changes, 'Tipo', ITEM_TYPE_LABEL[item.type], ITEM_TYPE_LABEL[patch.type])
  track(changes, 'Unidade base', item.unit, patch.unit.trim())
  track(changes, 'Classificação', classLabel(state, catalog.classId), classLabel(state, patch.classId))
  track(changes, 'Empresa', companyLabel(state, item.companyId), companyLabel(state, companyId))
  if (!changes.length) throw new DomainError('Nada mudou: altere algum campo antes de salvar')
  if (patch.type !== item.type) catalog.nature = natureOf(patch.type)
  item.name = patch.name.trim()
  item.type = patch.type
  item.unit = patch.unit.trim()
  item.companyId = companyId
  catalog.classId = patch.classId
  commit(catalog, actor, changes)
  log(state, 'Produtos', actor, `${item.code}: núcleo atualizado`, undefined, item.id)
}

export interface SuppliesPatch {
  budgetCategory: string
  patrimonial: boolean
}

/** Bloco Suprimentos: categoria de orçamento e patrimônio. Travado no produto em processo e no acabado. */
export function updateSupplies(state: ErpState, itemId: string, patch: SuppliesPatch, actor: string, role: Role = 'Gestor') {
  const item = editTarget(state, itemId)
  const catalog = editable(item, role, 'estoque')
  if (isBlockLocked(item, 'suprimentos')) throw new DomainError(`Suprimentos não se aplica a ${ITEM_TYPE_LABEL[item.type].toLowerCase()}`)
  if (patch.budgetCategory && !BUDGET_CATEGORIES.includes(patch.budgetCategory)) throw new DomainError('Escolha uma categoria de orçamento da lista')
  const changes: Change[] = []
  track(changes, 'Categoria de orçamento', catalog.budgetCategory, patch.budgetCategory)
  track(changes, 'Produto patrimoniado', yes(catalog.patrimonial), yes(patch.patrimonial))
  if (!changes.length) throw new DomainError('Nada mudou: altere algum campo antes de salvar')
  catalog.budgetCategory = patch.budgetCategory
  catalog.patrimonial = patch.patrimonial
  commit(catalog, actor, changes)
}

/** Entrada no roteiro: local de estoque de entrada e seriável. */
export function updateRoutingEntry(state: ErpState, itemId: string, patch: { entryLocation: string; serial: boolean }, actor: string, role: Role = 'Gestor') {
  const item = editTarget(state, itemId)
  const catalog = editable(item, role, 'manufatura')
  if (patch.entryLocation && !ENTRY_LOCATIONS.includes(patch.entryLocation)) throw new DomainError('Escolha o local de entrada da lista')
  const changes: Change[] = []
  track(changes, 'Local de estoque de entrada', catalog.entryLocation, patch.entryLocation)
  track(changes, 'Seriável', yes(catalog.serial), yes(patch.serial))
  if (!changes.length) throw new DomainError('Nada mudou: altere algum campo antes de salvar')
  catalog.entryLocation = patch.entryLocation
  catalog.serial = patch.serial
  commit(catalog, actor, changes)
}

export interface CommercialPatch {
  commercialName: string
  brand: string
  productLine: string
  categories: string[]
}

export function updateCommercial(state: ErpState, itemId: string, patch: CommercialPatch, actor: string, role: Role = 'Gestor') {
  const item = editTarget(state, itemId)
  const catalog = editable(item, role, 'comercial')
  const categories = [...new Set(patch.categories.map(entry => entry.trim()).filter(Boolean))]
  const changes: Change[] = []
  track(changes, 'Descrição comercial', catalog.commercialName, patch.commercialName.trim())
  track(changes, 'Marca', catalog.brand, patch.brand.trim())
  track(changes, 'Linha comercial', catalog.productLine, patch.productLine.trim())
  track(changes, 'Categorias', catalog.categories.join(', '), categories.join(', '))
  if (!changes.length) throw new DomainError('Nada mudou: altere algum campo antes de salvar')
  catalog.commercialName = patch.commercialName.trim()
  catalog.brand = patch.brand.trim()
  catalog.productLine = patch.productLine.trim()
  catalog.categories = categories
  commit(catalog, actor, changes)
}

/** O fiscal muda na criação e na revisão; a publicação marca o envio ao Omie da empresa do produto. */
export function updateFiscal(state: ErpState, itemId: string, patch: { ncm: string; cest: string; origin: string; gtinTax: string; exTipi: string }, actor: string, role: Role = 'Gestor') {
  const item = editTarget(state, itemId)
  const catalog = editable(item, role, 'fiscal')
  const ncm = patch.ncm.replace(/\D/g, '')
  if (ncm && !ncmInfo(ncm)) throw new DomainError('NCM não encontrado na tabela oficial')
  if (ncm && ncmInfo(ncm)!.st && !patch.cest.trim()) throw new DomainError('CEST obrigatório para NCM sujeito a substituição tributária')
  if (!FISCAL_ORIGINS.some(entry => entry.code === patch.origin)) throw new DomainError('Escolha a origem da mercadoria na lista')
  const gtinTax = patch.gtinTax.replace(/\D/g, '')
  if (gtinTax && !catalog.barcodes.some(entry => entry.code === gtinTax)) assertGtin(state, item, gtinTax, 'GTIN tributável')
  const exTipi = patch.exTipi.replace(/\D/g, '')
  if (exTipi && (!ncm || !/^\d{2,3}$/.test(exTipi))) throw new DomainError('Ex-TIPI tem 2 ou 3 dígitos e depende de um NCM')
  const changes: Change[] = []
  track(changes, 'NCM', catalog.ncm, ncm)
  track(changes, 'Ex-TIPI', catalog.exTipi, exTipi)
  track(changes, 'CEST', catalog.cest, patch.cest.trim())
  track(changes, 'Origem', catalog.origin, patch.origin)
  track(changes, 'GTIN tributável', catalog.gtinTax, gtinTax)
  if (!changes.length) throw new DomainError('Nada mudou: altere algum campo antes de salvar')
  catalog.ncm = ncm
  catalog.exTipi = exTipi
  catalog.cest = patch.cest.trim()
  catalog.origin = patch.origin
  catalog.gtinTax = gtinTax
  commit(catalog, actor, changes)
}

export interface StockPatch {
  location: string
  minimum: number
  leadTimeDays: number
  weightKg: number
  grossWeightKg: number
  lengthCm: number
  widthCm: number
  heightCm: number
  minLot: number
  lotMultiple: number
  lot: boolean
  expiry: boolean
  serial: boolean
  allowNegative: boolean
}

export function updateStockLayer(state: ErpState, itemId: string, patch: StockPatch, actor: string, role: Role = 'Gestor') {
  const live = findItem(state, itemId)
  const item = editTarget(state, itemId)
  if (!layersOf(item).includes('estoque')) throw new DomainError('Este tipo de item não tem camada de estoque')
  const catalog = editable(item, role, 'estoque')
  const numbers = [patch.minimum, patch.leadTimeDays, patch.weightKg, patch.grossWeightKg, patch.lengthCm, patch.widthCm, patch.heightCm, patch.minLot, patch.lotMultiple]
  if (numbers.some(value => !(value >= 0))) throw new DomainError('Valores não podem ser negativos')
  if (patch.minLot > 0 && patch.lotMultiple > 0 && patch.minLot < patch.lotMultiple) throw new DomainError('O lote mínimo não pode ser menor que o múltiplo de compra')
  const weighed = [patch.weightKg !== catalog.weightKg, patch.grossWeightKg !== catalog.grossWeightKg, patch.lengthCm !== catalog.lengthCm, patch.widthCm !== catalog.widthCm, patch.heightCm !== catalog.heightCm]
  if (isBlockLocked(item, 'peso') && weighed.some(Boolean)) throw new DomainError(`Peso e dimensões não se aplicam a ${ITEM_TYPE_LABEL[item.type].toLowerCase()}`)
  if (patch.grossWeightKg > 0 && patch.weightKg > patch.grossWeightKg) throw new DomainError('O peso bruto não pode ser menor que o peso líquido')
  const controlled = patch.lot || patch.expiry
  if (!controlled && live.lots?.some(lot => lot.quantity > 0)) throw new DomainError('Há lotes com saldo. Consuma ou ajuste antes de desligar o controle de lote')
  const changes: Change[] = []
  track(changes, 'Endereço', item.location, patch.location.trim())
  track(changes, 'Estoque mínimo', String(item.minimum), String(patch.minimum))
  track(changes, 'Lead time', String(item.leadTimeDays ?? 0), String(patch.leadTimeDays))
  track(changes, 'Peso líquido', String(catalog.weightKg), String(patch.weightKg))
  track(changes, 'Peso bruto', String(catalog.grossWeightKg), String(patch.grossWeightKg))
  track(changes, 'Dimensões (A × L × P)', `${catalog.heightCm} × ${catalog.widthCm} × ${catalog.lengthCm} cm`, `${patch.heightCm} × ${patch.widthCm} × ${patch.lengthCm} cm`)
  track(changes, 'Lote mínimo', String(catalog.minLot), String(patch.minLot))
  track(changes, 'Múltiplo de compra', String(catalog.lotMultiple), String(patch.lotMultiple))
  track(changes, 'Controla lote', yes(catalog.lot), yes(patch.lot))
  track(changes, 'Controla validade', yes(catalog.expiry), yes(patch.expiry))
  track(changes, 'Controla serial', yes(catalog.serial), yes(patch.serial))
  track(changes, 'Permite negativo', yes(catalog.allowNegative), yes(patch.allowNegative))
  if (!changes.length) throw new DomainError('Nada mudou: altere algum campo antes de salvar')
  item.location = patch.location.trim() || item.location
  item.minimum = patch.minimum
  item.leadTimeDays = patch.leadTimeDays
  catalog.weightKg = patch.weightKg
  catalog.grossWeightKg = patch.grossWeightKg
  catalog.lengthCm = patch.lengthCm
  catalog.widthCm = patch.widthCm
  catalog.heightCm = patch.heightCm
  catalog.minLot = patch.minLot
  catalog.lotMultiple = patch.lotMultiple
  if (controlled && !live.lots?.length && live.stock > 0) {
    live.lots = [{ code: 'L-SALDO', quantity: live.stock, receivedAt: now(), expiry: patch.expiry ? addDays(today(), 90) : undefined }]
  }
  catalog.lot = patch.lot
  catalog.expiry = patch.expiry
  catalog.serial = patch.serial
  catalog.allowNegative = patch.allowNegative
  commit(catalog, actor, changes)
}

export function updateBranch(state: ErpState, itemId: string, branch: string, patch: Omit<BranchStock, 'branch'>, actor: string, role: Role = 'Gestor') {
  const item = editTarget(state, itemId)
  const catalog = editable(item, role, 'estoque')
  if (!BRANCHES.includes(branch)) throw new DomainError('Filial desconhecida')
  const current = catalog.branches.find(entry => entry.branch === branch) ?? { branch, enabled: false, location: '', minimum: 0 }
  if (patch.enabled && !patch.location.trim()) throw new DomainError('Informe o endereço na filial')
  const changes: Change[] = []
  track(changes, `${branch} · habilitado`, yes(current.enabled), yes(patch.enabled))
  track(changes, `${branch} · endereço`, current.location, patch.location.trim())
  track(changes, `${branch} · mínimo`, String(current.minimum), String(patch.minimum))
  if (!changes.length) throw new DomainError('Nada mudou: altere algum campo antes de salvar')
  catalog.branches = [...catalog.branches.filter(entry => entry.branch !== branch), { branch, ...patch, location: patch.location.trim() }]
  commit(catalog, actor, changes)
}

/* ---------- Unidades ---------- */

export function addConversion(state: ErpState, itemId: string, conversion: UnitConversion, actor: string, role: Role = 'Gestor') {
  const item = editTarget(state, itemId)
  if (!layersOf(item).includes('unidades')) throw new DomainError('Este tipo de item não tem conversão de unidades')
  const catalog = editable(item, role, 'unidades')
  const problem = conversionIssue(item, conversion, catalog.conversions)
  if (problem) throw new DomainError(problem)
  catalog.conversions.push({ unit: conversion.unit.trim(), factor: conversion.factor, context: conversion.context })
  commit(catalog, actor, [{ field: 'Conversão', from: '', to: `${conversion.context}: 1 ${conversion.unit.trim()} = ${conversion.factor} ${item.unit}` }])
}

export function removeConversion(state: ErpState, itemId: string, index: number, actor: string, role: Role = 'Gestor') {
  const item = editTarget(state, itemId)
  const catalog = editable(item, role, 'unidades')
  const [removed] = catalog.conversions.splice(index, 1)
  if (!removed) throw new DomainError('Conversão não encontrada')
  commit(catalog, actor, [{ field: 'Conversão', from: `${removed.context}: 1 ${removed.unit} = ${removed.factor} ${item.unit}`, to: '' }])
}

/** Converte só entre a unidade base e uma alternativa. Alternativa → alternativa é cadeia e é recusada. */
export function convertQuantity(item: Item, quantity: number, from: string, to: string, context?: UnitContext) {
  if (from === to) return quantity
  const catalog = catalogOf(item)
  if (from !== item.unit && to !== item.unit) throw new DomainError('Conversão em cadeia não é permitida: converta pela unidade base')
  const alternative = from === item.unit ? to : from
  const conversion = catalog.conversions.find(entry => entry.unit === alternative && (!context || entry.context === context))
  if (!conversion) throw new DomainError(`Sem fator de ${alternative} para ${item.unit}${context ? ` no contexto ${context}` : ''}`)
  return from === item.unit ? quantity / conversion.factor : quantity * conversion.factor
}

/** O que impede inativar: saldo e qualquer documento em aberto. */
export function openPendencies(state: ErpState, itemId: string): string[] {
  const item = findItem(state, itemId)
  const list: string[] = []
  if (item.stock > 0) list.push(`Saldo de ${item.stock} ${item.unit}`)
  const ops = state.productionOrders.filter(op => op.status !== 'Concluída' && (op.itemId === itemId || op.materials.some(line => line.itemId === itemId)))
  if (ops.length) list.push(`${ops.length} ordem(ns) de produção em aberto`)
  const requisitions = state.requisitions.filter(req => req.itemId === itemId && req.status !== 'Recebida')
  if (requisitions.length) list.push(`${requisitions.length} requisição(ões) de compra em aberto`)
  const orders = state.purchaseOrders.filter(order => order.itemId === itemId && order.status !== 'Recebido' && order.status !== 'Cancelado')
  if (orders.length) list.push(`${orders.length} pedido(s) de compra em aberto`)
  const demands = state.demands.filter(demand => demand.itemId === itemId && (demand.status === 'Aberta' || demand.status === 'Em atendimento'))
  if (demands.length) list.push(`${demands.length} demanda(s) em aberto`)
  const proposals = state.proposals.filter(proposal => (proposal.status === 'Rascunho' || proposal.status === 'Enviada') && proposal.lines.some(line => line.itemId === itemId))
  if (proposals.length) list.push(`${proposals.length} proposta(s) em aberto`)
  const sales = state.salesOrders.filter(order => order.shipment?.status !== 'Expedido' && order.shipment?.status !== 'Faturado' && (order.itemId === itemId || order.lines?.some(line => line.itemId === itemId)))
  if (sales.length) list.push(`${sales.length} pedido(s) de venda não expedidos`)
  const parents = state.items.filter(entry => entry.id !== itemId && inUse(entry.catalog?.lifecycle ?? '') && entry.bom?.some(line => line.itemId === itemId))
  if (parents.length) list.push(`Componente da estrutura vigente de ${parents.map(entry => entry.code).join(', ')}`)
  return list
}

export type ItemUsage = { sellable: boolean; purchasable: boolean; stockable: boolean; manufacturable: boolean; assetizable: boolean }

/** Indicadores de uso. Sem cadastro próprio, saem do tipo. */
export function usageOf(item: Item): ItemUsage {
  const saved = item.behaviors
  if (saved) return { sellable: saved.sellable, purchasable: saved.purchasable, stockable: saved.stockable, manufacturable: saved.manufacturable, assetizable: saved.assetizable }
  const type = item.type
  return {
    sellable: type === '00' || type === '04',
    purchasable: ['00', '01', '02', '07', '08'].includes(type),
    stockable: !isKitVirtual(item),
    manufacturable: ['03', '04', '06'].includes(type) && !isKitVirtual(item),
    assetizable: type === '08',
  }
}

export function setItemUsage(state: ErpState, itemId: string, usage: ItemUsage, actor: string, role: Role = 'Gestor') {
  const item = editTarget(state, itemId)
  const catalog = editable(item, role, 'nucleo')
  item.behaviors = { ...usage }
  commit(catalog, actor, [{ field: 'Indicadores de uso', from: '', to: Object.entries(usage).filter(([, on]) => on).map(([key]) => key).join(', ') }])
}

/** Onde o item já foi usado. Item nunca referenciado pode ser apagado de verdade. */
export function references(state: ErpState, itemId: string): string[] {
  const list: string[] = []
  const add = (count: number, label: string) => { if (count) list.push(`${count} ${label}`) }
  add(state.items.filter(entry => entry.bom?.some(line => line.itemId === itemId)).length, 'estrutura(s) vigente(s)')
  add(state.productRevisions.filter(entry => entry.itemId !== itemId && entry.lines?.some(line => line.itemId === itemId)).length, 'versão(ões) de estrutura')
  add(state.productionOrders.filter(op => op.itemId === itemId || op.materials.some(line => line.itemId === itemId)).length, 'ordem(ns) de produção')
  add(state.requisitions.filter(req => req.itemId === itemId).length, 'requisição(ões)')
  add(state.purchaseOrders.filter(order => order.itemId === itemId).length, 'pedido(s) de compra')
  add(state.demands.filter(demand => demand.itemId === itemId).length, 'demanda(s)')
  add(state.movements.filter(movement => movement.itemId === itemId).length, 'movimentação(ões) de estoque')
  add(state.salesOrders.filter(order => order.itemId === itemId || order.lines?.some(line => line.itemId === itemId)).length, 'pedido(s) de venda')
  add(state.proposals.filter(proposal => proposal.lines.some(line => line.itemId === itemId)).length, 'proposta(s)')
  add(state.opportunities.filter(entry => entry.itemIds?.includes(itemId)).length, 'oportunidade(s)')
  add(state.technicalServiceOrders.filter(entry => entry.parts?.some(part => part.itemId === itemId) || entry.usedItemIds.includes(itemId)).length, 'chamado(s) de assistência')
  add(state.projects.filter(project => project.itemId === itemId).length, 'projeto(s)')
  return list
}

export function deleteItem(state: ErpState, itemId: string, reason: string, actor: string, role: Role = 'Gestor') {
  const item = findItem(state, itemId)
  const catalog = guard(item, role, 'ciclo')
  const neverPublished = catalog.lifecycle === 'Em criação ou revisão' && !catalog.publishedVersion
  if (!neverPublished && catalog.lifecycle !== 'Inativo') throw new DomainError('Só produto em criação (nunca publicado) ou inativo pode ser excluído')
  if (item.draft) throw new DomainError('Descarte a revisão aberta antes de excluir')
  if (!reason.trim()) throw new DomainError('Informe o motivo da exclusão')
  if (item.stock > 0) throw new DomainError('Item com saldo não pode ser excluído')
  const refs = references(state, itemId)
  if (!refs.length) {
    state.items = state.items.filter(entry => entry.id !== itemId)
    state.productRevisions = state.productRevisions.filter(entry => entry.itemId !== itemId)
    log(state, 'Produtos', actor, `${item.code} apagado (nunca foi usado): ${reason.trim()}`)
    return 'física' as const
  }
  catalog.deletedAt = now()
  catalog.deletedBy = actor
  commit(catalog, actor, [{ field: 'Exclusão lógica', from: '', to: refs.join(', '), reason: reason.trim() }])
  log(state, 'Produtos', actor, `${item.code} excluído logicamente: ${reason.trim()}`, undefined, item.id)
  return 'lógica' as const
}

export function restoreItem(state: ErpState, itemId: string, actor: string, role: Role = 'Gestor') {
  const item = findItem(state, itemId)
  const catalog = ensure(item)
  if (!hasFullAccess(role)) throw new DomainError('Só a gestão do cadastro restaura itens excluídos')
  if (!catalog.deletedAt) throw new DomainError('O item não está excluído')
  catalog.deletedAt = undefined
  catalog.deletedBy = undefined
  commit(catalog, actor, [{ field: 'Exclusão lógica', from: 'Excluído', to: 'Restaurado' }])
}

/* ---------- Revisão do produto publicado ---------- */

/**
 * Abre a revisão: uma cópia do cadastro inteiro volta a "Em criação ou revisão" a partir da versão publicada,
 * que continua valendo até a próxima publicação. Produto inativo também é revisado; a publicação o reativa.
 * Com a revisão já aberta, devolve a mesma.
 */
export function openItemRevision(state: ErpState, itemId: string, actor: string, role: Role = 'Gestor', origin?: RevisionOrigin, layer: CatalogLayer = 'ciclo') {
  const item = findItem(state, itemId)
  const catalog = guard(item, role, layer)
  if (catalog.lifecycle === 'Em criação ou revisão') throw new DomainError(`${item.code} ainda está em criação: edite o cadastro direto`)
  if (item.draft) {
    if (origin && !item.draft.catalog?.revisionOrigin) item.draft.catalog!.revisionOrigin = origin
    return item.draft
  }
  commit(catalog, actor, [{ field: 'Revisão', from: '', to: `Aberta a partir da v${catalog.publishedVersion}${origin ? ` (${origin.id})` : ''}` }])
  const { draft: _ignored, ...published } = item
  void _ignored
  const draft = JSON.parse(JSON.stringify(published)) as Item
  draft.catalog!.lifecycle = 'Em criação ou revisão'
  draft.catalog!.revisionOrigin = origin
  item.draft = draft
  if (needsStructure(item) && !isBlockLocked(item, 'estrutura') && canEdit(role, 'manufatura') && !state.productRevisions.some(entry => entry.itemId === itemId && entry.status === 'Rascunho')) {
    openBomVersion(state, itemId, origin ? `${origin.id} · revisão do produto` : 'Revisão do produto', actor, role)
  }
  log(state, 'Produtos', actor, `${item.code}: revisão aberta a partir da v${catalog.publishedVersion}`, undefined, item.id)
  return draft
}

/** Descarta a revisão aberta e o rascunho de estrutura dela. A versão publicada segue como estava. */
export function discardItemRevision(state: ErpState, itemId: string, actor: string, role: Role = 'Gestor') {
  const item = findItem(state, itemId)
  const catalog = guard(item, role, 'ciclo')
  if (!item.draft) throw new DomainError('Não há revisão aberta neste produto')
  item.draft = undefined
  state.productRevisions = state.productRevisions.filter(entry => !(entry.itemId === itemId && entry.status === 'Rascunho'))
  commit(catalog, actor, [{ field: 'Revisão', from: 'Aberta', to: 'Descartada' }])
  log(state, 'Produtos', actor, `${item.code}: revisão descartada`, undefined, item.id)
}

/* ---------- Versões de estrutura ---------- */

/** Rascunho da estrutura e do roteiro. Nasce da vigente e é liberado junto com a publicação do produto. */
export function openBomVersion(state: ErpState, itemId: string, notes: string, actor: string, role: Role = 'Gestor') {
  const item = findItem(state, itemId)
  const target = editTarget(state, itemId)
  if (!layersOf(target).includes('manufatura') || isBlockLocked(target, 'estrutura')) throw new DomainError('Este tipo de item não tem estrutura')
  editable(target, role, 'manufatura')
  if (state.productRevisions.some(entry => entry.itemId === itemId && entry.status === 'Rascunho')) throw new DomainError('Já existe uma versão em rascunho. Publique o produto ou descarte antes')
  const codes = state.productRevisions.filter(entry => entry.itemId === itemId).map(entry => entry.code)
  const last = [...codes, item.revision ?? ''].filter(Boolean).sort().pop()
  const code = last ? String.fromCharCode(last.charCodeAt(0) + 1) : 'A'
  const revision: ProductRevision = {
    id: `rev-${itemId}-${code.toLowerCase()}-${nextId(state, 'RV').split('-')[1]}`, itemId, code, status: 'Rascunho', createdAt: now(), createdBy: actor,
    notes: notes.trim() || 'Alteração controlada da estrutura', lines: (item.bom ?? []).map(line => ({ ...line })),
    kitServices: item.kitServices?.map(line => ({ ...line })),
    routing: hasRouting(item) ? (item.routing ?? []).map(step => ({ ...step, instructions: [...step.instructions] })) : undefined,
  }
  state.productRevisions.unshift(revision)
  log(state, 'Engenharia', actor, `${item.code}: versão ${code} aberta`, undefined, item.id)
  return revision
}

export function setBomLine(state: ErpState, revisionId: string, componentId: string, quantity: number, actor: string, role: Role = 'Gestor', loss?: number) {
  const revision = draftRevision(state, revisionId)
  const item = findItem(state, revision.itemId)
  editable(editTarget(state, item.id), role, 'manufatura')
  if (!(quantity > 0)) throw new DomainError('A quantidade tem de ser maior que zero')
  if (loss !== undefined && !(loss >= 0 && loss < 100)) throw new DomainError('A perda prevista fica entre 0 e 99%')
  const component = findItem(state, componentId)
  if (component.id === item.id) throw new DomainError('O item não pode ser componente de si mesmo')
  if (containsInTree(state, component.id, item.id)) throw new DomainError(`${component.code} já usa ${item.code} na estrutura: isso criaria um ciclo`)
  if (!inUse(catalogOf(component).lifecycle)) throw new DomainError(`${component.code} está ${situationLabel(component).toLowerCase()}: só produto Ativo entra em estrutura`)
  if (catalogOf(component).nature === 'Serviço' || catalogOf(component).nature === 'Imobilizado') throw new DomainError('Serviço e imobilizado não entram em estrutura')
  revision.lines ??= []
  const line = revision.lines.find(entry => entry.itemId === componentId)
  if (line) {
    line.quantity = quantity
    if (loss !== undefined) line.loss = loss || undefined
  } else revision.lines.push({ itemId: componentId, quantity, loss: loss || undefined })
  void actor
}

/**
 * Serviço do banco de serviços na composição do kit virtual. Só o kit virtual recebe serviço; produto acabado
 * estocado continua com o serviço no roteiro. O serviço precisa estar ativo e liberado para venda.
 */
export function setKitService(state: ErpState, revisionId: string, serviceId: string, quantity: number, actor: string, role: Role = 'Gestor') {
  const revision = draftRevision(state, revisionId)
  const item = findItem(state, revision.itemId)
  editable(editTarget(state, item.id), role, 'manufatura')
  if (!isKitVirtual(editTarget(state, item.id))) throw new DomainError('Serviço só entra na composição de kit virtual. No produto fabricado, o serviço vai no roteiro')
  if (!(quantity > 0)) throw new DomainError('A quantidade tem de ser maior que zero')
  const service = state.services.find(entry => entry.id === serviceId)
  if (!service || service.deletedAt) throw new DomainError('Serviço não encontrado no banco de serviços')
  if (service.status !== 'Ativo') throw new DomainError(`${service.code} está inativo: só serviço ativo entra no kit`)
  if (!service.sellable) throw new DomainError(`${service.code} não está liberado para venda no banco de serviços`)
  revision.kitServices ??= []
  const line = revision.kitServices.find(entry => entry.serviceId === serviceId)
  if (line) line.quantity = quantity
  else revision.kitServices.push({ serviceId, quantity })
  void actor
}

export function removeKitService(state: ErpState, revisionId: string, serviceId: string, actor: string, role: Role = 'Gestor') {
  const revision = draftRevision(state, revisionId)
  editable(editTarget(state, revision.itemId), role, 'manufatura')
  revision.kitServices = (revision.kitServices ?? []).filter(entry => entry.serviceId !== serviceId)
  void actor
}

export function removeBomLine(state: ErpState, revisionId: string, componentId: string, actor: string, role: Role = 'Gestor') {
  const revision = draftRevision(state, revisionId)
  editable(editTarget(state, revision.itemId), role, 'manufatura')
  revision.lines = (revision.lines ?? []).filter(entry => entry.itemId !== componentId)
  void actor
}

export function discardBomVersion(state: ErpState, revisionId: string, actor: string, role: Role = 'Gestor') {
  const revision = draftRevision(state, revisionId)
  const item = findItem(state, revision.itemId)
  editable(editTarget(state, item.id), role, 'manufatura')
  state.productRevisions = state.productRevisions.filter(entry => entry.id !== revisionId)
  log(state, 'Engenharia', actor, `${item.code}: versão ${revision.code} descartada`, undefined, item.id)
}

/* ---------- Carga inicial ---------- */

export function defaultCatalog(item: Pick<Item, 'id' | 'name' | 'type' | 'family'> & { unit?: string }): ItemCatalog {
  const nature = natureOf(item.type)
  const preset = PRESET[item.id] ?? {}
  const typed = typedDefaults(item.type)
  const at = '2026-08-01T12:00:00.000Z'
  const gtin = preset.gtin ?? ''
  const published = (preset.lifecycle ?? 'Ativo') !== 'Em criação ou revisão'
  return {
    ...blankCatalog(nature),
    ...typed,
    ...typedBudget(item.type),
    ...preset,
    barcodes: preset.barcodes ?? (gtin ? [{ code: gtin, kind: 'EAN-13', unit: item.unit ?? 'un', main: true }] : []),
    createdAt: at, createdBy: 'Carga inicial', updatedAt: at, updatedBy: 'Carga inicial', version: 1,
    conversions: preset.conversions ?? typed.conversions ?? [],
    branches: preset.branches ?? [],
    publishedVersion: preset.publishedVersion ?? (published ? 1 : 0),
    history: preset.history ?? (published ? [{ id: `hist-${item.id}-1`, at, actor: 'Carga inicial', version: 1, events: [{ label: 'Versão', before: '—', after: 'v1' }] }] : []),
    audit: preset.audit ?? [{ at, actor: 'Carga inicial', version: 1, text: 'Item incorporado ao cadastro único' }],
  }
}

/** Categoria de orçamento sugerida pelo tipo; o produto em processo e o acabado não têm suprimentos. */
function typedBudget(type: ItemType): Partial<ItemCatalog> {
  const category: Partial<Record<ItemType, string>> = {
    '00': 'Peças e componentes', '01': 'Matéria-prima', '02': 'Embalagem', '06': 'Peças e componentes', '07': 'Material de uso e consumo', '08': 'Ativo imobilizado',
  }
  return { budgetCategory: category[type] ?? '', patrimonial: type === '08' }
}

/** Caminho na árvore para os itens da carga inicial. */
export function seedPath(item: Pick<Item, 'id' | 'type' | 'family'>): string[] {
  const custom = SEED_PATH[item.id]
  if (custom) return custom
  if (item.id.startsWith('fe-')) return ['Ferramental', 'Moldes de injeção']
  if (item.id.startsWith('kf-') || item.id.startsWith('kt-')) return ['Kits', 'Venda']
  if (item.type === '04') return ['Produtos acabados', item.family === 'Lite' ? 'Linha Lite' : 'Linha Hard', item.family === 'Lite' ? 'Mesas' : 'Cases']
  if (item.type === '03' || item.type === '06') return ['Peças injetadas', 'Gabinete']
  if (item.type === '01') return ['Matérias-primas', 'Resinas', 'Termoplásticos']
  if (item.type === '02') return ['Embalagens', 'Expedição', 'Caixas']
  if (item.type === '00') return ['Mercadorias', 'Revenda']
  if (item.type === '07') return ['Uso e consumo']
  if (item.type === '08') return ['Patrimônio', 'Logística']
  return ['Componentes', 'Diversos']
}

const SEED_PATH: Record<string, string[]> = {
  'mp-abs': ['Matérias-primas', 'Resinas', 'Termoplásticos', 'ABS'],
  'mp-abs-cinza': ['Matérias-primas', 'Resinas', 'Termoplásticos', 'ABS'],
  'mp-tpu': ['Matérias-primas', 'Resinas', 'Elastômeros', 'TPU'],
  'mp-pc': ['Matérias-primas', 'Resinas', 'Termoplásticos', 'Policarbonato'],
  'cp-cabo': ['Componentes', 'Elétricos', 'Cabos'],
  'cp-placa': ['Componentes', 'Elétricos', 'Placas'],
  'cp-pelic': ['Componentes', 'Proteção', 'Vidros'],
  'cp-pelic-11': ['Componentes', 'Proteção', 'Vidros'],
  'cp-paraf': ['Componentes', 'Fixação', 'Parafusos'],
  'cp-alca': ['Componentes', 'Acessórios', 'Têxtil'],
  'cp-suporte': ['Componentes', 'Acessórios', 'Suportes'],
  'se-mold-a11': ['Peças injetadas', 'Gabinete', 'Molduras'],
  'se-mold-s9': ['Peças injetadas', 'Gabinete', 'Molduras'],
  'se-tampa-a11': ['Peças injetadas', 'Gabinete', 'Tampas'],
  'se-tampa-s9': ['Peças injetadas', 'Gabinete', 'Tampas'],
  'se-bump-a11': ['Peças injetadas', 'Proteção', 'Bumpers'],
  'se-base-lite': ['Peças injetadas', 'Estruturas', 'Bases'],
}

function typedDefaults(type: ItemType): Partial<ItemCatalog> {
  if (type === '04') return { ncm: '39269090', cest: '28.061.00', weightKg: 0.8, grossWeightKg: 0.95, entryLocation: 'Estoque de expedição' }
  if (type === '03' || type === '06') return { ncm: '39269090', cest: '28.061.00', lot: true, entryLocation: 'Estoque de produção' }
  if (type === '01') return { ncm: '39033090', lot: true, conversions: [{ unit: 'saco', factor: 25, context: 'Compra' }] }
  if (type === '00') return { ncm: '85444200' }
  if (type === '02') return { ncm: '48191000', conversions: [{ unit: 'fardo', factor: 20, context: 'Compra' }] }
  if (type === '07') return { ncm: '40151900' }
  if (type === '08') return { ncm: '84807100' }
  return {}
}

const PRESET: Record<string, Partial<ItemCatalog>> = {
  'mp-abs': {
    ncm: '39033090', branches: [{ branch: 'Filial · Itabira', enabled: true, location: 'Galpão 2 / R-04', minimum: 50 }],
    homologation: { supplier: 'Resinas do Vale', status: 'Homologado', reference: 'HOM-MP-ABS', validUntil: '2027-03-31', tests: 'Tração e fluidez, laudo P&D PD-118' },
  },
  'mp-tpu': { ncm: '39095019', expiry: true },
  'mp-pc': { ncm: '39074090' },
  'cp-cabo': { ncm: '85444200', cest: '12.001.00' },
  'cp-placa': { ncm: '85423190', cest: '21.045.00', serial: true },
  'cp-pelic': { ncm: '70071900' },
  'cp-paraf': { ncm: '73181500', conversions: [{ unit: 'cento', factor: 100, context: 'Compra' }, { unit: 'milheiro', factor: 1000, context: 'Compra' }, { unit: 'kit8', factor: 8, context: 'Produção' }] },
  'cp-alca': { ncm: '63079090' },
  'cp-suporte': { ncm: '83024200' },
  'pa-a11-ext': { commercialName: 'Case Extreme para Samsung Tab A11', gtin: withCheckDigit('789123450001'), weightKg: 0.86, branches: [{ branch: 'Filial · Vitória', enabled: true, location: 'Showroom', minimum: 10 }] },
  'pa-a11-imp': { commercialName: 'Case Impact para Samsung Tab A11', gtin: withCheckDigit('789123450002'), weightKg: 0.62 },
  'pa-s9-min': { commercialName: 'Case Mining para Galaxy Tab S9 FE', ncm: '', cest: '', gtin: '' },
  'pa-lite-ipad': { commercialName: 'Mesa Lite para iPad 10ª geração', gtin: withCheckDigit('789123450004'), weightKg: 1.4 },
  'cst040435': { commercialName: 'Case Impact Parafusada para Samsung Tab A11 SM-X133', ncm: '42029200', weightKg: 0.64 },
  'bse040021': { commercialName: 'Base Adesiva Tamanho C', ncm: '39269090', weightKg: 0.12 },
  'mp-abs-cinza': {
    lifecycle: 'Em criação ou revisão', ncm: '', conversions: [],
    audit: [{ at: '2026-10-16T11:00:00.000Z', actor: 'Eduardo Freitas', version: 1, text: 'Cadastro em criação para a resina cinza. Ainda não entra em compra nem em produção.' }],
  },
  'cp-pelic-11': {
    lifecycle: 'Em criação ou revisão', ncm: '70071900',
    audit: [{ at: '2026-10-17T15:00:00.000Z', actor: 'Eduardo Freitas', version: 2, text: 'Cadastro quase completo: falta a categoria de orçamento.' }],
  },
  'kt-vitrine': { nature: 'Kit virtual', lifecycle: 'Em criação ou revisão', commercialName: 'Kit vitrine Impact + película' },
  'kf-frota': { commercialName: 'Kit frota Impact (5 cases)', gtin: withCheckDigit('789123450006') },
  'im-rack': {
    ncm: '94032090',
    lifecycle: 'Inativo',
    publishedVersion: 2,
    history: [
      {
        id: 'hist-im-rack-2', at: '2026-09-12T11:00:00.000Z', actor: 'Patrícia Melo',
        events: [{ label: 'Status', before: 'Ativo', after: 'Inativo' }, { label: 'Justificativa da inativação', before: '—', after: 'Rack retirado de uso; substituído pelo carrinho da expedição.' }],
      },
      { id: 'hist-im-rack-1', at: '2026-08-01T12:00:00.000Z', actor: 'Carga inicial', version: 2, events: [{ label: 'Versão', before: 'v1', after: 'v2' }, { label: 'Categoria de orçamento', before: '—', after: 'Ativo imobilizado' }] },
    ],
    audit: [{ at: '2026-09-12T11:00:00.000Z', actor: 'Patrícia Melo', version: 2, text: 'Rack retirado de uso. O saldo que restou fica no histórico.' }],
  },
}

export function blankCatalog(nature: ItemNature): ItemCatalog {
  return {
    nature, classId: '', lifecycle: 'Ativo', version: 1, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '',
    ncm: '', cest: '', origin: '0', cClassTrib: '000001', exTipi: '', benefits: [], reform: [],
    gtin: '', gtinTax: '', barcodes: [], commercialName: '', brand: '', productLine: '', categories: [], prices: [],
    lot: false, expiry: false, serial: false, allowNegative: false, weightKg: 0, grossWeightKg: 0, lengthCm: 0, widthCm: 0, heightCm: 0,
    budgetCategory: '', patrimonial: false, entryLocation: '', inspectionSteps: [], publishedVersion: 0, history: [],
    minLot: 0, lotMultiple: 0, productionLeadDays: 0, costs: [], media: [], projectLinks: [], attributes: {},
    branches: [], conversions: [], audit: [],
  }
}

/* ---------- Apoio ---------- */

export interface Change { field: string; from: string; to: string; reason?: string }

export function track(changes: Change[], field: string, from: string, to: string) {
  if (from !== to) changes.push({ field, from, to })
}

const yes = (value: boolean) => (value ? 'Sim' : 'Não')

/** Toda gravação sobe a versão do registro e deixa uma linha por campo alterado. */
export function commit(catalog: ItemCatalog, actor: string, changes: Change[]) {
  const at = now()
  catalog.version += 1
  catalog.updatedAt = at
  catalog.updatedBy = actor
  for (const change of changes.reverse()) {
    catalog.audit.unshift({
      at, actor, version: catalog.version, field: change.field, from: change.from, to: change.to, reason: change.reason,
      text: `${change.field}: ${change.from || 'vazio'} → ${change.to || 'vazio'}`,
    })
  }
}

/** Permissão sobre a camada, sem olhar a situação: envio ao Omie, exclusão e decisões do ciclo. */
export function guard(item: Item, role: Role, layer: CatalogLayer) {
  const catalog = ensure(item)
  if (catalog.deletedAt) throw new DomainError('Item excluído não pode ser alterado')
  if (!canEdit(role, layer)) throw new DomainError(`O perfil ${role} não altera ${LAYER_LABEL[layer].toLowerCase()}. Quem altera: ${editorsLabel(layer)}`)
  return catalog
}

/** O cadastro só muda em criação ou revisão. A versão publicada continua valendo até a próxima publicação. */
export function editable(item: Item, role: Role, layer: CatalogLayer) {
  const catalog = guard(item, role, layer)
  if (catalog.lifecycle !== 'Em criação ou revisão') {
    throw new DomainError(`${item.code} está ${catalog.lifecycle.toLowerCase()}: abra uma revisão para alterar o cadastro`)
  }
  return catalog
}

/** O que a tela edita: a revisão aberta do produto publicado ou o próprio produto em criação. */
export function editTarget(state: ErpState, itemId: string) {
  const item = findItem(state, itemId)
  return item.draft ?? item
}

function draftRevision(state: ErpState, revisionId: string) {
  const revision = state.productRevisions.find(entry => entry.id === revisionId)
  if (!revision) throw new DomainError('Versão não encontrada')
  if (revision.status !== 'Rascunho') throw new DomainError('Só versão em rascunho pode ser alterada. A liberada fica preservada')
  return revision
}

function containsInTree(state: ErpState, rootId: string, targetId: string, guard = 0): boolean {
  if (guard > 20) return false
  const root = state.items.find(entry => entry.id === rootId)
  return (root?.bom ?? []).some(line => line.itemId === targetId || containsInTree(state, line.itemId, targetId, guard + 1))
}

function conversionIssue(item: Item, conversion: UnitConversion, others: UnitConversion[]) {
  const unit = conversion.unit.trim()
  if (!unit) return 'Informe a unidade alternativa'
  if (unit.toLowerCase() === item.unit.toLowerCase()) return 'A unidade alternativa tem de ser diferente da unidade base'
  if (!(conversion.factor > 0)) return 'O fator de conversão tem de ser maior que zero'
  if (others.some(entry => entry.unit.toLowerCase() === unit.toLowerCase() && entry.context === conversion.context)) return 'Já existe essa unidade neste contexto'
  return ''
}

function ensure(item: Item) {
  item.catalog ??= defaultCatalog(item)
  return item.catalog
}

export function findItem(state: ErpState, itemId: string) {
  const item = state.items.find(entry => entry.id === itemId)
  if (!item) throw new DomainError('Item não encontrado')
  return item
}

function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}
