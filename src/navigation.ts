import type { Component } from 'vue'
export { moduleFeature } from './domain/access'
import {
  IconAdministracao, IconComercial, IconEngenharia, IconFabrica, IconFinancas, IconGestao, IconOperacoes,
  IconPatrimonio, IconPedido, IconPessoas, IconServicos, IconSuprimentos, IconTablet,
} from './icons/ds'
import {
  ArrowDownToLine, ArrowUpFromLine, Boxes, CalendarRange, ClipboardCheck, Cog, FileText,
  FolderKanban, Gauge, GraduationCap, Handshake, Headset, Landmark, Layers, ListChecks, PackageCheck, PackageSearch, Shield,
  ShoppingCart, Truck, Unplug, Users, Warehouse, Workflow,
} from 'lucide-vue-next'

export interface NavItem {
  label: string
  /** Ausente quando o atalho já está no mapa, mas a tela ainda não existe. */
  to?: string
  icon: Component
  /** Uma linha no mapa da área: o que a pessoa encontra ao abrir. */
  hint: string
  module?: string
  tour?: string
  /** Previsto na proposta. Aparece no cartão, sem navegação. */
  pending?: boolean
  /** Atalho do cartão na home. */
  home?: boolean
  /** Fora da barra de módulos. O atalho da home continua. */
  bar?: boolean
  /** Consulta que distingue duas portas da mesma tela. */
  query?: Record<string, string>
  /** Só a rota exata é do item; o que está abaixo dela pertence a outro. */
  exact?: boolean
  /** Outras rotas que ficam sob este item do menu. */
  also?: string[]
  /** Sub-abas com módulo próprio. O item aparece para quem abre o módulo dele ou o de uma sub-aba. */
  sections?: { to: string; module: string }[]
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export interface Area {
  id: string
  label: string
  description: string
  icon: Component
  /** Faixa da home. */
  band: 'cadeia' | 'apoio'
  groups: NavGroup[]
}

/** Módulos do sistema; fonte única para a home, os menus e o seletor de área. */
export const AREAS: Area[] = [
  {
    id: 'comercial', band: 'cadeia', label: 'Comercial', description: 'Do primeiro contato ao pedido fechado.', icon: IconComercial,
    groups: [
      { label: 'Comercial', items: [
        { label: 'Painel', to: '/crm', exact: true, also: ['/crm/faturamento', '/crm/canais', '/crm/equipe'], icon: Gauge, module: 'CRM', home: true, hint: 'Meta, faturamento, funil e o que pede atenção' },
        { label: 'CRM', to: '/crm/oportunidades', also: ['/crm/oportunidade'], icon: Users, module: 'CRM', home: true, hint: 'As oportunidades e as propostas' },
        { label: 'Pedidos', to: '/pedidos', icon: IconPedido, module: 'Vendas', home: true, hint: 'As propostas comerciais, da enviada até a nota' },
        { label: 'Clientes', to: '/clientes', icon: Handshake, module: 'Parceiros', home: true, hint: 'Quem compra da empresa. O cadastro é o mesmo dos fornecedores.' },      ] },
    ],
  },
  {
    id: 'engenharia', band: 'cadeia', label: 'Engenharia', description: 'O que fabricamos: produto, estrutura e evolução.', icon: IconEngenharia,
    groups: [
      { label: 'Engenharia', items: [
        {
          label: 'Estruturação', to: '/estruturacao', icon: Layers, module: 'Produtos', home: true, hint: 'Campos do produto e banco de serviços',
          sections: [{ to: '/estruturacao/servicos', module: 'Serviços' }],
        },
        { label: 'Produtos', to: '/produtos', icon: IconEngenharia, module: 'Produtos', home: true, hint: 'Catálogo, estrutura, roteiro e fiscal' },
        { label: 'Revisões', to: '/revisoes', icon: ClipboardCheck, module: 'Produtos', home: true, hint: 'Pedidos de revisão (PAP), registros e produtos em revisão' },
        { label: 'Projetos de P&D', to: '/pd', icon: FolderKanban, module: 'Projetos', home: true, bar: false, hint: 'Desenvolvimento de produto e item provisório' },
      ] },
    ],
  },
  {
    id: 'suprimentos', band: 'cadeia', label: 'Suprimentos', description: 'Da necessidade de material até o estoque.', icon: IconSuprimentos,
    groups: [{ label: 'Abastecimento', items: [
      { label: 'Fornecedores', to: '/parceiros', query: { origem: 'suprimentos' }, icon: Handshake, module: 'Parceiros', home: true, hint: 'Quem vende para a empresa. O cadastro é o mesmo dos clientes.' },
      { label: 'Requisições', to: '/demandas', icon: ListChecks, module: 'Demandas', home: true, hint: 'O que falta comprar ou fabricar' },
      { label: 'Compras', to: '/compras', icon: ShoppingCart, module: 'Compras', home: true, hint: 'Da cotação ao pedido de compra' },
      { label: 'Recebimento', to: '/recebimento', icon: PackageCheck, module: 'Recebimento', home: true, hint: 'Conferência do que chegou; só o aceito entra no saldo' },
      { label: 'Almoxarifado', to: '/estoque', icon: Warehouse, module: 'Almoxarifado', home: true, hint: 'Saldo, reserva e separação' },
    ] }],
  },
  {
    id: 'operacoes', band: 'cadeia', label: 'Operações', description: 'Planejar, produzir, inspecionar e despachar.', icon: IconOperacoes,
    groups: [
      { label: 'Operações', items: [
        { label: 'Painel', to: '/painel', icon: Gauge, module: 'Painel', home: true, hint: 'A fábrica neste momento' },
        { label: 'Planejamento', to: '/planejamento', also: ['/capacidade'], icon: CalendarRange, module: 'Planejamento', home: true, hint: 'Propostas, fábrica e capacidade' },
        { label: 'Qualidade', to: '/qualidade', icon: PackageCheck, module: 'Qualidade', home: true, hint: 'Inspeção inicial e final de cada OP' },
        { label: 'Expedição', to: '/expedicao', icon: Truck, module: 'Expedição', home: true, hint: 'Embalagem, coleta e saídas da semana' },
      ] },
      { label: 'Chão de fábrica', items: [
        { label: 'Fluxo do pedido', to: '/fluxo', icon: Workflow, module: 'Fluxo do pedido', bar: false, tour: 'nav-fluxo', hint: 'Do pedido à nota fiscal' },
        { label: 'Ordens de produção', to: '/ordens', icon: ClipboardCheck, module: 'Ordens de produção', bar: false, hint: 'O que vai ser fabricado' },
        { label: 'Necessidades', to: '/necessidades', icon: PackageSearch, module: 'Demandas', bar: false, hint: 'Material que a produção pede' },
        { label: 'Injeção', to: '/injecao', icon: IconFabrica, module: 'Injeção', bar: false, hint: 'Peças nas injetoras' },
        { label: 'Montagem', to: '/montagem', icon: Boxes, module: 'Montagem', bar: false, hint: 'Células de montagem' },
        { label: 'Apontamento', to: '/tablet', icon: IconTablet, bar: false, tour: 'nav-tablet', hint: 'Apontamento no chão de fábrica' },
        { label: 'Manutenção', to: '/manutencao', icon: IconServicos, module: 'Manutenção', bar: false, hint: 'Disponibilidade das máquinas' },
      ] },
    ],
  },
  {
    id: 'servicos', band: 'cadeia', label: 'Serviços e Contratos', description: 'O cliente depois da entrega: atendimento técnico, garantia e contratos de locação.', icon: IconServicos,
    groups: [{ label: 'Depois da entrega', items: [
      { label: 'Assistência técnica', to: '/assistencia', icon: Headset, module: 'Assistência Técnica', home: true, hint: 'Atendimento depois da entrega' },
      { label: 'Garantia', to: '/garantia', icon: Shield, module: 'Garantia', home: true, hint: 'Cobertura por pedido entregue' },
      { label: 'Contratos de locação', to: '/locacao', icon: FileText, module: 'Locação', home: true, hint: 'Da proposta ao retorno do bem' },
    ] }],
  },
  {
    id: 'pessoas', band: 'apoio', label: 'Pessoas', description: 'Quem faz a empresa funcionar.', icon: IconPessoas,
    groups: [{ label: 'Pessoas', items: [
      { label: 'Colaboradores', to: '/pessoas', icon: IconPessoas, module: 'Pessoas', home: true, hint: 'Quem trabalha na empresa' },
      { label: 'Cargos e funções', to: '/pessoas/cargos', icon: IconPessoas, module: 'Pessoas', home: true, bar: false, hint: 'O catálogo do trabalho' },
      { label: 'Treinamentos', to: '/pessoas/treinamentos', icon: GraduationCap, module: 'Treinamentos', home: true, hint: 'Formação, validade e reciclagem' },
    ] }],
  },
  {
    id: 'patrimonio', band: 'apoio', label: 'Patrimônio', description: 'Bens da empresa: da aquisição à baixa.', icon: IconPatrimonio,
    groups: [{ label: 'Bens', items: [
      { label: 'Bens e equipamentos', to: '/ativos', icon: IconPatrimonio, module: 'Ativos', home: true, hint: 'Patrimônio acompanhado pela manutenção' },
      { label: 'Movimentações', to: '/patrimonio/movimentacoes', icon: Truck, module: 'Patrimônio', home: true, hint: 'Transferência, manutenção e baixa do bem' },
      { label: 'Inventário', to: '/patrimonio/inventario', icon: ClipboardCheck, module: 'Patrimônio', home: true, hint: 'Contagem patrimonial por instalação' },
      { label: 'Instalações e depreciação', to: '/patrimonio/instalacoes', icon: Landmark, module: 'Patrimônio', home: true, hint: 'Onde os bens ficam e os parâmetros de depreciação' },
    ] }],
  },
  {
    id: 'financas', band: 'apoio', label: 'Finanças', description: 'Orçamento por setor e resultado. Banco e contabilidade no Omie.', icon: IconFinancas,
    groups: [
      { label: 'Resultado', items: [
        { label: 'Orçamento anual', to: '/orcamentos', icon: IconFinancas, module: 'Orçamentos', home: true, hint: 'Teto e o que já foi consumido' },
        { label: 'DRE', to: '/dre', icon: Landmark, module: 'DRE', home: true, hint: 'Resultado por setor utilizador' },
      ] },
      { label: 'Títulos', items: [
        { label: 'Contas a pagar', to: '/contas-pagar', icon: ArrowUpFromLine, module: 'Orçamentos', home: true, hint: 'Compromissos a pagar' },
        { label: 'Contas a receber', to: '/contas-receber', icon: ArrowDownToLine, module: 'Orçamentos', home: true, hint: 'Títulos a receber' },
      ] },
    ],
  },
  {
    id: 'gestao', band: 'apoio', label: 'Gestão', description: 'Acompanhar e decidir.', icon: IconGestao,
    groups: [{ label: 'Gestão', items: [
      { label: 'Indicadores', to: '/indicadores', icon: IconGestao, module: 'Indicadores', home: true, hint: 'Números da operação' },
      { label: 'Projetos corporativos', to: '/projetos', icon: FolderKanban, module: 'Projetos', home: true, hint: 'Iniciativas e prazos da empresa' },
    ] }],
  },
  {
    id: 'administracao', band: 'apoio', label: 'Administração do sistema', description: 'Configuração do Thalamus.', icon: IconAdministracao,
    groups: [{ label: 'Sistema', items: [
      { label: 'Usuários e permissões', to: '/organizacao', icon: IconAdministracao, module: 'Organização', home: true, hint: 'Perfis e o que cada um pode fazer' },
      { label: 'Cadastros gerais', to: '/cadastros', icon: Cog, module: 'Cadastros gerais', home: true, hint: 'Unidades, moedas, condições de pagamento e motivos' },
      { label: 'Postos e centros de custo', to: '/postos', icon: Cog, module: 'Postos', home: true, hint: 'Máquinas, células e capacidade' },
      { label: 'Integração Omie', to: '/integracao', icon: Unplug, module: 'Integração Omie', home: true, hint: 'O que entrou e o que falhou' },
    ] }],
  },
]

export const NAVIGATION: NavGroup[] = AREAS.flatMap(area => area.groups)

export const ROUTE_MODULE: Record<string, string | undefined> = Object.fromEntries(
  NAVIGATION.flatMap(group => group.items).flatMap(item => [
    ...(item.to ? [[item.to, item.module]] : []),
    ...(item.sections ?? []).map(section => [section.to, section.module]),
  ]),
)

/** O perfil abre o item: pelo módulo dele ou pelo de uma sub-aba. */
export const canOpen = (item: NavItem, can: (module?: string) => boolean) => can(item.module) || !!item.sections?.some(section => can(section.module))

export const owns = (to: string | undefined, path: string) => !!to && (path === to || path.startsWith(`${to}/`))

/** A rota pertence ao item do menu: a dele, a de baixo (salvo `exact`) e as de `also`. */
export const ownsItem = (item: NavItem, path: string) =>
  (item.exact ? !!item.to && path === item.to : owns(item.to, path)) || !!item.also?.some(to => owns(to, path))

export function navTarget(item: NavItem) {
  if (!item.to) return '/'
  return item.query ? { path: item.to, query: item.query } : item.to
}

export const areaHubPath = (areaId: string) => `/area/${areaId}`

/** Telas que o perfil pode abrir. Atalho sem tela fica de fora. */
export function areaItems(area: Area, can: (module?: string) => boolean) {
  return area.groups.flatMap(group => group.items).filter(item => item.to && !item.pending && canOpen(item, can))
}

/**
 * Destino do clique na área. Um único módulo abre direto.
 * Dois ou mais abrem o mapa da área.
 */
export function areaDestination(area: Area, can: (module?: string) => boolean): string | undefined {
  const items = areaItems(area, can)
  if (items.length === 1) return items[0].to
  if (items.length > 1) return areaHubPath(area.id)
  return undefined
}

export const areaOf = (path: string, origin?: string) => {
  const hub = path.match(/^\/area\/([^/]+)/)?.[1]
  if (hub) return AREAS.find(area => area.id === hub)
  const owners = AREAS.filter(area => area.groups.some(group => group.items.some(item => ownsItem(item, path))))
  return owners.find(area => area.id === origin) ?? owners[0]
}

/** Módulo que decide o acesso à rota. A sub-aba com módulo próprio vale mais que o item. */
export const moduleOf = (path: string) => {
  const item = NAVIGATION.flatMap(group => group.items).find(entry => ownsItem(entry, path))
  return item?.sections?.find(section => owns(section.to, path))?.module ?? item?.module
}

/** Rótulo curto da tela ativa, para a guia do navegador. Na raiz do módulo usa o nome da barra. */
export function screenLabel(path: string, metaTitle?: string): string | undefined {
  if (path === '/' || path === '') return undefined
  const matches = NAVIGATION.flatMap(group => group.items)
    .filter((entry): entry is NavItem & { to: string } => !!entry.to && ownsItem(entry, path))
    .sort((a, b) => b.to.length - a.to.length)
  const nav = matches[0]
  if (!nav) return metaTitle
  if (matches.filter(entry => entry.to.length === nav.to.length).length > 1) return metaTitle || nav.label
  if (path === nav.to || path === `${nav.to}/`) return nav.label
  return metaTitle || nav.label
}
