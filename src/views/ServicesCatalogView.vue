<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AlertTriangle, ChevronRight, Clock, Columns3, Pencil, Plus, Search, Upload } from 'lucide-vue-next'
import BaseModal from '../components/BaseModal.vue'
import CrumbBack from '../components/CrumbBack.vue'
import RecordTimeline from '../components/records/RecordTimeline.vue'
import StatusBadge from '../components/StatusBadge.vue'
import { roleIsOpen } from '../domain/partners'
import { definitionName } from '../domain/productionDefinitions'
import {
  PENDENCY_LABEL, PENDENCY_ORDER, PLACE_LABEL, currentInstruction, instructionSteps, isDivergent, serviceLabel,
  servicePendency, serviceRealSeconds, serviceRoutingUses, serviceUsage, type ServicePendency,
} from '../domain/services'
import { useErpStore } from '../stores/erp'
import { useUiStore } from '../stores/ui'
import type { ServiceCatalogItem, ServiceExecutor, ServicePlace } from '../types/domain'
import { fmtCurrency, fmtDateTime } from '../utils/format'
import InstructionStepsEditor from './structuring/InstructionStepsEditor.vue'
import ProductionDefinitionsPanel from './structuring/ProductionDefinitionsPanel.vue'
import ServiceEditModal from './structuring/ServiceEditModal.vue'

type UseFilter = '' | 'sellable' | 'os' | 'routing' | 'terceiro'
type Tab = 'detalhe' | 'instrucao' | 'cadastro' | 'uso'
type OptionalColumn = 'codigo' | 'usos' | 'executor' | 'produtos' | 'situacao'

const BASE = '/estruturacao/servicos'
const TABS: Tab[] = ['detalhe', 'instrucao', 'cadastro', 'uso']
const OPTIONAL_COLUMNS: { id: OptionalColumn; label: string }[] = [
  { id: 'codigo', label: 'Código' },
  { id: 'usos', label: 'Usos' },
  { id: 'executor', label: 'Executor' },
  { id: 'produtos', label: 'Produtos' },
  { id: 'situacao', label: 'Situação' },
]

const store = useErpStore()
const ui = useUiStore()
const route = useRoute()
const router = useRouter()
const query = ref('')
const use = ref<UseFilter>('')
const columns = ref<OptionalColumn[]>([])
const showColumns = ref(false)
const picked = ref<string[]>([])
const datasheetInput = ref<HTMLInputElement | null>(null)
const openedForTour = ref(false)
const editor = reactive({ open: false, serviceId: '' })
const historyOpen = ref(false)
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const selectedId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const isNew = computed(() => selectedId.value === 'novo')
const tab = computed<Tab>({
  get: () => TABS.includes(route.query.aba as Tab) ? route.query.aba as Tab : 'detalhe',
  set: value => { router.replace({ query: { ...route.query, aba: value === 'detalhe' ? undefined : value } }) },
})
const own = computed(() => store.state.services.filter(entry => entry.tenantId === ui.activeTenantId && !entry.deletedAt))
const service = computed(() => own.value.find(entry => entry.id === selectedId.value))
const editing = computed(() => own.value.find(entry => entry.id === editor.serviceId))
const suppliers = computed(() => store.state.partners.filter(entry => roleIsOpen(entry, 'Fornecedor')))
const sectors = computed(() => store.state.sectors)

/* ---------- Lista: banco de serviços ---------- */

const pathOf = (entry: ServiceCatalogItem) => ({
  sector: definitionName(store.state, 'setor', entry.productionSectorId),
  subsector: definitionName(store.state, 'subsetor', entry.productionSubsectorId),
  stage: definitionName(store.state, 'etapa', entry.productionStageId),
})
const seconds = (value?: number) => value && value > 0 ? `${Math.round(value)} s` : '—'
const useLabels = (entry: ServiceCatalogItem) => [entry.sellable ? 'Venda' : '', entry.usableInServiceOrder ? 'OS' : '', entry.usableInRouting ? 'Roteiro' : ''].filter(Boolean)
const rows = computed(() => own.value.map((entry, index) => {
  const real = entry.usableInRouting ? serviceRealSeconds(store.state, entry.id) : undefined
  const pendency: ServicePendency = servicePendency(entry, real)
  const steps = instructionSteps(entry).length
  const path = pathOf(entry)
  const products = serviceUsage(store.state, entry.id).filter(row => row.current).length
  const text = normalized([
    path.sector, path.subsector, path.stage, serviceLabel(entry), entry.name, entry.code,
    steps ? 'com instrucao tecnica' : 'sem instrucao tecnica',
    entry.standardSeconds ? 'com tempo padrao' : 'sem tempo padrao',
    pendency === 'divergente' ? 'divergente' : '',
  ].join(' '))
  return { entry, index, real, pendency, steps, path, products, text }
}).sort((a, b) => PENDENCY_ORDER.indexOf(a.pendency) - PENDENCY_ORDER.indexOf(b.pendency) || a.index - b.index))
const counts = computed(() => ({
  all: own.value.length,
  sellable: own.value.filter(entry => entry.sellable).length,
  os: own.value.filter(entry => entry.usableInServiceOrder).length,
  routing: own.value.filter(entry => entry.usableInRouting).length,
  terceiro: own.value.filter(entry => entry.executor === 'Terceirizado').length,
  pending: rows.value.filter(row => row.pendency !== 'completo' && row.pendency !== 'fora-producao').length,
}))
const filters = computed<{ id: UseFilter; label: string; count: number }[]>(() => [
  { id: '', label: 'Todos', count: counts.value.all },
  { id: 'routing', label: 'Roteiro', count: counts.value.routing },
  { id: 'sellable', label: 'Venda', count: counts.value.sellable },
  { id: 'os', label: 'Ordem de serviço', count: counts.value.os },
  { id: 'terceiro', label: 'Terceirizado', count: counts.value.terceiro },
])
const listed = computed(() => {
  const terms = normalized(query.value).trim().split(/\s+/).filter(Boolean)
  return rows.value.filter(row => {
    const entry = row.entry
    const uses = !use.value
      || (use.value === 'sellable' && entry.sellable)
      || (use.value === 'os' && entry.usableInServiceOrder)
      || (use.value === 'routing' && entry.usableInRouting)
      || (use.value === 'terceiro' && entry.executor === 'Terceirizado')
    return uses && terms.every(term => row.text.includes(term))
  })
})
const shown = (column: OptionalColumn) => columns.value.includes(column)
function toggleColumn(column: OptionalColumn) {
  columns.value = shown(column) ? columns.value.filter(entry => entry !== column) : [...columns.value, column]
}
const colspan = computed(() => 7 + columns.value.length)

function openEditor(id = '') {
  editor.serviceId = id
  editor.open = true
}
function onCreated(id: string) {
  router.push(`${BASE}/${id}`)
}
function onRemoved() {
  if (selectedId.value) router.push(BASE)
}

/* ---------- Ficha ---------- */

const form = reactive({
  name: '', description: '', unit: 'hora' as 'hora' | 'un' | 'visita',
  place: 'Roboflex' as ServicePlace, executor: 'Própria' as ServiceExecutor,
  sellable: false, usableInServiceOrder: false, usableInRouting: false,
  productionSectorId: '', productionSubsectorId: '', productionStageId: '', operation: '',
  sectorId: '', teamLabel: '', instruction: '', estimatedMinutes: null as number | null,
  datasheetName: '', supplierId: '', cost: 0, price: 0, fiscalNote: '',
})
function blank() {
  Object.assign(form, {
    name: '', description: '', unit: 'hora', place: 'Roboflex', executor: 'Própria',
    sellable: false, usableInServiceOrder: false, usableInRouting: false,
    productionSectorId: '', productionSubsectorId: '', productionStageId: '', operation: '',
    sectorId: '', teamLabel: '', instruction: '', estimatedMinutes: null,
    datasheetName: '', supplierId: '', cost: 0, price: 0, fiscalNote: '',
  })
}
function fill(entry: ServiceCatalogItem) {
  Object.assign(form, {
    name: entry.name, description: entry.description ?? '', unit: entry.unit, place: entry.place, executor: entry.executor,
    sellable: entry.sellable, usableInServiceOrder: entry.usableInServiceOrder, usableInRouting: entry.usableInRouting,
    productionSectorId: entry.productionSectorId ?? '', productionSubsectorId: entry.productionSubsectorId ?? '',
    productionStageId: entry.productionStageId ?? '', operation: entry.operation ?? '',
    sectorId: entry.sectorId ?? '', teamLabel: entry.teamLabel ?? '', instruction: currentInstruction(entry)?.text ?? '',
    estimatedMinutes: entry.standardSeconds ? Math.round(entry.standardSeconds / 60 * 100) / 100 : null,
    datasheetName: entry.datasheetName ?? '', supplierId: entry.supplierId ?? '',
    cost: entry.cost, price: entry.price, fiscalNote: entry.fiscalNote ?? '',
  })
}

watch(selectedId, () => {
  picked.value = []
  historyOpen.value = false
  if (isNew.value) blank()
  else if (service.value) fill(service.value)
}, { immediate: true })
watch(service, value => { if (value && selectedId.value === value.id) fill(value) })

watch(() => ui.tourSteps[ui.tourIndex]?.target, target => {
  const wantsForm = !!target?.includes('service-form')
  const wantsUsage = !!target?.includes('service-usage')
  const wantsInstruction = !!target?.includes('service-instruction')
  const wantsRecord = wantsForm || wantsUsage || wantsInstruction
  if (wantsRecord && !selectedId.value) {
    const first = rows.value.find(row => row.entry.usableInRouting && row.steps)?.entry ?? own.value[0]
    if (!first) return
    openedForTour.value = true
    router.push({ path: `${BASE}/${first.id}`, query: { aba: wantsUsage ? 'uso' : wantsInstruction ? 'instrucao' : 'cadastro' } })
    return
  }
  if (!wantsRecord && openedForTour.value) {
    openedForTour.value = false
    if (selectedId.value) router.push(BASE)
    return
  }
  if (wantsUsage) tab.value = 'uso'
  if (wantsForm) tab.value = 'cadastro'
  if (wantsInstruction) tab.value = 'instrucao'
})

const isProduction = computed(() => !!service.value?.usableInRouting)
/** Setor, subsetor, etapa e operação são escolhidos no cadastro só enquanto o serviço ainda não os tem; depois mudam por "Editar serviço". */
const chainInCadastro = computed(() => form.usableInRouting && (isNew.value || !service.value?.operation))
const productionSectors = computed(() => store.state.productionSectors.filter(entry => entry.tenantId === ui.activeTenantId))
const productionSubsectors = computed(() => store.state.productionSubsectors.filter(entry => entry.tenantId === ui.activeTenantId && entry.sectorId === form.productionSectorId))
const productionStages = computed(() => store.state.productionStages.filter(entry => entry.tenantId === ui.activeTenantId))
const showCommercial = computed(() => form.sellable || form.usableInServiceOrder)
const routingUses = computed(() => service.value ? serviceRoutingUses(store.state, service.value.id) : [])
const usage = computed(() => service.value ? serviceUsage(store.state, service.value.id) : [])
const currentProducts = computed(() => usage.value.filter(row => row.current))
const productIds = computed(() => [...new Set(routingUses.value.filter(row => {
  const item = store.state.items.find(entry => entry.id === row.itemId)
  return item?.routing?.some(step => step.serviceId === service.value?.id)
}).map(row => row.itemId))])
const orders = computed(() => store.state.productionOrders.filter(order => productIds.value.includes(order.itemId)))
const proposals = computed(() => store.state.proposals.filter(entry => entry.lines.some(line => line.serviceId === service.value?.id)))
const demands = computed(() => store.state.demands.filter(entry => entry.serviceId === service.value?.id))
const appearances = computed(() => routingUses.value.length + proposals.value.length + demands.value.length)
const realSeconds = computed(() => service.value?.usableInRouting ? serviceRealSeconds(store.state, service.value.id) : undefined)
const divergent = computed(() => isDivergent(service.value?.standardSeconds, realSeconds.value))
const warnings = computed(() => {
  if (!service.value?.usableInRouting) return []
  const list: { text: string; tab: Tab }[] = []
  if (!instructionSteps(service.value).length) list.push({ text: PENDENCY_LABEL['sem-instrucao'], tab: 'instrucao' })
  if (!service.value.standardSeconds) list.push({ text: PENDENCY_LABEL['sem-tempo'], tab: 'detalhe' })
  if (divergent.value) list.push({ text: PENDENCY_LABEL.divergente, tab: 'detalhe' })
  return list
})
const history = computed(() => [...(service.value?.history ?? [])].reverse())
const draftOf = (itemId: string) => store.state.productRevisions.find(entry => entry.itemId === itemId && entry.status === 'Rascunho')
const itemOf = (id: string) => store.state.items.find(entry => entry.id === id)

function payload() {
  const minutes = typeof form.estimatedMinutes === 'number' && !Number.isNaN(form.estimatedMinutes) ? form.estimatedMinutes : undefined
  return {
    name: form.name, description: form.description, unit: form.unit, place: form.place, executor: form.executor,
    sellable: form.sellable, usableInServiceOrder: form.usableInServiceOrder, usableInRouting: form.usableInRouting,
    ...(chainInCadastro.value ? {
      productionSectorId: form.productionSectorId || undefined, productionSubsectorId: form.productionSubsectorId || undefined,
      productionStageId: form.productionStageId || undefined, operation: form.operation,
    } : {}),
    ...(isProduction.value ? {} : { standardSeconds: minutes !== undefined ? Math.round(minutes * 60) : undefined, instruction: form.instruction }),
    sectorId: form.sectorId || undefined, teamLabel: form.teamLabel,
    datasheetName: form.datasheetName, supplierId: form.supplierId || undefined,
    cost: Number(form.cost) || 0, price: Number(form.price) || 0, fiscalNote: form.fiscalNote,
  }
}
function save() {
  if (isNew.value) {
    const created = store.createService(payload())
    if (created && created !== true) router.push(`${BASE}/${created.id}`)
    return
  }
  if (service.value) store.updateService(service.value.id, payload())
}
function onDatasheet(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) form.datasheetName = file.name
}
function applyChange(mode: 'mesmos' | 'novo') {
  if (!service.value) return
  const result = store.openServiceRoutingChange(service.value.id, picked.value, mode)
  picked.value = []
  if (result && result !== true && mode === 'novo') router.push(`${BASE}/${result.serviceId}`)
}
function editService() {
  if (!service.value) return
  if (service.value.usableInRouting) openEditor(service.value.id)
  else tab.value = 'cadastro'
}
function openInstruction(entry: ServiceCatalogItem) {
  router.push({ path: `${BASE}/${entry.id}`, query: { aba: 'instrucao' } })
}
</script>

<template>
  <template v-if="!selectedId">
    <ProductionDefinitionsPanel />

    <article class="card flush" style="margin-top:16px" data-tour="record-list">
      <div class="section-head">
        <div data-tour="service-idea">
          <h2>Serviços cadastrados <span class="status neutral">{{ counts.all }}</span></h2>
          <p>Tempo real calculado pelas ordens de produção já cumpridas. Venda, ordem de serviço e roteiro são usos do mesmo cadastro.</p>
        </div>
        <div class="filter-row">
          <button class="button secondary" @click="router.push(`${BASE}/novo`)"><Plus :size="15" /> Serviço de venda ou OS</button>
          <button data-tour="new-record" class="button" @click="openEditor()"><Plus :size="15" /> Novo serviço</button>
        </div>
      </div>
      <div class="partner-filters">
        <label class="search-inline"><Search :size="15" /><input v-model="query" placeholder="Buscar por setor, subsetor, etapa, operação, sem instrução, sem tempo" /></label>
        <div class="chip-row" style="margin:0">
          <button v-for="entry in filters" :key="entry.id" type="button" class="chip" :class="{ active: use === entry.id }" @click="use = entry.id">{{ entry.label }} <b>{{ entry.count }}</b></button>
          <button type="button" class="chip" :class="{ active: showColumns }" title="Colunas opcionais" @click="showColumns = !showColumns"><Columns3 :size="13" /> Colunas<b v-if="columns.length">{{ columns.length }}</b></button>
        </div>
      </div>
      <div v-if="showColumns" class="chip-row" style="padding:0 18px 8px">
        <span class="cell-sub">Mostrar também:</span>
        <button v-for="column in OPTIONAL_COLUMNS" :key="column.id" type="button" class="chip" :class="{ active: shown(column.id) }" @click="toggleColumn(column.id)">{{ column.label }}</button>
      </div>
      <p v-if="counts.pending" class="cell-sub" style="padding:0 18px 8px"><AlertTriangle :size="12" /> {{ counts.pending }} serviço(s) de produção com pendência aparecem primeiro: sem instrução, sem tempo padrão ou tempo real divergente.</p>
      <div class="table-scroll" style="border-radius:0;border-left:0;border-right:0">
        <table class="dense" data-tour="service-table">
          <thead>
            <tr>
              <th v-if="shown('codigo')">Código</th>
              <th>Setor</th><th>Subsetor</th><th>Etapa</th><th>Operação</th><th>Inst. técnica</th>
              <th class="num">Tempo padrão</th><th class="num">Tempo real</th>
              <th v-if="shown('usos')">Usos</th>
              <th v-if="shown('executor')">Executor</th>
              <th v-if="shown('produtos')" class="num">Produtos</th>
              <th v-if="shown('situacao')">Situação</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in listed" :key="row.entry.id" class="clickable" @click="router.push(`${BASE}/${row.entry.id}`)">
              <td v-if="shown('codigo')" class="code">{{ row.entry.code }}</td>
              <td><b>{{ row.path.sector }}</b></td>
              <td>{{ row.path.subsector }}</td>
              <td>{{ row.path.stage }}</td>
              <td class="clip-cell"><span class="cell-main">{{ serviceLabel(row.entry) }}</span><span v-if="!row.entry.usableInRouting" class="cell-sub">{{ useLabels(row.entry).join(' · ') || 'Nenhum uso' }}</span></td>
              <td>
                <button v-if="row.entry.usableInRouting" type="button" class="status" :class="row.steps ? 'neutral' : 'warning'" :title="row.steps ? 'Ver instrução técnica' : 'Instrução técnica ainda não cadastrada'" @click.stop="openInstruction(row.entry)">
                  <AlertTriangle v-if="!row.steps" :size="11" /> Inst. Técnica
                </button>
                <span v-else class="cell-sub">—</span>
              </td>
              <td class="num">
                <span v-if="row.entry.standardSeconds">{{ seconds(row.entry.standardSeconds) }}</span>
                <span v-else-if="row.entry.usableInRouting" class="status warning"><AlertTriangle :size="11" /> Sem tempo</span>
                <span v-else class="cell-sub">—</span>
              </td>
              <td class="num">
                <span>{{ seconds(row.real) }}</span>
                <small v-if="row.pendency === 'divergente'" class="cell-sub warn-text"><AlertTriangle :size="11" /> Divergente</small>
              </td>
              <td v-if="shown('usos')"><div class="role-tags"><span v-for="label in useLabels(row.entry)" :key="label" class="role-tag on">{{ label }}</span></div></td>
              <td v-if="shown('executor')">{{ row.entry.executor === 'Terceirizado' ? `Terceirizado${row.entry.supplierId ? ` · ${store.partnerName(row.entry.supplierId)}` : ''}` : 'Equipe própria' }}</td>
              <td v-if="shown('produtos')" class="num">{{ row.products }}</td>
              <td v-if="shown('situacao')"><StatusBadge :value="row.entry.status" /></td>
            </tr>
            <tr v-if="!counts.all"><td :colspan="colspan" class="empty-note">Nenhum serviço cadastrado. Antes, cadastre setor, subsetor e etapa em Definições de produção; o novo serviço pede os três.</td></tr>
            <tr v-else-if="!listed.length"><td :colspan="colspan" class="empty-note">Nenhum serviço encontrado{{ query ? ` para "${query}"` : ' com esse filtro' }}.</td></tr>
          </tbody>
        </table>
      </div>
    </article>
  </template>

  <template v-else>
    <nav class="crumb-bar" aria-label="Caminho">
      <CrumbBack :fallback="BASE" title="Voltar para Serviços" />
      <RouterLink :to="BASE" class="crumb">Serviços</RouterLink>
      <ChevronRight :size="14" class="sep" />
      <span class="crumb here">{{ isNew ? 'Serviço de venda ou OS' : service ? `${service.code} · ${serviceLabel(service)}` : 'Serviço não encontrado' }}</span>
    </nav>

    <div v-if="!isNew && !service" class="card empty-note">
      Serviço não encontrado.
      <div style="margin-top:10px"><RouterLink :to="BASE" class="button secondary">Voltar à lista</RouterLink></div>
    </div>

    <template v-else>
      <article v-if="service" class="card item-hero">
        <div class="item-head">
          <div class="item-photo placeholder">SV</div>
          <div class="item-head-main">
            <span class="eyebrow">{{ service.code }} · unidade {{ service.unit }}</span>
            <h2>{{ serviceLabel(service) }}</h2>
            <div class="meta">
              <span v-if="service.productionStageId">{{ pathOf(service).sector }} › {{ pathOf(service).subsector }} › <b>{{ pathOf(service).stage }}</b></span>
              <span>{{ PLACE_LABEL[service.place] }}</span>
              <span>{{ service.executor === 'Terceirizado' ? 'Fornecedor terceirizado' : 'Equipe própria' }}</span>
            </div>
            <div class="role-tags" style="margin-top:8px">
              <span v-for="label in useLabels(service)" :key="label" class="role-tag on">{{ label }}</span>
              <span v-if="!useLabels(service).length" class="role-tag draft">Nenhum uso</span>
              <button v-for="warning in warnings" :key="warning.text" type="button" class="status warning" style="font-size:11px" @click="tab = warning.tab"><AlertTriangle :size="11" /> {{ warning.text }}</button>
            </div>
          </div>
          <div class="actions">
            <StatusBadge :value="service.status" />
            <button class="button secondary small" @click="historyOpen = true"><Clock :size="13" /> Histórico</button>
            <button class="button small" @click="editService"><Pencil :size="13" /> Editar serviço</button>
            <button class="button ghost small" @click="store.setServiceStatus(service.id, service.status === 'Ativo' ? 'Inativo' : 'Ativo')">{{ service.status === 'Ativo' ? 'Inativar' : 'Reativar' }}</button>
          </div>
        </div>
        <div class="kpi-strip">
          <button type="button" class="kpi link" @click="editService"><span>Tempo padrão</span><strong :class="{ 'pending-value': !service.standardSeconds }">{{ service.standardSeconds ? seconds(service.standardSeconds) : 'Sem tempo' }}</strong><small>{{ isProduction ? 'Por unidade, em segundos' : 'Informado no cadastro' }}</small></button>
          <button type="button" class="kpi" disabled><span>Tempo real</span><strong :class="{ 'pending-value': divergent }">{{ seconds(realSeconds) }}</strong><small>{{ realSeconds === undefined ? 'Sem histórico de produção' : divergent ? 'Divergente do tempo padrão' : 'Média das OPs concluídas' }}</small></button>
          <button type="button" class="kpi link" @click="tab = 'detalhe'"><span>Produtos</span><strong>{{ currentProducts.length }}</strong><small>Em que o serviço é utilizado</small></button>
          <button type="button" class="kpi link" @click="tab = 'cadastro'"><span>Preço informado</span><strong>{{ service.sellable || service.usableInServiceOrder ? (service.price ? fmtCurrency(service.price) : 'Sem preço') : '—' }}</strong><small>Sem lista e sem cálculo</small></button>
        </div>
      </article>

      <article class="card">
        <div v-if="service" class="tabs">
          <button type="button" :class="{ active: tab === 'detalhe' }" @click="tab = 'detalhe'">Detalhe</button>
          <button type="button" :class="{ active: tab === 'instrucao' }" @click="tab = 'instrucao'">Instrução técnica<b v-if="instructionSteps(service).length">{{ instructionSteps(service).length }}</b></button>
          <button type="button" :class="{ active: tab === 'cadastro' }" @click="tab = 'cadastro'">Cadastro</button>
          <button type="button" :class="{ active: tab === 'uso' }" @click="tab = 'uso'">Uso<b v-if="appearances">{{ appearances }}</b></button>
        </div>

        <div v-if="service && tab === 'detalhe'" data-tour="service-detail">
          <div class="detail-grid">
            <div><span class="eyebrow">Setor</span><p>{{ pathOf(service).sector }}</p></div>
            <div><span class="eyebrow">Subsetor</span><p>{{ pathOf(service).subsector }}</p></div>
            <div><span class="eyebrow">Etapa</span><p>{{ pathOf(service).stage }}</p></div>
            <div><span class="eyebrow">Operação</span><p>{{ service.operation || '—' }}</p></div>
            <div><span class="eyebrow">Tempo padrão</span><p><span v-if="service.standardSeconds">{{ seconds(service.standardSeconds) }}</span><span v-else class="status warning"><AlertTriangle :size="11" /> Sem tempo padrão</span></p></div>
            <div><span class="eyebrow">Tempo real</span><p>{{ realSeconds === undefined ? 'Sem histórico de produção' : seconds(realSeconds) }}<small v-if="divergent" class="cell-sub warn-text"><AlertTriangle :size="11" /> Divergente do tempo padrão</small></p></div>
          </div>
          <p class="cell-sub" style="margin-top:6px">Tempo real: dias úteis de cada OP concluída × 8 h, divididos pela quantidade e pelo número de serviços do roteiro do produto, com peso pela quantidade. Diferença de mais de 10 s do tempo padrão é divergência.</p>
          <h3 class="partner-h" style="margin-top:16px">Produtos em que é utilizado</h3>
          <div v-if="usage.length" class="table-scroll">
            <table class="dense">
              <thead><tr><th>Produto</th><th>Roteiro vigente</th><th>Versão em rascunho</th></tr></thead>
              <tbody>
                <tr v-for="row in usage" :key="row.itemId" class="clickable" @click="router.push(`/produtos/item/${row.itemId}`)">
                  <td><span class="code">{{ row.itemCode }}</span><span class="cell-sub">{{ row.itemName }}</span></td>
                  <td>{{ row.inVigente ? 'Sim' : 'Não' }}</td>
                  <td>{{ row.draftRevisionId ? (row.inDraft ? 'Sim' : 'Retirado no rascunho') : '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="empty-note">Nenhum produto vinculado.</p>
        </div>

        <div v-else-if="service && tab === 'instrucao'">
          <InstructionStepsEditor :service="service" :editable="true" />
        </div>

        <div v-else-if="isNew || tab === 'cadastro'" data-tour="service-form">
          <h2 v-if="isNew" style="margin-bottom:4px">Serviço de venda ou ordem de serviço</h2>
          <p v-if="isNew" class="cell-sub" style="margin-bottom:14px">Os usos, o local e quem executa são independentes. O serviço de produção nasce por "Novo serviço", na lista.</p>
          <div class="partner-split">
            <section>
              <h3 class="partner-h">Identificação</h3>
              <div class="form-grid">
                <div class="field wide"><label>Nome</label><input v-model="form.name" :placeholder="form.usableInRouting ? 'Vazio usa a operação' : ''" /></div>
                <div class="field wide"><label>Descrição</label><textarea v-model="form.description" rows="2"></textarea></div>
                <div class="field"><label>Unidade</label><select v-model="form.unit"><option value="hora">hora</option><option value="un">un</option><option value="visita">visita</option></select><small>A lista oficial ainda não foi definida.</small></div>
                <div class="field"><label>Local habitual</label><select v-model="form.place"><option value="Roboflex">Instalações da Roboflex</option><option value="Cliente">Instalações do cliente</option><option value="Outro">Outro local</option></select></div>
                <div class="field wide"><label>Quem executa</label><select v-model="form.executor"><option value="Própria">Equipe própria</option><option value="Terceirizado">Fornecedor terceirizado</option></select><small>Trabalho no cliente feito pela Roboflex continua sendo equipe própria.</small></div>
              </div>
            </section>
            <section>
              <h3 class="partner-h">Usos</h3>
              <div class="role-cards">
                <div class="role-card" :class="form.sellable ? 'on' : 'none'">
                  <div><strong>Vendável</strong><span>Pode entrar em proposta. Abre preço e cenário fiscal.</span></div>
                  <button type="button" class="button secondary small" @click="form.sellable = !form.sellable">{{ form.sellable ? 'Retirar' : 'Marcar' }}</button>
                </div>
                <div class="role-card" :class="form.usableInServiceOrder ? 'on' : 'none'">
                  <div><strong>Ordem de serviço</strong><span>Pode ser requisitado numa OS. Abre preço e cenário fiscal.</span></div>
                  <button type="button" class="button secondary small" @click="form.usableInServiceOrder = !form.usableInServiceOrder">{{ form.usableInServiceOrder ? 'Retirar' : 'Marcar' }}</button>
                </div>
                <div class="role-card" :class="form.usableInRouting ? 'on' : 'none'">
                  <div><strong>Roteiro de produção</strong><span>Pode compor uma operação. Exige setor, subsetor, etapa e operação.</span></div>
                  <button type="button" class="button secondary small" @click="form.usableInRouting = !form.usableInRouting">{{ form.usableInRouting ? 'Retirar' : 'Marcar' }}</button>
                </div>
              </div>
              <p v-if="!form.sellable && !form.usableInServiceOrder && !form.usableInRouting" class="cell-sub" style="margin-top:10px">Nenhum uso marcado. Quais são obrigatórios ainda não foi definido.</p>
            </section>
          </div>

          <section v-if="form.usableInRouting" style="margin-top:22px">
            <h3 class="partner-h">Estruturação</h3>
            <div v-if="chainInCadastro" class="form-grid">
              <div class="field"><label>Setor</label><select v-model="form.productionSectorId" @change="form.productionSubsectorId = ''"><option value="">Selecione</option><option v-for="entry in productionSectors" :key="entry.id" :value="entry.id">{{ entry.name }}</option></select></div>
              <div class="field"><label>Subsetor</label><select v-model="form.productionSubsectorId" :disabled="!form.productionSectorId"><option value="">{{ form.productionSectorId ? 'Selecione' : 'Escolha o setor' }}</option><option v-for="entry in productionSubsectors" :key="entry.id" :value="entry.id">{{ entry.name }}</option></select></div>
              <div class="field"><label>Etapa</label><select v-model="form.productionStageId"><option value="">Selecione</option><option v-for="entry in productionStages" :key="entry.id" :value="entry.id">{{ entry.name }}</option></select></div>
              <div class="field"><label>Operação</label><input v-model="form.operation" placeholder="O que será feito neste serviço" /></div>
            </div>
            <p v-else class="cell-sub">{{ pathOf(service!).sector }} › {{ pathOf(service!).subsector }} › {{ pathOf(service!).stage }} · {{ service!.operation }}. Setor, subsetor, etapa, operação, tempo padrão e produtos mudam por "Editar serviço", que leva a mudança aos roteiros. A instrução fica na aba Instrução técnica.</p>
          </section>

          <div class="partner-split" style="margin-top:22px">
            <section v-if="form.executor === 'Própria'">
              <h3 class="partner-h">Equipe própria</h3>
              <div class="form-grid">
                <div class="field"><label>Setor responsável</label><select v-model="form.sectorId"><option value="">Não informado</option><option v-for="sector in sectors" :key="sector.id" :value="sector.id">{{ sector.name }}</option></select><small>Setor de Pessoas, quem responde pelo serviço.</small></div>
                <div class="field"><label>Equipe padrão</label><input v-model="form.teamLabel" placeholder="Quando houver" /></div>
                <div v-if="!isProduction" class="field wide"><label>Instrução técnica vigente</label><textarea v-model="form.instruction" rows="3"></textarea><small>Mudar o texto grava uma versão nova. As anteriores ficam no Histórico.</small></div>
              </div>
            </section>
            <section v-else>
              <h3 class="partner-h">Terceirizado</h3>
              <div class="field"><label>Datasheet</label><input ref="datasheetInput" type="file" hidden @change="onDatasheet" /><div class="filter-row"><button class="button secondary small" type="button" @click="datasheetInput?.click()"><Upload :size="13" /> {{ form.datasheetName ? 'Trocar arquivo' : 'Informar arquivo' }}</button><span class="cell-sub">{{ form.datasheetName || 'Nenhum arquivo informado' }}</span></div><small>Obrigatório para gravar. Nesta demonstração fica só o nome do arquivo. Formato e aprovador ainda não foram definidos.</small></div>
              <div class="field"><label>Fornecedor de referência</label><select v-model="form.supplierId"><option value="">A definir na compra</option><option v-for="entry in suppliers" :key="entry.id" :value="entry.id">{{ entry.name }}</option></select><small>O desenho da compra ainda não foi definido.</small></div>
            </section>
            <section>
              <h3 class="partner-h">{{ showCommercial ? 'Preço, custo e tempo' : 'Custo e tempo' }}</h3>
              <div class="form-grid">
                <div class="field"><label>Custo informado (R$)</label><input v-model.number="form.cost" type="number" min="0" step="0.01" /></div>
                <div v-if="showCommercial" class="field"><label>Preço informado (R$)</label><input v-model.number="form.price" type="number" min="0" step="0.01" /><small>Não há lista nem regra de cálculo.</small></div>
                <div v-if="showCommercial" class="field wide"><label>Cenário fiscal</label><input v-model="form.fiscalNote" placeholder="Texto livre, quando houver classificação" /><small>Alíquota e validação por transação ainda não foram definidas.</small></div>
                <div v-if="!isProduction" class="field"><label>Tempo estimado (min)</label><input v-model.number="form.estimatedMinutes" type="number" min="0" step="1" /><small>Gravado em segundos, como o banco de serviços.</small></div>
              </div>
            </section>
          </div>
          <div class="drawer-actions">
            <button class="button" @click="save">{{ isNew ? 'Criar serviço' : 'Salvar' }}</button>
            <RouterLink v-if="isNew" :to="BASE" class="button secondary">Cancelar</RouterLink>
          </div>
        </div>

        <div v-else-if="service && tab === 'uso'" data-tour="service-usage">
          <h3 class="partner-h">Roteiros e revisões</h3>
          <p class="cell-sub">A operação guarda a versão da instrução do momento em que foi gravada. A revisão liberada não é reescrita por esta tela.</p>
          <div v-if="routingUses.length" class="table-scroll">
            <table class="dense">
              <thead><tr><th>Produto</th><th>Operação</th><th>Revisão</th><th>Instrução</th></tr></thead>
              <tbody>
                <tr v-for="row in routingUses" :key="`${row.revisionId ?? 'item'}-${row.stepId}`">
                  <td><RouterLink :to="`/produtos/item/${row.itemId}`" class="code">{{ row.itemCode }}</RouterLink><span class="cell-sub">{{ row.itemName }}</span></td>
                  <td>{{ row.stepName }}</td>
                  <td>{{ row.revisionCode }} · {{ row.revisionStatus }}</td>
                  <td>{{ row.instructionVersion ? `v${row.instructionVersion}` : '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="empty-note">Nenhum roteiro aponta para este serviço.</p>

          <h3 class="partner-h" style="margin-top:18px">Propostas e demandas</h3>
          <div v-if="proposals.length || demands.length" class="table-scroll">
            <table class="dense">
              <thead><tr><th>Registro</th><th>Com quem</th><th>Situação</th></tr></thead>
              <tbody>
                <tr v-for="proposal in proposals" :key="proposal.id" class="clickable" @click="router.push(`/pedidos/proposta/${proposal.id}`)">
                  <td class="code">{{ proposal.id }} · proposta</td>
                  <td>{{ store.partnerName(proposal.partnerId) }}</td>
                  <td><StatusBadge :value="proposal.status" /></td>
                </tr>
                <tr v-for="demand in demands" :key="demand.id" class="clickable" @click="ui.openRecord('demand', demand.id)">
                  <td class="code">{{ demand.id }} · demanda</td>
                  <td>{{ demand.description }}</td>
                  <td><StatusBadge :value="demand.status" /></td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="empty-note">Nenhuma proposta ou demanda.</p>

          <template v-if="productIds.length">
            <h3 class="partner-h" style="margin-top:18px">Alterar nos produtos</h3>
            <p class="cell-sub">Abre um rascunho de versão no cadastro do produto. Publicar continua lá. A troca automática das ordens espera a definição de quais situações contam como em andamento e quais contam como criadas sem início.</p>
            <div class="role-cards" style="margin: 10px 0">
              <label v-for="itemId in productIds" :key="itemId" class="role-card" :class="draftOf(itemId) ? 'off' : picked.includes(itemId) ? 'on' : 'none'">
                <div>
                  <strong>{{ itemOf(itemId)?.code }} · {{ itemOf(itemId)?.name }}</strong>
                  <span v-if="draftOf(itemId)">Já tem a versão {{ draftOf(itemId)?.code }} em rascunho. Conclua ou descarte no produto antes de abrir outra.</span>
                  <span v-else>Roteiro vigente usa este serviço.</span>
                </div>
                <input v-model="picked" type="checkbox" :value="itemId" :disabled="!!draftOf(itemId)" />
              </label>
            </div>
            <div class="drawer-actions">
              <button class="button secondary" type="button" :disabled="!picked.length" @click="applyChange('mesmos')">Abrir versão nos marcados</button>
              <button class="button secondary" type="button" :disabled="!picked.length" @click="applyChange('novo')">Criar serviço novo só para os marcados</button>
            </div>
            <h3 class="partner-h" style="margin-top:18px">Ordens destes produtos</h3>
            <p class="cell-sub">Nenhuma ordem já criada é trocada daqui.</p>
            <div v-if="orders.length" class="table-scroll">
              <table class="dense">
                <thead><tr><th>Ordem</th><th>Situação</th><th>Revisão</th></tr></thead>
                <tbody>
                  <tr v-for="order in orders" :key="order.id">
                    <td class="code">{{ order.id }}</td>
                    <td>{{ order.status }}</td>
                    <td>{{ store.state.productRevisions.find(entry => entry.id === order.revisionId)?.code ?? '—' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="empty-note">Nenhuma ordem destes produtos.</p>
          </template>
        </div>
      </article>
    </template>
  </template>

  <ServiceEditModal :open="editor.open" :service="editing" @close="editor.open = false" @created="onCreated" @removed="onRemoved" />

  <BaseModal :open="historyOpen && !!service" title="Histórico do serviço" :subtitle="service ? `${serviceLabel(service)} · ${history.length} ${history.length === 1 ? 'registro' : 'registros'}` : ''" width="620px" @close="historyOpen = false">
    <ol v-if="history.length" class="history-list">
      <li v-for="entry in history" :key="entry.id">
        <div><b>{{ entry.actor }}</b><span class="cell-sub"><Clock :size="11" /> {{ fmtDateTime(entry.at) }}</span></div>
        <p>{{ entry.text }}</p>
      </li>
    </ol>
    <p v-else class="empty-note">Nenhuma alteração registrada para este serviço.</p>
    <template v-if="service?.instructions.length">
      <h3 class="partner-h" style="margin-top:14px">Versões da instrução</h3>
      <div class="info-cards">
        <div v-for="entry in [...service.instructions].reverse()" :key="entry.version" class="info-card">
          <strong>Versão {{ entry.version }}</strong>
          <span style="white-space:pre-wrap">{{ entry.text }}</span>
          <span>{{ entry.origin }} · {{ entry.author }}</span>
        </div>
      </div>
    </template>
    <RecordTimeline v-if="service" :ref-id="service.id" />
  </BaseModal>
</template>

<style scoped>
.detail-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 18px; }
.detail-grid p { margin: 4px 0 0; font-size: 13.5px; }
.detail-grid small { display: block; }
.warn-text { color: #9A6212; }
.history-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.history-list li { border: 1px solid var(--border); border-radius: 10px; padding: 9px 12px; }
.history-list li > div { display: flex; justify-content: space-between; gap: 10px; }
.history-list p { margin: 4px 0 0; font-size: 12.5px; }
button.status { border: 0; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
@media (max-width: 900px) { .detail-grid { grid-template-columns: 1fr; } }
</style>
