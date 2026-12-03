<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Archive, ChevronLeft, ChevronRight, Eye, History, Pencil, RotateCcw, Send, Trash2, Undo2 } from 'lucide-vue-next'
import BaseModal from '../../components/BaseModal.vue'
import CrumbBack from '../../components/CrumbBack.vue'
import EmpresaBadge from '../../components/EmpresaBadge.vue'
import StatusBadge from '../../components/StatusBadge.vue'
import {
  BLOCK_LABEL, ITEM_TYPE_LABEL, catalogOf, classLabel, hasRouting, isTooling, itemFlags, layersOf, lockedBlocks, missingAttributes, publicationIssues, references, situationLabel,
} from '../../domain/catalog'
import { hasFullAccess } from '../../domain/access'
import { mainPhoto } from '../../domain/catalogExtensions'
import { costBreakdown, parentsOf, toolLife, toolUsers } from '../../domain/engineering'
import { TOOL_LIFE_ALERT } from '../../domain/engine'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import { fmtCurrency, fmtNumber } from '../../utils/format'
import ReasonModal from './ReasonModal.vue'
import ProductHistory from './ProductHistory.vue'
import { FLAG_TONE, SITUATION_TONE } from './shared'
import AuditTab from './tabs/AuditTab.vue'
import ChangesTab from './tabs/ChangesTab.vue'
import CommercialTab from './tabs/CommercialTab.vue'
import CoreTab from './tabs/CoreTab.vue'
import CostTab from './tabs/CostTab.vue'
import FiscalTab from './tabs/FiscalTab.vue'
import InspectionTab from './tabs/InspectionTab.vue'
import LifecycleTab from './tabs/LifecycleTab.vue'
import MediaTab from './tabs/MediaTab.vue'
import PackagingTab from './tabs/PackagingTab.vue'
import ProjectsTab from './tabs/ProjectsTab.vue'
import StockTab from './tabs/StockTab.vue'
import StructureTab from './tabs/StructureTab.vue'
import ToolingTab from './tabs/ToolingTab.vue'
import UsageTab from './tabs/UsageTab.vue'

type Section = 'nucleo' | 'manufatura' | 'inspecao' | 'custos' | 'ferramental' | 'mudancas' | 'uso' | 'estoque' | 'embalagem' | 'comercial' | 'fiscal' | 'midia' | 'projetos' | 'ciclo' | 'auditoria'
const SECTION_COMPONENT: Record<Section, Component> = {
  nucleo: CoreTab, manufatura: StructureTab, inspecao: InspectionTab, custos: CostTab, ferramental: ToolingTab, mudancas: ChangesTab, uso: UsageTab,
  estoque: StockTab, embalagem: PackagingTab, comercial: CommercialTab, fiscal: FiscalTab, midia: MediaTab, projetos: ProjectsTab,
  ciclo: LifecycleTab, auditoria: AuditTab,
}

const store = useErpStore()
const ui = useUiStore()
const route = useRoute()
const router = useRouter()

/** O produto publicado (`live`) e o que a página mostra: a revisão aberta, salvo quando se pede a versão publicada. */
const live = computed(() => store.state.items.find(entry => entry.id === route.params.id))
const showPublished = computed(() => route.query.versao === 'publicada')
const item = computed(() => {
  const entry = live.value
  if (!entry?.draft || showPublished.value) return entry
  return { ...entry.draft, stock: entry.stock, lots: entry.lots, bom: entry.bom, routing: entry.routing, currentRevisionId: entry.currentRevisionId, revision: entry.revision }
})
const catalog = computed(() => item.value ? catalogOf(item.value) : undefined)
const liveCatalog = computed(() => live.value ? catalogOf(live.value) : undefined)
const working = computed(() => !!item.value && catalog.value?.lifecycle === 'Em criação ou revisão')
const situation = computed(() => liveCatalog.value?.deletedAt ? 'Excluído' : item.value ? situationLabel(item.value) : '')
const issues = computed(() => working.value && item.value ? publicationIssues(store.state, item.value) : [])
const locks = computed(() => item.value ? lockedBlocks(item.value.type).map(block => BLOCK_LABEL[block]) : [])
const canCycle = computed(() => store.can('produtos.ciclo.gerir') && !liveCatalog.value?.deletedAt)
const origin = computed(() => catalog.value?.revisionOrigin)
function viewPublished(on: boolean) {
  router.replace({ query: { ...route.query, versao: on ? 'publicada' : undefined } })
}
const openChanges = computed(() => item.value ? store.state.engineeringChanges.filter(change => change.itemIds.includes(item.value!.id) && change.stage !== 'Implementada' && change.stage !== 'Recusada') : [])
const parents = computed(() => item.value ? parentsOf(store.state, item.value.id) : [])

interface SectionLink { id: Section; label: string; count?: number; alert?: boolean }
const groups = computed<{ label: string; links: SectionLink[] }[]>(() => {
  if (!item.value || !catalog.value) return []
  const layers = layersOf(item.value)
  const has = (layer: Parameters<typeof layers.includes>[0]) => layers.includes(layer)
  const physical = catalog.value.nature === 'Bem'
  const missing = missingAttributes(store.state, item.value).length
  const result: { label: string; links: (SectionLink | false)[] }[] = [
    { label: 'Identificação', links: [{ id: 'nucleo', label: 'Geral e atributos', count: missing || undefined, alert: missing > 0 }] },
    { label: 'Engenharia', links: [
      has('manufatura') && { id: 'manufatura', label: hasRouting(item.value) ? 'Estrutura e roteiro' : 'Estrutura' },
      physical && { id: 'inspecao', label: 'Parâmetros de inspeção', count: catalog.value.inspectionSteps.length || undefined },
      has('ferramental') && { id: 'ferramental', label: 'Ferramental' },
      (has('manufatura') || isTooling(item.value)) && physical && { id: 'custos', label: 'Custos' },
      { id: 'mudancas', label: 'Mudanças', count: openChanges.value.length || undefined, alert: openChanges.value.length > 0 },
      { id: 'uso', label: 'Onde é usado', count: (isTooling(item.value) ? toolUsers(store.state, item.value.id).length : parents.value.length) || undefined },
    ] },
    { label: 'Logística', links: [
      has('estoque') && { id: 'estoque', label: 'Estoque e unidades' },
      has('estoque') && physical && { id: 'embalagem', label: 'Embalagem', count: catalog.value.packaging?.length || undefined },
    ] },
    { label: 'Comercial e fiscal', links: [
      has('comercial') && { id: 'comercial', label: 'Comercial' },
      has('fiscal') && { id: 'fiscal', label: 'Fiscal', alert: catalog.value.fiscalSync?.status === 'Conflito', count: catalog.value.fiscalSync && catalog.value.fiscalSync.status !== 'Sincronizado' ? 1 : undefined },
    ] },
    { label: 'Documentos', links: [
      has('midia') && { id: 'midia', label: 'Mídia e documentos', count: catalog.value.media.length || undefined },
      has('projetos') && { id: 'projetos', label: 'Projetos', count: catalog.value.projectLinks.length || undefined },
    ] },
    { label: 'Governança', links: [
      { id: 'ciclo', label: 'Ciclo e versões', count: issues.value.length || undefined, alert: issues.value.length > 0 },
      { id: 'auditoria', label: 'Auditoria', count: catalog.value.audit.length },
    ] },
  ]
  return result.map(group => ({ label: group.label, links: group.links.filter((link): link is SectionLink => !!link) })).filter(group => group.links.length)
})
const allLinks = computed(() => groups.value.flatMap(group => group.links))
const LEGACY_TAB: Record<string, Section> = { unidades: 'estoque' }
const section = computed<Section>({
  get: () => {
    const raw = route.query.aba as string | undefined
    const wanted = (raw && LEGACY_TAB[raw]) || raw as Section | undefined
    return wanted && allLinks.value.some(entry => entry.id === wanted) ? wanted : 'nucleo'
  },
  set: value => { router.replace({ query: { ...route.query, aba: value === 'nucleo' ? undefined : value } }) },
})
const sectionLabel = computed(() => allLinks.value.find(entry => entry.id === section.value)?.label ?? '')
const tabStrip = ref<HTMLElement | null>(null)
const canLeft = ref(false)
const canRight = ref(false)
const overflowTabs = computed(() => canLeft.value || canRight.value)
let measuringTabs = false
function measureTabs() {
  const el = tabStrip.value
  if (!el || measuringTabs) return
  const left = el.scrollLeft > 2
  const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
  if (left === canLeft.value && right === canRight.value) return
  canLeft.value = left
  canRight.value = right
  measuringTabs = true
  nextTick(() => { measuringTabs = false; measureTabs() })
}
function revealTab() {
  const el = tabStrip.value
  const active = el?.querySelector('button.on') as HTMLElement | null
  if (!el || !active) return
  const left = active.offsetLeft
  const right = left + active.offsetWidth
  if (left < el.scrollLeft) el.scrollTo({ left: Math.max(0, left - 12), behavior: 'smooth' })
  else if (right > el.scrollLeft + el.clientWidth) el.scrollTo({ left: right - el.clientWidth + 12, behavior: 'smooth' })
}
function nudgeTabs(direction: -1 | 1) {
  tabStrip.value?.scrollBy({ left: direction * 240, behavior: 'smooth' })
}
onMounted(() => {
  nextTick(measureTabs)
  window.addEventListener('resize', measureTabs)
})
onBeforeUnmount(() => window.removeEventListener('resize', measureTabs))
watch([allLinks, section], () => nextTick(() => { revealTab(); measureTabs() }))

const flags = computed(() => item.value ? itemFlags(store.state, item.value) : [])
const photo = computed(() => item.value ? mainPhoto(item.value) : undefined)
const canDelete = computed(() => !!liveCatalog.value && !liveCatalog.value.deletedAt && !live.value?.draft && ((liveCatalog.value.lifecycle === 'Em criação ou revisão' && !liveCatalog.value.publishedVersion) || liveCatalog.value.lifecycle === 'Inativo'))
const deleting = ref(false)
const inactivating = ref(false)
const historyOpen = ref(false)
const photoOpen = ref(false)
function openRevision() {
  if (live.value && store.openItemRevision(live.value.id) !== undefined) viewPublished(false)
}
function publish() {
  if (live.value) store.publishProduct(live.value.id)
}
function discard() {
  if (live.value) store.discardItemRevision(live.value.id)
}
function inactivate(justification: string) {
  if (live.value && store.inactivateProduct(live.value.id, justification) !== undefined) inactivating.value = false
}
const deleteKind = computed(() => item.value && references(store.state, item.value.id).length ? 'lógica' : 'física')

interface Kpi { label: string; value: string; hint?: string; target?: Section; tone?: string }
const kpis = computed<Kpi[]>(() => {
  const entry = item.value
  const layer = catalog.value
  if (!entry || !layer) return []
  if (isTooling(entry)) {
    const tooling = layer.tooling
    const life = toolLife(store.state, entry)
    return [
      { label: 'Cavidades', value: tooling ? `${tooling.activeCavities}/${tooling.cavities}` : '—', hint: tooling && tooling.activeCavities < tooling.cavities ? 'ativas/nominais · há cavidade bloqueada' : 'ativas/nominais', target: 'ferramental', tone: tooling && tooling.activeCavities < tooling.cavities ? 'warning' : undefined },
      { label: 'Ciclo', value: tooling?.cycleSeconds ? `${fmtNumber(tooling.cycleSeconds, 0)} s` : '—', hint: tooling?.cycleSeconds ? `${fmtNumber(tooling.cycleSeconds / Math.max(1, tooling.activeCavities), 1)} s por peça` : undefined, target: 'ferramental' },
      { label: 'Vida útil', value: life.life ? `${fmtNumber(life.used * 100, 0)}%` : '—', hint: life.life ? `${fmtNumber(life.shots, 0)} de ${fmtNumber(life.life, 0)} golpes` : 'sem vida útil definida', target: 'ferramental', tone: life.used >= TOOL_LIFE_ALERT ? 'danger' : undefined },
      { label: 'Usado em', value: String(toolUsers(store.state, entry.id).length), hint: 'roteiros vigentes', target: 'uso' },
      { label: 'Dono', value: tooling?.owner ?? '—', hint: tooling?.ownerName, target: 'ferramental' },
    ]
  }
  const computedCost = layer.nature === 'Bem' && (entry.bom?.length || entry.routing?.length) ? costBreakdown(store.state, entry) : undefined
  const list: Kpi[] = [
    { label: 'Custo-padrão', value: layer.nature === 'Serviço' ? '—' : fmtCurrency(entry.cost), hint: computedCost ? `calculado ${fmtCurrency(computedCost.total)}` : undefined, target: layer.nature === 'Bem' && (entry.bom?.length || entry.routing?.length) ? 'custos' : undefined },
  ]
  if (layer.nature === 'Bem') list.push({ label: 'Saldo', value: `${fmtNumber(entry.stock, entry.stock % 1 ? 2 : 0)} ${entry.unit}`, hint: entry.minimum ? `mínimo ${entry.minimum}` : undefined, target: 'estoque', tone: entry.minimum && entry.stock < entry.minimum ? 'warning' : undefined })
  const lead = (layer.productionLeadDays || 0) + (entry.leadTimeDays || 0)
  if (layer.nature === 'Bem') list.push({ label: 'Lead time', value: `${lead} dia(s)`, hint: layer.productionLeadDays ? `${layer.productionLeadDays} de fabricação` : 'de compra', target: layer.productionLeadDays ? 'custos' : 'estoque' })
  if (hasRouting(entry)) list.push({ label: 'Roteiro', value: `${fmtNumber((entry.routing ?? []).reduce((sum, step) => sum + step.minutesPerUnit, 0), 1)} min`, hint: `${entry.routing?.length ?? 0} operação(ões) por unidade`, target: 'manufatura' })
  list.push({ label: 'Usado em', value: String(parents.value.length), hint: parents.value.length ? 'estruturas acima' : 'não é componente', target: 'uso' })
  list.push({ label: 'Mudanças', value: String(openChanges.value.length), hint: openChanges.value.length ? 'em aberto' : 'nenhuma em aberto', target: 'mudancas', tone: openChanges.value.some(change => change.priority === 'Urgente') ? 'warning' : undefined })
  return list
})

function remove(reason: string) {
  const id = live.value!.id
  const result = store.deleteItem(id, reason)
  if (result === undefined) return
  deleting.value = false
  if (result === 'física') router.push('/produtos')
}
</script>

<template>
  <nav class="crumb-bar" aria-label="Caminho">
    <CrumbBack fallback="/produtos" title="Voltar para Portfólio" />
    <RouterLink to="/produtos" class="crumb">Portfólio</RouterLink>
    <ChevronRight :size="14" class="sep" />
    <button v-if="item && section !== 'nucleo'" type="button" class="crumb" :title="item.name" @click="section = 'nucleo'">{{ item.code }} · {{ item.name }}</button>
    <span v-else class="crumb here">{{ item ? `${item.code} · ${item.name}` : 'Produto não encontrado' }}</span>
    <template v-if="item && section !== 'nucleo'">
      <ChevronRight :size="14" class="sep" />
      <span class="crumb here">{{ sectionLabel }}</span>
    </template>
  </nav>
  <div v-if="!item || !catalog" class="card empty-note">
    Produto não encontrado. Ele pode ter sido apagado por nunca ter sido usado.
    <div style="margin-top:10px"><RouterLink to="/produtos" class="button secondary">Voltar à lista</RouterLink></div>
  </div>
  <template v-else>
    <article class="card item-hero" data-tour="product-header">
      <div class="item-head">
        <button v-if="photo?.dataUrl" type="button" class="photo-button" title="Ampliar a foto" @click="photoOpen = true"><img class="item-photo" :src="photo.dataUrl" :alt="photo.name" /></button>
        <div v-else class="item-photo placeholder">{{ item.type }}</div>
        <div class="item-head-main">
          <span class="eyebrow">{{ item.code }} · {{ ITEM_TYPE_LABEL[item.type] }}</span>
          <h2>{{ item.name }}<small v-if="item.variant" class="cell-sub"> · {{ item.variant }}</small></h2>
          <div class="meta">
            <span>{{ classLabel(store.state, catalog.classId) }}</span>
            <span>Unidade <b>{{ item.unit }}</b></span>
            <span>{{ liveCatalog?.publishedVersion ? 'Versão' : 'Ainda sem versão' }} <b v-if="liveCatalog?.publishedVersion">v{{ liveCatalog.publishedVersion }}</b><template v-if="live?.draft && !showPublished"> · revisão aberta</template></span>
            <span v-if="item.revision">Estrutura vigente <b>{{ item.revision }}</b></span>
            <span>Alterado por {{ catalog.updatedBy }} em {{ catalog.updatedAt.slice(0, 10).split('-').reverse().join('/') }}</span>
            <EmpresaBadge :company-id="item.companyId" />
          </div>
          <div v-if="flags.length" class="flag-list" style="margin-top:8px"><span v-for="flag in flags" :key="flag" class="status" :class="FLAG_TONE[flag] ?? 'warning'">{{ flag }}</span></div>
          <p v-if="flags.includes('Sem roteiro')" class="cell-sub" style="margin-top:6px">Sem roteiro: o Planejamento não gera OP deste produto até o roteiro estar publicado.</p>
        </div>
        <div class="actions" data-tour="product-cycle">
          <StatusBadge :value="situation" :tone="SITUATION_TONE[situation]" />
          <template v-if="!liveCatalog?.deletedAt">
            <button v-if="working && !showPublished" class="button small" :disabled="!canCycle || issues.length > 0 || origin?.kind === 'ECO'" :title="origin?.kind === 'ECO' ? `Publicada quando a mudança ${origin.id} for implementada` : !canCycle ? 'Seu perfil não publica produtos.' : issues.length ? `Falta: ${issues.join(', ')}` : 'Cria a próxima versão do cadastro inteiro'" @click="publish"><Send :size="13" /> Publicar</button>
            <button v-if="live?.draft && !showPublished" class="button secondary small" :disabled="!canCycle" @click="discard"><Undo2 :size="13" /> Descartar revisão</button>
            <button v-if="!live?.draft && liveCatalog?.lifecycle !== 'Em criação ou revisão'" class="button small" :disabled="!canCycle" :title="canCycle ? 'Abre uma revisão a partir da versão publicada' : 'Seu perfil não abre revisão.'" @click="openRevision"><Pencil :size="13" /> Editar</button>
            <button v-if="liveCatalog?.lifecycle === 'Ativo' && !live?.draft" class="button secondary small" :disabled="!canCycle" @click="inactivating = true"><Archive :size="13" /> Inativar</button>
            <button v-if="live?.draft" class="button ghost small" @click="viewPublished(!showPublished)"><Eye :size="13" /> {{ showPublished ? 'Ver revisão' : 'Ver versão publicada' }}</button>
          </template>
          <button class="button ghost small" @click="historyOpen = true"><History :size="13" /> Histórico</button>
          <button v-if="canDelete" class="button secondary small" @click="deleting = true"><Trash2 :size="13" /> Excluir</button>
          <button v-if="liveCatalog?.deletedAt" class="button small" :disabled="!hasFullAccess(ui.role)" :title="hasFullAccess(ui.role) ? '' : 'Só a gestão do cadastro restaura'" @click="store.restoreItem(item.id)"><RotateCcw :size="13" /> Restaurar</button>
        </div>
      </div>
      <div class="kpi-strip" data-tour="product-kpis">
        <button v-for="kpi in kpis" :key="kpi.label" type="button" class="kpi" :class="[kpi.tone, { link: kpi.target }]" :disabled="!kpi.target" @click="kpi.target && (section = kpi.target)">
          <span>{{ kpi.label }}</span>
          <strong>{{ kpi.value }}</strong>
          <small v-if="kpi.hint">{{ kpi.hint }}</small>
        </button>
      </div>
      <p v-if="working && !showPublished && origin" class="notice info" style="margin-top:12px">
        Revisão aberta por <RouterLink :to="origin.kind === 'PAP' ? `/revisoes/${origin.id}` : `/produtos/item/${item.id}?aba=mudancas`">{{ origin.id }}</RouterLink>.
        <template v-if="origin.kind === 'ECO'"> É publicada quando a mudança for implementada.</template>
      </p>
      <p v-if="working && !showPublished && issues.length" class="notice warning" style="margin-top:12px">Para publicar falta: {{ issues.join(' · ') }}</p>
      <p v-if="showPublished" class="notice info" style="margin-top:12px">Você está vendo a versão publicada v{{ liveCatalog?.publishedVersion }}, que vale em compra, produção e venda. A revisão aberta só passa a valer na publicação.</p>
      <p v-if="locks.length" class="cell-sub" style="margin-top:10px">Não se aplica a {{ ITEM_TYPE_LABEL[item.type].toLowerCase() }}: {{ locks.join(' · ') }}.</p>
      <p v-if="catalog.deletedAt" class="notice warning" style="margin-top:12px">Excluído logicamente por {{ catalog.deletedBy }} em {{ catalog.deletedAt.slice(0, 10) }}. Não aparece nas listas nem entra em transação; o histórico fica.</p>
    </article>

    <div class="object-page">
      <div class="tab-scroll" data-tour="product-layers">
        <button v-show="overflowTabs" type="button" class="tab-scroll-arrow" :disabled="!canLeft" aria-label="Seções anteriores" @click="nudgeTabs(-1)"><ChevronLeft :size="16" /></button>
        <nav ref="tabStrip" class="orc-tabs" @scroll="measureTabs">
          <button v-for="entry in allLinks" :key="entry.id" type="button" :class="{ on: section === entry.id }" @click="section = entry.id">
            {{ entry.label }}<b v-if="entry.alert && entry.count">{{ entry.count }}</b>
          </button>
        </nav>
        <button v-show="overflowTabs" type="button" class="tab-scroll-arrow" :disabled="!canRight" aria-label="Próximas seções" @click="nudgeTabs(1)"><ChevronRight :size="16" /></button>
      </div>
      <article class="card section-body">
        <h3 class="section-title">{{ sectionLabel }}</h3>
        <component :is="SECTION_COMPONENT[section]" :item="item" />
      </article>
    </div>

    <ReasonModal :open="inactivating" :title="`Inativar ${item.code}`" tone="danger" confirm="Inativar"
      subtitle="Justificativa obrigatória. Fica no histórico; a inativação não cria versão nem cancela o que já está aberto." @close="inactivating = false" @confirm="inactivate" />
    <BaseModal :open="historyOpen" :title="`Histórico de ${item.code}`" subtitle="Cada publicação cria a próxima versão do cadastro inteiro." @close="historyOpen = false">
      <ProductHistory v-if="live" :item="live" />
    </BaseModal>
    <BaseModal :open="photoOpen" :title="photo?.name ?? 'Foto'" @close="photoOpen = false">
      <img v-if="photo?.dataUrl" :src="photo.dataUrl" :alt="photo.name" style="width:100%;border-radius:12px" />
    </BaseModal>
    <ReasonModal :open="deleting" :title="`Excluir ${item.code}`" tone="danger" confirm="Excluir"
      :subtitle="deleteKind === 'física' ? 'Nunca foi usado: será apagado de verdade.' : 'Já foi usado em documentos: a exclusão será lógica e o histórico fica preservado.'"
      @close="deleting = false" @confirm="remove" />
  </template>
</template>

<style scoped>
.photo-button { padding: 0; border: 0; background: none; cursor: zoom-in; }
</style>
