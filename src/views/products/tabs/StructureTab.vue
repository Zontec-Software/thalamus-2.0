<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { GitBranch, GitCompare, Plus, Trash2 } from 'lucide-vue-next'
import StatusBadge from '../../../components/StatusBadge.vue'
import { ENTRY_LOCATIONS, catalogOf, hasRouting, inUse, isBlockLocked } from '../../../domain/catalog'
import { revisionDiff } from '../../../domain/engineering'
import { lineNeed, today } from '../../../domain/engine'
import RoutingSection from '../sections/RoutingSection.vue'
import { useErpStore } from '../../../stores/erp'
import { useUiStore } from '../../../stores/ui'
import type { BomLine, Item, ProductRevision } from '../../../types/domain'
import { fmtCurrency, fmtNumber } from '../../../utils/format'
import PermHint from '../PermHint.vue'
import { readOnly } from '../shared'

const props = defineProps<{ item: Item }>()
const store = useErpStore()
const ui = useUiStore()

const revisions = computed(() => store.state.productRevisions
  .filter(entry => entry.itemId === props.item.id)
  .sort((a, b) => b.code.localeCompare(a.code)))
const selectedId = ref('')
watch(revisions, list => {
  if (!list.some(entry => entry.id === selectedId.value)) selectedId.value = (list.find(entry => entry.status === 'Rascunho') ?? list.find(entry => entry.status === 'Liberada') ?? list[0])?.id ?? ''
}, { immediate: true })
const revision = computed(() => revisions.value.find(entry => entry.id === selectedId.value))
const isDraft = computed(() => revision.value?.status === 'Rascunho')
const disabled = computed(() => readOnly(props.item, ui.role, 'manufatura'))
const routed = computed(() => hasRouting(props.item))
const entryForm = reactive({ entryLocation: '', serial: false })
const entryOpen = computed(() => !isBlockLocked(props.item, 'roteiro'))
watch(() => [props.item.id, catalogOf(props.item).version], () => {
  Object.assign(entryForm, { entryLocation: catalogOf(props.item).entryLocation, serial: catalogOf(props.item).serial })
}, { immediate: true })

type View = 'estrutura' | 'roteiro' | 'ops'
const view = ref<View>('estrutura')
watch(routed, value => { if (!value && view.value === 'roteiro') view.value = 'estrutura' })

const compareId = ref('')
watch(selectedId, () => { compareId.value = '' })
const compareBase = computed(() => revisions.value.find(entry => entry.id === compareId.value))
const diff = computed(() => revision.value && (isDraft.value || compareBase.value) ? revisionDiff(store.state, revision.value, compareBase.value) : undefined)
const diffOf = (itemId: string) => diff.value?.bom.find(entry => entry.itemId === itemId)
const removed = computed(() => diff.value?.bom.filter(entry => entry.kind === 'removido') ?? [])
const changeOf = (entry: ProductRevision) => entry.changeId ? store.state.engineeringChanges.find(change => change.id === entry.changeId) : undefined

const candidates = computed(() => store.state.items.filter(entry => {
  const catalog = catalogOf(entry)
  return entry.id !== props.item.id && inUse(catalog.lifecycle) && !catalog.deletedAt && (catalog.nature === 'Bem' || catalog.nature === 'Kit virtual')
    && !(revision.value?.lines ?? []).some(lineEntry => lineEntry.itemId === entry.id)
}).sort((a, b) => a.code.localeCompare(b.code)))
const line = reactive({ componentId: '', quantity: 1, loss: 0 })
const opening = ref(false)
const notes = ref('')
const todayIso = today()
const date = (iso?: string) => iso ? iso.slice(0, 10).split('-').reverse().join('/') : ''
const label = (entry: ProductRevision) => {
  if (entry.status !== 'Liberada') return entry.status
  if ((entry.validFrom ?? '') > todayIso) return 'Programada'
  return entry.id === props.item.currentRevisionId ? 'Vigente' : 'Liberada'
}
const TONE: Record<string, string> = { Vigente: 'success', Rascunho: 'warning', Programada: 'info' }
const period = (entry: ProductRevision) => entry.validFrom
  ? `${date(entry.validFrom)} → ${entry.validTo ? date(entry.validTo) : 'atual'}`
  : `aberta em ${date(entry.createdAt)}`
const lineCost = (entry: BomLine) => store.item(entry.itemId).cost * lineNeed(entry, 1)
const material = computed(() => (revision.value?.lines ?? []).reduce((sum, entry) => sum + lineCost(entry), 0))
const steps = computed(() => revision.value?.routing ?? props.item.routing ?? [])
const ops = computed(() => store.state.productionOrders.filter(op => op.revisionId && op.revisionId === selectedId.value))

function open() {
  const created = store.newRevision(props.item.id, notes.value)
  if (created && typeof created === 'object') {
    selectedId.value = created.id
    notes.value = ''
    opening.value = false
    view.value = 'estrutura'
  }
}
function addLine() {
  if (!revision.value || !line.componentId) return
  if (store.setBomLine(revision.value.id, line.componentId, line.quantity, line.loss) !== undefined) Object.assign(line, { componentId: '', quantity: 1, loss: 0 })
}

const isKit = computed(() => catalogOf(props.item).nature === 'Kit virtual')
const serviceOf = (id: string) => store.state.services.find(entry => entry.id === id)
const serviceDiff = (id: string) => diff.value?.services.find(entry => entry.serviceId === id && entry.kind !== 'removido')
const removedServices = computed(() => diff.value?.services.filter(entry => entry.kind === 'removido') ?? [])
const serviceCandidates = computed(() => store.state.services
  .filter(entry => !entry.deletedAt && entry.status === 'Ativo' && entry.sellable && !(revision.value?.kitServices ?? []).some(lineEntry => lineEntry.serviceId === entry.id))
  .sort((a, b) => a.code.localeCompare(b.code)))
const serviceLine = reactive({ serviceId: '', quantity: 1 })
function addService() {
  if (!revision.value || !serviceLine.serviceId) return
  if (store.setKitService(revision.value.id, serviceLine.serviceId, serviceLine.quantity) !== undefined) Object.assign(serviceLine, { serviceId: '', quantity: 1 })
}
</script>

<template>
  <PermHint :item="item" layer="manufatura" />
  <p v-if="catalogOf(item).nature === 'Kit virtual'" class="notice info">Kit virtual: não é estocado. A estrutura (produtos e serviços) explode em componentes no aceite da proposta, com o preço do kit rateado pelo preço de cada componente.</p>
  <p v-else-if="item.unit === 'kit'" class="notice info">Kit físico: é montado e estocado como produto próprio. A montagem baixa os componentes da versão vigente.</p>

  <div class="rev-bar" data-tour="product-versions">
    <div class="rev-chips">
      <button v-for="entry in revisions" :key="entry.id" type="button" class="rev-chip" :class="{ active: entry.id === selectedId }" @click="selectedId = entry.id">
        <span class="rev-code">{{ entry.code }}</span>
        <span class="rev-info"><StatusBadge :value="label(entry)" :tone="TONE[label(entry)] ?? 'neutral'" /><small>{{ period(entry) }}</small></span>
      </button>
      <p v-if="!revisions.length" class="empty-note">Sem versões. Abra a primeira para montar a estrutura.</p>
    </div>
    <button v-if="!revisions.some(entry => entry.status === 'Rascunho')" type="button" class="button secondary small" :disabled="disabled" :title="disabled ? 'Abra a revisão do produto (Editar) para mudar a estrutura' : ''" @click="opening = !opening"><GitBranch :size="14" /> Nova versão</button>
  </div>
  <form v-if="opening" class="inline-form row" @submit.prevent="open">
    <input v-model="notes" class="filter grow" placeholder="Motivo da nova versão" required />
    <button class="button small" type="submit">Abrir versão {{ revisions.length ? 'como cópia da vigente' : '' }}</button>
    <button class="button ghost small" type="button" @click="opening = false">Cancelar</button>
    <small class="cell-sub" style="flex-basis:100%">A versão de estrutura entra em vigor na publicação do produto. Mudança com impacto em estoque, OP ou pedido: peça a revisão em Revisões.</small>
  </form>

  <template v-if="revision">
    <div class="rev-head">
      <div class="rev-title">
        <h2>Versão {{ revision.code }} <StatusBadge :value="label(revision)" :tone="TONE[label(revision)] ?? 'neutral'" /></h2>
        <div class="meta-line">
          <span v-if="revision.notes">{{ revision.notes }}</span>
          <span v-if="revision.validFrom">Vigência <b>{{ period(revision) }}</b></span>
          <span v-else>Aberta por <b>{{ revision.createdBy ?? '—' }}</b> em {{ date(revision.createdAt) }}</span>
          <span v-if="revision.releasedBy">Publicada por <b>{{ revision.releasedBy }}</b></span>
          <RouterLink v-if="changeOf(revision)" :to="{ query: { aba: 'mudancas' } }" class="eco-tag">{{ changeOf(revision)!.id }} · {{ changeOf(revision)!.stage }}</RouterLink>
        </div>
      </div>
      <label v-if="revisions.length > 1" class="cell-sub compare-select"><GitCompare :size="13" />
        <select v-model="compareId" class="filter">
          <option value="">{{ isDraft ? 'Comparar com a vigente' : 'Sem comparação' }}</option>
          <option v-for="entry in revisions.filter(other => other.id !== revision!.id)" :key="entry.id" :value="entry.id">Comparar com {{ entry.code }}</option>
        </select>
      </label>
    </div>

    <div class="rev-tabs">
      <div class="segmented">
        <button type="button" :class="{ active: view === 'estrutura' }" @click="view = 'estrutura'">Estrutura <b>{{ revision.lines?.length ?? 0 }}</b></button>
        <button v-if="routed" type="button" :class="{ active: view === 'roteiro' }" @click="view = 'roteiro'">Roteiro <b>{{ steps.length }}</b><i v-if="diff?.routing.length" class="dot" title="Mudou em relação à comparada" /></button>
        <button type="button" :class="{ active: view === 'ops' }" @click="view = 'ops'">OPs nesta versão <b>{{ ops.length }}</b></button>
      </div>
      <span class="cell-sub">Material por unidade <b>{{ fmtCurrency(material) }}</b></span>
    </div>

    <template v-if="view === 'estrutura'">
      <div class="table-scroll">
        <table class="dense bom-table">
          <thead><tr><th>Componente</th><th>Tipo</th><th class="num">Quantidade</th><th class="num">Perda</th><th class="num">Necessidade/un</th><th class="num">Custo/un</th><th v-if="isDraft && !disabled" /></tr></thead>
          <tbody>
            <tr v-for="entry in revision.lines ?? []" :key="entry.itemId">
              <td>
                <RouterLink :to="`/produtos/item/${entry.itemId}`" class="cell-main code">{{ store.item(entry.itemId).code }}</RouterLink>
                <span class="cell-sub">{{ store.item(entry.itemId).name }}</span>
                <span v-if="diffOf(entry.itemId)" class="diff-tag" :class="diffOf(entry.itemId)!.kind === 'novo' ? 'diff-add' : 'diff-mod'">{{ diffOf(entry.itemId)!.kind === 'novo' ? 'novo' : `era ${diffOf(entry.itemId)!.detail.split(' → ')[0]}` }}</span>
              </td>
              <td><span class="cell-sub">{{ store.item(entry.itemId).type }}</span></td>
              <td class="num">
                <span class="unit-input">
                  <input v-if="isDraft && !disabled" :value="entry.quantity" class="cell-input" type="number" min="0" step="0.001" @change="store.setBomLine(revision.id, entry.itemId, Number(($event.target as HTMLInputElement).value))" />
                  <span v-else>{{ fmtNumber(entry.quantity, 3) }}</span>
                  <small>{{ store.item(entry.itemId).unit }}</small>
                </span>
              </td>
              <td class="num">
                <span class="unit-input">
                  <input v-if="isDraft && !disabled" :value="entry.loss ?? 0" class="cell-input short" type="number" min="0" max="99" step="0.1" @change="store.setBomLine(revision.id, entry.itemId, entry.quantity, Number(($event.target as HTMLInputElement).value))" />
                  <span v-else>{{ fmtNumber(entry.loss ?? 0, 1) }}</span>
                  <small>%</small>
                </span>
              </td>
              <td class="num">{{ fmtNumber(lineNeed(entry, 1), 3) }} <span class="cell-sub" style="display:inline">{{ store.item(entry.itemId).unit }}</span></td>
              <td class="num">{{ fmtCurrency(lineCost(entry)) }}</td>
              <td v-if="isDraft && !disabled" class="num"><button type="button" class="icon-plain" title="Remover componente" @click="store.removeBomLine(revision.id, entry.itemId)"><Trash2 :size="14" /></button></td>
            </tr>
            <tr v-for="entry in removed" :key="`del-${entry.itemId}`" class="removed-row">
              <td><span class="diff-del code">{{ store.item(entry.itemId).code }}</span><span class="cell-sub">{{ store.item(entry.itemId).name }}</span><span class="diff-tag diff-del">removido</span></td>
              <td /><td class="num"><span class="diff-del">{{ entry.detail }}</span></td><td /><td /><td /><td v-if="isDraft && !disabled" />
            </tr>
          </tbody>
          <tfoot>
            <tr v-if="isDraft && !disabled" class="add-row">
              <td colspan="2">
                <select v-model="line.componentId" class="filter" style="width:100%">
                  <option v-for="entry in candidates" :key="entry.id" :value="entry.id">{{ entry.code }} · {{ entry.name }}</option>
                </select>
              </td>
              <td class="num"><span class="unit-input"><input v-model.number="line.quantity" class="cell-input" type="number" min="0.001" step="0.001" title="Quantidade" @keydown.enter.prevent="addLine" /><small>{{ line.componentId ? store.item(line.componentId).unit : '' }}</small></span></td>
              <td class="num"><span class="unit-input"><input v-model.number="line.loss" class="cell-input short" type="number" min="0" max="99" step="0.1" title="Perda prevista" @keydown.enter.prevent="addLine" /><small>%</small></span></td>
              <td colspan="3" class="num"><button type="button" class="button small" :disabled="!line.componentId" @click="addLine"><Plus :size="13" /> Incluir</button></td>
            </tr>
            <tr class="total-row">
              <td colspan="5">Material por unidade, com perdas</td>
              <td class="num">{{ fmtCurrency(material) }}</td>
              <td v-if="isDraft && !disabled" />
            </tr>
          </tfoot>
        </table>
      </div>
      <p v-if="!revision.lines?.length" class="empty-note">Nenhum componente nesta versão.</p>

      <template v-if="isKit">
        <h3 class="drawer-title">Serviços do kit</h3>
        <p class="cell-sub">Serviço do banco de serviços que vai junto no pedido, como linha de serviço: não gera OP, reserva nem embarque, e no Omie sai como serviço. Precisa estar ativo, liberado para venda e com preço.</p>
        <div class="table-scroll">
          <table class="dense bom-table">
            <thead><tr><th>Serviço</th><th class="num">Quantidade</th><th class="num">Preço</th><th v-if="isDraft && !disabled" /></tr></thead>
            <tbody>
              <tr v-for="entry in revision.kitServices ?? []" :key="entry.serviceId">
                <td>
                  <span class="cell-main code">{{ serviceOf(entry.serviceId)?.code ?? entry.serviceId }}</span>
                  <span class="cell-sub">{{ serviceOf(entry.serviceId)?.name ?? 'Serviço excluído do banco' }}</span>
                  <span v-if="serviceDiff(entry.serviceId)" class="diff-tag" :class="serviceDiff(entry.serviceId)!.kind === 'novo' ? 'diff-add' : 'diff-mod'">{{ serviceDiff(entry.serviceId)!.kind === 'novo' ? 'novo' : `era ${serviceDiff(entry.serviceId)!.detail.split(' → ')[0]}` }}</span>
                  <span v-if="serviceOf(entry.serviceId)?.status !== 'Ativo'" class="cell-sub risk-text">Inativo: o aceite recusa</span>
                </td>
                <td class="num">
                  <span class="unit-input">
                    <input v-if="isDraft && !disabled" :value="entry.quantity" class="cell-input" type="number" min="0" step="0.001" @change="store.setKitService(revision.id, entry.serviceId, Number(($event.target as HTMLInputElement).value))" />
                    <span v-else>{{ fmtNumber(entry.quantity, 3) }}</span>
                    <small>{{ serviceOf(entry.serviceId)?.unit }}</small>
                  </span>
                </td>
                <td class="num">
                  <template v-if="serviceOf(entry.serviceId)?.price">{{ fmtCurrency(serviceOf(entry.serviceId)!.price) }}</template>
                  <span v-else class="risk-text">Sem preço</span>
                </td>
                <td v-if="isDraft && !disabled" class="num"><button type="button" class="icon-plain" title="Remover serviço" @click="store.removeKitService(revision.id, entry.serviceId)"><Trash2 :size="14" /></button></td>
              </tr>
              <tr v-for="entry in removedServices" :key="`del-${entry.serviceId}`" class="removed-row">
                <td><span class="diff-del code">{{ serviceOf(entry.serviceId)?.code ?? entry.serviceId }}</span><span class="diff-tag diff-del">removido</span></td>
                <td class="num"><span class="diff-del">{{ entry.detail }}</span></td><td /><td v-if="isDraft && !disabled" />
              </tr>
            </tbody>
            <tfoot v-if="isDraft && !disabled">
              <tr class="add-row">
                <td>
                  <select v-model="serviceLine.serviceId" class="filter" style="width:100%">
                    <option v-for="entry in serviceCandidates" :key="entry.id" :value="entry.id">{{ entry.code }} · {{ entry.name }} · {{ fmtCurrency(entry.price) }}</option>
                  </select>
                </td>
                <td class="num"><input v-model.number="serviceLine.quantity" class="cell-input" type="number" min="0.001" step="0.001" title="Quantidade" @keydown.enter.prevent="addService" /></td>
                <td colspan="2" class="num"><button type="button" class="button small" :disabled="!serviceLine.serviceId" @click="addService"><Plus :size="13" /> Incluir serviço</button></td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p v-if="!revision.kitServices?.length" class="empty-note">Nenhum serviço nesta versão do kit.</p>
      </template>
    </template>

    <template v-else-if="view === 'roteiro'">
      <fieldset v-if="entryOpen" class="layer filter-row" style="margin-bottom:12px" :disabled="disabled">
        <label class="cell-sub">Local de estoque de entrada
          <select v-model="entryForm.entryLocation" class="filter"><option value="">Escolha</option><option v-for="location in ENTRY_LOCATIONS" :key="location">{{ location }}</option></select>
        </label>
        <label class="check-option"><input v-model="entryForm.serial" type="checkbox" /> Seriável</label>
        <button type="button" class="button secondary small" @click="store.updateRoutingEntry(item.id, { ...entryForm })">Salvar entrada</button>
      </fieldset>
      <RoutingSection :item="item" :revision="revision" />
      <template v-if="diff && diff.routing.length">
        <h3 class="drawer-title">O que mudou no roteiro {{ compareBase ? `em relação à versão ${compareBase.code}` : 'em relação à vigente' }}</h3>
        <div v-for="entry in diff.routing" :key="`${entry.kind}-${entry.name}`" class="list-row static">
          <div><strong :class="entry.kind === 'novo' ? 'diff-add' : entry.kind === 'removido' ? 'diff-del' : 'diff-mod'">{{ entry.name }} · {{ entry.kind }}</strong><span>{{ entry.detail }}</span></div>
        </div>
      </template>
    </template>

    <template v-else>
      <div v-for="op in ops" :key="op.id" class="list-row static">
        <div><strong>{{ op.id }}</strong><span>{{ op.quantity }} {{ item.unit }} · {{ op.status }}</span></div>
      </div>
      <p v-if="!ops.length" class="empty-note">Nenhuma OP registrada com esta versão. A OP grava a versão com que foi aberta.</p>
    </template>

    <section v-if="isDraft" class="release-panel">
      <header>
        <h3>Versão {{ revision.code }} em rascunho</h3>
        <span class="cell-sub">Faz parte da revisão do produto e entra em vigor na publicação, junto com o resto do cadastro.</span>
      </header>
      <p v-if="changeOf(revision)" class="notice info">Esta versão pertence à mudança {{ changeOf(revision)!.id }}. Ela é publicada quando a mudança for implementada, em {{ date(changeOf(revision)!.effectiveDate) }}.</p>
      <fieldset v-else class="layer release-actions" :disabled="disabled">
        <button type="button" class="button ghost" @click="store.discardBomVersion(revision.id)">Descartar só a estrutura</button>
        <small class="cell-sub">A versão vigente segue até a publicação. OPs abertas não mudam.</small>
      </fieldset>
    </section>
  </template>
</template>
