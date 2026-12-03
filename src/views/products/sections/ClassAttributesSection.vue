<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Link2, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { ATTRIBUTE_KINDS, ATTRIBUTE_KIND_LABEL, attributeCatalog, canEdit, classAttributes, type AttributeInput } from '../../../domain/catalog'
import { useErpStore } from '../../../stores/erp'
import { useUiStore } from '../../../stores/ui'
import type { AttributeDef, AttributeKind } from '../../../types/domain'

const props = defineProps<{ classId: string }>()
const store = useErpStore()
const ui = useUiStore()
const editable = computed(() => canEdit(ui.role, 'nucleo'))
const defs = computed(() => classAttributes(store.state, props.classId))
const editing = ref<string | 'new' | ''>('')
const form = reactive({ label: '', kind: 'Texto' as AttributeKind, options: '', unit: '', required: false, variantAxis: false })
const linkKey = ref('')
watch(() => props.classId, () => { editing.value = ''; linkKey.value = '' })
const nodeName = (id: string) => store.state.itemClasses.find(entry => entry.id === id)?.name ?? ''
/** Atributos de outras classes que esta ainda não tem: o vínculo também é feito por aqui. */
const linkable = computed(() => attributeCatalog(store.state).filter(entry => !defs.value.some(def => def.key === entry.key)))

function edit(def?: AttributeDef) {
  editing.value = def?.key ?? 'new'
  Object.assign(form, def
    ? { label: def.label, kind: def.kind, options: (def.options ?? []).join(', '), unit: def.unit ?? '', required: def.required, variantAxis: !!def.variantAxis }
    : { label: '', kind: 'Texto', options: '', unit: '', required: false, variantAxis: false })
}
function save() {
  const input: AttributeInput = { key: editing.value === 'new' ? undefined : editing.value, label: form.label, kind: form.kind, options: form.options.split(','), unit: form.unit, required: form.required, variantAxis: form.variantAxis }
  if (store.saveClassAttribute(props.classId, input) !== undefined) editing.value = ''
}
function link() {
  const entry = linkable.value.find(candidate => candidate.key === linkKey.value)
  if (!entry) return
  const input: AttributeInput = { key: entry.key, label: entry.label, kind: entry.kind, options: entry.options ?? [], unit: entry.unit ?? '', required: entry.required, variantAxis: !!entry.variantAxis }
  if (store.saveClassAttribute(props.classId, input) !== undefined) linkKey.value = ''
}
</script>

<template>
  <div class="section-head" style="margin-top:18px" data-tour="class-attributes">
    <div><h3 class="drawer-title" style="margin:0">Atributos</h3><p>Valem para os produtos deste nó e de todos os filhos.</p></div>
    <button class="button secondary small" :disabled="!editable" @click="edit()"><Plus :size="13" /> Atributo</button>
  </div>
  <div v-for="def in defs" :key="def.key" class="attr-row">
    <div>
      <strong>{{ def.label }}<span v-if="def.required" class="required-mark">*</span></strong>
      <span class="cell-sub">{{ ATTRIBUTE_KIND_LABEL[def.kind] }}{{ def.unit ? ` em ${def.unit}` : '' }}{{ def.options?.length ? ` · ${def.options.join(', ')}` : '' }}{{ def.variantAxis ? ' · eixo de grade' : '' }}</span>
      <span v-if="def.inherited" class="cell-sub">herdado de {{ nodeName(def.classId) }}</span>
    </div>
    <div v-if="!def.inherited" class="row-actions">
      <button class="button ghost small" title="Editar" :disabled="!editable" @click="edit(def)"><Pencil :size="12" /></button>
      <button class="button ghost small" title="Remover" :disabled="!editable" @click="store.removeClassAttribute(classId, def.key)"><Trash2 :size="12" /></button>
    </div>
  </div>
  <p v-if="!defs.length" class="empty-note">Sem atributos. Crie os que a engenharia e o comercial precisam filtrar e comparar (ex.: modelo de device, cor, grau de proteção).</p>
  <form v-if="editable && linkable.length" class="filter-row" style="margin-top:8px" @submit.prevent="link">
    <select v-model="linkKey" class="filter grow" aria-label="Vincular atributo existente">
      <option value="">Vincular atributo existente…</option>
      <option v-for="entry in linkable" :key="entry.key" :value="entry.key">{{ entry.label }} · {{ ATTRIBUTE_KIND_LABEL[entry.kind] }}</option>
    </select>
    <button class="button secondary small" type="submit" :disabled="!linkKey"><Link2 :size="13" /> Vincular</button>
  </form>
  <form v-if="editing" class="card" style="margin-top:10px;background:#F8FAFC" @submit.prevent="save">
    <fieldset class="layer" :disabled="!editable">
      <div class="form-grid">
        <div class="field"><label>Nome</label><input v-model="form.label" required :disabled="editing !== 'new'" /></div>
        <div class="field"><label>Tipo</label><select v-model="form.kind"><option v-for="kind in ATTRIBUTE_KINDS" :key="kind" :value="kind">{{ ATTRIBUTE_KIND_LABEL[kind] }}</option></select></div>
        <div v-if="form.kind === 'Lista'" class="field wide"><label>Opções (separadas por vírgula)</label><input v-model="form.options" /><small>Ao menos uma opção.</small></div>
        <div v-if="form.kind === 'Número'" class="field"><label>Unidade</label><input v-model="form.unit" placeholder="g, mm, m…" /></div>
        <div v-if="form.kind === 'Booleano'" class="field"><label>Respostas</label><input value="Sim ou Não" disabled /></div>
      </div>
      <label class="check-line"><input v-model="form.required" type="checkbox" /> Obrigatório para publicar o produto</label>
      <label v-if="form.kind === 'Lista'" class="check-line"><input v-model="form.variantAxis" type="checkbox" /> Pode ser eixo da grade de variantes</label>
      <div class="filter-row" style="margin-top:8px">
        <button class="button small" type="submit">Salvar atributo</button>
        <button class="button ghost small" type="button" @click="editing = ''">Cancelar</button>
      </div>
    </fieldset>
  </form>
</template>
