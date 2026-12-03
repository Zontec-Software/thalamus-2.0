import {
  addSyncLog, advanceRequisition, createMaintenance, finishOperation,
  approveFirstPiece, pauseOperation, pickOp, planOrder, raiseAlert, reportProduction, setClock,
  startOperation, updateNonConformity, addBusinessDays, addDays, nextId, now, receiveStock, today, type ErpState,
} from '../domain/engine'
import { inspectionChecklist, registerInspection, type InspectionInput } from '../domain/quality'
import { collectDispatch, invoiceDispatch, packShipment } from '../domain/shipping'
import { createDirectProposal, moveSalesStage } from '../domain/commercial'
import {
  cancelPlannedOrder, createProductionArea, createStockProduction, generatePlannedOrder, planningLines, reservePlanningStock,
} from '../domain/planning'
import { defaultCatalog, ensureClassPath, missingAttributes, seedPath, withCheckDigit } from '../domain/catalog'
import { FUNCTIONALITIES, profileCode, seededProfiles } from '../domain/access'
import { seedCrmRoutine } from './seedCrm'
import { currentInstruction, instructionLines, serviceLabel } from '../domain/services'
import type { BusinessPartner, Item, PartnerRoleName, Proposal, RegistryEntry, RegistryKind, RouteStep, SalesOrder, ServiceCatalogItem } from '../types/domain'

const mp = (id: string, code: string, name: string, stock: number, minimum: number, cost: number, supplier: string, leadTimeDays: number): Item =>
  ({ id, code, name, type: '01', unit: 'kg', stock, minimum, cost, supplier, leadTimeDays, location: 'Silo / A-01' })

const cp = (id: string, code: string, name: string, stock: number, minimum: number, cost: number, supplier: string, leadTimeDays: number, type: Item['type'] = '01'): Item =>
  ({ id, code, name, type, unit: 'un', stock, minimum, cost, supplier, leadTimeDays, location: type === '02' ? 'Estoque C-04' : 'Almox B-02' })

const se = (id: string, code: string, name: string, stock: number, moldId: string, cycleSeconds: number, cavities: number, resin: string, resinKg: number, type: Item['type'] = '06'): Item =>
  ({ id, code, name, type, unit: 'un', stock, minimum: 50, cost: 6, moldId, cycleSeconds, cavities, bom: [{ itemId: resin, quantity: resinKg, loss: 3 }], location: 'Supermercado injeção' })

const step = (id: string, name: string, resourceId: string, minutesPerUnit: number, instructions: string[], extra: Partial<RouteStep> = {}): RouteStep => ({ id, name, resourceId, minutesPerUnit, instructions, ...extra })

const PRODUCTION_STAGES: [string, string][] = [
  ['petp-gravacao', 'Gravação a laser'], ['petp-impressao', 'Impressão UV'], ['petp-preparacao', 'Preparação'], ['petp-montagem', 'Montagem'],
  ['petp-encapsulamento', 'Encapsulamento'], ['petp-inspecao', 'Inspeção'], ['petp-finalizacao', 'Finalização'], ['petp-teste', 'Teste'],
  ['petp-injecao', 'Injeção'], ['petp-corte', 'Corte a laser'], ['petp-furacao', 'Furação'], ['petp-usinagem', 'Usinagem'], ['petp-embalagem', 'Embalagem'],
]

const CREATED = '2026-08-01T12:00:00.000Z'

/** Serviço de produção do banco: setor › subsetor › etapa › operação. A instrução sai do roteiro, em prepareCatalog. */
const ps = (id: string, code: string, operation: string, sector: string, subsector: string, stage: string, standardSeconds?: number, extra: Partial<ServiceCatalogItem> = {}): ServiceCatalogItem => ({
  id, tenantId: 'tenant-roboflex', code, name: operation, operation, productionSectorId: sector, productionSubsectorId: subsector, productionStageId: stage,
  unit: 'un', status: 'Ativo', sellable: false, usableInServiceOrder: false, usableInRouting: true, place: 'Roboflex', executor: 'Própria',
  standardSeconds, cost: 0, price: 0, instructions: [], ...extra,
})

function productionServices(): ServiceCatalogItem[] {
  const man = 'pset-manufatura'
  const pro = 'pset-producao'
  return [
    ps('sv-mont-imp', 'SV-PRO-005', 'Montagem mecânica Impact', man, 'psub-mecanica', 'petp-montagem', 240),
    ps('sv-mont-min', 'SV-PRO-006', 'Montagem mecânica Mining', man, 'psub-mecanica', 'petp-montagem', 420),
    ps('sv-mont-par', 'SV-PRO-007', 'Montagem mecânica parafusada', man, 'psub-mecanica', 'petp-montagem', 270),
    ps('sv-sup', 'SV-PRO-008', 'Montagem do suporte', man, 'psub-mecanica', 'petp-montagem', 180),
    ps('sv-kit', 'SV-PRO-009', 'Montagem do kit', man, 'psub-mecanica', 'petp-montagem', 120),
    ps('sv-ele', 'SV-PRO-010', 'Instalação elétrica', man, 'psub-eletro', 'petp-montagem', 300),
    ps('sv-tst', 'SV-PRO-011', 'Teste funcional', man, 'psub-eletro', 'petp-teste', 120),
    ps('sv-ved', 'SV-PRO-012', 'Vedação IP65', man, 'psub-mecanica', 'petp-encapsulamento', 240),
    ps('sv-est', 'SV-PRO-013', 'Teste de estanqueidade', man, 'psub-mecanica', 'petp-teste', 180),
    ps('sv-emb-hard', 'SV-PRO-014', 'Embalagem Hard', man, 'psub-acabamento', 'petp-embalagem', 90),
    ps('sv-emb-un', 'SV-PRO-015', 'Embalagem unitária', man, 'psub-acabamento', 'petp-embalagem', 60),
    ps('sv-vpt', 'SV-PRO-016', 'Vedação portuária', man, 'psub-mecanica', 'petp-encapsulamento', 180),
    ps('sv-reb', 'SV-PRO-017', 'Rebarbação', pro, 'psub-injecao', 'petp-finalizacao', 18),
    ps('sv-grav', 'SV-PRO-018', 'Gravação a laser de etiqueta', man, 'psub-grafica', 'petp-gravacao', 45),
    ps('sv-uv', 'SV-PRO-019', 'Impressão UV de logotipo', man, 'psub-grafica', 'petp-impressao', 40, {
      instructions: [{
        version: 1, text: '1. Posicionar a tampa no berço da impressora\n2. Imprimir o logotipo na posição do gabarito', author: 'Eduardo Freitas', createdAt: CREATED, origin: 'Instrução técnica',
        steps: [
          { id: 'sv-uv-p1', text: 'Posicionar a tampa no berço da impressora', images: [{ id: 'sv-uv-p1-i1', name: 'berco-impressora-uv.jpg' }] },
          { id: 'sv-uv-p2', text: 'Imprimir o logotipo na posição do gabarito', images: [{ id: 'sv-uv-p2-i1', name: 'gabarito-logotipo.png' }] },
        ],
      }],
    }),
    ps('sv-encap', 'SV-PRO-020', 'Encapsulamento de placa', man, 'psub-eletro', 'petp-encapsulamento', undefined, {
      instructions: [{
        version: 1, text: '1. Limpar a placa com álcool isopropílico\n2. Aplicar resina no perímetro dos conectores', author: 'Eduardo Freitas', createdAt: CREATED, origin: 'Instrução técnica',
        steps: [
          { id: 'sv-encap-p1', text: 'Limpar a placa com álcool isopropílico', images: [] },
          { id: 'sv-encap-p2', text: 'Aplicar resina no perímetro dos conectores', images: [] },
        ],
      }],
    }),
    ps('sv-fur', 'SV-PRO-021', 'Furação da base', pro, 'psub-usinagem', 'petp-furacao', 30, {
      instructions: [{
        version: 1, text: '1. Fixar a base no dispositivo\n2. Furar os quatro pontos de fixação', author: 'Eduardo Freitas', createdAt: CREATED, origin: 'Instrução técnica',
        steps: [
          { id: 'sv-fur-p1', text: 'Fixar a base no dispositivo', images: [] },
          { id: 'sv-fur-p2', text: 'Furar os quatro pontos de fixação', images: [] },
        ],
      }],
    }),
  ]
}

/** Serviço do banco em cada operação do roteiro. A operação leva o nome, a instrução e a versão do serviço. */
const ROUTING_SERVICES: Record<string, Record<string, string>> = {
  'pa-a11-ext': { mec: 'sv-mont', ele: 'sv-ele', tst: 'sv-tst', emb: 'sv-emb-hard' },
  'pa-a11-imp': { mec: 'sv-mont-imp', emb: 'sv-emb-un' },
  'pa-s9-min': { mec: 'sv-mont-min', ved: 'sv-ved', ele: 'sv-ele', est: 'sv-est', emb: 'sv-emb-hard' },
  'pa-lite-ipad': { mec: 'sv-sup', emb: 'sv-emb-un' },
  'kf-frota': { kit: 'sv-kit' },
  cst040435: { mec: 'sv-mont-par', emb: 'sv-emb-un' },
  'se-bump-a11': { reb: 'sv-reb' },
}

const fe = (id: string, code: string, name: string, cost: number): Item =>
  ({ id, code, name, type: '08', unit: 'un', stock: 1, minimum: 0, cost, location: 'Ferramentaria' })

/** Roteiro da peça injetada: o tempo por peça sai do ciclo ÷ cavidades ativas do molde. */
const injection = (toolId: string, resourceId: string, cycleSeconds: number, activeCavities: number, extraSteps: RouteStep[] = []): RouteStep[] => [
  step('inj', 'Injeção', resourceId, Math.round(cycleSeconds / activeCavities / 60 * 10000) / 10000, ['Montar e aquecer o molde', 'Liberar primeira peça com a qualidade', 'Separar refugo por motivo'], { toolId, setupMinutes: 45, crew: 1, firstPiece: true }),
  ...extraSteps,
]

function bp(input: Pick<BusinessPartner, 'id' | 'name' | 'document' | 'roles' | 'city' | 'contact' | 'email'> & Partial<BusinessPartner>): BusinessPartner {
  const [city, state] = input.city.split(',').map(part => part.trim())
  const contacts = input.contacts ?? [{ name: input.contact, duty: 'Principal', phone: '', email: input.email }]
  const addresses = input.addresses ?? [{ purpose: 'Sede' as const, line: '', city, state: state ?? '' }]
  const roles = input.roles as PartnerRoleName[]
  return {
    personType: 'Jurídica', legalName: input.name, tradeName: input.name,
    roleStatus: Object.fromEntries(roles.map(role => [role, 'Ativo' as const])),
    contacts, addresses, origin: 'Carga inicial', createdAt: '2026-08-01T12:00:00.000Z', createdBy: 'Carga inicial',
    audit: [], abcSuggestions: [], status: 'Ativo', ...input, roles,
  }
}

const reg = (kind: RegistryKind, index: number, entry: string): RegistryEntry => {
  const [code, description] = entry.includes(' · ') ? entry.split(' · ') : [String(index + 1).padStart(2, '0'), entry]
  const prefix: Record<RegistryKind, string> = { Unidade: 'UN', Moeda: 'MO', 'Condição de pagamento': 'CP', 'Origem de oportunidade': 'OR', 'Motivo de perda': 'MP', 'Motivo de recusa': 'MR', 'Solução Zontec': 'SZ' }
  return { id: `CG-${prefix[kind]}-${index + 1}`, tenantId: 'tenant-roboflex', kind, code, description, status: 'Ativo' }
}

function baseState(): ErpState {
  return {
    itemClasses: [],
    customers: [
      { id: 'c1', name: 'Mineradora Horizonte', city: 'Itabira, MG', omieCode: 'CL-1022' },
      { id: 'c2', name: 'Translog Brasil', city: 'Contagem, MG', omieCode: 'CL-1187' },
      { id: 'c3', name: 'Agro Vale Verde', city: 'Rio Verde, GO', omieCode: 'CL-1340' },
      { id: 'c4', name: 'Hotel Serra Azul', city: 'Gramado, RS', omieCode: 'CL-1412' },
      { id: 'c5', name: 'Porto Leste', city: 'Vitória, ES', omieCode: 'CL-1455' },
      { id: 'c6', name: 'Rede Varejo Prime', city: 'São Paulo, SP', omieCode: 'CL-1501' },
      { id: 'c7', name: 'Metalúrgica Horizonte', city: 'Betim, MG', omieCode: '' },
    ],
    resources: [
      { id: 'inj1', tenantId: 'tenant-roboflex', name: 'Injetora 01 · 180 t', kind: 'Injetora', status: 'Ativo', dailyMinutes: 960, hourlyRate: 95 },
      { id: 'inj2', tenantId: 'tenant-roboflex', name: 'Injetora 02 · 250 t', kind: 'Injetora', status: 'Ativo', dailyMinutes: 960, hourlyRate: 120 },
      { id: 'inj3', tenantId: 'tenant-roboflex', name: 'Injetora 03 · 350 t', kind: 'Injetora', status: 'Ativo', dailyMinutes: 960, hourlyRate: 145 },
      { id: 'inj4', tenantId: 'tenant-roboflex', name: 'Injetora 04 · 80 t', kind: 'Injetora', status: 'Inativo', dailyMinutes: 480, hourlyRate: 70 },
      { id: 'mont1', tenantId: 'tenant-roboflex', name: 'Montagem · Célula 1', kind: 'Montagem', status: 'Ativo', dailyMinutes: 880, hourlyRate: 14 },
      { id: 'mont2', tenantId: 'tenant-roboflex', name: 'Montagem · Célula 2', kind: 'Montagem', status: 'Ativo', dailyMinutes: 880, hourlyRate: 14 },
      { id: 'elet', tenantId: 'tenant-roboflex', name: 'Eletrônica e testes', kind: 'Montagem', status: 'Ativo', dailyMinutes: 440, hourlyRate: 22 },
      { id: 'alm', tenantId: 'tenant-roboflex', name: 'Almoxarifado', kind: 'Almoxarifado', status: 'Ativo', dailyMinutes: 880 },
      { id: 'qual', tenantId: 'tenant-roboflex', name: 'Qualidade', kind: 'Qualidade', status: 'Ativo', dailyMinutes: 440 },
      { id: 'exp', tenantId: 'tenant-roboflex', name: 'Expedição', kind: 'Expedição', status: 'Ativo', dailyMinutes: 440 },
    ],
    assets: [
      { id: 'a-inj1', name: 'Injetora 01 · Haitian 180 t', kind: 'Injetora', resourceId: 'inj1', nextPreventive: '2026-10-28', acquisitionValue: 820000, usefulLifeYears: 10 },
      { id: 'a-inj2', name: 'Injetora 02 · Romi 250 t', kind: 'Injetora', resourceId: 'inj2', nextPreventive: '2026-11-04', acquisitionValue: 640000, usefulLifeYears: 10 },
      { id: 'a-inj3', name: 'Injetora 03 · Romi 350 t', kind: 'Injetora', resourceId: 'inj3', nextPreventive: '2026-10-20', acquisitionValue: 910000, usefulLifeYears: 10 },
      { id: 'mold-a11f', name: 'Molde M-112 · Moldura A11', kind: 'Molde', resourceId: 'inj1', shots: 182400, nextPreventive: '2026-10-25', acquisitionValue: 148000, usefulLifeYears: 5 },
      { id: 'mold-a11t', name: 'Molde M-113 · Tampa A11', kind: 'Molde', resourceId: 'inj2', shots: 96500, nextPreventive: '2026-11-10', acquisitionValue: 132000, usefulLifeYears: 5 },
      { id: 'mold-a11b', name: 'Molde M-114 · Bumper A11', kind: 'Molde', resourceId: 'inj3', shots: 64200, nextPreventive: '2026-11-18', acquisitionValue: 176000, usefulLifeYears: 5 },
      { id: 'mold-s9f', name: 'Molde M-121 · Moldura S9 FE', kind: 'Molde', resourceId: 'inj2', shots: 41800, nextPreventive: '2026-12-01' },
      { id: 'mold-s9t', name: 'Molde M-122 · Tampa S9 FE', kind: 'Molde', resourceId: 'inj1', shots: 39700, nextPreventive: '2026-12-01' },
      { id: 'mold-lite', name: 'Molde M-090 · Base Mesa Lite', kind: 'Molde', resourceId: 'inj1', shots: 228000, preventiveLimit: 228020, nextPreventive: '2026-10-18', acquisitionValue: 98000, usefulLifeYears: 5 },
      { id: 'a-teste', name: 'Bancada de teste de estanqueidade', kind: 'Equipamento', resourceId: 'elet', nextPreventive: '2026-11-30', acquisitionValue: 45000, usefulLifeYears: 10 },
      { id: 'a-demo-a11', name: 'Unidade de demonstração · Case Impact A11 com tablet', kind: 'Equipamento', serial: 'DEMO-A11-03', nextPreventive: '2026-12-15', acquisitionValue: 3800, usefulLifeYears: 3, rentable: true, manufacturer: 'Roboflex' },
    ],
    items: [
      mp('mp-abs', 'MP-ABS-01', 'ABS preto UV', 420, 150, 18.5, 'Polímeros Minas', 5),
      mp('mp-tpu', 'MP-TPU-04', 'TPU antichoque 85A', 2, 40, 42, 'TecnoPoli', 8),
      mp('mp-pc', 'MP-PC-02', 'Policarbonato cristal', 95, 50, 35, 'Plastcom', 10),
      cp('cp-cabo', 'CP-CAB-12', 'Cabo USB-C reforçado 1,2 m', 200, 80, 14, 'Conecta Brasil', 7),
      cp('cp-placa', 'CP-PLC-07', 'Placa de carregamento pogo pin', 80, 40, 58, 'EletroSul', 15),
      cp('cp-pelic', 'CP-VID-09', 'Película de vidro 10,9"', 400, 100, 9, 'GlassTech', 12),
      cp('cp-paraf', 'CP-PAR-03', 'Parafuso inox M2 x 6', 4000, 800, 0.09, 'Fix Parafusos', 4),
      cp('cp-alca', 'CP-ALC-05', 'Alça de mão com velcro', 260, 60, 11, 'Têxtil Minas', 6),
      cp('cp-suporte', 'CP-SUP-03', 'Suporte articulado de mesa', 45, 20, 64, 'MetalFlex', 10),
      cp('em-hard', 'EM-CX-07', 'Caixa individual Linha Hard', 420, 100, 3.2, 'Pack BH', 4, '02'),
      cp('em-lite', 'EM-CX-02', 'Caixa individual Linha Lite', 80, 50, 2.1, 'Pack BH', 4, '02'),
      se('se-mold-a11', 'SE-MLD-A11', 'Moldura frontal Tab A11', 110, 'mold-a11f', 42, 2, 'mp-abs', 0.11),
      se('se-tampa-a11', 'SE-TMP-A11', 'Tampa traseira Tab A11', 200, 'mold-a11t', 48, 1, 'mp-abs', 0.16),
      se('se-bump-a11', 'SE-BMP-A11', 'Bumper TPU Tab A11', 100, 'mold-a11b', 55, 2, 'mp-tpu', 0.08),
      se('se-mold-s9', 'SE-MLD-S9', 'Moldura frontal Tab S9 FE', 0, 'mold-s9f', 46, 2, 'mp-abs', 0.13, '03'),
      se('se-tampa-s9', 'SE-TMP-S9', 'Tampa traseira Tab S9 FE', 64, 'mold-s9t', 52, 1, 'mp-abs', 0.19),
      se('se-base-lite', 'SE-BAS-LT', 'Base Mesa Lite iPad', 70, 'mold-lite', 38, 1, 'mp-pc', 0.22),
      fe('fe-m112', 'FE-M112', 'Molde M-112 · Moldura A11', 148000),
      fe('fe-m113', 'FE-M113', 'Molde M-113 · Tampa A11', 132000),
      fe('fe-m114', 'FE-M114', 'Molde M-114 · Bumper A11', 176000),
      fe('fe-m121', 'FE-M121', 'Molde M-121 · Moldura S9 FE', 0),
      fe('fe-m122', 'FE-M122', 'Molde M-122 · Tampa S9 FE', 0),
      fe('fe-m090', 'FE-M090', 'Molde M-090 · Base Mesa Lite', 98000),
      fe('fe-g11', 'FE-G11', 'Gabarito G-11 · montagem Case A11', 4200),
      {
        id: 'pa-a11-ext', code: 'RF-H-A11-EXT', name: 'Case Extreme', variant: 'Samsung Tab A11', family: 'Hard', revision: 'C', type: '04', unit: 'un', stock: 0, minimum: 0, cost: 186, location: 'Expedição E-01',
        bom: [{ itemId: 'se-mold-a11', quantity: 1 }, { itemId: 'se-tampa-a11', quantity: 1 }, { itemId: 'se-bump-a11', quantity: 1 }, { itemId: 'cp-cabo', quantity: 1 }, { itemId: 'cp-placa', quantity: 1 }, { itemId: 'cp-pelic', quantity: 1 }, { itemId: 'cp-paraf', quantity: 8 }, { itemId: 'cp-alca', quantity: 1 }, { itemId: 'em-hard', quantity: 1 }],
        routing: [
          step('mec', 'Montagem mecânica', 'mont1', 6, ['Encaixar tablet de teste no gabarito G-11', 'Fixar moldura com 8 parafusos (torque 0,4 N·m)', 'Aplicar película sem bolhas']),
          step('ele', 'Instalação elétrica', 'elet', 5, ['Instalar placa pogo pin', 'Passar cabo USB-C pelo canal lateral', 'Conferir polaridade com multímetro']),
          step('tst', 'Teste funcional', 'elet', 2, ['Testar carregamento por 60 s', 'Registrar falhas no tablet']),
          step('emb', 'Embalagem', 'mont1', 1.5, ['Inserir alça e manual', 'Etiquetar caixa com lote da OP']),
        ],
      },
      {
        id: 'pa-a11-imp', code: 'RF-H-A11-IMP', name: 'Case Impact', variant: 'Samsung Tab A11', family: 'Hard', revision: 'B', type: '04', unit: 'un', stock: 0, minimum: 0, cost: 112, location: 'Expedição E-01',
        bom: [{ itemId: 'se-mold-a11', quantity: 1 }, { itemId: 'se-tampa-a11', quantity: 1 }, { itemId: 'se-bump-a11', quantity: 1 }, { itemId: 'cp-pelic', quantity: 1 }, { itemId: 'cp-paraf', quantity: 6 }, { itemId: 'em-hard', quantity: 1 }],
        routing: [
          step('mec', 'Montagem mecânica', 'mont2', 4, ['Encaixar bumper na tampa traseira', 'Fixar moldura com 6 parafusos', 'Aplicar película']),
          step('emb', 'Embalagem', 'mont2', 1, ['Etiquetar caixa com lote da OP']),
        ],
      },
      {
        id: 'pa-s9-min', code: 'RF-H-S9-MIN', name: 'Case Mining', variant: 'Galaxy Tab S9 FE', family: 'Hard', revision: 'A', type: '04', unit: 'un', stock: 0, minimum: 0, cost: 238, location: 'Expedição E-02',
        bom: [{ itemId: 'se-mold-s9', quantity: 1 }, { itemId: 'se-tampa-s9', quantity: 1 }, { itemId: 'cp-cabo', quantity: 1 }, { itemId: 'cp-placa', quantity: 1 }, { itemId: 'cp-pelic', quantity: 1 }, { itemId: 'cp-paraf', quantity: 10 }, { itemId: 'cp-alca', quantity: 1 }, { itemId: 'em-hard', quantity: 1 }],
        routing: [
          step('mec', 'Montagem mecânica', 'mont1', 7, ['Montar conjunto no gabarito G-21', 'Fixar 10 parafusos inox']),
          step('ved', 'Vedação IP65', 'mont1', 4, ['Aplicar junta de silicone no perímetro', 'Cura mínima de 10 minutos']),
          step('ele', 'Instalação elétrica', 'elet', 5, ['Instalar placa pogo pin e cabo']),
          step('est', 'Teste de estanqueidade', 'elet', 3, ['Pressurizar a 0,3 bar por 30 s', 'Reprovar se queda > 5%']),
          step('emb', 'Embalagem', 'mont1', 1.5, ['Etiquetar caixa com lote da OP']),
        ],
      },
      {
        id: 'pa-lite-ipad', code: 'RF-L-IP10-MSA', name: 'Mesa Lite', variant: 'iPad 10ª geração', family: 'Lite', revision: 'A', type: '04', unit: 'un', stock: 0, minimum: 0, cost: 96, location: 'Expedição E-03',
        bom: [{ itemId: 'se-base-lite', quantity: 1 }, { itemId: 'cp-suporte', quantity: 1 }, { itemId: 'cp-paraf', quantity: 4 }, { itemId: 'em-lite', quantity: 1 }],
        routing: [
          step('mec', 'Montagem do suporte', 'mont2', 3, ['Fixar suporte articulado na base', 'Testar giro de 360°']),
          step('emb', 'Embalagem', 'mont2', 1, ['Etiquetar caixa Linha Lite']),
        ],
      },
      mp('mp-abs-cinza', 'RF-10001', 'ABS cinza UV', 0, 0, 19, 'Polímeros Minas', 5),
      cp('cp-pelic-11', 'RF-10002', 'Película de vidro 11"', 0, 0, 11, 'GlassTech', 12),
      cp('mr-carregador', 'RF-10007', 'Carregador USB-C avulso', 36, 12, 48, 'Conecta Brasil', 7, '00'),
      cp('uc-luva', 'RF-10008', 'Luva nitrílica descartável', 800, 200, 0.42, 'Pack BH', 4, '07'),
      {
        id: 'kt-vitrine', code: 'RF-10004', name: 'Kit vitrine Impact', type: '04', unit: 'un', stock: 0, minimum: 0, cost: 0, location: '—',
        bom: [{ itemId: 'pa-a11-imp', quantity: 1 }, { itemId: 'cp-pelic', quantity: 2 }],
        kitServices: [{ serviceId: 'sv-inst', quantity: 1 }],
      },
      {
        id: 'kf-frota', code: 'RF-10006', name: 'Kit frota Impact', type: '04', unit: 'kit', stock: 0, minimum: 0, cost: 0, location: 'Expedição E-01',
        bom: [{ itemId: 'pa-a11-imp', quantity: 5 }, { itemId: 'em-hard', quantity: 1 }],
        routing: [step('kit', 'Montagem do kit', 'mont2', 2, ['Conferir 5 cases Impact', 'Embalar na caixa master', 'Etiquetar kit'])],
      },
      { id: 'im-rack', code: 'RF-10005', name: 'Rack de carga portuário', type: '08', unit: 'un', stock: 1, minimum: 0, cost: 2400, location: 'Expedição' },
      {
        id: 'cst040435', code: 'CST040435', name: 'Case Impact Parafusada', variant: 'Samsung Tab A11 SM-X133', family: 'Hard', revision: 'A', type: '04', unit: 'un', stock: 0, minimum: 0, cost: 118, location: 'Expedição E-01',
        bom: [{ itemId: 'se-mold-a11', quantity: 1 }, { itemId: 'se-tampa-a11', quantity: 1 }, { itemId: 'se-bump-a11', quantity: 1 }, { itemId: 'cp-pelic', quantity: 1 }, { itemId: 'cp-paraf', quantity: 8 }, { itemId: 'em-hard', quantity: 1 }],
        routing: [
          step('mec', 'Montagem mecânica', 'mont2', 4.5, ['Encaixar bumper na tampa traseira', 'Fixar moldura com 8 parafusos (torque 0,4 N·m)', 'Aplicar película']),
          step('emb', 'Embalagem', 'mont2', 1, ['Etiquetar caixa com lote da OP']),
        ],
      },
      cp('bse040021', 'BSE040021', 'Base Adesiva Tamanho C', 30, 10, 34, 'Pack BH', 6, '00'),
      { id: 'mh-pd-001', code: 'MH-PD-001', name: 'Case personalizada', variant: 'Tablet industrial MH-IND-10', family: 'Hard', type: '04', unit: 'un', stock: 0, minimum: 0, cost: 0, location: '—' },
    ],
    jobOpenings: [],
    candidates: [],
    applications: [],
    interviews: [],
    selectionReviews: [],
    peopleChecklists: [],
    candidateBriefings: [],
    assignments: [],
    performanceReviews: [],
    offboardings: [],
    accessRevocations: [],
    persons: [],
    workspaceConnections: [],
    directoryAccounts: [],
    employments: [],
    users: [
      { id: 'u-master', name: 'Mestre da plataforma', role: 'Admin', sector: 'Plataforma', shift: 'Administrativo', pin: '9000', email: 'plataforma@thalamus.local', active: true, platformMaster: true },
      { id: 'u16', name: 'Lucas Lima', role: 'Admin', sector: 'Diretoria industrial', shift: 'Administrativo', pin: '0000', email: 'lucas.lima@roboflex.com.br', positionId: 'pos-dir', active: true },
      { id: 'u1', name: 'Marina Souza', role: 'Gestor', sector: 'Diretoria industrial', shift: 'Administrativo', pin: '1111', email: 'marina@roboflex.com.br', active: true },
      { id: 'u1', name: 'Marina Souza', role: 'Gestor', sector: 'Diretoria industrial', shift: 'Administrativo', pin: '1111', email: 'marina@roboflex.com.br', active: true },
      { id: 'u12', name: 'Camila Nunes', role: 'Comercial', sector: 'Comercial', shift: 'Administrativo', pin: '1212', email: 'camila@roboflex.com.br', positionId: 'pos-com', active: true },
      { id: 'u13', name: 'Eduardo Freitas', role: 'Engenharia', sector: 'Engenharia', shift: 'Administrativo', pin: '1313', email: 'eduardo@roboflex.com.br', positionId: 'pos-eng', active: true },
      { id: 'u14', name: 'Patrícia Melo', role: 'Financeiro', sector: 'Financeiro', shift: 'Administrativo', pin: '1414', email: 'patricia@roboflex.com.br', positionId: 'pos-fin', active: true },
      { id: 'u15', name: 'André Silva', role: 'Assistência', sector: 'Assistência técnica', shift: 'Administrativo', pin: '1515', email: 'andre@roboflex.com.br', positionId: 'pos-ast', active: true },
      { id: 'u2', name: 'Paulo Mendes', role: 'PCP', sector: 'Planejamento', shift: 'Administrativo', pin: '2222' },
      { id: 'u3', name: 'Juliana Reis', role: 'Compras', sector: 'Suprimentos', shift: 'Administrativo', pin: '3333', positionId: 'pos-compras' },
      { id: 'u4', name: 'Carlos Lima', role: 'Almoxarifado', sector: 'Almoxarifado', shift: 'Manhã', pin: '4444' },
      { id: 'u5', name: 'Bruno Alves', role: 'Líder de produção', sector: 'Produção', shift: 'Manhã', pin: '5555', positionId: 'pos-lider' },
      { id: 'u6', name: 'João Pereira', role: 'Operador', sector: 'Injeção', shift: 'Manhã', pin: '1234', positionId: 'pos-op' },
      { id: 'u7', name: 'Ana Costa', role: 'Operador', sector: 'Montagem', shift: 'Manhã', pin: '1234' },
      { id: 'u8', name: 'Lucas Ferreira', role: 'Operador', sector: 'Injeção', shift: 'Tarde', pin: '1234' },
      { id: 'u9', name: 'Fernanda Rocha', role: 'Qualidade', sector: 'Qualidade', shift: 'Manhã', pin: '6666' },
      { id: 'u10', name: 'Rafael Souza', role: 'Expedição', sector: 'Logística', shift: 'Manhã', pin: '7777' },
      { id: 'u11', name: 'Diego Martins', role: 'Manutenção', sector: 'Manutenção', shift: 'Manhã', pin: '8888', email: 'diego.martins@roboflex.com.br', positionId: 'pos-manut' },
      { id: 'u17', name: 'Sérgio Prado', role: 'Operador', sector: 'Injeção', shift: 'Tarde', pin: '1717', email: 'sergio.prado@roboflex.com.br', positionId: 'pos-op', active: true },
    ],
    sectors: [
      { id: 'sec-dir', tenantId: 'tenant-roboflex', name: 'Diretoria industrial', managerPositionId: 'pos-dir', managerId: 'u16' },
      { id: 'sec-com', tenantId: 'tenant-roboflex', name: 'Comercial', managerPositionId: 'pos-com', managerId: 'u12', parentId: 'sec-dir' },
      { id: 'sec-eng', tenantId: 'tenant-roboflex', name: 'Engenharia', managerPositionId: 'pos-eng', managerId: 'u13', parentId: 'sec-dir' },
      { id: 'sec-sup', tenantId: 'tenant-roboflex', name: 'Suprimentos', managerPositionId: 'pos-compras', managerId: 'u3', parentId: 'sec-dir' },
      { id: 'sec-pro', tenantId: 'tenant-roboflex', name: 'Operações', managerPositionId: 'pos-lider', managerId: 'u5', parentId: 'sec-dir' },
      { id: 'sec-ser', tenantId: 'tenant-roboflex', name: 'Serviços', managerPositionId: 'pos-manut', managerId: 'u11', parentId: 'sec-dir' },
      { id: 'sec-fin', tenantId: 'tenant-roboflex', name: 'Financeiro', managerPositionId: 'pos-fin', managerId: 'u14', parentId: 'sec-dir' },
    ],
    shifts: [
      { id: 'sh-man', tenantId: 'tenant-roboflex', name: 'Manhã' },
      { id: 'sh-tar', tenantId: 'tenant-roboflex', name: 'Tarde' },
      { id: 'sh-adm', tenantId: 'tenant-roboflex', name: 'Administrativo' },
    ],
    jobLevels: [
      { id: 'lvl-dir', tenantId: 'tenant-roboflex', name: 'Diretoria', rank: 1 },
      { id: 'lvl-lid', tenantId: 'tenant-roboflex', name: 'Liderança', rank: 2 },
      { id: 'lvl-ple', tenantId: 'tenant-roboflex', name: 'Pleno', rank: 3 },
      { id: 'lvl-ope', tenantId: 'tenant-roboflex', name: 'Operacional', rank: 4 },
    ],
    jobs: [
      { id: 'job-com', tenantId: 'tenant-roboflex', name: 'Executiva comercial', level: 'Pleno', cbo: '2532-25', mission: 'CRM, propostas e carteira de clientes', requirements: ['Proposta comercial'], status: 'Ativo' },
      { id: 'job-eng', tenantId: 'tenant-roboflex', name: 'Engenheiro de produto', level: 'Pleno', cbo: '2144-05', mission: 'Produto, estrutura, roteiro e revisão', requirements: ['Desenho técnico'], status: 'Ativo' },
      { id: 'job-fin', tenantId: 'tenant-roboflex', name: 'Analista financeiro', level: 'Pleno', cbo: '2522-10', mission: 'Orçamentos e acompanhamento', requirements: ['Acompanhamento orçamentário'], status: 'Ativo' },
      { id: 'job-ast', tenantId: 'tenant-roboflex', name: 'Técnico de campo', level: 'Pleno', cbo: '3131-15', mission: 'Triagem e execução de assistência', requirements: ['Atendimento em campo'], status: 'Ativo' },
      { id: 'job-dir', tenantId: 'tenant-roboflex', name: 'Diretor industrial', level: 'Diretoria', cbo: '1223-05', mission: 'Responder pela operação e pelas áreas de apoio', requirements: ['Gestão industrial'], status: 'Ativo' },
      { id: 'job-op', tenantId: 'tenant-roboflex', name: 'Operador industrial', level: 'Operacional', cbo: '7842-05', mission: 'Apontamento e autocontrole', requirements: ['Injeção'], salary: 3200, status: 'Ativo' },
      { id: 'job-compras', tenantId: 'tenant-roboflex', name: 'Comprador', level: 'Pleno', cbo: '3542-05', mission: 'Cotações e pedidos de compra', requirements: ['Cotação'], status: 'Ativo' },
      { id: 'job-lider', tenantId: 'tenant-roboflex', name: 'Líder de produção', level: 'Liderança', cbo: '7601-05', mission: 'Conduzir a operação do turno', requirements: ['Liderança de célula'], status: 'Ativo' },
      { id: 'job-manut', tenantId: 'tenant-roboflex', name: 'Técnico de manutenção', level: 'Pleno', cbo: '9113-05', mission: 'Disponibilidade das máquinas', requirements: ['Manutenção industrial'], status: 'Ativo' },
    ],
    positions: [
      { id: 'pos-com', tenantId: 'tenant-roboflex', name: 'Executiva comercial', sectorId: 'sec-com', jobId: 'job-com', description: 'CRM, propostas e carteira de clientes', headcount: 1, status: 'Ativo' },
      { id: 'pos-eng', tenantId: 'tenant-roboflex', name: 'Engenheiro de produto', sectorId: 'sec-eng', jobId: 'job-eng', description: 'Produto, estrutura, roteiro e revisão', headcount: 1, status: 'Ativo' },
      { id: 'pos-fin', tenantId: 'tenant-roboflex', name: 'Analista financeiro', sectorId: 'sec-fin', jobId: 'job-fin', description: 'Orçamentos e acompanhamento', headcount: 1, status: 'Ativo' },
      { id: 'pos-ast', tenantId: 'tenant-roboflex', name: 'Técnico de campo', sectorId: 'sec-ser', jobId: 'job-ast', description: 'Triagem e execução de assistência', headcount: 1, status: 'Ativo' },
      { id: 'pos-op', tenantId: 'tenant-roboflex', name: 'Operador industrial', sectorId: 'sec-pro', jobId: 'job-op', description: 'Apontamento e autocontrole', parentPositionId: 'pos-lider', headcount: 6, status: 'Ativo' },
      { id: 'pos-compras', tenantId: 'tenant-roboflex', name: 'Comprador', sectorId: 'sec-sup', jobId: 'job-compras', description: 'Cotações e pedidos de compra', headcount: 1, status: 'Ativo' },
      { id: 'pos-dir', tenantId: 'tenant-roboflex', name: 'Diretor industrial', sectorId: 'sec-dir', jobId: 'job-dir', description: 'Responder pela operação e pelas áreas de apoio', headcount: 1, status: 'Ativo' },
      { id: 'pos-lider', tenantId: 'tenant-roboflex', name: 'Líder de produção', sectorId: 'sec-pro', jobId: 'job-lider', description: 'Conduzir a operação do turno', headcount: 1, status: 'Ativo' },
      { id: 'pos-manut', tenantId: 'tenant-roboflex', name: 'Técnico de manutenção', sectorId: 'sec-ser', jobId: 'job-manut', description: 'Disponibilidade das máquinas', headcount: 1, status: 'Ativo' },
    ],
    supplierHomologations: [],
    partners: [
      bp({ id: 'c1', name: 'Mineradora Horizonte', document: '12.345.678/0001-10', roles: ['Cliente'], city: 'Itabira, MG', contact: 'Marcelo Dias', email: 'marcelo.dias@cliente.com', vertical: 'Mineração', companyId: 'EMP-1', abcClass: 'A', abcDecidedBy: 'Camila Nunes', abcDecidedAt: '2026-01-15T12:00:00.000Z', patterns: [{ id: 'PAD-1', name: 'Padrão 1', cnpj: '12.345.678/0001-10', companyName: 'Mineradora Horizonte S.A. · Mina Norte', responsible: 'Marcelo Dias', files: [{ id: 'ARQ-1', name: 'logotipo-horizonte.pdf', size: 184320, mime: 'application/pdf', at: '2026-08-12T12:00:00.000Z' }] }, { id: 'PAD-2', name: 'Padrão 2', cnpj: '12.345.678/0002-00', companyName: 'Mineradora Horizonte S.A. · Usina', responsible: 'Ana Ribeiro', files: [] }], audit: [{ at: '2026-09-02T14:00:00.000Z', actor: 'Camila Nunes', text: 'Alteração de bairro de — para Centro' }, { at: '2026-09-18T10:30:00.000Z', actor: 'Camila Nunes', text: 'Alteração de contatos' }], contacts: [{ name: 'Marcelo Dias', duty: 'Operação', phone: '(31) 98800-1200', email: 'marcelo.dias@cliente.com' }, { name: 'Ana Ribeiro', duty: 'Compras', phone: '(31) 98800-1210', email: 'ana.ribeiro@cliente.com' }] }),
      bp({ id: 'c2', name: 'Translog Brasil', document: '23.456.789/0001-20', roles: ['Cliente', 'Transportadora'], city: 'Contagem, MG', contact: 'Bianca Alves', email: 'bianca@translog.com.br', vertical: 'Logística', companyId: 'EMP-1' }),
      bp({ id: 't1', name: 'Rodonaves', document: '81.111.111/0001-81', roles: ['Transportadora'], city: 'Ribeirão Preto, SP', contact: 'Paulo Vieira', email: 'paulo@rodonaves.com.br' }),
      bp({ id: 't2', name: 'Braspress', document: '82.222.222/0001-82', roles: ['Transportadora'], city: 'Guarulhos, SP', contact: 'Sandra Melo', email: 'sandra@braspress.com.br' }),
      bp({ id: 'c3', name: 'Agro Vale Verde', document: '34.567.890/0001-30', roles: ['Cliente'], city: 'Rio Verde, GO', contact: 'Rui Prado', email: 'rui@agrovale.com.br', vertical: 'Agronegócio', companyId: 'EMP-1' }),
      bp({ id: 'c4', name: 'Hotel Serra Azul', document: '45.678.901/0001-40', roles: ['Cliente'], city: 'Gramado, RS', contact: 'Lívia Costa', email: 'livia@serraazul.com.br', vertical: 'Indústria', companyId: 'EMP-2' }),
      bp({ id: 'c5', name: 'Porto Leste', document: '56.789.012/0001-50', roles: ['Cliente'], city: 'Vitória, ES', contact: 'Fábio Luz', email: 'fabio@portoleste.com.br', vertical: 'Logística', companyId: 'EMP-1' }),
      bp({
        id: 'c7', name: 'Metalúrgica Horizonte', legalName: 'Metalúrgica Horizonte Ltda', document: '41.205.318/0001-07', roles: ['Cliente'], city: 'Betim, MG', contact: 'Renata Moura', email: 'renata.moura@metalurgicahorizonte.com.br', vertical: 'Siderurgia', companyId: 'EMP-1',
        contacts: [{ name: 'Renata Moura', duty: 'Engenharia industrial', phone: '(31) 3591-2200', email: 'renata.moura@metalurgicahorizonte.com.br' }, { name: 'Otávio Lins', duty: 'Compras', phone: '(31) 3591-2210', email: 'compras@metalurgicahorizonte.com.br' }],
        addresses: [
          { purpose: 'Sede', line: 'Av. das Indústrias', number: '1800', district: 'Distrito Industrial Paulo Camilo', zip: '32669-000', city: 'Betim', state: 'MG' },
          { purpose: 'Entrega', line: 'Av. das Indústrias · Portaria 2', number: '1800', district: 'Distrito Industrial Paulo Camilo', zip: '32669-000', city: 'Betim', state: 'MG' },
        ],
      }),
      bp({ id: 'c6', name: 'Rede Varejo Prime', document: '67.890.123/0001-60', roles: ['Cliente'], city: 'São Paulo, SP', contact: 'Nina Lopes', email: 'nina@varejoprime.com.br', vertical: 'Indústria' }),
      bp({ id: 'f1', name: 'Polímeros Minas', document: '71.111.111/0001-11', roles: ['Fornecedor'], city: 'Betim, MG', contact: 'César Mota', email: 'vendas@polimerosminas.com.br' }),
      bp({ id: 'f2', name: 'TecnoPoli', document: '72.222.222/0001-22', roles: ['Fornecedor'], city: 'Campinas, SP', contact: 'Bia Lima', email: 'bia@tecnopoli.com.br' }),
      bp({ id: 'f3', name: 'EletroSul Componentes', document: '73.333.333/0001-33', roles: ['Fornecedor'], city: 'Joinville, SC', contact: 'Luiz Reis', email: 'luiz@eletrosul.com.br' }),
      bp({
        id: 'p-norte', name: 'Oficina Norte', legalName: 'Oficina Norte Ltda', tradeName: 'Oficina Norte', document: '08.444.555/0001-66', roles: ['Cliente', 'Fornecedor'], city: 'Sabará, MG', contact: 'Helena Prado', email: 'helena@oficinanorte.com.br', vertical: 'Indústria', companyId: 'EMP-1',
        contacts: [{ name: 'Helena Prado', duty: 'Comercial', phone: '31 3333-1000', email: 'helena@oficinanorte.com.br' }, { name: 'Ivo Prado', duty: 'Financeiro', phone: '31 3333-1001', email: 'ivo@oficinanorte.com.br' }],
        addresses: [{ purpose: 'Sede', line: 'Rua do Comércio, 40', city: 'Sabará', state: 'MG' }, { purpose: 'Entrega', line: 'Rua do Comércio, 40', city: 'Sabará', state: 'MG' }],
      }),
    ],
    productRevisions: [
      { id: 'rev-a11-c', itemId: 'pa-a11-ext', code: 'C', status: 'Liberada', createdAt: '2026-08-02T10:00:00.000Z', releasedAt: '2026-08-10T14:00:00.000Z', releasedBy: 'Eduardo Freitas', notes: 'Reforço do alojamento do conector.' },
      { id: 'rev-a11-d', itemId: 'pa-a11-ext', code: 'D', status: 'Rascunho', createdAt: '2026-10-13T10:00:00.000Z', notes: 'Nova vedação para uso portuário.' },
      { id: 'rev-impact-b', itemId: 'pa-a11-imp', code: 'B', status: 'Liberada', createdAt: '2026-07-01T10:00:00.000Z', releasedAt: '2026-07-09T10:00:00.000Z', releasedBy: 'Eduardo Freitas', notes: 'Versão vigente.' },
    ],
    engineeringChanges: [],
    revisionRequests: [],
    services: [
      { id: 'sv-mont', tenantId: 'tenant-roboflex', code: 'SV-PRO-001', name: 'Montagem mecânica', operation: 'Montagem mecânica', productionSectorId: 'pset-manufatura', productionSubsectorId: 'psub-mecanica', productionStageId: 'petp-montagem', unit: 'hora', status: 'Ativo', sellable: false, usableInServiceOrder: false, usableInRouting: true, place: 'Roboflex', executor: 'Própria', sectorId: 'sec-pro', teamLabel: 'Montagem', standardSeconds: 360, cost: 52, price: 0, instructions: [] },
      { id: 'sv-prev', tenantId: 'tenant-roboflex', code: 'SV-MAN-002', name: 'Preventiva em injetora', unit: 'hora', status: 'Ativo', sellable: false, usableInServiceOrder: true, usableInRouting: false, place: 'Roboflex', executor: 'Própria', sectorId: 'sec-ser', teamLabel: 'Manutenção', standardSeconds: 10800, cost: 95, price: 0, instructions: [{ version: 1, text: 'Executar o plano preventivo da injetora e registrar o que foi encontrado.', author: 'Carga inicial', createdAt: '2026-08-01T12:00:00.000Z', origin: 'Carga inicial' }] },
      { id: 'sv-campo', tenantId: 'tenant-roboflex', code: 'SV-AST-003', name: 'Visita técnica em campo', unit: 'visita', status: 'Ativo', sellable: true, usableInServiceOrder: true, usableInRouting: false, place: 'Cliente', executor: 'Própria', sectorId: 'sec-ser', teamLabel: 'Assistência', standardSeconds: 14400, cost: 320, price: 480, instructions: [{ version: 1, text: 'Atender no cliente, testar o produto e registrar o relatório da visita.', author: 'Carga inicial', createdAt: '2026-08-01T12:00:00.000Z', origin: 'Carga inicial' }] },
      { id: 'sv-lab', tenantId: 'tenant-roboflex', code: 'SV-TER-004', name: 'Ensaio IP65 em laboratório', unit: 'un', status: 'Ativo', sellable: true, usableInServiceOrder: false, usableInRouting: false, place: 'Outro', executor: 'Terceirizado', datasheetName: 'IP65-datasheet.pdf', supplierId: 'f3', cost: 850, price: 1200, instructions: [] },
      { id: 'sv-inst', tenantId: 'tenant-roboflex', code: 'SV-AST-005', name: 'Instalação da vitrine no ponto de venda', unit: 'un', status: 'Ativo', sellable: true, usableInServiceOrder: true, usableInRouting: false, place: 'Cliente', executor: 'Própria', sectorId: 'sec-ser', teamLabel: 'Assistência', standardSeconds: 2700, cost: 35, price: 60, instructions: [] },
      ...productionServices(),
    ],
    productionSectors: [
      { id: 'pset-manufatura', tenantId: 'tenant-roboflex', name: 'Manufatura' },
      { id: 'pset-producao', tenantId: 'tenant-roboflex', name: 'Produção' },
    ],
    productionSubsectors: [
      { id: 'psub-grafica', tenantId: 'tenant-roboflex', sectorId: 'pset-manufatura', name: 'Gráfica' },
      { id: 'psub-mecanica', tenantId: 'tenant-roboflex', sectorId: 'pset-manufatura', name: 'Mecânica' },
      { id: 'psub-acabamento', tenantId: 'tenant-roboflex', sectorId: 'pset-manufatura', name: 'Acabamento' },
      { id: 'psub-eletro', tenantId: 'tenant-roboflex', sectorId: 'pset-manufatura', name: 'Eletroeletrônica' },
      { id: 'psub-pintura', tenantId: 'tenant-roboflex', sectorId: 'pset-manufatura', name: 'Pintura' },
      { id: 'psub-injecao', tenantId: 'tenant-roboflex', sectorId: 'pset-producao', name: 'Injeção' },
      { id: 'psub-usinagem', tenantId: 'tenant-roboflex', sectorId: 'pset-producao', name: 'Usinagem' },
      { id: 'psub-ferramentaria', tenantId: 'tenant-roboflex', sectorId: 'pset-producao', name: 'Ferramentaria' },
    ],
    productionStages: PRODUCTION_STAGES.map(([id, name]) => ({ id, tenantId: 'tenant-roboflex', name })),
    demands: [
      { id: 'DM-104', kind: 'Material', itemId: 'mp-tpu', description: 'TPU para OP urgente', quantity: 38, origin: 'OP', originId: 'OP-24035', neededBy: '2026-10-18', priority: 'Urgente', status: 'Em atendimento', assigneeRole: 'Compras', requester: 'u5', purchaseOrderId: 'PC-7310', supplierId: 'f2', estimatedCost: 1660, notes: 'Sem TPU a OP de montagem para no dia 18.', createdAt: '2026-10-15T07:30:00.000Z' },
      { id: 'DM-103', kind: 'Serviço', serviceId: 'sv-lab', description: 'Ensaio externo do projeto Mining S10', quantity: 1, origin: 'Projeto', originId: 'PRJ-26-014', neededBy: '2026-10-24', priority: 'Alta', status: 'Em atendimento', assigneeRole: 'Compras', requester: 'u13', projectId: 'PRJ-26-014', supplierId: 'f3', estimatedCost: 850, notes: 'Laboratório credenciado; ensaio IP65 com 6 amostras do protótipo.', createdAt: '2026-10-14T13:00:00.000Z' },
      { id: 'DM-102', kind: 'Material', itemId: 'cp-placa', description: 'Placa para assistência em garantia', quantity: 2, origin: 'Assistência', originId: 'AT-26018', neededBy: '2026-10-17', priority: 'Alta', status: 'Aberta', assigneeRole: 'Almoxarifado', requester: 'u15', estimatedCost: 64, createdAt: '2026-10-15T08:20:00.000Z' },
      { id: 'DM-105', kind: 'Serviço', serviceId: 'sv-prev', description: 'Revisão do cilindro da Injetora 03', quantity: 100, origin: 'Manutenção', neededBy: '2026-10-28', priority: 'Alta', status: 'Aberta', assigneeRole: 'Compras', requester: 'u11', estimatedCost: 9500, budgetCategoryId: 'BC-OPER', budgetPeriod: '2026-10', createdAt: '2026-10-18T09:00:00.000Z' },
      { id: 'DM-106', kind: 'Material', itemId: 'mp-abs', description: 'Baixa de lote reprovado na inspeção', quantity: 1, origin: 'Manual', neededBy: '2026-10-20', priority: 'Alta', status: 'Aberta', assigneeRole: 'Qualidade', requester: 'u11', estimatedCost: 150000, budgetCategoryId: 'BC-PERDAS', budgetPeriod: '2026-10', createdAt: '2026-10-19T09:00:00.000Z' },
      { id: 'DM-107', kind: 'Material', itemId: 'cp-cabo', description: 'Cabo para o protótipo do pátio', quantity: 4, origin: 'Oportunidade', originId: 'OPP-26043', neededBy: '2026-11-05', priority: 'Normal', status: 'Aberta', assigneeRole: 'Compras', requester: 'u12', estimatedCost: 56, createdAt: '2026-10-16T15:00:00.000Z' },
      { id: 'DM-108', kind: 'Material', itemId: 'pa-a11-ext', description: 'Case Extreme · Samsung Tab A11 para teste no pátio', quantity: 2, unitPrice: 520, origin: 'Oportunidade', originId: 'OPP-26043', neededBy: '2026-11-12', priority: 'Normal', status: 'Aberta', assigneeRole: 'Compras', requester: 'u12', estimatedCost: 1040, createdAt: '2026-10-17T10:00:00.000Z' },
    ],
    purchaseOrders: [
      { id: 'PC-7310', supplierId: 'f2', demandIds: ['DM-104'], itemId: 'mp-tpu', quantity: 40, received: 20, unitPrice: 41.5, promisedDate: '2026-10-17', status: 'Recebido parcial', quotes: [{ supplierId: 'f2', unitPrice: 41.5, leadDays: 2, selected: true }, { supplierId: 'f1', unitPrice: 39.8, leadDays: 7, selected: false }], budgetId: 'ORC-MAT-10', createdAt: '2026-10-14T14:00:00.000Z' },
    ],
    opportunities: [
      { id: 'OPP-26042', tenantId: 'tenant-roboflex', partnerId: 'c1', title: 'Renovação tablets mina Norte', ownerId: 'u12', stage: 'Proposta', temperature: 'Quente', value: 102194, mrr: 8500, probability: 55, statusNote: 'Proposta enviada, cliente revisa a entrega antes da parada.', nextAction: 'Alinhar a entrega antes da parada', expectedClose: '2026-10-22', source: 'Indicação', contact: 'Marcelo Dias', phone: '(31) 98800-1200', email: 'marcelo.dias@cliente.com', segment: 'Mineração', dealType: 'Venda', itemIds: ['pa-s9-min', 'pa-a11-ext'], quantity: 144, createdAt: '2026-09-22T10:00:00.000Z', notes: 'Troca de 120 tablets na mina Norte e 24 na usina. Cliente exige IP68 e entrega antes da parada de dezembro.', observation: '<p>Cliente quer a troca antes da parada de dezembro. O concorrente ofereceu prazo maior, sem o IP68.</p><ul><li>120 tablets na mina Norte</li><li>24 na usina</li></ul>', activities: [{ id: 'act-meet', at: '2026-11-04T14:00:00.000Z', type: 'Reunião', text: 'Alinhar a entrega antes da parada', details: 'Confirmar o lote da mina Norte e a data que cabe antes de dezembro.', done: false, createdBy: 'Lucas Lima', calendar: { ownerUserId: 'u16', ownerName: 'Lucas Lima', externalId: 'gcal-sim-act-meet', guests: [{ name: 'Marcelo Dias', email: 'marcelo.dias@cliente.com', role: 'contato' }, { name: 'Camila Nunes', email: 'camila@roboflex.com.br', role: 'vendedor' }] } }, { id: 'act-1', at: '2026-10-15T09:00:00.000Z', type: 'Reunião', text: 'Validação técnica com operação', details: 'Operação confirmou o IP68 e a troca na parada.', done: true, createdBy: 'Camila Nunes', calendar: { ownerUserId: 'u12', ownerName: 'Camila Nunes', externalId: 'gcal-sim-act-1', guests: [{ name: 'Marcelo Dias', email: 'marcelo.dias@cliente.com', role: 'contato' }] }, attachments: [{ id: 'anx-1', name: 'Transcrição do Google Meet.txt', kind: 'transcrição', source: 'google', mime: 'text/plain', size: 96, at: '2026-10-15T10:00:00.000Z', dataUrl: 'data:text/plain;charset=utf-8,Transcri%C3%A7%C3%A3o%20simulada%20do%20Google%20Meet.' }, { id: 'anx-2', name: 'Gravação do Google Meet.mp4', kind: 'gravação', source: 'google', mime: 'video/mp4', size: 0, at: '2026-10-15T10:00:00.000Z' }] }] },
      { id: 'OPP-26043', tenantId: 'tenant-roboflex', partnerId: 'c5', title: 'Cases para coletores do pátio', ownerId: 'u12', stage: 'Levantamento', temperature: 'Morno', value: 62400, mrr: 4200, probability: 35, nextAction: 'Apresentar protótipo', expectedClose: '2026-10-29', source: 'Site', contact: 'Fábio Luz', segment: 'Logística', dealType: 'Venda', itemIds: ['pa-a11-ext'], quantity: 60, createdAt: '2026-10-06T15:00:00.000Z', activities: [{ id: 'act-2', at: '2026-10-16T13:00:00.000Z', type: 'Tarefa', text: 'Enviar desenho da fixação', details: 'O pátio precisa do furo de fixação alinhado ao coletor atual.', done: false }] },
      { id: 'OPP-26044', tenantId: 'tenant-roboflex', partnerId: 'c2', title: 'Prospecção frota leve', ownerId: 'u12', stage: 'Novo contato', temperature: 'Frio', value: 28000, mrr: 1800, probability: 10, nextAction: 'Retornar ligação', expectedClose: '2026-12-15', source: 'Prospecção', contact: 'Bianca Alves', segment: 'Logística', dealType: 'Venda', itemIds: ['pa-lite-ipad'], quantity: 40, createdAt: '2026-10-20T11:00:00.000Z', activities: [] },
      { id: 'OPP-26045', tenantId: 'tenant-roboflex', partnerId: 'c1', title: 'Novo case para coletor portuário', ownerId: 'u12', stage: 'Qualificação', temperature: 'Quente', value: 180000, mrr: 12000, probability: 20, statusNote: 'Cliente pediu vedação nova. PAP com a engenharia.', nextAction: 'Acompanhar a mudança de engenharia', expectedClose: '2026-11-30', source: 'Outro', contact: 'Marcelo Dias', segment: 'Mineração', dealType: 'Venda', quantity: 200, createdAt: '2026-10-08T09:00:00.000Z', notes: 'Produto ainda não existe. A engenharia abre a estrutura depois do PAP.', activities: [] },
      { id: 'OPP-26040', tenantId: 'tenant-roboflex', partnerId: 'c2', title: 'Padronização frota 2027', ownerId: 'u12', stage: 'Ganho', temperature: 'Quente', value: 49600, mrr: 3100, probability: 100, nextAction: 'Acompanhar primeiro lote', expectedClose: '2026-10-10', wonAt: '2026-10-10', source: 'Cliente existente', contact: 'Bianca Alves', segment: 'Logística', dealType: 'Venda', itemIds: ['pa-a11-ext'], quantity: 80, createdAt: '2026-09-10T09:00:00.000Z', activities: [] },
      { id: 'OPP-26039', tenantId: 'tenant-roboflex', partnerId: 'c5', title: 'Cases da safra anterior', ownerId: 'u12', stage: 'Perdido', temperature: 'Frio', value: 22000, mrr: 0, probability: 0, lossReason: 'Preço', nextAction: '—', expectedClose: '2026-09-30', source: 'Indicação', contact: 'Fábio Luz', segment: 'Logística', dealType: 'Venda', createdAt: '2026-08-12T09:00:00.000Z', activities: [] },
      { id: 'OPP-26047', tenantId: 'tenant-roboflex', partnerId: 'c7', title: 'Tablets na produção · cases e bases', ownerId: 'u12', stage: 'Proposta', temperature: 'Quente', value: 4704, mrr: 392, probability: 55, statusNote: 'Achou a Roboflex pelo site. Proposta com 18% de desconto aguarda aprovação do gestor.', nextAction: 'Confirmar compatibilidade com o SM-X133 e o ambiente com óleo', expectedClose: '2026-11-28', source: 'Site', contact: 'Renata Moura', email: 'renata.moura@metalurgicahorizonte.com.br', segment: 'Indústria', dealType: 'Venda', itemIds: ['cst040435', 'bse040021'], quantity: 24, createdAt: '2026-10-21T10:00:00.000Z', notes: '12 cases Impact parafusadas para Tab A11 SM-X133 e 12 bases adesivas tamanho C, sujeitas à confirmação técnica de compatibilidade com os tablets e o ambiente.', activities: [{ id: 'act-mh-1', at: '2026-11-12T10:00:00.000Z', type: 'Tarefa', text: 'Validar compatibilidade técnica', details: 'Engenharia confirma o encaixe do SM-X133 e a fixação da base adesiva em chapa pintada.', done: false }] },
      { id: 'OPP-26048', tenantId: 'tenant-roboflex', partnerId: 'c7', title: 'Case personalizada para o MH-IND-10', ownerId: 'u12', stage: 'Levantamento', temperature: 'Morno', value: 48000, mrr: 0, probability: 35, statusNote: 'Produto inexistente. P&D avalia a viabilidade no PRJ-26-021.', nextAction: 'Aguardar parecer de viabilidade do P&D', expectedClose: '2027-02-15', source: 'Site', contact: 'Renata Moura', segment: 'Indústria', dealType: 'Venda', itemIds: ['mh-pd-001'], quantity: 40, createdAt: '2026-10-21T10:30:00.000Z', notes: 'Tablet industrial próprio do cliente, fora do catálogo. Depende de análise e possível desenvolvimento.', activities: [] },
      { id: 'OPP-26049', tenantId: 'tenant-roboflex', companyId: 'EMP-3', partnerId: 'c7', title: 'Locação de unidade de demonstração', ownerId: 'u12', stage: 'Qualificação', temperature: 'Morno', value: 900, mrr: 450, probability: 20, statusNote: 'Quer testar uma unidade antes da compra. Depende de disponibilidade e condições.', nextAction: 'Aprovar o contrato LC-1', expectedClose: '2026-11-18', source: 'Site', contact: 'Renata Moura', segment: 'Indústria', dealType: 'Locação', createdAt: '2026-10-21T11:00:00.000Z', activities: [] },
    ],
    salesGoals: [
      { tenantId: 'tenant-roboflex', companyId: 'EMP-1', year: 2026, amount: 40000000 },
    ],
    sellerLinks: [], effortRules: [], effortRecords: [], saleInvoices: [], channelCases: [], legacyImportIssues: [],
    proposals: [
      { id: 'PROP-26042-v2', rootId: 'PROP-26042', version: 2, companyId: 'EMP-1', opportunityId: 'OPP-26042', partnerId: 'c1', lines: [{ itemId: 'pa-s9-min', description: 'Case Mining · Galaxy Tab S9 FE', quantity: 120, unitPrice: 745, patternId: 'PAD-1' }, { itemId: 'pa-a11-ext', description: 'Case Extreme · Samsung Tab A11', quantity: 24, unitPrice: 520 }, { serviceId: 'sv-campo', description: 'Implantação em campo', quantity: 2, unitPrice: 1200 }], discount: 2, paymentTerms: '28/56 dias', validUntil: '2026-12-04', suggestedDate: '2026-11-28', status: 'Enviada', createdBy: 'Camila Nunes', createdAt: '2026-10-13T14:00:00.000Z', fiscalScenario: '1 - Venda direta', transport: { freightType: '1 - Contratação', packaging: 'Caixa de papelão', volumes: 6 } },
      { id: 'PROP-26042', version: 1, companyId: 'EMP-1', opportunityId: 'OPP-26042', partnerId: 'c1', lines: [{ itemId: 'pa-s9-min', description: 'Case Mining · Galaxy Tab S9 FE', quantity: 100, unitPrice: 760, patternId: 'PAD-1' }, { itemId: 'pa-a11-ext', description: 'Case Extreme · Samsung Tab A11', quantity: 24, unitPrice: 520 }], discount: 0, paymentTerms: '28 dias', validUntil: '2026-10-09', suggestedDate: '2026-11-28', status: 'Cancelada', cancelReason: 'Substituída pela versão 2', createdBy: 'Camila Nunes', createdAt: '2026-09-30T14:00:00.000Z', fiscalScenario: '1 - Venda direta' },
      { id: 'PROP-26043', companyId: 'EMP-1', opportunityId: 'OPP-26043', partnerId: 'c5', lines: [{ itemId: 'pa-a11-ext', description: 'Case Extreme · Samsung Tab A11', quantity: 60, unitPrice: 520 }], discount: 0, paymentTerms: '28 dias', validUntil: '2026-11-02', suggestedDate: '2026-11-20', status: 'Rascunho', createdAt: '2026-10-15T10:00:00.000Z', fiscalScenario: '1 - Venda direta' },
      { id: 'PROP-26047', companyId: 'EMP-1', opportunityId: 'OPP-26047', partnerId: 'c7', lines: [{ itemId: 'cst040435', description: 'Case Impact Parafusada · Samsung Tab A11 SM-X133', quantity: 12, unitPrice: 389 }, { itemId: 'bse040021', description: 'Base Adesiva Tamanho C', quantity: 12, unitPrice: 89 }], discount: 18, paymentTerms: '28/56 dias', validUntil: '2026-12-15', suggestedDate: '2026-12-10', status: 'Em aprovação', version: 1, createdBy: 'Camila Nunes', approvalRequestedBy: 'Camila Nunes', createdAt: '2026-10-22T15:00:00.000Z', fiscalScenario: '1 - Venda direta' },
    ],
    technicalServiceOrders: [
      { id: 'AT-26018', partnerId: 'c2', salesOrderId: 'PV-2026-1033', productionOrderId: 'OP-24031', assetSerial: 'RF26-001842', description: 'Conector de carga intermitente em duas unidades', warranty: true, chargeable: false, technicianId: 'u15', scheduledFor: '2026-10-16', status: 'Agendada', usedItemIds: [], channel: 'Telefone', contact: 'Bianca Alves', diagnosis: 'Placa do conector com solda fria; trocar a placa nas duas unidades.', parts: [{ itemId: 'cp-placa', quantity: 2, consumed: false }], demandIds: ['DM-102'], createdAt: '2026-10-15T08:00:00.000Z' },
      { id: 'AT-26017', partnerId: 'c4', salesOrderId: 'PV-2026-1041', description: 'Avaliar suporte com folga após queda', warranty: false, chargeable: true, status: 'Aberta', usedItemIds: [], channel: 'E-mail', contact: 'Lívia Costa', parts: [], createdAt: '2026-10-14T16:20:00.000Z' },
    ],
    projects: [
      { id: 'PRJ-26-021', name: 'Case personalizada MH-IND-10', kind: 'Produto novo', scope: 'P&D', priority: 'Alta', ownerId: 'u13', partnerId: 'c7', status: 'Em andamento', startDate: '2026-10-21', endDate: '2027-01-29', itemId: 'mh-pd-001', opportunityId: 'OPP-26048', memberIds: ['u13', 'u12'], description: 'Avaliar se é viável um case para o tablet industrial MH-IND-10 da Metalúrgica Horizonte, que não existe no catálogo. O item MH-PD-001 tem código provisório e fica bloqueado para venda até a Engenharia liberar a estrutura.', risks: ['Cliente ainda não enviou a unidade do tablet para medição', 'Pode exigir molde novo'], milestones: [{ id: 'm6', title: 'Receber tablet para medição', dueDate: '2026-11-06', done: true, doneAt: '2026-11-05' }, { id: 'm7', title: 'Parecer de viabilidade', dueDate: '2026-11-20', done: false }, { id: 'm8', title: 'Protótipo aprovado pelo cliente', dueDate: '2027-01-15', done: false }] },
      { id: 'PRJ-26-014', name: 'Case Mining Galaxy Tab S10', kind: 'Produto novo', scope: 'P&D', priority: 'Normal', ownerId: 'u13', partnerId: 'c1', status: 'Em andamento', startDate: '2026-09-15', endDate: '2026-12-18', budgetId: 'ORC-PD-10', itemId: 'pa-s9-min', opportunityId: 'OPP-26042', memberIds: ['u13', 'u12', 'u5'], description: 'Nova versão do case Mining para o Galaxy Tab S10, puxada pela renovação da mina Norte. Reaproveita a borda do S9 e muda o encaixe da câmera.', risks: ['Ensaio IP65 depende de laboratório externo', 'Molde da tampa precisa de ajuste de 0,3 mm'], milestones: [{ id: 'm1', title: 'Requisitos aprovados', dueDate: '2026-09-30', done: true, doneAt: '2026-09-29' }, { id: 'm2', title: 'Protótipo funcional', dueDate: '2026-10-25', done: false }, { id: 'm3', title: 'Validação em campo', dueDate: '2026-11-20', done: false }] },
      { id: 'PRJ-26-011', name: 'Redução de setup molde A11', kind: 'Melhoria', scope: 'Corporativo', ownerId: 'u5', memberIds: ['u5', 'u11'], description: 'Reduzir de 55 para 30 minutos a troca do molde do Tab A11 na Injetora 02.', status: 'Planejado', startDate: '2026-10-20', endDate: '2026-11-28', milestones: [{ id: 'm4', title: 'Medição do setup atual', dueDate: '2026-10-22', done: false }, { id: 'm5', title: 'Novo carrinho de troca', dueDate: '2026-11-10', done: false }] },
    ],
    projectRequests: [
      { id: 'PRJ-0001', tenantId: 'tenant-roboflex', opportunityId: 'OPP-26045', title: 'Vedação IP68 para o coletor portuário', deadline: '2026-12-10', status: 'Em análise', requestedBy: 'Camila Nunes', requestedAt: '2026-10-20T10:00:00.000Z' },
    ],
    budgetGroups: [],
    budgetCategories: [
      { id: 'BC-ROB', tenantId: 'tenant-roboflex', code: '01.01', name: 'Receita Bruta de Vendas', group: '01. Receita Operacional Bruta', status: 'Ativa', nature: 'Receita', audit: [] },
      { id: 'BC-CMV', tenantId: 'tenant-roboflex', code: '03.01', name: 'Custo Mercadoria Vendida', group: '03. Custos', status: 'Ativa', audit: [] },
      { id: 'BC-CMV-1', tenantId: 'tenant-roboflex', code: '03.01.01', name: 'Compras de Matéria Prima', group: '03. Custos', parentId: 'BC-CMV', status: 'Ativa', responsibleUserId: 'u3', executorSectorId: 'sec-sup', audit: [] },
      { id: 'BC-CMV-2', tenantId: 'tenant-roboflex', code: '03.01.02', name: 'Compra de Serviços Terceirizados', group: '03. Custos', parentId: 'BC-CMV', status: 'Ativa', responsibleUserId: 'u3', executorSectorId: 'sec-sup', audit: [] },
      { id: 'BC-CMV-3', tenantId: 'tenant-roboflex', code: '03.01.03', name: 'Compras de Mercadorias para Revenda', group: '03. Custos', parentId: 'BC-CMV', status: 'Ativa', audit: [] },
      { id: 'BC-CMV-4', tenantId: 'tenant-roboflex', code: '03.01.04', name: 'Embalagens', group: '03. Custos', parentId: 'BC-CMV', status: 'Ativa', audit: [] },
      { id: 'BC-CMV-5', tenantId: 'tenant-roboflex', code: '03.01.05', name: 'Materiais e Insumos para SaaS', group: '03. Custos', parentId: 'BC-CMV', status: 'Ativa', audit: [] },
      { id: 'BC-OPER', tenantId: 'tenant-roboflex', code: '03.02', name: 'Custo Operacional', group: '03. Custos', status: 'Ativa', responsibleUserId: 'u5', executorSectorId: 'sec-pro', audit: [] },
      { id: 'BC-DEPREC', tenantId: 'tenant-roboflex', code: '03.03', name: 'Custo Máquinas - Depreciação', group: '03. Custos', status: 'Ativa', audit: [] },
      { id: 'BC-PESSOAL', tenantId: 'tenant-roboflex', code: '03.04', name: 'Custo de Pessoal', group: '03. Custos', status: 'Ativa', audit: [] },
      { id: 'BC-VENDAS', tenantId: 'tenant-roboflex', code: '03.05', name: 'Custo com Vendas e Marketing', group: '03. Custos', status: 'Ativa', audit: [] },
      { id: 'BC-PD', tenantId: 'tenant-roboflex', code: '03.06', name: 'Custo com Pesquisa e Desenvolvimento', group: '03. Custos', status: 'Ativa', responsibleUserId: 'u13', executorSectorId: 'sec-eng', audit: [] },
      { id: 'BC-MAT-PD', tenantId: 'tenant-roboflex', code: '03.07', name: 'Materiais Pesquisa e Desenvolvimento', group: '03. Custos', status: 'Ativa', audit: [] },
      { id: 'BC-GARANTIA', tenantId: 'tenant-roboflex', code: '03.08', name: 'Custo com Garantia e Perdas', group: '03. Custos', status: 'Ativa', responsibleUserId: 'u11', executorSectorId: 'sec-ser', audit: [] },
      { id: 'BC-PERDAS', tenantId: 'tenant-roboflex', code: '03.09', name: 'Perdas', group: '03. Custos', status: 'Ativa', responsibleUserId: 'u14', executorSectorId: 'sec-fin', audit: [] },
      { id: 'BC-IMPOSTOS', tenantId: 'tenant-roboflex', code: '02.01', name: 'Impostos e Taxas', group: '02. Deduções da Receita', status: 'Ativa', audit: [] },
      { id: 'BC-DEVOL', tenantId: 'tenant-roboflex', code: '02.02', name: 'Devoluções e Reembolsos', group: '02. Deduções da Receita', status: 'Ativa', audit: [] },
      { id: 'BC-CAPEX', tenantId: 'tenant-roboflex', code: '09.01', name: 'Máquinas e Moldes', group: '09. Investimentos (CAPEX)', status: 'Ativa', isCapex: true, responsibleUserId: 'u13', executorSectorId: 'sec-pro', audit: [] },
    ],
    budgets: [
      { id: 'ORC-ROB-10', tenantId: 'tenant-roboflex', categoryId: 'BC-ROB', period: '2026', amount: 48000000, alertThreshold: 80, blockOnOverrun: false, audit: [] },
      { id: 'ORC-CMV-10', tenantId: 'tenant-roboflex', categoryId: 'BC-CMV', period: '2026', amount: 2160000, alertThreshold: 80, blockOnOverrun: true, audit: [] },
      { id: 'ORC-CMV-1', tenantId: 'tenant-roboflex', categoryId: 'BC-CMV-1', period: '2026', amount: 432000, alertThreshold: 80, blockOnOverrun: true, audit: [], sectorAllocations: [{ sectorId: 'sec-sup', amount: 432000 }] },
      { id: 'ORC-CMV-2', tenantId: 'tenant-roboflex', categoryId: 'BC-CMV-2', period: '2026', amount: 432000, alertThreshold: 80, blockOnOverrun: true, audit: [], sectorAllocations: [{ sectorId: 'sec-sup', amount: 400000 }] },
      { id: 'ORC-CMV-3', tenantId: 'tenant-roboflex', categoryId: 'BC-CMV-3', period: '2026', amount: 432000, alertThreshold: 80, blockOnOverrun: true, audit: [] },
      { id: 'ORC-CMV-4', tenantId: 'tenant-roboflex', categoryId: 'BC-CMV-4', period: '2026', amount: 432000, alertThreshold: 80, blockOnOverrun: true, audit: [] },
      { id: 'ORC-CMV-5', tenantId: 'tenant-roboflex', categoryId: 'BC-CMV-5', period: '2026', amount: 432000, alertThreshold: 80, blockOnOverrun: true, audit: [] },
      { id: 'ORC-OPER-10', tenantId: 'tenant-roboflex', categoryId: 'BC-OPER', period: '2026', amount: 384000, alertThreshold: 80, blockOnOverrun: true, audit: [], sectorAllocations: [{ sectorId: 'sec-pro', amount: 230400 }, { sectorId: 'sec-eng', amount: 96000 }, { sectorId: 'sec-sup', amount: 57600 }] },
      { id: 'ORC-PD-10', tenantId: 'tenant-roboflex', categoryId: 'BC-PD', period: '2026', amount: 1440000, alertThreshold: 80, blockOnOverrun: true, audit: [], sectorAllocations: [{ sectorId: 'sec-eng', amount: 864000 }, { sectorId: 'sec-pro', amount: 576000 }] },
      { id: 'ORC-GAR-10', tenantId: 'tenant-roboflex', categoryId: 'BC-GARANTIA', period: '2026', amount: 264000, alertThreshold: 80, blockOnOverrun: false, audit: [], sectorAllocations: [{ sectorId: 'sec-ser', amount: 264000 }] },
      { id: 'ORC-PERDAS-10', tenantId: 'tenant-roboflex', categoryId: 'BC-PERDAS', period: '2026', amount: 144000, alertThreshold: 75, blockOnOverrun: true, audit: [] },
      { id: 'ORC-CAPEX-10', tenantId: 'tenant-roboflex', categoryId: 'BC-CAPEX', period: '2026', amount: 600000, alertThreshold: 80, blockOnOverrun: false, audit: [], sectorAllocations: [{ sectorId: 'sec-pro', amount: 420000 }, { sectorId: 'sec-eng', amount: 180000 }] },
    ],
    budgetEntries: [
      { id: 'BL-1', tenantId: 'tenant-roboflex', kind: 'Previsão', categoryId: 'BC-CMV-1', period: '2026-10', amount: 22000, openAmount: 22000, status: 'Ativo', sourceModule: 'Compras', sourceType: 'Pedido de compra', sourceId: 'PC-7310', description: 'TPU antichoque 85A', sectorId: 'sec-sup', createdAt: '2026-10-08T10:00:00.000Z', events: [] },
      { id: 'BL-9', tenantId: 'tenant-roboflex', kind: 'Previsão', categoryId: 'BC-CMV-2', period: '2026-10', amount: 9800, openAmount: 9800, status: 'Ativo', sourceModule: 'Compras', sourceType: 'Pedido de compra', sourceId: 'PC-7314', description: 'Usinagem de insertos', sectorId: 'sec-sup', createdAt: '2026-10-08T11:00:00.000Z', events: [] },
      { id: 'BL-10', tenantId: 'tenant-roboflex', kind: 'Previsão', categoryId: 'BC-CMV-3', period: '2026-10', amount: 8400, openAmount: 8400, status: 'Ativo', sourceModule: 'Compras', sourceType: 'Pedido de compra', sourceId: 'PC-7315', description: 'Acessório para revenda', sectorId: 'sec-sup', createdAt: '2026-10-08T11:20:00.000Z', events: [] },
      { id: 'BL-11', tenantId: 'tenant-roboflex', kind: 'Previsão', categoryId: 'BC-CMV-4', period: '2026-10', amount: 5000, openAmount: 5000, status: 'Ativo', sourceModule: 'Compras', sourceType: 'Pedido de compra', sourceId: 'PC-7316', description: 'Caixas de embarque', sectorId: 'sec-sup', createdAt: '2026-10-08T11:40:00.000Z', events: [] },
      { id: 'BL-12', tenantId: 'tenant-roboflex', kind: 'Previsão', categoryId: 'BC-CMV-5', period: '2026-10', amount: 3000, openAmount: 3000, status: 'Ativo', sourceModule: 'Compras', sourceType: 'Pedido de compra', sourceId: 'PC-7317', description: 'Insumos de identificação', sectorId: 'sec-sup', createdAt: '2026-10-08T12:00:00.000Z', events: [] },
      { id: 'BL-2', tenantId: 'tenant-roboflex', kind: 'Realizado pago', categoryId: 'BC-CMV-1', period: '2026-10', amount: 96740, openAmount: 0, status: 'Liquidado', sourceModule: 'Omie', sourceType: 'Pagamento', sourceId: 'PC-7299', externalId: 'PG-7299-1', invoiceNumber: '7299', linkModule: 'Compras', linkId: 'PC-7299', description: 'NF 7299 · matérias-primas', sectorId: 'sec-sup', createdAt: '2026-10-09T14:00:00.000Z', events: [] },
      { id: 'BL-3', tenantId: 'tenant-roboflex', kind: 'Previsão', categoryId: 'BC-OPER', period: '2026-10', amount: 6800, openAmount: 6800, status: 'Ativo', sourceModule: 'Manutenção', sourceType: 'Ordem de serviço', sourceId: 'OS-1', description: 'Manutenção industrial', sectorId: 'sec-ser', createdAt: '2026-10-10T10:00:00.000Z', events: [] },
      { id: 'BL-4', tenantId: 'tenant-roboflex', kind: 'Realizado pago', categoryId: 'BC-OPER', period: '2026-10', amount: 17450, openAmount: 0, status: 'Liquidado', sourceModule: 'Omie', sourceType: 'Pagamento', sourceId: 'OS-ANT-15', externalId: 'PG-MAN-15', invoiceNumber: '4415', linkModule: 'Manutenção', linkId: 'OS-ANT-15', description: 'NF 4415 · serviços de manutenção', sectorId: 'sec-ser', createdAt: '2026-10-12T10:00:00.000Z', events: [] },
      { id: 'BL-5', tenantId: 'tenant-roboflex', kind: 'Previsão', categoryId: 'BC-PD', period: '2026-10', amount: 28500, openAmount: 28500, status: 'Ativo', sourceModule: 'Projetos', sourceType: 'Projeto', sourceId: 'PRJ-26-014', projectId: 'PRJ-26-014', description: 'Protótipos Case Mining S10', sectorId: 'sec-eng', createdAt: '2026-10-01T10:00:00.000Z', events: [] },
      { id: 'BL-7', tenantId: 'tenant-roboflex', kind: 'Previsão', categoryId: 'BC-OPER', period: '2026-10', amount: 9500, openAmount: 9500, status: 'Ativo', sourceModule: 'Demandas', sourceType: 'Serviço', sourceId: 'DM-105', description: 'Revisão do cilindro da Injetora 03', sectorId: 'sec-ser', createdAt: '2026-10-18T09:00:00.000Z', events: [] },
      { id: 'BL-13', tenantId: 'tenant-roboflex', kind: 'Previsão', categoryId: 'BC-PERDAS', period: '2026-10', amount: 150000, openAmount: 0, heldAmount: 150000, status: 'Retido', sourceModule: 'Demandas', sourceType: 'Material', sourceId: 'DM-106', description: 'Baixa de lote reprovado na inspeção', sectorId: 'sec-ser', createdAt: '2026-10-19T09:00:00.000Z', events: [] },
      { id: 'BL-6', tenantId: 'tenant-roboflex', kind: 'Realizado pago', categoryId: 'BC-PD', period: '2026-10', amount: 41600, openAmount: 0, status: 'Liquidado', sourceModule: 'Omie', sourceType: 'Pagamento', sourceId: 'PRJ-26-014', externalId: 'PG-PD-14', invoiceNumber: '4418', linkModule: 'Projetos', linkId: 'PRJ-26-014', projectId: 'PRJ-26-014', description: 'NF 4418 · ferramental e ensaios', sectorId: 'sec-eng', createdAt: '2026-10-11T10:00:00.000Z', events: [] },
      { id: 'BL-8', tenantId: 'tenant-roboflex', kind: 'Realizado pago', categoryId: 'BC-GARANTIA', period: '2026-10', amount: 890, openAmount: 0, status: 'Liquidado', sourceModule: 'Omie', sourceType: 'Pagamento', sourceId: 'NF-9012', externalId: 'PG-9012', invoiceNumber: '9012', description: 'NF 9012 · serviço avulso', sectorId: 'sec-ser', createdAt: '2026-10-18T16:00:00.000Z', events: [] },
      ...[2900000, 2800000, 3400000, 3500000, 3600000, 3500000, 3600000, 3800000, 3900000, 4000000, 4300000, 4200000].map((amount, index) => {
        const month = String(index + 1).padStart(2, '0')
        return {
          id: `BL-14-${month}`, tenantId: 'tenant-roboflex', kind: 'Realizado recebido' as const, categoryId: 'BC-ROB', period: `2025-${month}`, amount, openAmount: 0, status: 'Liquidado' as const,
          sourceModule: 'Omie' as const, sourceType: 'Recebimento', sourceId: `FAT-2025-${month}`, externalId: `PG-ROB-2025-${month}`, description: `Faturamento de ${month}/2025 · base do planejamento 2026`, createdAt: `2025-${month}-28T18:00:00.000Z`, events: [],
        }
      }),
      { id: 'BL-15', tenantId: 'tenant-roboflex', kind: 'Realizado pago', categoryId: 'BC-CAPEX', period: '2025', amount: 480000, openAmount: 0, status: 'Liquidado', sourceModule: 'Omie', sourceType: 'Pagamento', sourceId: 'CAPEX-2025', externalId: 'PG-CAPEX-2025', description: 'Investimentos em máquinas e moldes de 2025 · base do planejamento 2026', createdAt: '2025-12-31T18:00:00.000Z', events: [] },
      { id: 'BL-18', tenantId: 'tenant-roboflex', kind: 'Realizado pago', categoryId: 'BC-OPER', period: '2025', amount: 120000, openAmount: 0, status: 'Liquidado', sourceModule: 'Omie', sourceType: 'Pagamento', sourceId: 'OPER-2025-400', description: 'Custo operacional de 2025 em Operações', sectorId: 'sec-pro', createdAt: '2025-12-31T18:00:00.000Z', events: [] },
      { id: 'BL-19', tenantId: 'tenant-roboflex', kind: 'Realizado pago', categoryId: 'BC-OPER', period: '2025', amount: 50000, openAmount: 0, status: 'Liquidado', sourceModule: 'Omie', sourceType: 'Pagamento', sourceId: 'OPER-2025-310', description: 'Custo operacional de 2025 em Engenharia', sectorId: 'sec-eng', createdAt: '2025-12-31T18:00:00.000Z', events: [] },
      { id: 'BL-20', tenantId: 'tenant-roboflex', kind: 'Realizado pago', categoryId: 'BC-OPER', period: '2025', amount: 30000, openAmount: 0, status: 'Liquidado', sourceModule: 'Omie', sourceType: 'Pagamento', sourceId: 'OPER-2025-320', description: 'Custo operacional de 2025 em Suprimentos', sectorId: 'sec-sup', createdAt: '2025-12-31T18:00:00.000Z', events: [] },
    ],
    budgetExceptions: [
      { id: 'BX-1', tenantId: 'tenant-roboflex', kind: 'Sem categoria', status: 'Pendente', sourceModule: 'Omie', sourceId: 'PG-SEM-CAT', description: 'NF 8891 sem categoria', amount: 3250, categoryIds: [], period: '2026-10', createdAt: '2026-10-16T10:00:00.000Z' },
      { id: 'BX-4', tenantId: 'tenant-roboflex', kind: 'Sem vínculo', status: 'Pendente', sourceModule: 'Omie', sourceId: 'PG-9012', description: 'NF 9012 entrou no custo de garantia e ainda não aponta para um documento', amount: 890, categoryIds: ['BC-GARANTIA'], period: '2026-10', createdAt: '2026-10-18T16:00:00.000Z' },
      { id: 'BX-3', tenantId: 'tenant-roboflex', kind: 'Saldo excedido', status: 'Pendente', sourceModule: 'Demandas', sourceId: 'DM-106', description: 'Baixa de lote reprovado na inspeção: excede o saldo anual de Perdas em R$ 6.000,00', amount: 150000, categoryIds: ['BC-PERDAS'], period: '2026-10', createdAt: '2026-10-19T09:00:00.000Z' },
      { id: 'BX-2', tenantId: 'tenant-roboflex', kind: 'Saldo excedido', status: 'Autorizada', sourceModule: 'Demandas', sourceId: 'DM-EXC-1', description: 'Compra emergencial autorizada acima do saldo', amount: 14800, categoryIds: ['BC-PERDAS'], period: '2026-10', createdAt: '2026-10-14T10:00:00.000Z', decidedAt: '2026-10-14T11:00:00.000Z', decidedBy: 'Marina Souza', decisionNote: 'Parada de cliente crítico' },
    ],
    budgetSimulations: [],
    budgetAlerts: [
      { id: 'BAL-1', tenantId: 'tenant-roboflex', categoryId: 'BC-CMV', period: '2026-10', kind: 'Alerta', threshold: 80, use: 80.52, message: 'Custo Mercadoria Vendida 2026-10 atingiu 80,52% (limiar 80%)', notifiedRoles: ['Compras', 'Financeiro'], notifiedUserIds: ['u3', 'u14'], status: 'Aberto', at: '2026-10-18T14:05:00.000Z' },
      { id: 'BAL-2', tenantId: 'tenant-roboflex', categoryId: 'BC-PERDAS', period: '2026-10', kind: 'Bloqueio', threshold: 100, use: 0, message: 'DM-106 retido: baixa de lote reprovado excede o saldo anual de Perdas em R$ 6.000,00', notifiedRoles: ['Financeiro', 'Gestor'], notifiedUserIds: ['u14'], status: 'Aberto', at: '2026-10-19T09:00:00.000Z', sourceId: 'DM-106' },
    ],
    omieCategoryInbox: [
      { omieId: 'OMIE-04.01', code: '04.01', name: 'Frete sobre vendas', group: '04. Despesas Variáveis' },
    ],
    omiePayments: [
      { id: 'PG-SEM-CAT', invoiceNumber: '8891', sourceId: 'NF-8891', description: 'NF 8891 sem categoria', amount: 3250, paidAt: '2026-10-16T09:30:00.000Z', categoryIds: [], event: 'Pagamento' },
      { id: 'PG-9012', invoiceNumber: '9012', sourceId: 'NF-9012', description: 'NF 9012 · serviço avulso', amount: 890, paidAt: '2026-10-18T16:00:00.000Z', categoryIds: ['BC-GARANTIA'], event: 'Pagamento' },
      { id: 'PG-PARCIAL-7310', sourceId: 'PC-7310', amount: 11240, paidAt: '2026-10-18T14:00:00.000Z', categoryIds: ['BC-CMV'], event: 'Pagamento' },
      { id: 'PG-ESTORNO-7310', sourceId: 'PC-7310', amount: 1240, paidAt: '2026-10-19T09:00:00.000Z', categoryIds: ['BC-CMV'], event: 'Estorno' },
      { id: 'PG-MULTI-1', sourceId: 'NF-8892', amount: 2400, paidAt: '2026-10-19T10:00:00.000Z', categoryIds: ['BC-CMV', 'BC-OPER'], event: 'Pagamento' },
      { id: 'PG-ERRO-1', sourceId: 'PC-7000', amount: 1800, paidAt: '2026-10-18T15:00:00.000Z', categoryIds: ['BC-CMV'], event: 'Pagamento', error: 'Pagamento sem documento de origem conciliável' },
    ],
    salesOrders: [],
    omieQueue: [],
    productionOrders: [],
    cancelledProductionOrders: [],
    planningReservations: [],
    stockProductionRequests: [],
    productionAreas: [],
    requisitions: [],
    movements: [],
    downtimes: [],
    nonConformities: [],
    inspections: [],
    dispatches: [],
    maintenanceOrders: [],
    alerts: [],
    events: [],
    syncLogs: [],
    priceTables: [
      { id: 'TP-PADRAO', name: 'Tabela padrão', currency: 'BRL', channel: 'Venda direta' },
      { id: 'TP-ECOM', name: 'E-commerce', currency: 'BRL', channel: 'Loja online' },
      { id: 'TP-EXP', name: 'Exportação', currency: 'USD', channel: 'Exportação' },
    ],
    itemModels: [],
    fiscalRules: [
      { id: 'MF-1', operation: 'Venda', originUf: 'MG', destUf: 'MG', ncmPrefix: '', cfop: '5101', cst: '00', icms: 18, ipi: 0, pis: 1.65, cofins: 7.6 },
      { id: 'MF-2', operation: 'Venda', originUf: 'MG', destUf: 'MG', ncmPrefix: '3926', cfop: '5401', cst: '10', icms: 18, ipi: 6.5, pis: 1.65, cofins: 7.6 },
      { id: 'MF-3', operation: 'Venda', originUf: 'MG', destUf: '*', ncmPrefix: '3926', cfop: '6101', cst: '00', icms: 7, ipi: 6.5, pis: 1.65, cofins: 7.6 },
      { id: 'MF-4', operation: 'Venda', originUf: 'MG', destUf: 'SP', ncmPrefix: '3926', cfop: '6401', cst: '10', icms: 12, ipi: 6.5, pis: 1.65, cofins: 7.6 },
      { id: 'MF-5', operation: 'Venda', originUf: 'MG', destUf: 'RS', ncmPrefix: '3926', cfop: '6101', cst: '00', icms: 12, ipi: 6.5, pis: 1.65, cofins: 7.6 },
      { id: 'MF-6', operation: 'Venda', originUf: 'MG', destUf: '*', ncmPrefix: '', cfop: '6101', cst: '00', icms: 7, ipi: 0, pis: 1.65, cofins: 7.6 },
      { id: 'MF-7', operation: 'Transferência', originUf: 'MG', destUf: 'ES', ncmPrefix: '', cfop: '6152', cst: '41', icms: 0, ipi: 0, pis: 0, cofins: 0 },
      { id: 'MF-8', operation: 'Remessa para conserto', originUf: 'MG', destUf: '*', ncmPrefix: '', cfop: '6915', cst: '50', icms: 0, ipi: 0, pis: 0, cofins: 0 },
    ],
    functionalities: FUNCTIONALITIES,
    tenants: [
      { id: 'tenant-roboflex', legalName: 'Roboflex', tradeName: 'Roboflex', document: '00.000.000/0001-91', city: 'Minas Gerais', status: 'Ativa' },
    ],
    // Um tenant só. As empresas do grupo são cadastro interno: usuários, parceiros, produtos e pessoas são comuns.
    companies: [
      { id: 'EMP-1', tenantId: 'tenant-roboflex', legalName: 'Roboflex Indústria Ltda', tradeName: 'Roboflex', document: '00.000.000/0001-91', city: 'Minas Gerais', state: 'MG', status: 'Ativa', isDefault: true },
      { id: 'EMP-2', tenantId: 'tenant-roboflex', legalName: 'Zontec Indústria Ltda', tradeName: 'Zontec', document: '00.000.000/0002-72', city: 'Caxias do Sul', state: 'RS', status: 'Ativa', isDefault: false },
      { id: 'EMP-3', tenantId: 'tenant-roboflex', legalName: 'Roboflex Locações Ltda', tradeName: 'Locações', document: '00.000.000/0003-53', city: 'Minas Gerais', state: 'MG', status: 'Ativa', isDefault: false },
    ],
    omieConnections: [
      { id: 'OMIE-1', tenantId: 'tenant-roboflex', companyId: 'EMP-1', appKey: 'demo-roboflex', secretDefined: true, status: 'Simulada', accountLabel: 'Conta de demonstração Roboflex' },
      { id: 'OMIE-2', tenantId: 'tenant-roboflex', companyId: 'EMP-2', appKey: 'demo-zontec', secretDefined: true, status: 'Simulada', accountLabel: 'Conta de demonstração Zontec' },
    ],
    accessProfiles: seededProfiles(),
    userProfileAssignments: [],
    receipts: [],
    warrantyPolicies: [{ tenantId: 'tenant-roboflex', months: 12, terms: 'Defeito de fabricação em case, base e componentes eletrônicos. Não cobre queda, mau uso, violação do lacre nem desgaste natural da película.' }],
    warranties: [],
    rentalContracts: [],
    trainings: [],
    facilities: [
      { id: 'IN-1', tenantId: 'tenant-roboflex', code: 'INJ', name: 'Fábrica · Injeção', kind: 'Área produtiva', responsibleId: 'u11', status: 'Ativo' },
      { id: 'IN-2', tenantId: 'tenant-roboflex', code: 'MON', name: 'Fábrica · Montagem e testes', kind: 'Área produtiva', responsibleId: 'u5', status: 'Ativo' },
      { id: 'IN-3', tenantId: 'tenant-roboflex', code: 'FER', name: 'Ferramentaria', kind: 'Depósito', responsibleId: 'u11', status: 'Ativo' },
      { id: 'IN-4', tenantId: 'tenant-roboflex', code: 'SHW', name: 'Showroom e demonstração', kind: 'Escritório', responsibleId: 'u12', status: 'Ativo' },
    ],
    assetMovements: [],
    assetInventories: [],
    registry: [
      ...['un · Unidade', 'kg · Quilograma', 'cx · Caixa', 'kit · Kit', 'h · Hora'].map((entry, index) => reg('Unidade', index, entry)),
      ...['BRL · Real', 'USD · Dólar americano'].map((entry, index) => reg('Moeda', index, entry)),
      ...['AV · À vista', '28 · 28 dias', '28/56 · 28/56 dias', '30/60/90 · 30/60/90 dias'].map((entry, index) => reg('Condição de pagamento', index, entry)),
      ...['Site', 'Feira', 'Indicação', 'Prospecção'].map((entry, index) => reg('Origem de oportunidade', index, entry)),
      ...['Preço', 'Prazo', 'Solução', 'Concorrente', 'Cancelamento', 'Outro'].map((entry, index) => reg('Motivo de perda', index, entry)),
      ...['Preço', 'Prazo', 'Solução', 'Concorrente', 'Outro'].map((entry, index) => reg('Motivo de recusa', index, entry)),
      ...['Laundry', 'LifeGuard', 'Asset Control', 'Guard Enterprise'].map((entry, index) => reg('Solução Zontec', index, entry)),
    ],
    omieSources: [
      { tenantId: 'tenant-roboflex', entity: 'Cliente', source: 'Thalamus', direction: 'Enviar', decidedBy: 'Lucas Lima', decidedAt: '2026-10-01T12:00:00.000Z' },
      { tenantId: 'tenant-roboflex', entity: 'Fornecedor', source: 'Thalamus', direction: 'Enviar', decidedBy: 'Lucas Lima', decidedAt: '2026-10-01T12:00:00.000Z' },
      { tenantId: 'tenant-roboflex', entity: 'Pedido de venda', source: 'Thalamus', direction: 'Bidirecional', decidedBy: 'Lucas Lima', decidedAt: '2026-10-01T12:00:00.000Z' },
      { tenantId: 'tenant-roboflex', entity: 'Pedido de compra', source: 'Thalamus', direction: 'Enviar', decidedBy: 'Lucas Lima', decidedAt: '2026-10-01T12:00:00.000Z' },
      { tenantId: 'tenant-roboflex', entity: 'Produto', source: 'Thalamus', direction: 'Bidirecional', decidedBy: 'Lucas Lima', decidedAt: '2026-10-01T12:00:00.000Z' },
      { tenantId: 'tenant-roboflex', entity: 'Categoria financeira', source: 'Omie', direction: 'Receber', decidedBy: 'Lucas Lima', decidedAt: '2026-10-01T12:00:00.000Z' },
      { tenantId: 'tenant-roboflex', entity: 'Centro de custo', source: 'Pendente', direction: 'Receber' },
      { tenantId: 'tenant-roboflex', entity: 'Faturamento', source: 'Omie', direction: 'Receber', decidedBy: 'Lucas Lima', decidedAt: '2026-10-01T12:00:00.000Z' },
    ],
    counters: { OP: 24030, RC: 5100, NC: 310, OS: 880, EV: 0, SY: 0, MV: 0, DT: 0, AL: 0, PC: 7310, NF: 18420, DM: 104, AP: 7308, AR: 18420, PV: 1056, OM: 98510, MF: 8, TP: 3, U: 18 },
  }
}

const order = (id: string, omieId: string, customerId: string, itemId: string, quantity: number, promisedDate: string, priority: SalesOrder['priority'], value: number, receivedAt: string): SalesOrder =>
  ({ id, omieId, customerId, itemId, quantity, promisedDate, priority, value, receivedAt, planned: false })

/** Admissão, trajetória e um desligamento em andamento. Currículo e leitura de IA são texto fixo de demonstração. */
function seedPeople(state: ErpState) {
  const tenantId = 'tenant-roboflex'
  state.assignments = state.users.filter(user => user.id !== 'u6' && !user.platformMaster).map(user => ({
    id: `ASG-${user.id}`,
    userId: user.id,
    sector: user.sector,
    positionId: user.positionId,
    validFrom: '2024-01-01',
    actor: 'Demonstração',
  }))
  state.assignments.push(
    { id: 'ASG-JOAO-1', userId: 'u6', sector: 'Montagem', positionId: 'pos-op', validFrom: '2023-03-01', validTo: '2024-06-30', actor: 'Demonstração' },
    { id: 'ASG-JOAO-2', userId: 'u6', sector: 'Injeção', positionId: 'pos-op', validFrom: '2024-07-01', actor: 'Demonstração' },
  )
  state.performanceReviews = [
    { id: 'AV-1', userId: 'u6', scoreLabel: '4', scale: '0 a 5', period: '2025', origin: 'Gestor direto', at: '2026-01-15T12:00:00.000Z', actor: 'Bruno Alves' },
    { id: 'AV-2', userId: 'u6', scoreLabel: 'B', scale: 'A a E', period: '2024', origin: 'Avaliação de experiência', at: '2024-08-01T12:00:00.000Z', actor: 'Bruno Alves' },
  ]
  state.jobOpenings = [
    {
      id: 'VAGA-INJ', tenantId, title: 'Operador de injeção', sectorId: 'sec-pro', requesterId: 'u5', ownerId: 'u1',
      description: 'Cobrir o turno da injetora 02.', requirements: ['Injeção de termoplásticos', 'Autocontrole de qualidade', 'Disponibilidade de turno'],
      status: 'Aberta', openedOn: '2026-09-01', targetOn: '2026-11-15',
    },
    {
      id: 'VAGA-COM', tenantId, title: 'Analista de compras', sectorId: 'sec-sup', requesterId: 'u3', ownerId: 'u3',
      description: 'Apoiar cotações de resina.', requirements: ['Cotação com fornecedor'],
      status: 'Aberta', openedOn: '2026-10-01',
    },
  ]
  state.candidates = [
    {
      id: 'CD-RICARDO', tenantId, name: 'Ricardo Pires', email: 'ricardo.pires@email.com', phone: '31988887777', resumeName: 'ricardo-pires.pdf',
      resumeText: 'Operador com injeção de termoplásticos, autocontrole de qualidade e disponibilidade de turno na indústria.',
    },
    {
      id: 'CD-HELENA', tenantId, name: 'Helena Dias', email: 'helena.dias@email.com', phone: '31977776666', resumeName: 'helena-dias.pdf',
      resumeText: 'Experiência em injeção de termoplásticos e autocontrole de qualidade. Horário comercial.',
    },
  ]
  state.applications = [
    { id: 'CA-RICARDO', tenantId, candidateId: 'CD-RICARDO', jobId: 'VAGA-INJ', stage: 'Triagem', history: [{ at: '2026-10-10T12:00:00.000Z', actor: 'Marina Souza', text: 'Candidatura aberta em triagem' }] },
    { id: 'CA-HELENA', tenantId, candidateId: 'CD-HELENA', jobId: 'VAGA-INJ', stage: 'Entrevista', history: [{ at: '2026-10-08T12:00:00.000Z', actor: 'Marina Souza', text: 'Candidatura aberta em triagem' }, { at: '2026-10-18T12:00:00.000Z', actor: 'Bruno Alves', text: 'Entrevista presencial registrada' }] },
  ]
  state.interviews = [
    { id: 'ENT-RICARDO', applicationId: 'CA-RICARDO', at: '2026-10-30T14:00:00', place: 'Sala de reunião 1', interviewerIds: ['u5'], confirmed: false, notes: '' },
    { id: 'ENT-HELENA', applicationId: 'CA-HELENA', at: '2026-10-22T09:00:00', place: 'Sala de reunião 1', interviewerIds: ['u5'], confirmed: true, notes: '' },
  ]
  state.selectionReviews = [
    { id: 'SEL-HELENA', applicationId: 'CA-HELENA', origin: 'Entrevista presencial', notes: 'Conhece o processo. Turno ainda em aberto.', actor: 'Bruno Alves', at: '2026-10-22T11:00:00.000Z' },
  ]
  state.candidateBriefings = [
    {
      id: 'IA-RICARDO', applicationId: 'CA-RICARDO', version: 'pessoas-ia-demo-1',
      criteria: ['Injeção de termoplásticos', 'Autocontrole de qualidade', 'Disponibilidade de turno'],
      evidence: ['Injeção de termoplásticos', 'Autocontrole de qualidade', 'Disponibilidade de turno'],
      gaps: [], questions: [], suggested: true, at: '2026-10-16T12:00:00.000Z',
      summary: 'Ricardo Pires: 3 requisito(s) com evidência no texto e 0 lacuna(s). A decisão continua humana.',
    },
    {
      id: 'IA-HELENA', applicationId: 'CA-HELENA', version: 'pessoas-ia-demo-1',
      criteria: ['Injeção de termoplásticos', 'Autocontrole de qualidade', 'Disponibilidade de turno'],
      evidence: ['Injeção de termoplásticos', 'Autocontrole de qualidade'],
      gaps: ['Disponibilidade de turno'], questions: ['Conte uma experiência relacionada a: Disponibilidade de turno'],
      suggested: false, at: '2026-10-16T12:00:00.000Z',
      summary: 'Helena Dias: 2 requisito(s) com evidência no texto e 1 lacuna(s). A decisão continua humana.',
    },
  ]
  const item = (id: string, label: string, owner: string, kind: 'geral' | 'ativo' | 'acesso' | 'confirmacao', required: boolean, status: 'Pendente' | 'Concluído' | 'Falha' = 'Pendente', dueOn?: string) =>
    ({ id, label, owner, kind, required, status, dueOn })
  state.peopleChecklists = [
    { id: 'CHK-VAGA-INJ', tenantId, process: 'admissao', refId: 'VAGA-INJ', items: [item('CKI-INJ-1', 'Currículo organizado na candidatura', 'Admissão', 'geral', true), item('CKI-INJ-2', 'Contato conferido', 'Admissão', 'geral', true)] },
    { id: 'CHK-VAGA-COM', tenantId, process: 'admissao', refId: 'VAGA-COM', items: [item('CKI-COM-1', 'Currículo organizado na candidatura', 'Admissão', 'geral', true), item('CKI-COM-2', 'Contato conferido', 'Admissão', 'geral', true)] },
    { id: 'CHK-CA-RICARDO', tenantId, process: 'admissao', refId: 'CA-RICARDO', items: [item('CKI-R-1', 'Currículo organizado na candidatura', 'Admissão', 'geral', true, 'Concluído'), item('CKI-R-2', 'Contato conferido', 'Admissão', 'geral', true)] },
    { id: 'CHK-CA-HELENA', tenantId, process: 'admissao', refId: 'CA-HELENA', items: [item('CKI-H-1', 'Currículo organizado na candidatura', 'Admissão', 'geral', true, 'Concluído'), item('CKI-H-2', 'Contato conferido', 'Admissão', 'geral', true, 'Concluído')] },
    {
      id: 'CHK-DES-1', tenantId, process: 'desligamento', refId: 'DES-1',
      items: [
        item('CKI-D-1', 'Comunicação aos responsáveis', 'A definir', 'geral', true, 'Concluído', '2026-10-20'),
        item('CKI-D-2', 'Transferência de atividades', 'A definir', 'geral', true, 'Pendente', '2026-10-20'),
        item('CKI-D-3', 'Devolução de equipamentos', 'A definir', 'ativo', true, 'Pendente', '2026-10-20'),
        item('CKI-D-4', 'Encerramento de acessos', 'A definir', 'acesso', true, 'Pendente', '2026-10-20'),
        item('CKI-D-5', 'Documentos e pendências', 'A definir', 'geral', false, 'Pendente', '2026-10-20'),
        item('CKI-D-6', 'Confirmação final', 'A definir', 'confirmacao', true, 'Pendente', '2026-10-20'),
      ],
    },
  ]
  state.offboardings = [
    { id: 'DES-1', tenantId, userId: 'u17', effectiveOn: '2026-10-20', reason: 'Pedido de desligamento informado pela área', status: 'Em andamento', startedAt: '2026-10-13T12:00:00.000Z', startedBy: 'Marina Souza' },
  ]
  const seen = new Set<string>()
  for (const user of state.users) {
    if (user.platformMaster || seen.has(user.id)) continue
    seen.add(user.id)
    const personTenant = user.homeTenantId ?? tenantId
    const personId = `p-${user.id}`
    user.personId = personId
    user.homeTenantId = personTenant
    state.persons.push({
      id: personId, tenantId: personTenant, fullName: user.name, corporateEmail: user.email,
      phone: user.id === 'u6' ? '31999990006' : undefined,
      cpf: user.id === 'u11' ? '529.982.247-25' : undefined,
      birthDate: user.id === 'u6' ? '1994-04-12' : undefined,
      education: user.id === 'u13' ? [{ institution: 'UFMG', course: 'Engenharia mecânica', level: 'Superior completo' }] : [],
      family: [], emergencies: user.id === 'u6' ? [{ name: 'Maria Pereira', phone: '31988880006', bond: 'Mãe' }] : [],
      banks: user.id === 'u6' ? [{ bank: '001', agency: '1234', account: '56789-0', kind: 'Corrente' }] : [],
      address: user.id === 'u6' ? { street: 'Rua das Acácias', number: '120', district: 'Industrial', zip: '32000-000', state: 'MG', city: 'Contagem' } : undefined,
      drugAllergy: user.id === 'u6' ? 'Dipirona' : undefined,
      commute: user.id === 'u6' ? 'Ônibus · 2 · vale informado' : undefined,
      notes: user.id === 'u6' ? 'Operador da injetora 02.' : undefined,
    })
    state.employments.push({
      id: `emp-${user.id}`, tenantId: personTenant, personId, contractType: 'CLT', startedOn: '2024-01-01', status: 'Ativo',
      workplace: user.sector,
    })
  }
  state.workspaceConnections = [
    { tenantId: 'tenant-roboflex', provider: 'Google', domain: 'roboflex.com.br', secretDefined: true, status: 'Simulada' },
  ]
  state.counters.U = 19
  for (const demand of state.demands) {
    const owner = state.users.find(entry => entry.id === demand.requester)
    if (owner?.personId) demand.requesterPersonId = owner.personId
  }
  state.directoryAccounts = state.persons.flatMap(person => {
    const domain = state.workspaceConnections.find(entry => entry.tenantId === person.tenantId)?.domain
    const email = person.corporateEmail?.toLowerCase()
    if (!email || !domain || !email.endsWith(`@${domain}`)) return []
    const overdue = person.id === 'p-u17'
    return [{
      id: `gda-${person.id}`, tenantId: person.tenantId, personId: person.id, provider: 'Google' as const, email,
      externalId: `gws-${email}`, status: overdue ? 'Falha' as const : 'Ativa' as const,
      pendingAction: overdue ? 'Suspender' as const : undefined,
      failure: overdue ? 'A data efetiva já passou e o Google recusou a suspensão. A conta segue ativa.' : undefined,
      requestedBy: 'Demonstração', requestedAt: '2024-01-01T12:00:00.000Z',
    }]
  })
}

/** Executa as próprias regras do motor para montar um cenário coerente em diferentes etapas. */
export function createSeedState(): ErpState {
  const s = baseState()
  seedPeople(s)
  s.userProfileAssignments = s.users.filter(user => !user.platformMaster).map((user, index) => ({
    id: `UP-${index + 1}`,
    userId: user.id,
    tenantId: user.homeTenantId ?? 'tenant-roboflex',
    profileId: `profile-${profileCode(user.role)}`,
  }))
  prepareCatalog(s)
  prepareInspectionParameters(s)
  preparePartners(s)
  const at = (dayOffset: number, hour: number, minute = 0) => setClock(new Date(2026, 9, 15 + dayOffset, hour, minute))
  /** Inspeção com o checklist do produto. Extraordinária e reprovada marcam ressalva no último item. */
  const inspect = (opId: string, stage: InspectionInput['stage'], decision: InspectionInput['decision'], inspector: string, extra: Partial<InspectionInput> = {}) => {
    const op = s.productionOrders.find(entry => entry.id === opId)!
    const items = inspectionChecklist(s, op.itemId).items
    const checks = items.map((item, index) => ({ item, ok: decision === 'OK' || index !== items.length - 1 }))
    return registerInspection(s, { opId, stage, decision, checks, evidence: `inspecao-${opId.toLowerCase()}-${stage.toLowerCase()}.jpg`, ...extra }, inspector)
  }
  const runOperations = (opId: string, operator: string) => {
    const op = s.productionOrders.find(entry => entry.id === opId)!
    for (const operation of op.operations) {
      if (operation.status === 'Concluída') continue
      startOperation(s, opId, operation.id, operator)
      const quantity = operation.name === 'Retrabalho' ? 2 : op.quantity
      if (operation.firstPiece && !operation.firstPieceAt) {
        reportProduction(s, opId, operation.id, 1, 0, '', operator)
        approveFirstPiece(s, opId, operation.id, 'Fernanda Rocha')
        if (quantity > 1) reportProduction(s, opId, operation.id, quantity - 1, 0, '', operator)
      } else {
        reportProduction(s, opId, operation.id, quantity, 0, '', operator)
      }
      finishOperation(s, opId, operation.id, operator)
    }
  }
  const opsFor = (orderId: string) => s.productionOrders.filter(op => op.salesOrderId === orderId)

  try {
    s.salesOrders.push(
      order('PV-2026-1056', 'OM-98510', 'c6', 'pa-lite-ipad', 40, '2026-10-29', 'Normal', 9840, '2026-10-15T10:40:00.000Z'),
      order('PV-2026-1054', 'OM-98492', 'c3', 'pa-a11-imp', 50, '2026-10-27', 'Normal', 21800, '2026-10-14T19:20:00.000Z'),
      order('PV-2026-1051', 'OM-98473', 'c2', 'pa-a11-ext', 80, '2026-10-22', 'Alta', 49600, '2026-10-13T12:10:00.000Z'),
      order('PV-2026-1048', 'OM-98451', 'c1', 'pa-s9-min', 120, '2026-10-20', 'Urgente', 89400, '2026-10-12T13:00:00.000Z'),
      order('PV-2026-1041', 'OM-98388', 'c4', 'pa-lite-ipad', 30, '2026-10-17', 'Alta', 7380, '2026-10-09T14:30:00.000Z'),
      order('PV-2026-1039', 'OM-98342', 'c5', 'pa-a11-imp', 24, '2026-10-16', 'Normal', 10460, '2026-10-08T17:45:00.000Z'),
      order('PV-2026-1036', 'OM-98301', 'c3', 'pa-a11-imp', 36, '2026-10-15', 'Normal', 15700, '2026-10-06T11:00:00.000Z'),
      order('PV-2026-1033', 'OM-98266', 'c2', 'pa-a11-ext', 30, '2026-10-14', 'Alta', 18600, '2026-10-05T16:20:00.000Z'),
    )
    s.omieQueue.push(
      order('PV-2026-1058', 'OM-98533', 'c4', 'pa-a11-imp', 20, '2026-10-30', 'Normal', 8720, ''),
      order('PV-2026-1060', 'OM-98547', 'c1', 'pa-s9-min', 40, '2026-11-03', 'Alta', 29800, ''),
    )

    // Histórico: pedido completo, do planejamento ao faturamento
    at(-9, 8); planOrder(s, 'PV-2026-1033', 'Paulo Mendes')
    at(-8, 7, 30); const op1033 = opsFor('PV-2026-1033')[0].id; pickOp(s, op1033, 'Carlos Lima')
    at(-8, 9); inspect(op1033, 'Inicial', 'OK', 'Fernanda Rocha')
    at(-7, 8); runOperations(op1033, 'Ana Costa')
    at(-6, 10); inspect(op1033, 'Final', 'OK', 'Fernanda Rocha')
    at(-6, 14); const dispatch1033 = packShipment(s, 'PV-2026-1033', { carrier: 'Rodonaves' }, 'Rafael Souza')
    at(-6, 15); const invoiceLog = collectDispatch(s, dispatch1033.id, 'Rafael Souza')
    at(-6, 15, 20); invoiceDispatch(s, dispatch1033.id, invoiceLog.id)

    // Pedido com retrabalho, liberado como extraordinário, que agora aguarda embalagem na expedição
    at(-7, 9); planOrder(s, 'PV-2026-1036', 'Paulo Mendes')
    at(-5, 7, 40); const op1036 = opsFor('PV-2026-1036')[0].id; pickOp(s, op1036, 'Carlos Lima')
    at(-5, 9); inspect(op1036, 'Inicial', 'OK', 'Fernanda Rocha')
    at(-4, 8); runOperations(op1036, 'Ana Costa')
    at(-3, 9); inspect(op1036, 'Final', 'Reprovada', 'Fernanda Rocha', { rejectQuantity: 2, defect: 'Risco na tampa traseira' })
    at(-3, 13); runOperations(op1036, 'Ana Costa')
    at(-2, 9); inspect(op1036, 'Final', 'Extraordinária', 'Fernanda Rocha', { reason: 'Risco leve na quina, dentro da amostra-limite; liberado pela Engenharia' })
    updateNonConformity(s, s.nonConformities[0].id, 'Em análise', 'Revisar proteção das tampas no supermercado da injeção', 'Fernanda Rocha')

    // Pedido em inspeção final, com a inicial feita
    at(-6, 9); planOrder(s, 'PV-2026-1039', 'Paulo Mendes')
    at(-2, 7, 30); const op1039 = opsFor('PV-2026-1039')[0].id; pickOp(s, op1039, 'Carlos Lima')
    at(-2, 8); inspect(op1039, 'Inicial', 'OK', 'Fernanda Rocha')
    at(-1, 8); runOperations(op1039, 'Ana Costa')

    // Pedido em montagem: embalagem em andamento, inspeção inicial com ressalva
    at(-5, 10); planOrder(s, 'PV-2026-1041', 'Paulo Mendes')
    at(-1, 7, 30); const op1041 = opsFor('PV-2026-1041')[0]; pickOp(s, op1041.id, 'Carlos Lima')
    at(-1, 9); inspect(op1041.id, 'Inicial', 'Extraordinária', 'Fernanda Rocha', { reason: 'Etiqueta de lote fora do padrão no primeiro lote; segue com a reimpressão' })
    at(0, 7, 10)
    startOperation(s, op1041.id, op1041.operations[0].id, 'Ana Costa')
    reportProduction(s, op1041.id, op1041.operations[0].id, 30, 0, '', 'Ana Costa')
    finishOperation(s, op1041.id, op1041.operations[0].id, 'Ana Costa')
    at(0, 8, 5)
    startOperation(s, op1041.id, op1041.operations[1].id, 'Ana Costa')
    reportProduction(s, op1041.id, op1041.operations[1].id, 18, 0, '', 'Ana Costa')

    // Pedido urgente: injeção em andamento, montagem aguardando peças e placas
    at(-3, 9); planOrder(s, 'PV-2026-1048', 'Paulo Mendes')
    const [injS9Frame, injS9Cover] = opsFor('PV-2026-1048').filter(op => op.kind === 'Injeção')
    at(-2, 10); for (const req of s.requisitions.filter(entry => entry.origin.startsWith('PV-2026-1048'))) {
      advanceRequisition(s, req.id, 'Juliana Reis'); advanceRequisition(s, req.id, 'Juliana Reis'); advanceRequisition(s, req.id, 'Marina Souza')
    }
    at(0, 6, 50); pickOp(s, injS9Frame.id, 'Carlos Lima'); pickOp(s, injS9Cover.id, 'Carlos Lima')
    at(0, 7, 5)
    startOperation(s, injS9Frame.id, injS9Frame.operations[0].id, 'João Pereira')
    reportProduction(s, injS9Frame.id, injS9Frame.operations[0].id, 1, 0, '', 'João Pereira')
    at(0, 7, 20); approveFirstPiece(s, injS9Frame.id, injS9Frame.operations[0].id, 'Fernanda Rocha')
    reportProduction(s, injS9Frame.id, injS9Frame.operations[0].id, 39, 2, 'Rebarba excessiva', 'João Pereira')
    at(0, 8, 30); reportProduction(s, injS9Frame.id, injS9Frame.operations[0].id, 30, 1, 'Bolha / chupagem', 'João Pereira')
    // Primeira peça da tampa aguardando a qualidade no tablet
    at(0, 7, 15); startOperation(s, injS9Cover.id, injS9Cover.operations[0].id, 'Lucas Ferreira')
    reportProduction(s, injS9Cover.id, injS9Cover.operations[0].id, 1, 0, '', 'Lucas Ferreira')
    at(0, 8, 40); pauseOperation(s, injS9Cover.id, injS9Cover.operations[0].id, 'Aguardando qualidade', 'Lucas Ferreira')

    // Pedido aguardando materiais: TPU e placas em compra
    at(-2, 11); planOrder(s, 'PV-2026-1051', 'Paulo Mendes')
    at(-1, 9)
    for (const req of s.requisitions.filter(entry => entry.origin.startsWith('PV-2026-1051'))) {
      const item = s.items.find(entry => entry.id === req.itemId)!
      if (item.id === 'mp-tpu') advanceRequisition(s, req.id, 'Juliana Reis')
      if (item.id === 'cp-cabo') { advanceRequisition(s, req.id, 'Juliana Reis'); advanceRequisition(s, req.id, 'Marina Souza') }
    }

    // Manutenção, alertas e integração
    at(0, 6, 20); createMaintenance(s, 'a-inj3', 'Corretiva', 'Vazamento de óleo no cilindro de fechamento', 'Ronda de manutenção', 'Diego Martins')
    at(-1, 16); createMaintenance(s, 'a-inj1', 'Preventiva', 'Preventiva mensal: lubrificação e reaperto', 'Plano de manutenção', 'Sistema')
    at(0, 8, 50); raiseAlert(s, 'mont2', 'Ana Costa', 'Etiquetas de lote acabando na célula')
    at(0, 6, 0)
    addSyncLog(s, { entity: 'Produto', reference: 'RF-H-S9-MIN', direction: 'Thalamus → Omie', status: 'erro', message: 'NCM obrigatório não informado no cadastro fiscal' })
    s.downtimes.push(
      { id: 'DT-h1', resourceId: 'inj1', opId: 'histórico', reason: 'Setup / troca de molde', start: '2026-10-13T11:00:00.000Z', end: '2026-10-13T12:10:00.000Z' },
      { id: 'DT-h2', resourceId: 'inj2', opId: 'histórico', reason: 'Falta de material', start: '2026-10-13T17:00:00.000Z', end: '2026-10-13T17:45:00.000Z' },
      { id: 'DT-h3', resourceId: 'inj1', opId: 'histórico', reason: 'Ajuste de processo', start: '2026-10-14T13:20:00.000Z', end: '2026-10-14T13:55:00.000Z' },
      { id: 'DT-h4', resourceId: 'mont1', opId: 'histórico', reason: 'Falta de material', start: '2026-10-14T15:00:00.000Z', end: '2026-10-14T16:20:00.000Z' },
      { id: 'DT-h5', resourceId: 'inj3', opId: 'histórico', reason: 'Quebra de máquina', start: '2026-10-12T12:00:00.000Z', end: '2026-10-12T15:30:00.000Z' },
      { id: 'DT-h6', resourceId: 'inj2', opId: 'histórico', reason: 'Setup / troca de molde', start: '2026-10-14T10:00:00.000Z', end: '2026-10-14T10:50:00.000Z' },
    )
  } finally {
    setClock(null)
  }
  for (const category of s.budgetCategories) category.omieId = `OMIE-${category.code}`
  const horizonte = s.partners.find(partner => partner.id === 'c1')
  if (horizonte) {
    horizonte.abcSuggestions = [{
      id: 'ABC-2026', year: '2026',
      billing: s.salesOrders.filter(entry => entry.customerId === 'c1' && entry.receivedAt.startsWith('2026')).reduce((sum, entry) => sum + entry.value, 0),
      status: 'Pendente', createdAt: '2026-10-20T12:00:00.000Z',
      note: 'Limites A, B e C ainda não definidos. Nenhuma classe foi sugerida e a classe vigente não muda.',
    }]
  }
  prepareOperations(s)
  seedCrmRoutine(s)
  prepareProductModel(s)
  seedPlanning(s)
  seedShipping(s)
  return s
}

/**
 * Expedição desta semana: um embarque completo da Zontec coletado e faturado, um pedido com dois produtos embarcado
 * em parcial (o restante segue em Para embalagem) e uma carga embalada aguardando coleta. As três propostas
 * avançaram sozinhas para Em produção quando o planejamento cobriu todas as linhas.
 */
function seedShipping(s: ErpState) {
  const actor = 'Paulo Mendes'
  const shipper = 'Rafael Souza'
  const tenantId = 'tenant-roboflex'
  const base = today()
  const stockUp = (itemId: string, quantity: number, reference: string) => {
    const item = s.items.find(entry => entry.id === itemId)!
    const lots = receiveStock(s, item, quantity, reference)
    s.movements.unshift({ id: nextId(s, 'MV'), itemId, type: reference.startsWith('NF') ? 'Entrada' : 'Produção', quantity, reference, at: now(), lots })
  }
  const propose = (partnerId: string, companyId: string, lines: { itemId: string; quantity: number }[], delivery: string, carrier: string) => {
    const proposal = createDirectProposal(s, {
      partnerId, ownerId: 'u12', tenantId, companyId, lines, paymentTerms: '28 dias', deliveryDate: delivery, fiscalScenario: '1 - Venda direta',
    }, 'Camila Nunes')
    moveSalesStage(s, proposal.id, 'Em planejamento', '', 'Camila Nunes')
    const order = s.salesOrders.find(entry => entry.id === proposal.salesOrderId)!
    order.transport = { ...order.transport, carrier }
    return order
  }
  const lineOf = (order: SalesOrder, index: number) => `${order.id}#${index}`
  const day = (offset: number, hour: number) => setClock(new Date(`${addDays(base, offset)}T${String(hour).padStart(2, '0')}:00:00`))

  try {
    day(-30, 10)
    const zontec = propose('c4', 'EMP-2', [{ itemId: 'mr-carregador', quantity: 10 }], addBusinessDays(base, 1), 'Braspress')
    const partial = propose('c5', 'EMP-1', [{ itemId: 'pa-a11-ext', quantity: 10 }, { itemId: 'pa-lite-ipad', quantity: 6 }], addBusinessDays(base, 4), 'Rodonaves')
    const waiting = propose('c6', 'EMP-1', [{ itemId: 'pa-a11-imp', quantity: 8 }], addBusinessDays(base, 2), 'Translog Brasil')

    day(-4, 9)
    stockUp('pa-a11-ext', 10, 'Produção anterior')
    stockUp('pa-a11-imp', 8, 'Produção anterior')
    for (const [itemId, quantity] of [['cp-suporte', 20], ['se-base-lite', 20], ['em-lite', 20], ['cp-paraf', 40]] as const) stockUp(itemId, quantity, 'NF-e 55288')
    reservePlanningStock(s, lineOf(zontec, 0), 10, actor)
    reservePlanningStock(s, lineOf(partial, 0), 10, actor)
    generatePlannedOrder(s, { lineIds: [lineOf(partial, 1)], startDate: addBusinessDays(base, 1), endDate: addBusinessDays(base, 3) }, actor)
    reservePlanningStock(s, lineOf(waiting, 0), 8, actor)

    day(-3, 14)
    const zontecDispatch = packShipment(s, zontec.id, {}, shipper)
    day(-3, 15)
    const partialDispatch = packShipment(s, partial.id, {}, shipper)

    day(0, 9)
    const zontecLog = collectDispatch(s, zontecDispatch.id, shipper)
    if (zontecLog.status === 'pendente') invoiceDispatch(s, zontecDispatch.id, zontecLog.id)
    day(0, 10)
    const partialLog = collectDispatch(s, partialDispatch.id, shipper)
    if (partialLog.status === 'pendente') invoiceDispatch(s, partialDispatch.id, partialLog.id)
    day(0, 11)
    packShipment(s, waiting.id, {}, shipper)
  } finally {
    setClock(null)
  }
}

/**
 * Planejamento da produção com datas a partir de hoje: propostas de duas empresas em "Em planejamento",
 * uma OP juntando duas propostas, uma OP cancelada, uma reserva, um impedimento e áreas acima da capacidade.
 */
function seedPlanning(s: ErpState) {
  const actor = 'Paulo Mendes'
  const tenantId = 'tenant-roboflex'
  const base = today()
  const weekday = new Date(`${base}T12:00:00`).getDay()
  const first = weekday === 0 ? addDays(base, 1) : weekday === 6 ? addDays(base, 2) : base
  const workday = (offset: number) => offset === 0 ? first : addBusinessDays(first, offset)
  const areas: [string, string[]][] = [
    ['psub-grafica', []],
    ['psub-mecanica', ['p-u7', 'p-u6']],
    ['psub-eletro', ['p-u5', 'p-u17']],
    ['psub-acabamento', ['p-u8']],
    ['psub-pintura', []],
  ]
  for (const [subsectorId, personIds] of areas) createProductionArea(s, { tenantId, subsectorId, personIds }, 'Bruno Alves')

  // Reposição que cobre a Mesa Lite do planejamento
  for (const [itemId, quantity] of [['cp-suporte', 600], ['se-base-lite', 560], ['em-lite', 560], ['cp-paraf', 800]] as const) {
    const item = s.items.find(entry => entry.id === itemId)!
    const lots = receiveStock(s, item, quantity, 'NF-e 55210')
    s.movements.unshift({ id: nextId(s, 'MV'), itemId, type: 'Entrada', quantity, reference: 'NF-e 55210', at: now(), lots })
  }

  // O contador parte do maior número já usado, para a oportunidade nova não repetir uma do seed.
  s.counters.OPP = Math.max(s.counters.OPP ?? 0, ...s.opportunities.map(entry => Number(entry.id.replace(/^OPP-/, '')) || 0))
  s.counters.PV = Math.max(s.counters.PV ?? 0, ...[...s.salesOrders, ...s.omieQueue].map(entry => Number(/^PV-2026-(\d+)$/.exec(entry.id)?.[1]) || 0))
  const propose = (partnerId: string, companyId: string, lines: { itemId: string; quantity: number }[], delivery: number) => {
    const proposal = createDirectProposal(s, {
      partnerId, ownerId: 'u12', tenantId, companyId, lines, paymentTerms: '28 dias', deliveryDate: workday(delivery), fiscalScenario: '1 - Venda direta',
    }, 'Camila Nunes')
    moveSalesStage(s, proposal.id, 'Em planejamento', '', 'Camila Nunes')
    return s.proposals.find(entry => entry.id === proposal.id)!
  }
  // Vendas fechadas há seis semanas: o mês da conquista fica fora do mês corrente do CRM.
  setClock(new Date(`${addDays(base, -45)}T10:00:00`))
  let lite1: Proposal, lite2: Proposal
  try {
    lite1 = propose('c1', 'EMP-1', [{ itemId: 'pa-lite-ipad', quantity: 12 }], 8)
    lite2 = propose('c3', 'EMP-1', [{ itemId: 'pa-lite-ipad', quantity: 18 }], 10)
    propose('c4', 'EMP-2', [{ itemId: 'pa-a11-imp', quantity: 20 }], 7)
    propose('c7', 'EMP-1', [{ itemId: 'cst040435', quantity: 12 }, { itemId: 'bse040021', quantity: 12 }], 12)
  } finally {
    setClock(null)
  }
  const lineOf = (proposal: { salesOrderId?: string }) => `${proposal.salesOrderId}#0`

  generatePlannedOrder(s, { lineIds: [lineOf(lite1), lineOf(lite2)], startDate: workday(0), endDate: workday(4) }, actor)
  const marketplace = planningLines(s).find(line => line.document === 'PV-ML-2203')
  if (marketplace) {
    const cancelled = generatePlannedOrder(s, { lineIds: [marketplace.id], startDate: workday(1), endDate: workday(3) }, actor)
    cancelPlannedOrder(s, cancelled.id, actor)
  }
  const impact = planningLines(s).find(line => line.document === 'PV-2026-1054')
  if (impact) reservePlanningStock(s, impact.id, Math.min(impact.quantity, impact.available), actor)
  const stock = createStockProduction(s, { tenantId, itemId: 'pa-lite-ipad', quantity: 500, reason: 'Estoque' }, actor)
  generatePlannedOrder(s, { lineIds: [stock.id], startDate: workday(2), endDate: workday(2) }, actor)
  createStockProduction(s, { tenantId, itemId: 'cst040435', quantity: 30, reason: 'Lote piloto' }, actor)
}

/** Recebimento, garantia, locação, treinamento, patrimônio e o item provisório do P&D. */
function prepareOperations(s: ErpState) {
  const location: Record<string, string> = { 'a-inj1': 'IN-1', 'a-inj2': 'IN-1', 'a-inj3': 'IN-1', 'a-teste': 'IN-2', 'a-demo-a11': 'IN-4' }
  s.assets.forEach((asset, index) => {
    asset.patrimonyCode = `PAT-${String(index + 1).padStart(4, '0')}`
    asset.facilityId = location[asset.id] ?? (asset.kind === 'Molde' ? 'IN-1' : 'IN-2')
    asset.location = s.facilities.find(entry => entry.id === asset.facilityId)?.name
    asset.condition = 'Bom'
    asset.status ??= 'Operando'
    asset.costCenter = asset.kind === 'Equipamento' && asset.rentable ? 'Comercial' : 'Produção'
    asset.depreciationMethod = asset.acquisitionValue ? 'Linear' : undefined
    asset.residualValue = asset.acquisitionValue ? Math.round(asset.acquisitionValue * 0.1) : undefined
    asset.acquiredAt ??= asset.acquisitionValue ? '2023-03-01' : undefined
  })

  // Recebimento: TPU conferido, placas com avaria bloqueadas até a decisão de Compras
  s.receipts.push({ id: 'RB-1', tenantId: 'tenant-roboflex', purchaseOrderId: 'PC-7310', supplierId: 'f2', itemId: 'mp-tpu', expected: 40, received: 20, accepted: 20, check: 'Conforme', receivedBy: 'Carlos Lima', receivedAt: '2026-10-16T09:10:00.000Z', status: 'Concluído' })
  s.purchaseOrders.push({ id: 'PC-7311', supplierId: 'f3', demandIds: [], itemId: 'cp-placa', quantity: 100, received: 80, unitPrice: 58, promisedDate: '2026-10-20', status: 'Recebido parcial', quotes: [{ supplierId: 'f3', unitPrice: 58, leadDays: 10, selected: true }], createdAt: '2026-10-08T10:00:00.000Z' })
  s.receipts.push({ id: 'RB-2', tenantId: 'tenant-roboflex', purchaseOrderId: 'PC-7311', supplierId: 'f3', itemId: 'cp-placa', expected: 100, received: 100, accepted: 80, check: 'Avaria', note: '20 placas com o conector pogo pin amassado na embalagem', receivedBy: 'Carlos Lima', receivedAt: '2026-10-20T14:30:00.000Z', status: 'Bloqueado' })
  s.counters.RB = 2

  // Garantia: o pedido entregue ganha garantia; o faturado aguarda a confirmação de entrega
  const delivered = s.salesOrders.find(entry => entry.id === 'PV-2026-1033')
  if (delivered?.shipment) {
    delivered.shipment.status = 'Entregue'
    delivered.shipment.deliveredAt = '2026-10-11T15:00:00.000Z'
    delivered.shipment.deliveredTo = 'Bianca Alves'
    s.warranties.push({ id: 'GT-1', tenantId: 'tenant-roboflex', partnerId: 'c2', salesOrderId: delivered.id, itemId: delivered.itemId, startsOn: '2026-10-11', endsOn: '2027-10-11', terms: s.warrantyPolicies[0].terms, status: 'Pendente', createdAt: '2026-10-11T15:00:00.000Z', note: 'A regra de 12 meses ainda não foi aprovada' })
    s.counters.GT = 1
  }

  // Locação da Metalúrgica Horizonte: proposta aguardando aprovação de outra pessoa
  s.rentalContracts.push({
    id: 'LC-1', tenantId: 'tenant-roboflex', partnerId: 'c7', opportunityId: 'OPP-26049', assetId: 'a-demo-a11', startsOn: '2026-11-16', endsOn: '2026-12-16',
    amount: 450, billing: 'Mensal', paymentTerms: '28 dias', expectedReturnOn: '2026-12-16', status: 'Proposta', createdBy: 'Camila Nunes', createdAt: '2026-10-22T16:00:00.000Z',
    note: 'Unidade para teste no posto de solda antes da compra',
  })
  s.counters.LC = 1

  // Treinamentos: válidos, vencido e a vencer
  const person = (name: string) => s.persons.find(entry => entry.fullName === name)?.id
  const trainings: [string, string, 'Segurança' | 'Operação' | 'Qualidade' | 'Sistema', string | undefined, string | undefined, 'Aprovado' | 'Pendente'][] = [
    ['João Pereira', 'NR-12 · Segurança em máquinas injetoras', 'Segurança', '2025-11-10', '2026-11-10', 'Aprovado'],
    ['Lucas Ferreira', 'NR-12 · Segurança em máquinas injetoras', 'Segurança', '2024-09-02', '2025-09-02', 'Aprovado'],
    ['Ana Costa', 'Torque e montagem do Case A11', 'Operação', '2026-08-12', undefined, 'Aprovado'],
    ['Fernanda Rocha', 'Inspeção de primeira peça', 'Qualidade', '2026-03-05', '2027-03-05', 'Aprovado'],
    ['Carlos Lima', 'Conferência de recebimento no Thalamus', 'Sistema', undefined, undefined, 'Pendente'],
  ]
  trainings.forEach(([name, title, kind, completedOn, validUntil, result], index) => {
    const personId = person(name)
    if (!personId) return
    s.trainings.push({ id: `TR-${index + 1}`, tenantId: 'tenant-roboflex', personId, name: title, kind, completedOn, validUntil, result, evidence: completedOn ? `certificado-${index + 1}.pdf` : undefined, createdBy: 'Marina Souza', createdAt: '2026-10-01T12:00:00.000Z' })
  })
  s.counters.TR = trainings.length

  // Patrimônio: transferência aguardando aprovação e inventário da injeção com divergência
  s.assetMovements.push({ id: 'MP-1', tenantId: 'tenant-roboflex', assetId: 'mold-a11b', fromFacilityId: 'IN-1', toFacilityId: 'IN-3', reason: 'Manutenção', status: 'Solicitada', requestedBy: 'Diego Martins', requestedAt: '2026-10-20T08:00:00.000Z', note: 'Polimento da cavidade 2 do bumper' })
  s.counters.MP = 1
  const injectionAssets = s.assets.filter(entry => entry.facilityId === 'IN-1')
  s.assetInventories.push({
    id: 'IV-1', tenantId: 'tenant-roboflex', facilityId: 'IN-1', date: '2026-10-19', responsible: 'Diego Martins', status: 'Pendente',
    lines: injectionAssets.map(asset => ({ assetId: asset.id, expectedFacilityId: 'IN-1', expectedCondition: 'Bom', found: asset.id !== 'mold-s9t', condition: asset.id === 'mold-s9t' ? undefined : 'Bom' })),
  })
  s.counters.IV = 1
  s.counters.IN = s.facilities.length
  s.counters.PRJ = 21

  const provisional = s.items.find(entry => entry.id === 'mh-pd-001')?.catalog
  if (provisional) {
    provisional.lifecycle = 'Em criação ou revisão'
    provisional.publishedVersion = 0
    provisional.history = []
    provisional.audit.unshift({ at: '2026-10-21T14:00:00.000Z', actor: 'Eduardo Freitas', version: 1, text: 'Código provisório do P&D (PRJ-26-021). Não entra em proposta, pedido nem compra até a Engenharia liberar a estrutura.' })
  }
}

/** Catálogo, árvore, versões de estrutura com vigência e lotes iniciais. */
function preparePartners(s: ErpState) {
  const abs = s.items.find(item => item.id === 'mp-abs')
  const tpu = s.items.find(item => item.id === 'mp-tpu')
  if (abs) abs.criticality = 'C1'
  if (tpu) tpu.criticality = 'C2'
  s.supplierHomologations = [
    { id: 'HOM-MP-ABS', partnerId: 'f1', itemId: 'mp-abs', status: 'Homologado', reference: 'HOM-MP-ABS', validUntil: '2027-03-31', tests: 'Tração e fluidez, laudo P&D PD-118' },
  ]
}

function prepareCatalog(s: ErpState) {
  for (const item of s.items) {
    item.catalog = defaultCatalog(item)
    item.catalog.classId = ensureClassPath(s, seedPath(item))
  }
  ensureClassPath(s, ['Componentes', 'Elétricos', 'Baterias'])
  ensureClassPath(s, ['Serviços', 'Engenharia'])
  const gabarito = s.items.find(item => item.id === 'fe-g11')!
  gabarito.catalog!.classId = ensureClassPath(s, ['Ferramental', 'Gabaritos de montagem'])

  const injectionRouting: Record<string, RouteStep[]> = {
    'se-mold-a11': injection('fe-m112', 'inj1', 42, 2),
    'se-tampa-a11': injection('fe-m113', 'inj2', 48, 1),
    'se-bump-a11': injection('fe-m114', 'inj3', 55, 2, [step('reb', 'Rebarbação', 'mont2', 0.3, ['Retirar rebarba do ponto de injeção', 'Conferir encaixe no calibre'], { crew: 1 })]),
    'se-mold-s9': injection('fe-m121', 'inj2', 46, 2),
    'se-tampa-s9': injection('fe-m122', 'inj1', 52, 1),
    'se-base-lite': injection('fe-m090', 'inj1', 38, 1),
  }
  for (const [id, routing] of Object.entries(injectionRouting)) s.items.find(item => item.id === id)!.routing = routing
  for (const item of s.items.filter(entry => entry.type === '04' && !entry.moldId)) {
    for (const entry of item.routing ?? []) {
      entry.crew ??= 1
      entry.setupMinutes ??= entry.name.startsWith('Teste') ? 10 : 15
    }
  }
  const extMec = s.items.find(item => item.id === 'pa-a11-ext')!.routing!.find(entry => entry.id === 'mec')!
  Object.assign(extMec, { toolId: 'fe-g11', firstPiece: true })
  for (const [itemId, map] of Object.entries(ROUTING_SERVICES)) {
    for (const entry of s.items.find(item => item.id === itemId)!.routing ?? []) {
      const service = s.services.find(candidate => candidate.id === map[entry.id])
      if (!service) continue
      if (!service.instructions.length) {
        service.instructions.push({
          version: 1, text: entry.instructions.map((text, index) => `${index + 1}. ${text}`).join('\n'), author: 'Carga inicial', createdAt: CREATED, origin: 'Carga inicial',
          steps: entry.instructions.map((text, index) => ({ id: `${service.id}-p${index + 1}`, text, images: [] })),
        })
      }
      entry.serviceId = service.id
      entry.name = serviceLabel(service)
      entry.instructions = instructionLines(service)
      entry.serviceInstructionVersion = currentInstruction(service)?.version
    }
  }
  for (const service of s.services) {
    service.history ??= [{ id: `hist-${service.id}-1`, at: CREATED, actor: 'Carga inicial', text: 'Serviço criado' }]
  }
  const mont = s.services.find(service => service.id === 'sv-mont')!
  mont.history!.push(
    { id: 'hist-sv-mont-2', at: '2026-08-10T14:00:00.000Z', actor: 'Eduardo Freitas', text: 'Tempo padrão alterado de 420 s para 360 s' },
    { id: 'hist-sv-mont-3', at: '2026-08-10T14:05:00.000Z', actor: 'Eduardo Freitas', text: 'Produto vinculado: Case Extreme (RF-H-A11-EXT)' },
  )

  const ext = s.items.find(item => item.id === 'pa-a11-ext')!
  const lines = (id: string) => (s.items.find(item => item.id === id)!.bom ?? []).map(line => ({ ...line }))
  const extOld = lines('pa-a11-ext').filter(line => line.itemId !== 'cp-alca').map(line => line.itemId === 'cp-paraf' ? { ...line, quantity: 6 } : line)
  s.productRevisions.push({
    id: 'rev-a11-b', itemId: ext.id, code: 'B', status: 'Substituída', createdAt: '2026-02-20T10:00:00.000Z', createdBy: 'Eduardo Freitas',
    releasedAt: '2026-03-02T10:00:00.000Z', releasedBy: 'Eduardo Freitas', validFrom: '2026-03-02', validTo: '2026-08-09',
    notes: 'Primeira versão com placa pogo pin.', lines: extOld,
  })
  for (const revision of s.productRevisions) {
    revision.createdBy ??= 'Eduardo Freitas'
    if (revision.lines) continue
    revision.lines = lines(revision.itemId)
    if (revision.status === 'Liberada') revision.validFrom = revision.releasedAt?.slice(0, 10)
  }
  const draftD = s.productRevisions.find(entry => entry.id === 'rev-a11-d')
  if (draftD) draftD.lines = draftD.lines!.map(line => line.itemId === 'cp-paraf' ? { ...line, quantity: 10 } : line)
  const revC = s.productRevisions.find(entry => entry.id === 'rev-a11-c')
  if (revC) revC.validTo = undefined

  for (const item of s.items.filter(entry => entry.bom?.length && ['03', '04', '06'].includes(entry.type))) {
    let current = s.productRevisions.find(entry => entry.itemId === item.id && entry.status === 'Liberada')
    if (!current) {
      current = {
        id: `rev-${item.id}-${(item.revision ?? 'A').toLowerCase()}`, itemId: item.id, code: item.revision ?? 'A', status: 'Liberada',
        createdAt: '2026-08-01T12:00:00.000Z', createdBy: 'Carga inicial', releasedAt: '2026-08-01T12:00:00.000Z', releasedBy: 'Carga inicial',
        validFrom: '2026-08-01', notes: 'Versão da carga inicial', lines: lines(item.id),
        kitServices: item.kitServices?.map(line => ({ ...line })),
      }
      s.productRevisions.push(current)
    }
    item.currentRevisionId = current.id
    item.revision = current.code
  }
  for (const revision of s.productRevisions) {
    const owner = s.items.find(item => item.id === revision.itemId)
    if (owner?.routing?.length) revision.routing ??= owner.routing.map(entry => ({ ...entry, instructions: [...entry.instructions] }))
  }
  if (draftD?.routing) {
    draftD.changeId = 'ECO-0001'
    const sealing = draftD.routing.findIndex(entry => entry.id === 'tst')
    draftD.routing.splice(sealing, 0, step('vpt', 'Vedação portuária', 'mont1', 3, ['Aplicar junta de EPDM no perímetro', 'Conferir assentamento com calibre de folga'], { crew: 1, setupMinutes: 10, serviceId: 'sv-vpt' }))
    const sealingService = s.services.find(service => service.id === 'sv-vpt')!
    sealingService.instructions.push({
      version: 1, text: '1. Aplicar junta de EPDM no perímetro\n2. Conferir assentamento com calibre de folga', author: 'Eduardo Freitas', createdAt: '2026-10-13T10:00:00.000Z', origin: 'Instrução técnica',
      steps: [{ id: 'sv-vpt-p1', text: 'Aplicar junta de EPDM no perímetro', images: [] }, { id: 'sv-vpt-p2', text: 'Conferir assentamento com calibre de folga', images: [] }],
    })
    draftD.routing.find(entry => entry.id === 'vpt')!.serviceInstructionVersion = 1
  }
  const revCLinked = s.productRevisions.find(entry => entry.id === 'rev-a11-c')
  if (revCLinked) revCLinked.changeId = 'ECO-0003'

  for (const item of s.items.filter(entry => (entry.catalog?.lot || entry.catalog?.expiry) && entry.stock > 0)) {
    if (item.id === 'mp-tpu') continue
    if (item.id === 'mp-abs') {
      item.lots = [
        { code: 'L260902-014', quantity: 180, receivedAt: '2026-09-02T10:00:00.000Z' },
        { code: 'L261006-031', quantity: item.stock - 180, receivedAt: '2026-10-06T10:00:00.000Z' },
      ]
      continue
    }
    item.lots = [{ code: 'L-SALDO', quantity: item.stock, receivedAt: '2026-08-01T12:00:00.000Z' }]
  }
  const tpu = s.items.find(item => item.id === 'mp-tpu')!
  tpu.lots = [
    { code: 'L260930-022', quantity: 0.8, receivedAt: '2026-09-30T10:00:00.000Z', expiry: '2027-03-28' },
    { code: 'L260815-007', quantity: 1.2, receivedAt: '2026-08-15T10:00:00.000Z', expiry: '2026-11-10' },
  ]
  prepareExtendedLayers(s)
}

/** Desenho simples do produto para a foto principal; na vida real é o arquivo enviado pela engenharia. */
const sketch = (label: string, color: string) => `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220" viewBox="0 0 320 220"><rect width="320" height="220" fill="#F3F6FA"/><rect x="70" y="30" width="180" height="150" rx="18" fill="${color}"/><rect x="88" y="48" width="144" height="104" rx="6" fill="#1D2B3A"/><rect x="55" y="70" width="15" height="70" rx="6" fill="${color}"/><rect x="250" y="70" width="15" height="70" rx="6" fill="${color}"/><text x="160" y="205" font-family="Arial" font-size="15" text-anchor="middle" fill="#41536B">${label}</text></svg>`,
)}`

/** Camadas da especificação completa: preços, custos com vigência, EANs, mídia, projeto, fiscal estendido e grade. */
function prepareExtendedLayers(s: ErpState) {
  const catalogOf = (id: string) => s.items.find(item => item.id === id)!.catalog!
  const price = (id: string, tableId: string, value: number, validFrom = '2026-08-01', unit = 'un', validTo?: string) =>
    catalogOf(id).prices.push({ id: `PR-${id}-${tableId}-${validFrom}`, tableId, unit, value, validFrom, validTo, createdBy: 'Camila Duarte' })

  price('pa-a11-ext', 'TP-PADRAO', 620)
  price('pa-a11-ext', 'TP-EXP', 119)
  price('pa-a11-imp', 'TP-PADRAO', 418, '2026-08-01', 'un', '2026-09-30')
  price('pa-a11-imp', 'TP-PADRAO', 436, '2026-10-01')
  price('pa-a11-imp', 'TP-PADRAO', 452, '2026-11-01')
  price('pa-a11-imp', 'TP-ECOM', 459)
  price('pa-s9-min', 'TP-PADRAO', 745)
  price('pa-s9-min', 'TP-EXP', 139)
  price('pa-lite-ipad', 'TP-PADRAO', 246)
  price('pa-lite-ipad', 'TP-ECOM', 269)
  price('mr-carregador', 'TP-PADRAO', 89)
  price('cst040435', 'TP-PADRAO', 389)
  price('bse040021', 'TP-PADRAO', 89)
  price('kf-frota', 'TP-PADRAO', 2050, '2026-08-01', 'kit')
  price('kt-vitrine', 'TP-PADRAO', 470)
  price('cp-pelic', 'TP-PADRAO', 24)
  price('cp-pelic', 'TP-PADRAO', 24)
  const impPrices = catalogOf('pa-a11-imp').prices
  impPrices[1].validTo = '2026-10-31'

  const ext = catalogOf('pa-a11-ext')
  ext.conversions.push({ unit: 'cx10', factor: 10, context: 'Venda' })
  price('pa-a11-ext', 'TP-PADRAO', 6050, '2026-08-01', 'cx10')
  ext.barcodes.push({ code: withCheckDigit(`1${ext.gtin.slice(0, 12)}`), kind: 'DUN-14', unit: 'cx10', main: false })
  ext.costs = [
    { value: 186, validFrom: '2026-08-01', createdBy: 'Carga inicial', reason: 'Custo de partida do cadastro' },
    { value: 192, validFrom: '2026-11-01', createdBy: 'Paulo Mendes', reason: 'Reajuste da placa pogo pin negociado com a EletroSul' },
  ]
  ext.benefits = [{ id: 'BF-1', uf: 'MG', kind: 'Crédito presumido de ICMS', legalBasis: 'RICMS/MG, Anexo IV (referência de demonstração)', validTo: '2027-12-31' }]
  ext.reform = [
    { id: 'RT-1', cClassTrib: '000001', ibsReduction: 0, cbsReduction: 0, validFrom: '2026-01-01', createdBy: 'Patrícia Melo' },
    { id: 'RT-2', cClassTrib: '200032', ibsReduction: 60, cbsReduction: 60, validFrom: '2027-01-01', createdBy: 'Patrícia Melo' },
  ]
  catalogOf('cp-placa').exTipi = '01'

  const tags: [string, string, string, string[], [number, number, number]][] = [
    ['pa-a11-ext', 'Roboflex Hard', 'Extreme', ['Cases robustos', 'Samsung', 'Logística'], [32, 24, 6]],
    ['pa-a11-imp', 'Roboflex Hard', 'Impact', ['Cases robustos', 'Samsung'], [30, 22, 4]],
    ['pa-s9-min', 'Roboflex Hard', 'Mining', ['Cases robustos', 'Samsung', 'Mineração'], [34, 25, 7]],
    ['pa-lite-ipad', 'Roboflex Lite', 'Mesas', ['Suportes de mesa', 'Apple', 'Varejo'], [40, 30, 12]],
    ['kf-frota', 'Roboflex Hard', 'Impact', ['Kits corporativos', 'Logística'], [62, 46, 24]],
    ['kt-vitrine', 'Roboflex Hard', 'Impact', ['Kits de vitrine', 'Varejo'], [0, 0, 0]],
  ]
  for (const [id, brand, line, categories, [length, width, height]] of tags) {
    Object.assign(catalogOf(id), { brand, productLine: line, categories, lengthCm: length, widthCm: width, heightCm: height })
  }
  for (const item of s.items) {
    if (item.type === '04' && !item.moldId) item.catalog!.productionLeadDays = 3
    if (item.moldId) item.catalog!.productionLeadDays = 1
  }
  Object.assign(catalogOf('mp-abs'), { minLot: 100, lotMultiple: 25 })
  Object.assign(catalogOf('cp-paraf'), { minLot: 1000, lotMultiple: 1000 })
  Object.assign(catalogOf('em-hard'), { minLot: 100, lotMultiple: 50, lengthCm: 36, widthCm: 28, heightCm: 9 })

  ext.media = [
    { id: 'MD-1', kind: 'Foto', name: 'case-extreme-frente.svg', dataUrl: sketch('Case Extreme · Tab A11', '#1F2A36'), size: 1200, order: 1, main: true, uploadedBy: 'Eduardo Freitas', uploadedAt: '2026-08-02T10:00:00.000Z' },
    { id: 'MD-2', kind: 'Desenho', name: 'DES-A11-EXT-revC.pdf', size: 184000, order: 2, main: false, uploadedBy: 'Eduardo Freitas', uploadedAt: '2026-08-02T10:05:00.000Z' },
    { id: 'MD-3', kind: 'Ficha técnica', name: 'FT-Case-Extreme.pdf', size: 92000, order: 3, main: false, uploadedBy: 'Camila Duarte', uploadedAt: '2026-08-03T09:00:00.000Z' },
  ]
  catalogOf('pa-a11-imp').media = [
    { id: 'MD-4', kind: 'Foto', name: 'case-impact-preto.svg', dataUrl: sketch('Case Impact · Preto', '#2B2F33'), size: 1100, order: 1, main: true, uploadedBy: 'Camila Duarte', uploadedAt: '2026-08-04T10:00:00.000Z' },
  ]
  catalogOf('pa-s9-min').media = [
    { id: 'MD-5', kind: 'Foto', name: 'case-mining-prototipo.svg', dataUrl: sketch('Case Mining · protótipo', '#C86B12'), size: 1150, order: 1, main: true, uploadedBy: 'Eduardo Freitas', uploadedAt: '2026-10-10T10:00:00.000Z' },
  ]
  catalogOf('pa-s9-min').projectLinks = [
    { projectId: 'PRJ-26-014', milestoneId: 'm2', note: 'Base do case S10: reaproveita a borda e muda o encaixe da câmera', linkedBy: 'Eduardo Freitas', linkedAt: '2026-09-16T10:00:00.000Z' },
  ]
  catalogOf('se-tampa-s9').projectLinks = [
    { projectId: 'PRJ-26-014', milestoneId: 'm2', note: 'Molde da tampa precisa de ajuste de 0,3 mm', linkedBy: 'Eduardo Freitas', linkedAt: '2026-09-16T10:05:00.000Z' },
  ]

  s.itemModels.push({
    id: 'GR-1', name: 'Case Impact Tab A11', templateId: 'pa-a11-imp', createdBy: 'Eduardo Freitas', createdAt: '2026-08-05T10:00:00.000Z',
    axes: [{ name: 'Cor', values: ['Preto', 'Laranja segurança', 'Azul petróleo'] }],
  })
  s.counters.GR = 1
  Object.assign(catalogOf('pa-a11-imp'), { modelId: 'GR-1', attributes: { Cor: 'Preto' } })

  prepareEngineering(s)
}

/** Atributos por classe, ferramental, embalagem logística, mudanças de engenharia e fiscal em mão dupla. */
function prepareEngineering(s: ErpState) {
  const catalogOf = (id: string) => s.items.find(item => item.id === id)!.catalog!
  const node = (path: string[]) => s.itemClasses.find(entry => entry.id === ensureClassPath(s, path))!

  node(['Produtos acabados']).attributes = [
    { key: 'Linha', label: 'Linha', kind: 'Lista', options: ['Hard', 'Lite'], required: true },
    { key: 'Modelo de device', label: 'Modelo de device', kind: 'Texto', required: true },
    { key: 'Fixação', label: 'Fixação', kind: 'Lista', options: ['Mão', 'Veicular', 'Mesa', 'Parede'], required: false },
    { key: 'Cor', label: 'Cor', kind: 'Lista', options: ['Preto', 'Laranja segurança', 'Azul petróleo'], required: true, variantAxis: true },
  ]
  node(['Produtos acabados', 'Linha Hard', 'Cases']).attributes = [
    { key: 'Grau de proteção', label: 'Grau de proteção', kind: 'Lista', options: ['IP54', 'IP65', 'IP67'], required: true },
    { key: 'Altura de queda', label: 'Altura de queda', kind: 'Número', unit: 'm', required: false },
  ]
  const families: Record<string, string[]> = {
    CASE: ['Fixação', 'Conexões', 'Câmera', 'Botões', 'Áudio', 'Sensor', 'Armazenamento'],
    CONSOLE: ['Sinal', 'Tamanho', 'Iluminação', 'Linha', 'Processamentos'],
    BASE: ['Modelo', 'Fixação', 'Tamanho', 'Cores'],
    'BRAÇO': ['Modelo', 'Tamanho', 'Cores', 'Modelo por instalação'],
    CARREGADOR: ['Faixa de tensão de entrada', 'Faixa de tensão de saída', 'Corrente de saída', 'Cabo de saída', 'Capacidade de carga'],
    HUB: ['Modelo', 'Conexões', 'Saída', 'Versão', 'Fixação'],
    PLUG: ['Entrada', 'Saída', 'Linha'],
    ADAPTADOR: ['Saída', 'Tamanho'],
    CABO: ['Conexões', 'Modelo'],
    DOCA: ['Tamanho', 'Conexões', 'Fixação'],
    'ACESSÓRIO': ['Modelo', 'Versão'],
  }
  for (const [name, labels] of Object.entries(families)) {
    const id = ensureClassPath(s, ['Produtos acabados', name])
    const created = s.itemClasses.find(entry => entry.id === id)
    if (created) created.attributes = labels.map(label => ({ key: label, label, kind: 'Texto' as const, required: false }))
  }
  for (const name of ['Matéria-prima', 'Produto em processo', 'Produto acabado', 'Componente', 'Embalagem', 'Consumível', 'Peça de reposição', 'Equipamento']) {
    ensureClassPath(s, ['Taxonomia proposta', name])
  }
  node(['Peças injetadas']).attributes = [
    { key: 'Peso da peça', label: 'Peso da peça', kind: 'Número', unit: 'g', required: true },
    { key: 'Acabamento', label: 'Acabamento', kind: 'Lista', options: ['Texturizado', 'Liso', 'Brilhante'], required: false },
  ]
  const values: Record<string, Record<string, string>> = {
    'pa-a11-ext': { Linha: 'Hard', 'Modelo de device': 'Samsung Galaxy Tab A11', Fixação: 'Mão', Cor: 'Preto', 'Grau de proteção': 'IP65', 'Altura de queda': '1,8' },
    'pa-a11-imp': { Linha: 'Hard', 'Modelo de device': 'Samsung Galaxy Tab A11', Fixação: 'Mão', Cor: 'Preto', 'Grau de proteção': 'IP54', 'Altura de queda': '1,2' },
    'pa-s9-min': { Linha: 'Hard', 'Modelo de device': 'Samsung Galaxy Tab S9 FE', Cor: 'Preto' },
    'pa-lite-ipad': { Linha: 'Lite', 'Modelo de device': 'Apple iPad 10ª geração', Fixação: 'Mesa', Cor: 'Preto' },
    'se-mold-a11': { 'Peso da peça': '107', Acabamento: 'Texturizado' },
    'se-tampa-a11': { 'Peso da peça': '155', Acabamento: 'Texturizado' },
    'se-bump-a11': { 'Peso da peça': '78' },
    'se-mold-s9': { 'Peso da peça': '126' },
    'se-tampa-s9': { 'Peso da peça': '184' },
    'se-base-lite': { 'Peso da peça': '214', Acabamento: 'Brilhante' },
  }
  for (const [id, entry] of Object.entries(values)) catalogOf(id).attributes = { ...catalogOf(id).attributes, ...entry }

  const molds: [string, string, number, number, number, number, string[], 'Roboflex' | 'Cliente', number, string?][] = [
    ['fe-m112', 'mold-a11f', 2, 2, 42, 228, ['inj1', 'inj2'], 'Roboflex', 1_000_000],
    ['fe-m113', 'mold-a11t', 1, 1, 48, 163, ['inj2'], 'Roboflex', 800_000],
    ['fe-m114', 'mold-a11b', 4, 2, 55, 166, ['inj3'], 'Roboflex', 600_000],
    ['fe-m121', 'mold-s9f', 2, 2, 46, 266, ['inj2', 'inj3'], 'Cliente', 500_000, 'Mineradora Horizonte'],
    ['fe-m122', 'mold-s9t', 1, 1, 52, 196, ['inj1'], 'Cliente', 500_000, 'Mineradora Horizonte'],
    ['fe-m090', 'mold-lite', 1, 1, 38, 226, ['inj1'], 'Roboflex', 250_000],
  ]
  for (const [id, assetId, cavities, activeCavities, cycleSeconds, shotWeightG, compatibleResourceIds, owner, lifeShots, ownerName] of molds) {
    const value = s.items.find(item => item.id === id)!.cost
    catalogOf(id).tooling = { kind: 'Molde', cavities, activeCavities, cycleSeconds, shotWeightG, compatibleResourceIds, owner, ownerName, assetId, lifeShots, value }
  }
  catalogOf('fe-g11').tooling = { kind: 'Gabarito', cavities: 1, activeCavities: 1, cycleSeconds: 0, shotWeightG: 0, compatibleResourceIds: ['mont1', 'mont2'], owner: 'Roboflex', lifeShots: 0, value: 4200 }
  catalogOf('fe-m114').media = [
    { id: 'MD-6', kind: 'Desenho', name: 'M-114-cavidades-3-4-bloqueadas.pdf', size: 220000, order: 1, main: false, uploadedBy: 'Diego Martins', uploadedAt: '2026-09-28T10:00:00.000Z' },
  ]

  const ext = catalogOf('pa-a11-ext')
  ext.packaging = [
    { level: 'Unidade', units: 1, packageItemId: 'em-hard', gtin: ext.gtin, weightKg: 0.86, lengthCm: 36, widthCm: 28, heightCm: 9 },
    { level: 'Caixa', units: 10, gtin: ext.barcodes.find(entry => entry.kind === 'DUN-14')?.code, weightKg: 9.4, lengthCm: 58, widthCm: 38, heightCm: 46 },
    { level: 'Palete', units: 400, weightKg: 395, lengthCm: 120, widthCm: 100, heightCm: 150 },
  ]
  catalogOf('pa-a11-imp').packaging = [
    { level: 'Unidade', units: 1, packageItemId: 'em-hard', weightKg: 0.62, lengthCm: 36, widthCm: 28, heightCm: 9 },
    { level: 'Caixa', units: 12, weightKg: 8, lengthCm: 58, widthCm: 38, heightCm: 52 },
  ]
  for (const media of ext.media) if (media.kind !== 'Foto') Object.assign(media, { revisionCode: 'C', sendToOp: media.kind === 'Desenho' })

  s.engineeringChanges = [
    {
      id: 'ECO-0001', title: 'Vedação portuária no Case Extreme', reason: 'Porto Leste relatou entrada de maresia pelo perímetro da moldura. Incluir junta de EPDM e reforçar fixação com 10 parafusos.',
      priority: 'Urgente', stage: 'Em análise', itemIds: ['pa-a11-ext'], disposition: 'Usar até acabar', effectiveDate: '2026-11-03',
      requestedBy: 'Eduardo Freitas', requestedAt: '2026-10-12T15:00:00.000Z', opportunityId: 'OPP-26045', papId: 'PAP-0001',
      history: [
        { at: '2026-10-13T10:00:00.000Z', actor: 'Eduardo Freitas', text: 'Revisão de RF-H-A11-EXT vinculada (estrutura D em rascunho)' },
        { at: '2026-10-13T09:40:00.000Z', actor: 'Eduardo Freitas', text: 'Solicitada → Em análise' },
        { at: '2026-10-12T15:00:00.000Z', actor: 'Eduardo Freitas', text: 'Aberta pelo aceite de PAP-0001' },
      ],
    },
    {
      id: 'ECO-0002', title: 'Voltar o molde M-114 para 4 cavidades', reason: 'Cavidades 3 e 4 bloqueadas desde setembro por rebarba. Ferramentaria propõe recuperar os insertos e dobrar a produção do bumper.',
      priority: 'Normal', stage: 'Solicitada', itemIds: ['fe-m114', 'se-bump-a11'], disposition: 'Sem estoque', effectiveDate: '2026-11-20',
      requestedBy: 'Eduardo Freitas', requestedAt: '2026-10-15T11:00:00.000Z', papId: 'PAP-0002',
      history: [{ at: '2026-10-15T11:00:00.000Z', actor: 'Eduardo Freitas', text: 'Aberta pelo aceite de PAP-0002' }],
    },
    {
      id: 'ECO-0003', title: 'Reforço do alojamento do conector', reason: 'Quebra do alojamento em queda de 1,5 m. Reforço com nervura e alça incluída na caixa.',
      priority: 'Normal', stage: 'Implementada', itemIds: ['pa-a11-ext'], disposition: 'Retrabalhar', effectiveDate: '2026-08-10',
      requestedBy: 'André Silva', requestedAt: '2026-07-20T10:00:00.000Z', papId: 'PAP-0003', implementedAt: '2026-08-10T14:00:00.000Z',
      history: [
        { at: '2026-08-10T14:00:00.000Z', actor: 'Eduardo Freitas', text: 'Em análise → Implementada: v2 de RF-H-A11-EXT publicada' },
        { at: '2026-08-05T10:00:00.000Z', actor: 'Eduardo Freitas', text: 'Solicitada → Em análise' },
        { at: '2026-07-20T10:00:00.000Z', actor: 'André Silva', text: 'Mudança solicitada' },
      ],
    },
  ]
  s.counters.ECO = 3
  s.counters.DM = 108
  s.counters.PRJA = 1
  s.counters.OPP = 26046

  const at = '2026-10-18T09:00:00.000Z'
  catalogOf('pa-a11-imp').fiscalSync = { status: 'Enviar ao Omie', at, by: 'Patrícia Melo' }
  const board = catalogOf('cp-placa')
  board.fiscalSync = { status: 'Conflito', at, by: 'Omie', remote: { ncm: board.ncm, cest: board.cest, origin: '1', exTipi: '02', cClassTrib: board.cClassTrib } }
}

/** Empresa de cada produto que não é da Roboflex. Os demais módulos veem todos; a empresa só decide o Omie. */
const PRODUCT_COMPANY: Record<string, string> = {
  'mr-carregador': 'EMP-2', 'bse040021': 'EMP-2', 'kt-vitrine': 'EMP-2', 'cp-pelic-11': 'EMP-2', 'im-rack': 'EMP-3',
}

/** Parâmetros de inspeção publicados antes do histórico: a Qualidade inspeciona com eles desde o primeiro pedido. */
function prepareInspectionParameters(s: ErpState) {
  const item = (id: string) => s.items.find(entry => entry.id === id)!
  const inspection = (id: string, texts: string[]) => texts.map((text, index) => ({ id: `insp-${id}-${index + 1}`, text, images: [] as { id: string; name: string }[] }))
  const extCatalog = item('pa-a11-ext').catalog!
  extCatalog.inspectionSteps = inspection('pa-a11-ext', ['Conferir encaixe do tablet sem folga nas quatro bordas', 'Teste de queda de 1,8 m nas quinas, sem trinca', 'Conferir a placa pogo pin com o tablet ligado'])
  extCatalog.inspectionSteps[1].images.push({ id: 'insp-pa-a11-ext-2-img', name: 'gabarito-queda-1-8m.jpg' })
  item('pa-a11-imp').catalog!.inspectionSteps = inspection('pa-a11-imp', ['Conferir cor e textura contra a amostra padrão', 'Teste de queda de 1,2 m nas quinas'])
  item('se-bump-a11').catalog!.inspectionSteps = inspection('se-bump-a11', ['Sem rebarba no ponto de injeção', 'Encaixe no calibre do bumper'])
}

/**
 * Modelo do produto em três situações, com versão do cadastro inteiro: empresa em cada produto, cadastro completo nos
 * ativos, histórico de versões, revisão aberta ligada à mudança, parâmetros de inspeção e os pedidos de revisão (PAP).
 * Roda por último: a revisão é cópia do cadastro já montado.
 */
function prepareProductModel(s: ErpState) {
  const item = (id: string) => s.items.find(entry => entry.id === id)!
  for (const entry of s.items) {
    entry.companyId ??= PRODUCT_COMPANY[entry.id] ?? 'EMP-1'
    const catalog = entry.catalog!
    if (entry.type === '04' && catalog.nature === 'Bem') {
      catalog.weightKg ||= 0.8
      if (catalog.grossWeightKg < catalog.weightKg) catalog.grossWeightKg = Math.round((catalog.weightKg + 0.18) * 100) / 100
      if (!catalog.heightCm) Object.assign(catalog, { lengthCm: 30, widthCm: 22, heightCm: 5 })
    }
    if (catalog.lifecycle !== 'Ativo') continue
    for (const def of missingAttributes(s, entry)) catalog.attributes[def.key] = def.options?.[0] ?? (def.kind === 'Número' ? '1' : 'Padrão')
  }
  Object.assign(item('pa-s9-min').catalog!, { ncm: '39269090', cest: '28.061.00' })
  Object.assign(item('cp-pelic-11').catalog!, { budgetCategory: '' })

  const ext = item('pa-a11-ext')
  const extCatalog = ext.catalog!
  extCatalog.publishedVersion = 3
  extCatalog.history = [
    { id: 'hist-pa-a11-ext-3', at: '2026-09-20T15:00:00.000Z', actor: 'Eduardo Freitas', version: 3, events: [{ label: 'Versão', before: 'v2', after: 'v3' }, { label: 'Parâmetros de inspeção', before: '0 item(ns)', after: '3 item(ns)' }, { label: 'Descrição comercial', before: 'Case Extreme Tab A11', after: extCatalog.commercialName }] },
    { id: 'hist-pa-a11-ext-2', at: '2026-08-10T14:00:00.000Z', actor: 'Eduardo Freitas', version: 2, events: [{ label: 'Versão', before: 'v1', after: 'v2' }, { label: 'Estrutura', before: '6 item(ns)', after: `${ext.bom?.length ?? 0} item(ns) · versão C` }, { label: 'Peso líquido', before: '0.8', after: String(extCatalog.weightKg) }] },
    { id: 'hist-pa-a11-ext-1', at: '2026-03-02T10:00:00.000Z', actor: 'Eduardo Freitas', version: 1, events: [{ label: 'Versão', before: '—', after: 'v1' }] },
  ]
  item('pa-a11-imp').catalog!.publishedVersion = 2
  item('pa-a11-imp').catalog!.history.unshift({ id: 'hist-pa-a11-imp-2', at: '2026-10-01T10:00:00.000Z', actor: 'Camila Duarte', version: 2, events: [{ label: 'Versão', before: 'v1', after: 'v2' }, { label: 'Preço de venda', before: 'R$ 418,00', after: 'R$ 436,00' }] })

  // Revisão aberta pela ECO-0001: cópia do cadastro inteiro, com a vedação portuária na descrição e um passo de inspeção novo
  const { draft: _unused, ...published } = ext
  void _unused
  const draft = JSON.parse(JSON.stringify(published)) as Item
  const draftCatalog = draft.catalog!
  draftCatalog.lifecycle = 'Em criação ou revisão'
  draftCatalog.revisionOrigin = { kind: 'ECO', id: 'ECO-0001' }
  draftCatalog.commercialName = `${extCatalog.commercialName} com vedação portuária`
  draftCatalog.inspectionSteps.push({ id: 'insp-pa-a11-ext-4', text: 'Conferir assentamento da junta de EPDM com calibre de folga', images: [] })
  draftCatalog.audit.unshift({ at: '2026-10-13T10:00:00.000Z', actor: 'Eduardo Freitas', version: draftCatalog.version, text: 'Revisão aberta a partir da v3 (ECO-0001)' })
  ext.draft = draft

  // Pedidos de revisão (PAP): um em cada situação, um do CRM e um de OP e de projeto
  const day = (offset: number) => addDays(today(), offset)
  const bumperOp = s.productionOrders.find(op => op.itemId === 'se-bump-a11')?.id ?? 'OP-0001'
  s.revisionRequests = [
    {
      id: 'PAP-0005', tenantId: 'tenant-roboflex', title: 'Case personalizada para o MH-IND-10', origin: 'Oportunidade comercial', originCode: 'OPP-26048', opportunityId: 'OPP-26048',
      requestedBy: 'Camila Nunes', createdAt: '2026-10-22T10:00:00.000Z', deadline: day(20), scope: '', status: 'Em avaliação', tasks: [],
      history: [{ at: '2026-10-22T10:00:00.000Z', actor: 'Camila Nunes', text: 'Pedido criado (Oportunidade comercial)' }],
    },
    {
      id: 'PAP-0001', tenantId: 'tenant-roboflex', title: 'Vedação portuária no Case Extreme', origin: 'Oportunidade comercial', originCode: 'OPP-26045', opportunityId: 'OPP-26045',
      requestedBy: 'Camila Nunes', createdAt: '2026-10-12T14:00:00.000Z', deadline: day(10), status: 'Em andamento', changeId: 'ECO-0001', decidedBy: 'Eduardo Freitas', decidedAt: '2026-10-12T15:00:00.000Z',
      scope: 'Porto Leste relatou entrada de maresia pelo perímetro da moldura. Incluir junta de EPDM, reforçar a fixação com 10 parafusos e acrescentar o passo de inspeção da vedação.',
      tasks: [
        { id: 'pt-1', description: 'Validar a junta de EPDM com o fornecedor', responsibleId: 'u13', responsibleName: 'Eduardo Freitas', start: day(-12), end: day(-3), status: 'Em andamento' },
        { id: 'pt-2', description: 'Definir o passo de inspeção da vedação', responsibleId: 'u9', responsibleName: 'Fernanda Rocha', start: day(-10), end: day(-5), status: 'Concluído' },
        { id: 'pt-3', description: 'Ajustar o roteiro com a operação de vedação', responsibleId: 'u2', responsibleName: 'Paulo Mendes', start: day(-2), end: day(6), status: 'Em andamento' },
      ],
      history: [
        { at: '2026-10-12T15:00:00.000Z', actor: 'Eduardo Freitas', text: 'Aceito: mudança ECO-0001 aberta' },
        { at: '2026-10-12T14:00:00.000Z', actor: 'Camila Nunes', text: 'Pedido criado (Oportunidade comercial)' },
      ],
    },
    {
      id: 'PAP-0002', tenantId: 'tenant-roboflex', title: 'Voltar o molde M-114 para 4 cavidades', origin: 'Ordem de produção', originCode: bumperOp,
      requestedBy: 'Diego Martins', createdAt: '2026-10-15T10:00:00.000Z', deadline: day(25), status: 'Em andamento', changeId: 'ECO-0002', decidedBy: 'Eduardo Freitas', decidedAt: '2026-10-15T11:00:00.000Z',
      scope: 'Cavidades 3 e 4 bloqueadas por rebarba desde setembro. Recuperar os insertos e voltar a produzir o bumper em 4 cavidades.',
      tasks: [{ id: 'pt-4', description: 'Orçar a recuperação dos insertos com a ferramentaria', responsibleId: 'u11', responsibleName: 'Diego Martins', start: day(-5), end: day(9), status: 'Em andamento' }],
      history: [
        { at: '2026-10-15T11:00:00.000Z', actor: 'Eduardo Freitas', text: 'Aceito: mudança ECO-0002 aberta' },
        { at: '2026-10-15T10:00:00.000Z', actor: 'Diego Martins', text: 'Pedido criado (Ordem de produção)' },
      ],
    },
    {
      id: 'PAP-0003', tenantId: 'tenant-roboflex', title: 'Reforço do alojamento do conector', origin: 'Projeto de gestão', originCode: 'PRJ-26-014',
      requestedBy: 'André Silva', createdAt: '2026-07-18T10:00:00.000Z', deadline: '2026-08-15', status: 'Concluído', changeId: 'ECO-0003', decidedBy: 'Eduardo Freitas', decidedAt: '2026-07-20T10:00:00.000Z',
      concludedBy: 'Eduardo Freitas', concludedAt: '2026-08-12T10:00:00.000Z', scope: 'Quebra do alojamento em queda de 1,5 m. Reforço com nervura e alça incluída na caixa.',
      tasks: [{ id: 'pt-5', description: 'Ensaio de queda com a nervura nova', responsibleId: 'u9', responsibleName: 'Fernanda Rocha', start: '2026-07-25', end: '2026-08-05', status: 'Concluído' }],
      history: [
        { at: '2026-08-12T10:00:00.000Z', actor: 'Eduardo Freitas', text: 'Registro concluído' },
        { at: '2026-07-20T10:00:00.000Z', actor: 'Eduardo Freitas', text: 'Aceito: mudança ECO-0003 aberta' },
        { at: '2026-07-18T10:00:00.000Z', actor: 'André Silva', text: 'Pedido criado (Projeto de gestão)' },
      ],
    },
    {
      id: 'PAP-0004', tenantId: 'tenant-roboflex', title: 'Trocar o parafuso da tampa por encaixe', origin: 'Criação direta da área', originCode: 'Direto do sistema',
      requestedBy: 'Paulo Mendes', createdAt: '2026-09-28T10:00:00.000Z', deadline: '2026-10-30', status: 'Recusado', decidedBy: 'Eduardo Freitas', decidedAt: '2026-09-30T10:00:00.000Z',
      scope: 'Reduzir o tempo de montagem trocando os parafusos da tampa por encaixe.', refusal: 'O encaixe não passa no ensaio de queda de 1,8 m exigido pelo Case Extreme. Mantemos os parafusos.', tasks: [],
      history: [
        { at: '2026-09-30T10:00:00.000Z', actor: 'Eduardo Freitas', text: 'Recusado: O encaixe não passa no ensaio de queda de 1,8 m exigido pelo Case Extreme. Mantemos os parafusos.' },
        { at: '2026-09-28T10:00:00.000Z', actor: 'Paulo Mendes', text: 'Pedido criado (Criação direta da área)' },
      ],
    },
  ]
  s.counters.PT = 5
}
