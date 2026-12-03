<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-vue-next'
import { INSTRUCTION_IMAGE_LIMIT, currentInstruction, instructionSteps, type InstructionStepInput } from '../../domain/services'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import type { ServiceCatalogItem } from '../../types/domain'

const props = defineProps<{ service: ServiceCatalogItem; editable: boolean }>()
const store = useErpStore()
const ui = useUiStore()
const editing = ref(false)
const draft = ref<InstructionStepInput[]>([])
const steps = computed(() => instructionSteps(props.service))
const latest = computed(() => currentInstruction(props.service))

function start() {
  draft.value = steps.value.length
    ? steps.value.map(step => ({ text: step.text, images: step.images.map(image => ({ ...image })) }))
    : [{ text: '', images: [] }]
  editing.value = true
}
watch(() => props.service.id, () => { editing.value = false })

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
  if (store.saveServiceInstructionSteps(props.service.id, draft.value) !== undefined) editing.value = false
}
</script>

<template>
  <div data-tour="service-instruction">
    <div class="section-head" style="padding:0;margin-bottom:10px">
      <div>
        <h3 class="partner-h" style="margin:0">Instrução técnica</h3>
        <p class="cell-sub">{{ latest ? `Versão ${latest.version} · ${latest.author}` : 'Sem instrução gravada.' }} Cada gravação vira uma versão nova; os produtos recebem a mudança pela versão em rascunho.</p>
      </div>
      <button v-if="editable && !editing" class="button secondary small" type="button" @click="start"><Pencil :size="13" /> {{ steps.length ? 'Editar instrução' : 'Escrever instrução' }}</button>
    </div>

    <template v-if="!editing">
      <ol v-if="steps.length" class="instruction-steps">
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
      <p v-else class="notice warning">Este serviço ainda não tem instrução técnica. Quem executa a operação no tablet fica sem o passo a passo.</p>
    </template>

    <form v-else @submit.prevent="save">
      <ol class="instruction-steps editing">
        <li v-for="(step, index) in draft" :key="index">
          <span class="step-number">{{ index + 1 }}</span>
          <div>
            <textarea v-model="step.text" rows="2" :placeholder="`O que fazer na etapa ${index + 1}`"></textarea>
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
            <button class="icon-plain" type="button" title="Remover etapa" @click="draft.splice(index, 1)"><Trash2 :size="14" /></button>
          </div>
        </li>
      </ol>
      <button class="button ghost small" type="button" @click="draft.push({ text: '', images: [] })"><Plus :size="13" /> Adicionar etapa</button>
      <p class="cell-sub" style="margin-top:6px">Nesta demonstração a imagem fica gravada no navegador, até 1 MB cada.</p>
      <div class="drawer-actions">
        <button class="button" type="submit">Salvar instrução</button>
        <button class="button secondary" type="button" @click="editing = false">Cancelar</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.instruction-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.instruction-steps li { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; gap: 10px; align-items: start; border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; }
.instruction-steps:not(.editing) li { grid-template-columns: 30px minmax(0, 1fr); }
.instruction-steps p { margin: 4px 0 0; white-space: pre-wrap; }
.instruction-steps textarea { width: 100%; }
.step-number { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--surface-chip); color: var(--navy); font-weight: 700; font-size: 12.5px; }
.step-images { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.step-images figure { position: relative; margin: 0; width: 110px; }
.step-images img, .image-placeholder { width: 110px; height: 76px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border); background: #F2F6FA; display: grid; place-items: center; color: var(--muted); }
.step-images figcaption { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.step-images .remove { position: absolute; top: 2px; right: 2px; background: #fff; }
.image-add { width: 110px; height: 76px; border: 1px dashed #B9CBE0; border-radius: 8px; display: grid; place-items: center; align-content: center; gap: 2px; color: var(--muted); font-size: 11.5px; cursor: pointer; }
</style>
