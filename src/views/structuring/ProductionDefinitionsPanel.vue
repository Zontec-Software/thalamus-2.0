<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Pencil, Plus, Trash2 } from 'lucide-vue-next'
import BaseModal from '../../components/BaseModal.vue'
import { definitionRemovalPlan, type DefinitionKind, type RemovalPlan } from '../../domain/productionDefinitions'
import { serviceLabel } from '../../domain/services'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'

const store = useErpStore()
const ui = useUiStore()
const editable = computed(() => store.can('produtos.manufatura.gerir'))
const byName = <T extends { name: string }>(list: T[]) => [...list].sort((a, b) => a.name.localeCompare(b.name))
const sectors = computed(() => byName(store.state.productionSectors.filter(entry => entry.tenantId === ui.activeTenantId)))
const subsectors = computed(() => byName(store.state.productionSubsectors.filter(entry => entry.tenantId === ui.activeTenantId)))
const stages = computed(() => byName(store.state.productionStages.filter(entry => entry.tenantId === ui.activeTenantId)))
const liveServices = computed(() => store.state.services.filter(entry => !entry.deletedAt && entry.tenantId === ui.activeTenantId))
const sectorName = (id?: string) => store.state.productionSectors.find(entry => entry.id === id)?.name ?? 'sem setor'
const count = (kind: DefinitionKind, id: string) => liveServices.value.filter(entry => (kind === 'setor' ? entry.productionSectorId : kind === 'subsetor' ? entry.productionSubsectorId : entry.productionStageId) === id).length

const columns = computed<{ kind: DefinitionKind; label: string; rows: { id: string; name: string; sub: string }[] }[]>(() => [
  { kind: 'setor', label: 'Setores', rows: sectors.value.map(entry => ({ id: entry.id, name: entry.name, sub: `${subsectors.value.filter(item => item.sectorId === entry.id).length} subsetor(es)` })) },
  { kind: 'subsetor', label: 'Subsetores', rows: subsectors.value.map(entry => ({ id: entry.id, name: entry.name, sub: sectorName(entry.sectorId) })) },
  { kind: 'etapa', label: 'Etapas', rows: stages.value.map(entry => ({ id: entry.id, name: entry.name, sub: `${count('etapa', entry.id)} serviço(s)` })) },
])

const TITLES: Record<DefinitionKind, string> = { setor: 'Setor', subsetor: 'Subsetor', etapa: 'Etapa' }
const dialog = reactive({ open: false, kind: 'setor' as DefinitionKind, id: '' as string, name: '', sectorId: '', subsectorIds: [] as string[] })
const plan = ref<RemovalPlan | null>(null)

function open(kind: DefinitionKind, id?: string) {
  plan.value = null
  const sector = kind === 'setor' && id ? store.state.productionSectors.find(entry => entry.id === id) : undefined
  const subsector = kind === 'subsetor' && id ? store.state.productionSubsectors.find(entry => entry.id === id) : undefined
  const stage = kind === 'etapa' && id ? store.state.productionStages.find(entry => entry.id === id) : undefined
  Object.assign(dialog, {
    open: true, kind, id: id ?? '', name: sector?.name ?? subsector?.name ?? stage?.name ?? '',
    sectorId: subsector?.sectorId ?? '', subsectorIds: id && kind === 'setor' ? store.state.productionSubsectors.filter(entry => entry.sectorId === id).map(entry => entry.id) : [],
  })
}
function toggleSubsector(id: string) {
  dialog.subsectorIds = dialog.subsectorIds.includes(id) ? dialog.subsectorIds.filter(entry => entry !== id) : [...dialog.subsectorIds, id]
}
function save() {
  const id = dialog.id || undefined
  const saved = dialog.kind === 'setor' ? store.saveProductionSector(id, dialog.name, dialog.subsectorIds)
    : dialog.kind === 'subsetor' ? store.saveProductionSubsector(id, dialog.name, dialog.sectorId)
      : store.saveProductionStage(id, dialog.name)
  if (saved !== undefined) dialog.open = false
}
function askRemove() {
  plan.value = definitionRemovalPlan(store.state, dialog.kind, dialog.id)
}
function remove() {
  if (store.removeProductionDefinition(dialog.kind, dialog.id) !== undefined) {
    dialog.open = false
    plan.value = null
  }
}
</script>

<template>
  <article class="card" data-tour="production-definitions">
    <div class="section-head">
      <div><h2>Definições de produção</h2><p>Setor › subsetor › etapa posicionam cada serviço. Não são os setores de Pessoas nem os postos de trabalho.</p></div>
    </div>
    <div class="definition-columns">
      <section v-for="column in columns" :key="column.kind" class="definition-column">
        <header>
          <strong>{{ column.label }} <span class="status neutral">{{ column.rows.length }}</span></strong>
          <button class="button secondary small" :disabled="!editable" @click="open(column.kind)"><Plus :size="13" /> Novo</button>
        </header>
        <button v-for="row in column.rows" :key="row.id" type="button" class="definition-row" @click="open(column.kind, row.id)">
          <span><b>{{ row.name }}</b><small class="cell-sub">{{ row.sub }}</small></span>
          <Pencil :size="13" />
        </button>
        <p v-if="!column.rows.length" class="empty-note">Nenhum cadastro.</p>
      </section>
    </div>
  </article>

  <BaseModal :open="dialog.open" :title="`${dialog.id ? 'Editar' : 'Novo'} ${TITLES[dialog.kind].toLowerCase()}`" width="560px" @close="dialog.open = false">
    <form id="definition-form" @submit.prevent="save">
      <fieldset class="layer" :disabled="!editable">
        <div class="field"><label>Nome</label><input v-model="dialog.name" required /><small>Nome repetido é recusado, sem diferença de acento ou maiúscula.</small></div>
        <div v-if="dialog.kind === 'subsetor'" class="field">
          <label>Setor</label>
          <select v-model="dialog.sectorId" required><option value="" disabled>Selecione</option><option v-for="sector in sectors" :key="sector.id" :value="sector.id">{{ sector.name }}</option></select>
          <small>O subsetor pertence a um setor só. Mudar de setor leva os serviços dele junto.</small>
        </div>
        <div v-if="dialog.kind === 'setor'" class="field">
          <label>Subsetores <small class="cell-sub">{{ dialog.subsectorIds.length }} marcado(s)</small></label>
          <div class="check-list">
            <label v-for="subsector in subsectors" :key="subsector.id" class="check-line">
              <input type="checkbox" :checked="dialog.subsectorIds.includes(subsector.id)" @change="toggleSubsector(subsector.id)" />
              {{ subsector.name }} <small class="cell-sub">{{ subsector.sectorId && subsector.sectorId !== dialog.id ? `hoje em ${sectorName(subsector.sectorId)}` : '' }}</small>
            </label>
          </div>
          <small>Marcar traz o subsetor para este setor. Desmarcar só vale para subsetor sem serviço.</small>
        </div>
      </fieldset>
    </form>
    <div v-if="plan" class="notice" :class="plan.blocking.length ? 'warning' : 'danger'" style="margin-top:12px">
      <template v-if="plan.blocking.length">
        <strong>Não dá para remover agora</strong><br />
        {{ plan.blocking.length }} serviço(s) seguem em uso. Troque {{ dialog.kind === 'etapa' ? 'a etapa' : `o ${dialog.kind}` }} desses serviços antes:
        <ul style="margin:6px 0 0 16px">
          <li v-for="entry in plan.blocking.slice(0, 6)" :key="entry.service.id">{{ serviceLabel(entry.service) }} · {{ entry.reason }}</li>
        </ul>
      </template>
      <template v-else>
        <strong>Confirmar exclusão</strong><br />
        {{ plan.name }} sai do cadastro{{ plan.subsectors.length ? ` com ${plan.subsectors.length} subsetor(es) (${plan.subsectors.map(entry => entry.name).join(', ')})` : '' }}{{ plan.services.length ? ` e ${plan.services.length} serviço(s) sem uso (${plan.services.map(serviceLabel).join(', ')})` : '' }}. Esta ação não pode ser desfeita.
      </template>
    </div>
    <template #footer>
      <button v-if="dialog.id && editable && !plan" class="button ghost" type="button" @click="askRemove"><Trash2 :size="14" /> Remover</button>
      <button v-if="plan && !plan.blocking.length" class="button danger" type="button" @click="remove"><Trash2 :size="14" /> Remover {{ TITLES[dialog.kind].toLowerCase() }}</button>
      <span style="flex:1" />
      <button class="button secondary" type="button" @click="plan ? plan = null : dialog.open = false">{{ plan ? 'Voltar' : 'Cancelar' }}</button>
      <button v-if="editable && !plan" class="button" type="submit" form="definition-form">Salvar</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.definition-columns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.definition-column { border: 1px solid var(--border); border-radius: 12px; padding: 10px; display: grid; gap: 6px; align-content: start; }
.definition-column header { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 4px; }
.definition-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; text-align: left; border: 1px solid transparent; background: #F5F8FB; border-radius: 9px; padding: 7px 10px; color: inherit; cursor: pointer; }
.definition-row:hover { border-color: #C9DCEF; background: #EEF5FC; }
.definition-row small { display: block; }
.check-list { max-height: 220px; overflow: auto; border: 1px solid var(--border); border-radius: 10px; padding: 6px 10px; margin: 6px 0; }
@media (max-width: 900px) { .definition-columns { grid-template-columns: 1fr; } }
</style>
