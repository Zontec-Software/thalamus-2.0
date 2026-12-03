<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { ITEM_TYPE_DESCRIPTION, ITEM_TYPE_LABEL, catalogOf, classOptions, usageOf } from '../../../domain/catalog'
import { activeCompanies } from '../../../domain/engine'
import { abcAnalysis, modelOf } from '../../../domain/catalogExtensions'
import { useErpStore } from '../../../stores/erp'
import { useUiStore } from '../../../stores/ui'
import type { Item, ItemType } from '../../../types/domain'
import { fmtCurrency } from '../../../utils/format'
import PermHint from '../PermHint.vue'
import AttributesSection from '../sections/AttributesSection.vue'
import { readOnly } from '../shared'

const props = defineProps<{ item: Item }>()
const store = useErpStore()
const ui = useUiStore()

const form = reactive({ name: '', type: '04' as ItemType, unit: '', classId: '', companyId: '' })
/** O tipo define os blocos e o tipo do produto no Omie: muda só antes da primeira publicação. */
const typeLocked = computed(() => catalogOf(props.item).publishedVersion > 0)
const companies = computed(() => activeCompanies(store.state))
const disabled = computed(() => readOnly(props.item, ui.role, 'nucleo'))
const classes = computed(() => classOptions(store.state))
const usage = computed(() => usageOf(props.item))
const USAGE = [
  ['sellable', 'Vendável'],
  ['purchasable', 'Comprável'],
  ['stockable', 'Estocável'],
  ['manufacturable', 'Fabricável'],
  ['assetizable', 'Potencialmente patrimonial'],
] as const
const catalog = computed(() => catalogOf(props.item))
const abc = computed(() => abcAnalysis(store.state).get(props.item.id))
const model = computed(() => modelOf(store.state, props.item))

function load() {
  Object.assign(form, { name: props.item.name, type: props.item.type, unit: props.item.unit, classId: catalog.value.classId, companyId: props.item.companyId ?? '' })
}
watch(() => [props.item.id, catalog.value.version], load, { immediate: true })
</script>

<template>
  <PermHint :item="item" layer="nucleo" />
  <fieldset class="layer" :disabled="disabled">
    <div class="form-grid">
      <div class="field"><label>Código (SKU)</label><input :value="item.code" disabled /><small>A convenção do código ainda não foi definida. Nesta demonstração o número é sequencial e não muda.</small></div>
      <div class="field"><label>Empresa</label>
        <select v-model="form.companyId"><option v-for="company in companies" :key="company.id" :value="company.id">{{ company.tradeName }}</option></select>
        <small>Decide para qual Omie o produto vai. Os outros módulos enxergam todos os produtos.</small>
      </div>
      <div class="field"><label>Tipo</label>
        <select v-model="form.type" :disabled="typeLocked"><option v-for="(label, id) in ITEM_TYPE_LABEL" :key="id" :value="id">{{ id }} · {{ label }}</option></select>
        <small>{{ ITEM_TYPE_DESCRIPTION[form.type] }}</small>
        <small v-if="typeLocked">O tipo define os blocos do cadastro e não muda depois da primeira publicação.</small>
      </div>
      <div class="field wide">
        <label>Descrição</label>
        <input v-model="form.name" required />
      </div>
      <div class="field">
        <label>Unidade base</label>
        <input v-model="form.unit" />
      </div>
      <div class="field wide">
        <label>Classe (Família)</label>
        <select v-model="form.classId"><option v-for="entry in classes" :key="entry.id" :value="entry.id">{{ entry.label }}</option></select>
        <small>A família do catálogo não é a categoria do orçamento.</small>
      </div>
    </div>
    <div class="field wide">
      <label>Indicadores de uso</label>
      <div class="usage-row">
        <label v-for="[key, label] in USAGE" :key="key" class="usage-pill" :class="{ on: usage[key] }">
          <input type="checkbox" :checked="usage[key]" :disabled="disabled" @change="store.setItemUsage(item.id, { ...usage, [key]: !usage[key] })" />
          {{ label }}
        </label>
      </div>
    </div>
    <div v-if="item.type === '01'" class="field">
      <label>Criticidade</label>
      <select :value="item.criticality ?? ''" @change="store.setItemCriticality(item.id, ($event.target as HTMLSelectElement).value as '' | 'C1' | 'C2' | 'C3')">
        <option value="">Sem classe</option>
        <option>C1</option><option>C2</option><option>C3</option>
      </select>
      <small>Os critérios objetivos ainda não foram definidos. O valor é informado. Só C1 exige fornecedor homologado na compra; C2 e C3 não.</small>
    </div>
    <button class="button" @click="store.updateItemCore(item.id, { ...form })">Salvar núcleo</button>
  </fieldset>

  <AttributesSection :item="item" />

  <h3 class="drawer-title">Dimensões de análise</h3>
  <div class="mini-stats">
    <div v-if="catalog.nature === 'Bem'" class="mini-stat">
      <strong>Classe {{ abc?.cls ?? 'C' }}</strong>
      <span>curva ABC · {{ abc?.value ? `${fmtCurrency(abc.value)} consumidos em 90 dias` : 'sem consumo em 90 dias' }}</span>
    </div>
    <div class="mini-stat"><strong>{{ catalog.brand || '—' }}</strong><span>marca{{ catalog.productLine ? ` · linha ${catalog.productLine}` : '' }}</span></div>
    <div class="mini-stat"><strong>{{ catalog.categories.length }}</strong><span>{{ catalog.categories.join(', ') || 'sem categoria de e-commerce' }}</span></div>
    <div v-if="model" class="mini-stat"><strong>{{ model.axes.map(axis => catalog.attributes[axis.name]).filter(Boolean).join(' · ') }}</strong><span>grade {{ model.name }}</span></div>
  </div>
  <p class="cell-sub">A classe ABC é calculada pelo valor consumido (saídas × custo-padrão) e não se digita. Marca, linha e categorias são mantidas na aba Comercial.</p>
</template>
