<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Pencil, Plus, Search, Trash2 } from 'lucide-vue-next'
import BaseModal from '../../components/BaseModal.vue'
import { ATTRIBUTE_KINDS, ATTRIBUTE_KIND_LABEL, attributeCatalog, canEdit, classLabel, type CatalogAttribute } from '../../domain/catalog'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import type { AttributeKind } from '../../types/domain'
import ProductClassesView from '../products/ProductClassesView.vue'

const store = useErpStore()
const ui = useUiStore()
const editable = computed(() => canEdit(ui.role, 'nucleo'))
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const query = ref('')
const attributes = computed(() => attributeCatalog(store.state))
const listed = computed(() => {
  const terms = normalized(query.value).trim().split(/\s+/).filter(Boolean)
  if (!terms.length) return attributes.value
  return attributes.value.filter(entry => {
    const text = normalized([entry.label, ATTRIBUTE_KIND_LABEL[entry.kind], ...(entry.options ?? []), ...entry.classIds.map(id => classLabel(store.state, id))].join(' '))
    return terms.every(term => text.includes(term))
  })
})

const editing = ref<string | 'new' | ''>('')
const confirmRemove = ref(false)
const classQuery = ref('')
const form = reactive({ label: '', kind: 'Texto' as AttributeKind, options: '', unit: '', required: false, variantAxis: false, classIds: [] as string[] })
const classChoices = computed(() => store.state.itemClasses
  .map(entry => ({ id: entry.id, label: classLabel(store.state, entry.id) }))
  .filter(entry => !classQuery.value.trim() || normalized(entry.label).includes(normalized(classQuery.value.trim())))
  .sort((a, b) => a.label.localeCompare(b.label)))

function open(entry?: CatalogAttribute) {
  editing.value = entry?.key ?? 'new'
  confirmRemove.value = false
  classQuery.value = ''
  Object.assign(form, entry
    ? { label: entry.label, kind: entry.kind, options: (entry.options ?? []).join(', '), unit: entry.unit ?? '', required: entry.required, variantAxis: !!entry.variantAxis, classIds: [...entry.classIds] }
    : { label: '', kind: 'Texto', options: '', unit: '', required: false, variantAxis: false, classIds: [] })
}
function toggleClass(id: string) {
  form.classIds = form.classIds.includes(id) ? form.classIds.filter(entry => entry !== id) : [...form.classIds, id]
}
function save() {
  const saved = store.saveAttributeDefinition({
    key: editing.value === 'new' ? undefined : editing.value, label: form.label, kind: form.kind, options: form.options.split(','),
    unit: form.unit, required: form.required, variantAxis: form.variantAxis, classIds: form.classIds,
  })
  if (saved !== undefined) editing.value = ''
}
function remove() {
  if (editing.value && editing.value !== 'new' && store.removeAttributeDefinition(editing.value) !== undefined) editing.value = ''
}
</script>

<template>
  <ProductClassesView />

  <article class="card" style="margin-top:16px" data-tour="attribute-catalog">
    <div class="section-head">
      <div><h2>Atributos <span class="status neutral">{{ attributes.length }}</span></h2><p>Os campos que o produto preenche. Cada atributo vale para as classes marcadas e para as de baixo delas.</p></div>
      <button class="button small" :disabled="!editable" @click="open()"><Plus :size="13" /> Novo atributo</button>
    </div>
    <div class="filter-row" style="margin-bottom:10px">
      <label class="search-inline grow"><Search :size="14" /><input v-model="query" placeholder="Buscar por atributo, opção ou classe" /></label>
    </div>
    <div class="table-scroll">
      <table class="dense">
        <thead><tr><th>Atributo</th><th>Tipo</th><th>Opções</th><th>Classes</th><th /></tr></thead>
        <tbody>
          <tr v-for="entry in listed" :key="entry.key" class="clickable" @click="open(entry)">
            <td><b>{{ entry.label }}</b><span v-if="entry.required" class="required-mark" title="Obrigatório para publicar">*</span><small v-if="entry.variantAxis" class="cell-sub">eixo de grade</small></td>
            <td>{{ ATTRIBUTE_KIND_LABEL[entry.kind] }}{{ entry.unit ? ` · ${entry.unit}` : '' }}</td>
            <td>
              <span v-if="entry.kind === 'Booleano'" class="cell-sub">Sim · Não</span>
              <span v-for="option in (entry.options ?? []).slice(0, 4)" v-else :key="option" class="status neutral" style="margin:0 4px 2px 0">{{ option }}</span>
              <span v-if="(entry.options?.length ?? 0) > 4" class="cell-sub">+{{ entry.options!.length - 4 }}</span>
              <span v-if="entry.kind !== 'Booleano' && !entry.options?.length" class="cell-sub">—</span>
            </td>
            <td><span v-for="id in entry.classIds" :key="id" class="status info" style="margin:0 4px 2px 0" :title="classLabel(store.state, id)">{{ store.state.itemClasses.find(node => node.id === id)?.name }}</span></td>
            <td class="num"><button class="icon-plain" title="Editar" :disabled="!editable" @click.stop="open(entry)"><Pencil :size="14" /></button></td>
          </tr>
          <tr v-if="!listed.length"><td colspan="5" class="empty-note">{{ attributes.length ? `Nenhum atributo encontrado para "${query}".` : 'Nenhum atributo cadastrado.' }}</td></tr>
        </tbody>
      </table>
    </div>
  </article>

  <BaseModal :open="editing !== ''" :title="editing === 'new' ? 'Novo atributo' : 'Editar atributo'" width="640px" @close="editing = ''">
    <form id="attribute-form" @submit.prevent="save">
      <fieldset class="layer" :disabled="!editable">
        <div class="form-grid">
          <div class="field"><label>Atributo</label><input v-model="form.label" required :disabled="editing !== 'new'" /><small v-if="editing !== 'new'">O nome é a chave dos valores já gravados e da grade: não muda.</small></div>
          <div class="field"><label>Tipo</label><select v-model="form.kind"><option v-for="kind in ATTRIBUTE_KINDS" :key="kind" :value="kind">{{ ATTRIBUTE_KIND_LABEL[kind] }}</option></select></div>
          <div v-if="form.kind === 'Lista'" class="field wide"><label>Opções (separadas por vírgula)</label><input v-model="form.options" placeholder="Preto, Cinza, Azul" /><small>Seleção exige ao menos uma opção.</small></div>
          <div v-if="form.kind === 'Número'" class="field"><label>Unidade</label><input v-model="form.unit" placeholder="g, mm, m…" /></div>
        </div>
        <label class="check-line"><input v-model="form.required" type="checkbox" /> Obrigatório para publicar o produto</label>
        <label v-if="form.kind === 'Lista'" class="check-line"><input v-model="form.variantAxis" type="checkbox" /> Pode ser eixo da grade de variantes</label>
        <div class="field" style="margin-top:10px">
          <label>Classes <small class="cell-sub">{{ form.classIds.length }} marcada(s)</small></label>
          <input v-model="classQuery" class="filter" placeholder="Buscar classe" />
          <div class="check-list">
            <label v-for="choice in classChoices" :key="choice.id" class="check-line"><input type="checkbox" :checked="form.classIds.includes(choice.id)" @change="toggleClass(choice.id)" /> {{ choice.label }}</label>
          </div>
          <small>Desmarcar uma classe tira o atributo dela. Se algum produto já tem valor, o sistema recusa.</small>
        </div>
      </fieldset>
    </form>
    <div v-if="confirmRemove" class="notice danger" style="margin-top:12px">
      <strong>Confirmar exclusão</strong><br />O atributo sai de todas as classes. Se algum produto já tem valor nele, o sistema recusa.
    </div>
    <template #footer>
      <button v-if="editing !== 'new' && editable && !confirmRemove" class="button ghost" type="button" @click="confirmRemove = true"><Trash2 :size="14" /> Excluir</button>
      <button v-if="confirmRemove" class="button danger" type="button" @click="remove"><Trash2 :size="14" /> Excluir atributo</button>
      <span style="flex:1" />
      <button class="button secondary" type="button" @click="confirmRemove ? confirmRemove = false : editing = ''">{{ confirmRemove ? 'Voltar' : 'Cancelar' }}</button>
      <button v-if="editable && !confirmRemove" class="button" type="submit" form="attribute-form">Salvar</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.check-list { max-height: 220px; overflow: auto; border: 1px solid var(--border); border-radius: 10px; padding: 6px 10px; margin: 6px 0; }
</style>
