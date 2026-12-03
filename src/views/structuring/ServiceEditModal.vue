<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { AlertTriangle, Copy, Search, Trash2 } from 'lucide-vue-next'
import BaseModal from '../../components/BaseModal.vue'
import { hasRouting } from '../../domain/catalog'
import { definitionName } from '../../domain/productionDefinitions'
import { chainChanged, serviceLabel, serviceProductIds, similarServices, type RemovedProductChoice } from '../../domain/services'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import type { ServiceCatalogItem } from '../../types/domain'

type Step = '' | 'confirmar' | 'produtos' | 'novo' | 'excluir' | 'excluir-final'

const props = defineProps<{ open: boolean; service?: ServiceCatalogItem }>()
const emit = defineEmits<{ close: []; created: [id: string]; removed: [] }>()
const store = useErpStore()
const ui = useUiStore()
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const form = reactive({ productionSectorId: '', productionSubsectorId: '', productionStageId: '', operation: '', standardSeconds: null as number | null, itemIds: [] as string[] })
const productQuery = ref('')
const step = ref<Step>('')

const original = computed(() => props.service ? serviceProductIds(store.state, props.service.id) : [])
watch(() => [props.open, props.service?.id], () => {
  if (!props.open) return
  const service = props.service
  Object.assign(form, {
    productionSectorId: service?.productionSectorId ?? '', productionSubsectorId: service?.productionSubsectorId ?? '',
    productionStageId: service?.productionStageId ?? '', operation: service ? serviceLabel(service) : '',
    standardSeconds: service?.standardSeconds ?? null, itemIds: [...original.value],
  })
  productQuery.value = ''
  step.value = ''
}, { immediate: true })

const own = <T extends { tenantId: string; name: string }>(list: T[]) => list.filter(entry => entry.tenantId === ui.activeTenantId).sort((a, b) => a.name.localeCompare(b.name))
const sectors = computed(() => own(store.state.productionSectors))
const subsectors = computed(() => own(store.state.productionSubsectors).filter(entry => entry.sectorId === form.productionSectorId))
const stages = computed(() => own(store.state.productionStages))
const complete = computed(() => !!(form.productionSectorId && form.productionSubsectorId && form.productionStageId && form.operation.trim()))
const chain = computed(() => ({ productionSectorId: form.productionSectorId, productionSubsectorId: form.productionSubsectorId, productionStageId: form.productionStageId, operation: form.operation }))
const similar = computed(() => props.service ? [] : similarServices(store.state, ui.activeTenantId, chain.value))
const pathOf = (entry: ServiceCatalogItem) => [definitionName(store.state, 'setor', entry.productionSectorId), definitionName(store.state, 'subsetor', entry.productionSubsectorId), definitionName(store.state, 'etapa', entry.productionStageId)].join(' · ')

const products = computed(() => store.state.items
  .filter(item => hasRouting(item) && !item.catalog?.deletedAt && item.catalog?.lifecycle !== 'Inativo')
  .filter(item => !productQuery.value.trim() || normalized(`${item.code} ${item.name}`).includes(normalized(productQuery.value.trim())))
  .sort((a, b) => a.code.localeCompare(b.code)))
const itemName = (id: string) => {
  const item = store.state.items.find(entry => entry.id === id)
  return item ? `${item.name} (${item.code})` : id
}
const removed = computed(() => original.value.filter(id => !form.itemIds.includes(id)))
const changed = computed(() => !!props.service && chainChanged(props.service, chain.value))

function changeSector() { form.productionSubsectorId = '' }
function toggle(id: string) {
  form.itemIds = form.itemIds.includes(id) ? form.itemIds.filter(entry => entry !== id) : [...form.itemIds, id]
}
function begin() {
  if (!complete.value) return
  if (!props.service) {
    const created = store.createProductionService(chain.value)
    if (created && created !== true) {
      emit('created', created.id)
      emit('close')
    }
    return
  }
  step.value = removed.value.length ? 'produtos' : 'confirmar'
}
function save(choice?: RemovedProductChoice) {
  if (!props.service) return
  const result = store.updateProductionService(props.service.id, {
    ...chain.value, standardSeconds: typeof form.standardSeconds === 'number' ? form.standardSeconds : undefined, itemIds: form.itemIds,
  }, choice)
  if (result === undefined) return
  if (result !== true && result.newServiceId) emit('created', result.newServiceId)
  emit('close')
}
function remove() {
  if (props.service && store.removeService(props.service.id) !== undefined) {
    emit('removed')
    emit('close')
  }
}
</script>

<template>
  <BaseModal :open="open" :title="service ? 'Editar serviço' : 'Novo serviço'" width="720px" @close="emit('close')">
    <form id="service-edit-form" @submit.prevent="begin">
      <div class="form-grid">
        <div class="field"><label>Setor</label><select v-model="form.productionSectorId" @change="changeSector"><option value="" disabled>Selecione</option><option v-for="entry in sectors" :key="entry.id" :value="entry.id">{{ entry.name }}</option></select></div>
        <div class="field"><label>Subsetor</label><select v-model="form.productionSubsectorId" :disabled="!form.productionSectorId"><option value="" disabled>{{ form.productionSectorId ? 'Selecione' : 'Escolha o setor' }}</option><option v-for="entry in subsectors" :key="entry.id" :value="entry.id">{{ entry.name }}</option></select></div>
        <div class="field"><label>Etapa</label><select v-model="form.productionStageId"><option value="" disabled>Selecione</option><option v-for="entry in stages" :key="entry.id" :value="entry.id">{{ entry.name }}</option></select></div>
        <div v-if="service" class="field"><label>Tempo padrão (segundos)</label><input v-model.number="form.standardSeconds" type="number" min="0" step="1" placeholder="Tempo padrão em segundos" /></div>
        <div class="field wide"><label>Operação</label><textarea v-model="form.operation" rows="2" placeholder="O que será feito neste serviço"></textarea></div>
      </div>
      <p v-if="!service" class="cell-sub">O tempo padrão e os produtos entram depois, na edição do serviço.</p>

      <div v-if="similar.length" class="notice warning">
        <strong><AlertTriangle :size="13" /> Serviço muito parecido já cadastrado</strong>
        <ul style="margin:4px 0 0 16px">
          <li v-for="entry in similar" :key="entry.id">{{ pathOf(entry) }} — {{ entry.operation || 'sem operação' }}</li>
        </ul>
      </div>

      <div v-if="service" class="field">
        <label>Produtos em que o serviço é utilizado <small class="cell-sub">{{ form.itemIds.length }} {{ form.itemIds.length === 1 ? 'selecionado' : 'selecionados' }}</small></label>
        <label class="search-inline"><Search :size="14" /><input v-model="productQuery" placeholder="Buscar produto por código ou nome" /></label>
        <div class="table-scroll product-pick">
          <table class="dense">
            <thead><tr><th /><th>Código</th><th>Produto</th></tr></thead>
            <tbody>
              <tr v-for="item in products" :key="item.id" class="clickable" @click="toggle(item.id)">
                <td><input type="checkbox" :checked="form.itemIds.includes(item.id)" @click.stop="toggle(item.id)" /></td>
                <td class="code">{{ item.code }}</td>
                <td>{{ item.name }}</td>
              </tr>
              <tr v-if="!products.length"><td colspan="3" class="empty-note">Nenhum produto com roteiro.</td></tr>
            </tbody>
          </table>
        </div>
        <small>A mudança chega a cada produto por uma versão em rascunho. A revisão liberada e as ordens já criadas não mudam.</small>
      </div>
    </form>

    <template #footer>
      <div v-if="step" class="confirm-block">
        <div v-if="step === 'confirmar'" class="notice warning">
          <strong>Confirmar alteração</strong><br />
          <b>Este serviço será alterado nos roteiros de produção{{ form.itemIds.length ? ` dos ${form.itemIds.length} ${form.itemIds.length === 1 ? 'produto' : 'produtos'} em que é utilizado.` : ' em que é utilizado.' }}</b>
        </div>
        <div v-else-if="step === 'produtos'" class="notice warning">
          <strong>Produto retirado</strong><br />
          Você prefere gerar um novo serviço com a alteração realizada para não impactar no produto retirado ou excluir este serviço do produto retirado?
          <br /><b>Retirado: {{ removed.map(itemName).join(' · ') }}</b>
        </div>
        <div v-else-if="step === 'novo'" class="notice" :class="changed ? 'success' : 'warning'">
          <strong>{{ changed ? 'Alteração identificada' : 'Altere antes de salvar' }}</strong><br />
          {{ changed ? 'O novo serviço será criado com esta alteração e o serviço atual continuará nos produtos retirados.' : 'Para gerar um novo serviço, altere o nome da operação, o setor, o subsetor ou a etapa. O serviço atual continuará atendendo os produtos retirados.' }}
        </div>
        <div v-else-if="step === 'excluir'" class="notice warning">
          <strong>Serviço em uso</strong><br />
          {{ original.length ? `Este serviço será excluído dos ${original.length} ${original.length === 1 ? 'produto' : 'produtos'} em que é utilizado:` : 'Este serviço ainda não está vinculado a nenhum produto.' }}
          <br v-if="original.length" /><b v-if="original.length">{{ original.map(itemName).join(' · ') }}</b>
        </div>
        <div v-else-if="step === 'excluir-final'" class="notice danger">
          <strong>Confirmar exclusão</strong><br />
          O serviço será removido definitivamente do roteiro de produção e do vínculo com esses produtos. Esta ação não pode ser desfeita.
        </div>
        <div class="confirm-actions">
          <button class="button secondary" type="button" @click="step = step === 'novo' ? 'produtos' : step === 'excluir-final' ? 'excluir' : ''">Voltar</button>
          <button v-if="step === 'confirmar'" class="button" type="button" @click="save()">Confirmar</button>
          <template v-if="step === 'produtos'">
            <button class="button secondary danger-text" type="button" @click="save('excluir')"><Trash2 :size="14" /> Excluir do produto retirado</button>
            <button class="button" type="button" @click="step = 'novo'"><Copy :size="14" /> Gerar novo serviço</button>
          </template>
          <button v-if="step === 'novo'" class="button" type="button" :disabled="!changed" @click="save('novo')">Criar novo serviço</button>
          <button v-if="step === 'excluir'" class="button secondary danger-text" type="button" @click="step = 'excluir-final'"><Trash2 :size="14" /> Continuar</button>
          <button v-if="step === 'excluir-final'" class="button danger" type="button" @click="remove"><Trash2 :size="14" /> Excluir serviço</button>
        </div>
      </div>
      <template v-else>
        <button v-if="service" class="button ghost danger-text" type="button" @click="step = 'excluir'">Excluir</button>
        <span style="flex:1" />
        <button class="button secondary" type="button" @click="emit('close')">Cancelar</button>
        <button class="button" type="submit" form="service-edit-form" :disabled="!complete">Salvar</button>
      </template>
    </template>
  </BaseModal>
</template>

<style scoped>
.product-pick { max-height: 240px; overflow: auto; margin: 6px 0; }
.confirm-block { width: 100%; display: grid; gap: 8px; }
.confirm-block .notice { margin: 0; }
.confirm-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.danger-text { color: #B03A3A; }
</style>
