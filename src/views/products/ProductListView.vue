<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft, Columns3, Plus, Search } from 'lucide-vue-next'
import BaseModal from '../../components/BaseModal.vue'
import EmpresaBadge from '../../components/EmpresaBadge.vue'
import StatusBadge from '../../components/StatusBadge.vue'
import {
  ITEM_TYPE_DESCRIPTION, ITEM_TYPE_LABEL, PRODUCT_BLOCKS, catalogOf, classDescendants, classLabel, classOptions, companyLabel, currentPrice, itemFlags, productBlocks,
  similarItems, situationLabel, type ProductBlockId,
} from '../../domain/catalog'
import { abcAnalysis, modelOf } from '../../domain/catalogExtensions'
import { activeCompanies } from '../../domain/engine'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import type { Item, ItemType } from '../../types/domain'
import { fmtCurrency, fmtNumber } from '../../utils/format'
import HeaderFilter from './HeaderFilter.vue'
import TablePager from './TablePager.vue'
import { FLAG_TONE, LIST_COLUMNS, SITUATION_TONE, dateFilterMatches, headerFilterMatches, listState, numberFilterMatches, usePager, type HeaderFilterColumn, type HeaderFilterOp, type ListColumn } from './shared'

const store = useErpStore()
const ui = useUiStore()
const route = useRoute()
const router = useRouter()

const block = computed<ProductBlockId>(() => {
  const id = String(route.params.bloco ?? '')
  return PRODUCT_BLOCKS.some(entry => entry.id === id) ? id as ProductBlockId : 'ativo'
})
const blockInfo = computed(() => PRODUCT_BLOCKS.find(entry => entry.id === block.value)!)
const reviewing = computed(() => block.value === 'revisao')
/** No bloco de revisão a linha mostra o cadastro em trabalho; nos demais, a versão publicada. */
const view = (item: Item) => reviewing.value ? item.draft ?? item : item

const FLAGS = ['Qualquer pendência', 'Sem NCM', 'Sem CEST', 'Sem estrutura', 'Sem roteiro', 'Sem EAN', 'Sem preço', 'GTIN × NCM divergente', 'Revisão aberta', 'Inativo com saldo', 'Atributos pendentes', 'Fiscal em conflito com o Omie']
const classes = computed(() => classOptions(store.state))
const companies = computed(() => activeCompanies(store.state, ui.activeTenantId || undefined))
const flagsOf = (item: Item) => itemFlags(store.state, item)
const abc = computed(() => abcAnalysis(store.state))
const brands = computed(() => [...new Set(store.state.items.map(item => catalogOf(item).brand).filter(Boolean))].sort())
const categories = computed(() => [...new Set(store.state.items.flatMap(item => catalogOf(item).categories))].sort())
const priceOf = (item: Item) => currentPrice(view(item))?.value
const modelName = (item: Item) => modelOf(store.state, item)?.name
const situation = (item: Item) => catalogOf(item).deletedAt ? 'Excluído' : situationLabel(view(item))

function cellText(item: Item, column: HeaderFilterColumn) {
  const shown = view(item)
  const catalog = catalogOf(shown)
  if (column === 'code') return item.code
  if (column === 'name') return `${shown.name} ${shown.variant ?? ''} ${catalog.commercialName}`
  if (column === 'type') return `${ITEM_TYPE_LABEL[shown.type]} ${shown.type}`
  if (column === 'class') return classLabel(store.state, catalog.classId)
  if (column === 'company') return companyLabel(store.state, shown.companyId)
  if (column === 'brand') return `${catalog.brand} ${catalog.productLine} ${catalog.categories.join(' ')}`
  if (column === 'abc') return catalog.nature === 'Bem' ? (abc.value.get(item.id)?.cls ?? 'C') : ''
  if (column === 'price') {
    const price = priceOf(item)
    return price === undefined ? '' : `${price} ${fmtCurrency(price)}`
  }
  if (column === 'model') return modelName(item) ? `${modelName(item)} ${Object.values(catalog.attributes).join(' ')}` : ''
  if (column === 'unit') return shown.unit
  if (column === 'stock') return catalog.nature === 'Bem' ? `${item.stock} ${fmtNumber(item.stock, 2)}` : ''
  if (column === 'ncm') return catalog.ncm
  if (column === 'gtin') return `${catalog.gtin} ${catalog.gtinTax} ${catalog.barcodes.map(entry => entry.code).join(' ')}`
  if (column === 'version') return `v${catalogOf(item).publishedVersion}`
  if (column === 'updated') return `${catalog.updatedBy} ${catalog.updatedAt.slice(0, 10)}`
  if (column === 'lifecycle') return situation(item)
  return flagsOf(item).join(' ')
}
function columnMatches(item: Item, column: HeaderFilterColumn, value: string, op: HeaderFilterOp) {
  const needle = value.trim().toLowerCase()
  if (column === 'price') return numberFilterMatches(priceOf(item) ?? null, value, op)
  if (column === 'stock') return numberFilterMatches(catalogOf(item).nature === 'Bem' ? item.stock : null, value, op)
  if (column === 'updated') return dateFilterMatches(catalogOf(view(item)).updatedAt, value, op)
  if (column === 'flags' && needle === 'qualquer pendência') {
    const hasFlag = flagsOf(item).length > 0
    return op === 'not-contains' || op === 'not-equals' ? !hasFlag : hasFlag
  }
  if (column === 'class') {
    const hit = store.state.itemClasses.find(entry => entry.name.toLowerCase() === needle || classLabel(store.state, entry.id).toLowerCase() === needle)
    if (hit && (op === 'contains' || op === 'equals' || op === 'not-contains' || op === 'not-equals')) {
      const inside = classDescendants(store.state, hit.id).includes(catalogOf(view(item)).classId)
      return op === 'not-contains' || op === 'not-equals' ? !inside : inside
    }
  }
  return headerFilterMatches(cellText(item, column), value, op)
}
const SEARCHED: HeaderFilterColumn[] = ['code', 'name', 'class', 'type', 'company', 'lifecycle', 'brand', 'ncm', 'gtin', 'unit']
function matches(item: Item) {
  const catalog = catalogOf(item)
  if (!!catalog.deletedAt !== listState.showDeleted) return false
  if (!productBlocks(item).includes(block.value)) return false
  const query = listState.query.trim().toLowerCase()
  if (query && !SEARCHED.some(column => cellText(item, column).toLowerCase().includes(query))) return false
  return (Object.entries(listState.headerFilters) as [HeaderFilterColumn, { value: string; op: HeaderFilterOp }][])
    .every(([column, filter]) => !filter.value.trim() || columnMatches(item, column, filter.value, filter.op))
}
function versionNote(item: Item) {
  const published = catalogOf(item).publishedVersion
  if (reviewing.value) return item.draft ? `Revisão da v${published}${catalogOf(item.draft).revisionOrigin ? ` · ${catalogOf(item.draft).revisionOrigin!.id}` : ''}` : published ? '' : 'Primeira versão'
  return item.draft ? `v${published} vigente · revisão aberta` : published ? `v${published}` : ''
}
const filtered = computed(() => store.state.items.filter(matches))

const SITUATION_ORDER = ['Em criação', 'Em revisão', 'Ativo', 'Inativo', 'Excluído']
const sorted = computed(() => {
  const rows = [...filtered.value]
  const key = listState.sort
  const value = (item: Item): string | number => {
    if (key === 'name') return view(item).name.toLowerCase()
    if (key === 'lifecycle') return SITUATION_ORDER.indexOf(situation(item))
    if (key === 'stock') return item.stock
    if (key === 'updated') return catalogOf(view(item)).updatedAt
    return item.code
  }
  rows.sort((a, b) => {
    const left = value(a)
    const right = value(b)
    const order = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right))
    return listState.desc ? -order : order
  })
  return rows
})

const { page, size, pages, slice, range } = usePager(sorted)
const shown = (column: ListColumn) => listState.columns.includes(column)
function sortBy(key: typeof listState.sort) {
  if (listState.sort === key) listState.desc = !listState.desc
  else Object.assign(listState, { sort: key, desc: false })
}
const arrow = (key: typeof listState.sort) => listState.sort === key ? (listState.desc ? '▼' : '▲') : ''
const menu = ref<HeaderFilterColumn | ''>('')
const filled = (column: HeaderFilterColumn) => !!listState.headerFilters[column].value.trim()
function clearColumn(column: HeaderFilterColumn) {
  listState.headerFilters[column].value = ''
  listState.headerFilters[column].op = 'contains'
  menu.value = ''
}
function filterBindings(column: HeaderFilterColumn) {
  const filter = listState.headerFilters[column]
  return {
    value: filter.value,
    op: filter.op,
    open: menu.value === column,
    onToggle: () => { menu.value = menu.value === column ? '' : column },
    onClose: () => { menu.value = '' },
    onClear: () => clearColumn(column),
    'onUpdate:value': (value: string) => { filter.value = value },
    'onUpdate:op': (op: HeaderFilterOp) => { filter.op = op },
  }
}
function classIdFromFilter() {
  const filter = listState.headerFilters.class
  const value = filter.value.trim().toLowerCase()
  if (!value || (filter.op !== 'contains' && filter.op !== 'equals')) return ''
  return store.state.itemClasses.find(entry => entry.name.toLowerCase() === value || classLabel(store.state, entry.id).toLowerCase() === value)?.id ?? ''
}
const units = computed(() => [...new Set(store.state.items.map(item => item.unit))].sort())
const typeOptions = Object.values(ITEM_TYPE_LABEL)
const classFilterOptions = computed(() => classes.value.map(entry => entry.label))
const companyOptions = computed(() => companies.value.map(entry => entry.tradeName))
const brandOptions = computed(() => [...brands.value, ...categories.value.filter(category => !brands.value.includes(category))])
const lifeOptions = ['Em criação', 'Em revisão']
function closeMenu() { menu.value = '' }
onMounted(() => document.addEventListener('click', closeMenu))
onUnmounted(() => document.removeEventListener('click', closeMenu))

const columnsOpen = ref(false)

const picked = ref<string[]>([])
watch(filtered, rows => {
  const visible = new Set(rows.map(item => item.id))
  picked.value = picked.value.filter(id => visible.has(id))
})
const allOnPage = computed(() => slice.value.length > 0 && slice.value.every(item => picked.value.includes(item.id)))
function togglePage() {
  const ids = slice.value.map(item => item.id)
  picked.value = allOnPage.value ? picked.value.filter(id => !ids.includes(id)) : [...new Set([...picked.value, ...ids])]
}
function toggle(id: string) {
  picked.value = picked.value.includes(id) ? picked.value.filter(entry => entry !== id) : [...picked.value, id]
}

const reclassTo = ref('')
const result = ref<{ done: string[]; failed: { code: string; reason: string }[] } | null>(null)
function bulk(action: 'publish' | 'reclassify') {
  result.value = store.bulkItems(picked.value, action, { classId: reclassTo.value })
  if (!result.value.failed.length) picked.value = []
}

const creating = ref(false)
const confirmSimilar = ref(false)
const draft = reactive({ companyId: '', name: '', type: '04' as ItemType, unit: 'un', classId: '' })
const similar = computed(() => similarItems(store.state, draft.name))
watch(() => draft.name, () => { confirmSimilar.value = false })
function openCreate() {
  const typed = listState.headerFilters.type.value.trim().toLowerCase()
  const fromFilter = (Object.entries(ITEM_TYPE_LABEL) as [ItemType, string][]).find(([id, label]) => typed === id || typed === label.toLowerCase())
  Object.assign(draft, { companyId: companies.value[0]?.id ?? '', name: '', type: fromFilter?.[0] ?? '04', unit: 'un', classId: classIdFromFilter() })
  creating.value = true
}
function create() {
  if (similar.value.length && !confirmSimilar.value) {
    confirmSimilar.value = true
    return
  }
  const created = store.createCatalogItem({ ...draft })
  if (created && typeof created === 'object') {
    creating.value = false
    router.push(`/produtos/item/${created.id}`)
  }
}
</script>

<template>
  <article class="card flush" data-tour="product-list">
    <div class="block-head">
      <button class="button ghost small" type="button" @click="router.push('/produtos')"><ChevronLeft :size="14" /> Situações</button>
      <div>
        <h2>{{ blockInfo.label }}</h2>
        <small>{{ blockInfo.description }}</small>
      </div>
      <span class="block-counter"><b>{{ filtered.length }}</b> produto(s)</span>
    </div>
    <div class="list-tools">
      <label class="search-all"><Search :size="14" /><input v-model="listState.query" type="search" placeholder="Buscar em todas as colunas" aria-label="Buscar em todas as colunas" /></label>
      <div class="column-menu">
        <button class="button secondary" @click="columnsOpen = !columnsOpen"><Columns3 :size="14" /> Colunas</button>
        <div v-if="columnsOpen" class="menu" @mouseleave="columnsOpen = false">
          <label v-for="column in LIST_COLUMNS" :key="column.id"><input v-model="listState.columns" type="checkbox" :value="column.id" /> {{ column.label }}</label>
        </div>
      </div>
      <button v-if="reviewing" class="button" data-tour="new-record" :disabled="!store.can('produtos.nucleo.gerir')" :title="store.can('produtos.nucleo.gerir') ? '' : 'Seu perfil não permite cadastrar produtos.'" @click="openCreate"><Plus :size="14" /> Novo produto</button>
    </div>

    <div v-if="picked.length" class="bulk-bar">
      <b>{{ picked.length }} selecionado(s)</b>
      <button v-if="reviewing" class="button secondary small" :disabled="!store.can('produtos.ciclo.gerir')" :title="store.can('produtos.ciclo.gerir') ? 'Cada produto passa pelos campos obrigatórios e pela regra de sem alteração' : 'Seu perfil não publica produtos.'" @click="bulk('publish')">Publicar</button>
      <select v-model="reclassTo" class="filter"><option value="" disabled>Reclassificar em…</option><option v-for="entry in classes" :key="entry.id" :value="entry.id">{{ entry.label }}</option></select>
      <button class="button secondary small" :disabled="!reclassTo" @click="bulk('reclassify')">Aplicar</button>
      <button class="button ghost small" style="color:#C5D4E8" @click="picked = []">Limpar seleção</button>
    </div>
    <div v-if="result" class="notice bulk-result" :class="result.failed.length ? 'warning' : 'success'">
      <b>{{ result.done.length }} atualizado(s), {{ result.failed.length }} recusado(s).</b>
      <ul v-if="result.failed.length"><li v-for="entry in result.failed" :key="entry.code"><b>{{ entry.code }}</b>: {{ entry.reason }}</li></ul>
      <button class="button ghost small" @click="result = null">Fechar</button>
    </div>

    <table class="dense">
      <thead>
        <tr>
          <th class="check"><input type="checkbox" :checked="allOnPage" title="Selecionar a página" @change="togglePage" /></th>
          <th :class="{ filtering: filled('code') }"><HeaderFilter label="Código" sortable :arrow="arrow('code')" v-bind="filterBindings('code')" @sort="sortBy('code')" /></th>
          <th :class="{ filtering: filled('name') }"><HeaderFilter label="Descrição" sortable :arrow="arrow('name')" v-bind="filterBindings('name')" @sort="sortBy('name')" /></th>
          <th v-if="shown('class')" :class="{ filtering: filled('class') }"><HeaderFilter label="Classe (Família)" :options="classFilterOptions" v-bind="filterBindings('class')" /></th>
          <th v-if="shown('type')" :class="{ filtering: filled('type') }"><HeaderFilter label="Tipo" :options="typeOptions" v-bind="filterBindings('type')" /></th>
          <th v-if="reviewing" :class="{ filtering: filled('lifecycle') }"><HeaderFilter label="Status" sortable :options="lifeOptions" :arrow="arrow('lifecycle')" v-bind="filterBindings('lifecycle')" @sort="sortBy('lifecycle')" /></th>
          <th v-if="shown('company')" :class="{ filtering: filled('company') }"><HeaderFilter label="Empresa" :options="companyOptions" v-bind="filterBindings('company')" /></th>
          <th v-if="shown('brand')" :class="{ filtering: filled('brand') }"><HeaderFilter label="Marca" :options="brandOptions" v-bind="filterBindings('brand')" /></th>
          <th v-if="shown('abc')" :class="{ filtering: filled('abc') }"><HeaderFilter label="ABC" :options="['A', 'B', 'C']" v-bind="filterBindings('abc')" /></th>
          <th v-if="shown('price')" :class="{ filtering: filled('price') }"><HeaderFilter label="Preço" kind="number" v-bind="filterBindings('price')" /></th>
          <th v-if="shown('model')" :class="{ filtering: filled('model') }"><HeaderFilter label="Grade" v-bind="filterBindings('model')" /></th>
          <th v-if="shown('unit')" :class="{ filtering: filled('unit') }"><HeaderFilter label="Un." :options="units" v-bind="filterBindings('unit')" /></th>
          <th v-if="shown('stock')" :class="{ filtering: filled('stock') }"><HeaderFilter label="Saldo" kind="number" sortable :arrow="arrow('stock')" v-bind="filterBindings('stock')" @sort="sortBy('stock')" /></th>
          <th v-if="shown('ncm')" :class="{ filtering: filled('ncm') }"><HeaderFilter label="NCM" v-bind="filterBindings('ncm')" /></th>
          <th v-if="shown('gtin')" :class="{ filtering: filled('gtin') }"><HeaderFilter label="EAN" v-bind="filterBindings('gtin')" /></th>
          <th v-if="shown('version')" :class="{ filtering: filled('version') }"><HeaderFilter label="Versão" v-bind="filterBindings('version')" /></th>
          <th v-if="shown('updated')" :class="{ filtering: filled('updated') }"><HeaderFilter label="Alterado" kind="date" sortable :arrow="arrow('updated')" v-bind="filterBindings('updated')" @sort="sortBy('updated')" /></th>
          <th v-if="shown('flags')" :class="{ filtering: filled('flags') }"><HeaderFilter label="Pendências" :options="FLAGS" v-bind="filterBindings('flags')" /></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in slice" :key="item.id" class="clickable" :class="{ picked: picked.includes(item.id) }" @click="router.push(`/produtos/item/${item.id}`)">
          <td class="check" @click.stop><input type="checkbox" :checked="picked.includes(item.id)" @change="toggle(item.id)" /></td>
          <td><span class="cell-main code">{{ item.code }}</span></td>
          <td>{{ view(item).name }}<span v-if="item.variant" class="cell-sub">{{ item.variant }}</span><span v-if="versionNote(item)" class="cell-sub">{{ versionNote(item) }}</span></td>
          <td v-if="shown('class')"><span class="cell-sub">{{ classLabel(store.state, catalogOf(view(item)).classId) }}</span></td>
          <td v-if="shown('type')"><span class="cell-sub">{{ view(item).type }} · {{ ITEM_TYPE_LABEL[view(item).type] }}</span></td>
          <td v-if="reviewing"><StatusBadge :value="situation(item)" :tone="SITUATION_TONE[situation(item)]" /></td>
          <td v-if="shown('company')"><EmpresaBadge :company-id="view(item).companyId" /></td>
          <td v-if="shown('brand')"><span class="cell-sub">{{ catalogOf(view(item)).brand || '—' }}{{ catalogOf(view(item)).productLine ? ` · ${catalogOf(view(item)).productLine}` : '' }}</span></td>
          <td v-if="shown('abc')"><span v-if="catalogOf(item).nature === 'Bem'" class="status" :class="{ A: 'success', B: 'info', C: 'neutral' }[abc.get(item.id)?.cls ?? 'C']">{{ abc.get(item.id)?.cls ?? 'C' }}</span><span v-else class="cell-sub">—</span></td>
          <td v-if="shown('price')"><span class="cell-sub">{{ priceOf(item) !== undefined ? fmtCurrency(priceOf(item)!) : '—' }}</span></td>
          <td v-if="shown('model')"><span class="cell-sub">{{ modelName(item) ? `${modelName(item)} · ${Object.values(catalogOf(item).attributes).join(' · ')}` : '—' }}</span></td>
          <td v-if="shown('unit')">{{ view(item).unit }}</td>
          <td v-if="shown('stock')">{{ catalogOf(item).nature === 'Bem' ? fmtNumber(item.stock, 2) : '—' }}</td>
          <td v-if="shown('ncm')"><span class="cell-sub">{{ catalogOf(view(item)).ncm || '—' }}</span></td>
          <td v-if="shown('gtin')"><span class="cell-sub">{{ catalogOf(view(item)).gtin || '—' }}</span></td>
          <td v-if="shown('version')">{{ catalogOf(item).publishedVersion ? `v${catalogOf(item).publishedVersion}` : '—' }}</td>
          <td v-if="shown('updated')"><span class="cell-sub">{{ catalogOf(view(item)).updatedBy }} · {{ catalogOf(view(item)).updatedAt.slice(0, 10) }}</span></td>
          <td v-if="shown('flags')"><div class="flag-list"><span v-for="flag in flagsOf(item)" :key="flag" class="status" :class="FLAG_TONE[flag] ?? 'warning'">{{ flag }}</span></div></td>
        </tr>
      </tbody>
    </table>
    <p v-if="!filtered.length" class="empty-note">Nenhum produto com esses filtros.</p>
    <TablePager v-model:page="page" v-model:size="size" :pages="pages" :range="range" />
  </article>

  <BaseModal :open="creating" title="Novo produto" subtitle="Nasce em criação e só entra em pedido, compra ou produção depois de publicado." @close="creating = false">
    <form id="new-item" @submit.prevent="create">
      <div class="field"><label for="new-company">Empresa</label>
        <select id="new-company" v-model="draft.companyId" required><option value="" disabled>Selecionar</option><option v-for="company in companies" :key="company.id" :value="company.id">{{ company.tradeName }}</option></select>
        <small>É a empresa que decide para qual Omie o produto vai. Os outros módulos veem todos os produtos.</small>
      </div>
      <div class="field"><label>Tipo do produto</label>
        <div class="type-cards" role="radiogroup" aria-label="Tipo do produto">
          <button v-for="(label, id) in ITEM_TYPE_LABEL" :key="id" type="button" role="radio" :aria-checked="draft.type === id" class="type-card" :class="{ on: draft.type === id }" @click="draft.type = id">
            <b>{{ id }} · {{ label }}</b><small>{{ ITEM_TYPE_DESCRIPTION[id] }}</small>
          </button>
        </div>
      </div>
      <div class="field"><label for="new-name">Descrição</label><input id="new-name" v-model="draft.name" required minlength="3" placeholder="Ex.: ABS cinza UV" /></div>
      <div class="form-grid">
        <div class="field"><label for="new-unit">Unidade</label><input id="new-unit" v-model="draft.unit" required /></div>
        <div class="field"><label for="new-class">Classe (Família)</label>
          <select id="new-class" v-model="draft.classId" required><option value="" disabled>Selecionar</option><option v-for="entry in classes" :key="entry.id" :value="entry.id">{{ entry.label }}</option></select>
        </div>
      </div>
      <small class="hint">O código sai sequencial (RF-10001…) e sem significado. A classe é que organiza.</small>
      <div v-if="similar.length" class="notice warning" role="alert">
        <b>Atenção: produtos parecidos já cadastrados</b>
        <div v-for="entry in similar" :key="entry.id">{{ entry.code }} · {{ entry.name }} ({{ situationLabel(entry) }})</div>
        <span><strong>{{ confirmSimilar ? 'Confirme que é outro produto para continuar.' : 'Ao clicar em Criar, o sistema pede a confirmação de que é outro produto.' }}</strong></span>
      </div>
    </form>
    <template #footer>
      <button class="button secondary" type="button" @click="creating = false">Cancelar</button>
      <button class="button" type="submit" form="new-item">{{ confirmSimilar ? 'É outro produto, criar' : 'Criar' }}</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.block-head { display: flex; align-items: center; gap: 14px; padding: 14px 16px 4px; }
.block-head h2 { margin: 0; font: 700 18px Outfit; }
.block-head small { color: #5B6B80; }
.block-counter { margin-left: auto; color: #5B6B80; font-size: 13px; }
.block-counter b { font: 700 18px Outfit; color: #1D2B3A; margin-right: 4px; }
.search-all { display: flex; align-items: center; gap: 6px; flex: 1; max-width: 360px; padding: 0 10px; border: 1px solid #D6DEE8; border-radius: 10px; background: white; color: #5B6B80; }
.search-all input { border: 0; outline: 0; padding: 8px 0; flex: 1; background: transparent; }
.type-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.type-card { display: flex; flex-direction: column; gap: 2px; text-align: left; padding: 9px 11px; border-radius: 10px; border: 1px solid #D6DEE8; background: white; cursor: pointer; }
.type-card small { color: #5B6B80; font-size: 12px; line-height: 1.35; }
.type-card.on { border-color: #2F6FEB; background: #EEF4FF; box-shadow: inset 0 0 0 1px #2F6FEB; }
.hint { display: block; color: #5B6B80; margin-bottom: 8px; }
</style>
