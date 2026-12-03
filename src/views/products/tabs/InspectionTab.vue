<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-vue-next'
import { catalogOf } from '../../../domain/catalog'
import { INSTRUCTION_IMAGE_LIMIT, type InstructionStepInput } from '../../../domain/services'
import { useErpStore } from '../../../stores/erp'
import { useUiStore } from '../../../stores/ui'
import type { Item } from '../../../types/domain'
import { readOnly } from '../shared'

/** Parâmetros de inspeção do produto: passos com texto e imagens. A Qualidade lê os da versão publicada. */
const props = defineProps<{ item: Item }>()
const store = useErpStore()
const ui = useUiStore()
const steps = computed(() => catalogOf(props.item).inspectionSteps)
const locked = computed(() => readOnly(props.item, ui.role, 'manufatura'))
const editing = ref(false)
const draft = ref<InstructionStepInput[]>([])
watch(() => props.item.id, () => { editing.value = false })

function start() {
  draft.value = steps.value.length ? steps.value.map(step => ({ text: step.text, images: step.images.map(image => ({ ...image })) })) : [{ text: '', images: [] }]
  editing.value = true
}
function move(index: number, delta: number) {
  const target = index + delta
  if (target < 0 || target >= draft.value.length) return
  const list = [...draft.value]
  ;[list[index], list[target]] = [list[target], list[index]]
  draft.value = list
}
function addImages(index: number, event: Event) {
  const input = event.target as HTMLInputElement
  for (const file of Array.from(input.files ?? [])) {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined
      if (dataUrl && dataUrl.length > INSTRUCTION_IMAGE_LIMIT) {
        ui.notify('error', `A imagem ${file.name} passa do limite de 1 MB da demonstração`)
        return
      }
      draft.value[index].images.push({ name: file.name, dataUrl })
    }
    reader.readAsDataURL(file)
  }
  input.value = ''
}
function save() {
  if (store.saveInspectionSteps(props.item.id, draft.value) !== undefined) editing.value = false
}
</script>

<template>
  <div data-tour="product-inspection">
    <div class="section-head" style="padding:0;margin-bottom:10px">
      <p class="cell-sub" style="margin:0">O que a Qualidade confere neste produto. Muda na criação ou na revisão e passa a valer na publicação.</p>
      <button v-if="!locked && !editing" class="button secondary small" type="button" @click="start"><Pencil :size="13" /> {{ steps.length ? 'Editar parâmetros' : 'Escrever parâmetros' }}</button>
    </div>

    <template v-if="!editing">
      <ol v-if="steps.length" class="inspection-steps">
        <li v-for="(step, index) in steps" :key="step.id">
          <span class="step-number">{{ index + 1 }}</span>
          <div>
            <p>{{ step.text }}</p>
            <div v-if="step.images.length" class="step-images">
              <figure v-for="image in step.images" :key="image.id">
                <img v-if="image.dataUrl" :src="image.dataUrl" :alt="image.name" />
                <div v-else class="image-placeholder"><ImagePlus :size="18" /></div>
                <figcaption>{{ image.name }}</figcaption>
              </figure>
            </div>
          </div>
        </li>
      </ol>
      <p v-else class="empty-note">Sem parâmetros de inspeção. A Qualidade inspeciona sem roteiro próprio deste produto.</p>
    </template>

    <form v-else @submit.prevent="save">
      <ol class="inspection-steps editing">
        <li v-for="(step, index) in draft" :key="index">
          <span class="step-number">{{ index + 1 }}</span>
          <div>
            <textarea v-model="step.text" rows="2" :placeholder="`O que conferir no passo ${index + 1}`"></textarea>
            <div class="step-images">
              <figure v-for="(image, position) in step.images" :key="position">
                <img v-if="image.dataUrl" :src="image.dataUrl" :alt="image.name" />
                <div v-else class="image-placeholder"><ImagePlus :size="18" /></div>
                <figcaption>{{ image.name }}</figcaption>
                <button class="icon-plain remove" type="button" title="Tirar imagem" @click="step.images.splice(position, 1)"><X :size="12" /></button>
              </figure>
              <label class="image-add" title="Anexar imagem"><ImagePlus :size="16" /><span>Imagem</span><input type="file" accept="image/*" multiple hidden @change="addImages(index, $event)" /></label>
            </div>
          </div>
          <div class="row-actions">
            <button class="icon-plain" type="button" title="Subir" :disabled="index === 0" @click="move(index, -1)"><ArrowUp :size="14" /></button>
            <button class="icon-plain" type="button" title="Descer" :disabled="index === draft.length - 1" @click="move(index, 1)"><ArrowDown :size="14" /></button>
            <button class="icon-plain" type="button" title="Remover passo" @click="draft.splice(index, 1)"><Trash2 :size="14" /></button>
          </div>
        </li>
      </ol>
      <button class="button ghost small" type="button" @click="draft.push({ text: '', images: [] })"><Plus :size="13" /> Adicionar passo</button>
      <p class="cell-sub" style="margin-top:6px">Nesta demonstração a imagem fica gravada no navegador, até 1 MB cada.</p>
      <div class="drawer-actions">
        <button class="button" type="submit">Salvar parâmetros</button>
        <button class="button secondary" type="button" @click="editing = false">Cancelar</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.inspection-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.inspection-steps li { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; gap: 10px; align-items: start; border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; }
.inspection-steps:not(.editing) li { grid-template-columns: 30px minmax(0, 1fr); }
.inspection-steps p { margin: 4px 0 0; white-space: pre-wrap; }
.inspection-steps textarea { width: 100%; }
.step-number { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--surface-chip); color: var(--navy); font-weight: 700; font-size: 12.5px; }
.step-images { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.step-images figure { position: relative; margin: 0; width: 110px; }
.step-images img, .image-placeholder { width: 110px; height: 76px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border); background: #F2F6FA; display: grid; place-items: center; color: var(--muted); }
.step-images figcaption { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.step-images .remove { position: absolute; top: 2px; right: 2px; background: #fff; }
.image-add { width: 110px; height: 76px; border: 1px dashed #B9CBE0; border-radius: 8px; display: grid; place-items: center; align-content: center; gap: 2px; color: var(--muted); font-size: 11.5px; cursor: pointer; }
</style>
