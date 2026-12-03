<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { AlertTriangle, ArrowDown, ArrowUp, BookOpen, Copy, ImagePlus, Plus, Search, Trash2 } from 'lucide-vue-next'
import BaseModal from '../../../components/BaseModal.vue'
import { catalogOf, isInjected, isTooling } from '../../../domain/catalog'
import { moldMinutesPerPiece } from '../../../domain/engineering'
import { definitionName } from '../../../domain/productionDefinitions'
import { resourceIsOpen, resourceOffered } from '../../../domain/resources'
import { instructionLines, instructionSteps, minutesFromSeconds, serviceLabel as labelOf } from '../../../domain/services'
import { useErpStore } from '../../../stores/erp'
import { useUiStore } from '../../../stores/ui'
import type { InstructionStep, Item, ProductRevision, RouteStep, ServiceCatalogItem } from '../../../types/domain'
import { fmtNumber } from '../../../utils/format'
import { readOnly } from '../shared'

const props = defineProps<{ item: Item; revision: ProductRevision }>()
const store = useErpStore()
const ui = useUiStore()
const isDraft = computed(() => props.revision.status === 'Rascunho')
const disabled = computed(() => !isDraft.value || readOnly(props.item, ui.role, 'manufatura'))
const steps = computed(() => props.revision.routing ?? props.item.routing ?? [])
const perUnit = computed(() => steps.value.reduce((sum, step) => sum + step.minutesPerUnit, 0))
const totalSeconds = computed(() => Math.round(perUnit.value * 60))
const setup = computed(() => steps.value.reduce((sum, step) => sum + (step.setupMinutes ?? 0), 0))
const editing = ref<string | 'new' | ''>('')
const form = reactive({ name: '', resourceId: '', minutesPerUnit: 1, setupMinutes: 0, crew: 1, toolId: '', firstPiece: false, instructions: '', serviceId: '' })
const copyFrom = ref('')
const picking = ref(false)
const pickQuery = ref('')
const reading = ref<RouteStep | null>(null)
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const tools = computed(() => store.state.items.filter(entry => isTooling(entry) && !catalogOf(entry).deletedAt))
const compatibleTools = computed(() => tools.value.filter(tool => catalogOf(tool).tooling!.compatibleResourceIds.includes(form.resourceId)))
const chosenTool = computed(() => tools.value.find(tool => tool.id === form.toolId))
const moldTime = computed(() => {
  const tooling = chosenTool.value ? catalogOf(chosenTool.value).tooling : undefined
  return tooling?.kind === 'Molde' ? moldMinutesPerPiece(tooling) : undefined
})
const sources = computed(() => store.state.items.filter(entry => entry.id !== props.item.id && entry.routing?.length && !catalogOf(entry).deletedAt).sort((a, b) => a.code.localeCompare(b.code)))
const toolCode = (id?: string) => id ? store.state.items.find(entry => entry.id === id)?.code ?? id : ''
const postos = computed(() => store.state.resources.filter(resource => resourceOffered(resource, ui.activeTenantId, [form.resourceId])))
const serviceOf = (id?: string) => id ? store.state.services.find(entry => entry.id === id) : undefined
const routingServices = computed(() => store.state.services.filter(entry => entry.usableInRouting && !entry.deletedAt && (entry.status === 'Ativo' || entry.id === form.serviceId)))
const chosenService = computed(() => serviceOf(form.serviceId))
const pathOf = (service?: ServiceCatalogItem) => ({
  sector: definitionName(store.state, 'setor', service?.productionSectorId),
  subsector: definitionName(store.state, 'subsetor', service?.productionSubsectorId),
  stage: definitionName(store.state, 'etapa', service?.productionStageId),
})
const pickable = computed(() => store.state.services
  .filter(entry => entry.usableInRouting && !entry.deletedAt && entry.status === 'Ativo' && entry.tenantId === ui.activeTenantId)
  .map(entry => ({ entry, path: pathOf(entry) }))
  .filter(({ entry, path }) => {
    const terms = normalized(pickQuery.value).trim().split(/\s+/).filter(Boolean)
    const text = normalized(`${labelOf(entry)} ${entry.code} ${path.sector} ${path.subsector} ${path.stage}`)
    return terms.every(term => text.includes(term))
  })
  .sort((a, b) => `${a.path.sector}${a.path.subsector}${a.path.stage}${labelOf(a.entry)}`.localeCompare(`${b.path.sector}${b.path.subsector}${b.path.stage}${labelOf(b.entry)}`)))
const modalTitle = computed(() => editing.value === 'new' ? 'Operação livre' : form.name || 'Operação')
const stepSeconds = (step: RouteStep) => Math.round(step.minutesPerUnit * 60)

/** Passos da instrução que a operação guardou: com imagens, quando a versão gravada ainda é a do serviço. */
function readingSteps(step: RouteStep): InstructionStep[] {
  const service = serviceOf(step.serviceId)
  if (service && step.serviceInstructionVersion && step.serviceInstructionVersion === service.instructions.at(-1)?.version) return instructionSteps(service)
  return step.instructions.map((text, index) => ({ id: `${step.id}-${index}`, text, images: [] }))
}

function edit(step?: RouteStep) {
  editing.value = step?.id ?? 'new'
  const fallback = store.state.resources.find(entry => entry.tenantId === ui.activeTenantId && resourceIsOpen(entry) && entry.kind === (isInjected(props.item) ? 'Injetora' : 'Montagem'))?.id ?? ''
  Object.assign(form, step
    ? { name: step.name, resourceId: step.resourceId, minutesPerUnit: step.minutesPerUnit, setupMinutes: step.setupMinutes ?? 0, crew: step.crew ?? 1, toolId: step.toolId ?? '', firstPiece: !!step.firstPiece, instructions: step.instructions.join('\n'), serviceId: step.serviceId ?? '' }
    : { name: '', resourceId: fallback, minutesPerUnit: 1, setupMinutes: 0, crew: 1, toolId: '', firstPiece: false, instructions: '', serviceId: '' })
}
function save() {
  const result = store.saveRevisionStep(props.revision.id, {
    id: editing.value === 'new' ? undefined : editing.value, name: form.name, resourceId: form.resourceId, minutesPerUnit: moldTime.value ?? form.minutesPerUnit,
    setupMinutes: form.setupMinutes, crew: form.crew, toolId: form.toolId || undefined, firstPiece: form.firstPiece, serviceId: form.serviceId || undefined, instructions: form.instructions.split('\n'),
  })
  if (result !== undefined) editing.value = ''
}
function addService(service: ServiceCatalogItem) {
  const result = store.saveRevisionStep(props.revision.id, {
    name: labelOf(service), minutesPerUnit: service.standardSeconds ? minutesFromSeconds(service.standardSeconds) : 0,
    setupMinutes: 0, crew: 1, firstPiece: false, serviceId: service.id, instructions: instructionLines(service),
  })
  if (result !== undefined) picking.value = false
}
function copy() {
  if (copyFrom.value && store.copyRoutingFrom(props.revision.id, copyFrom.value) !== undefined) copyFrom.value = ''
}
</script>

<template>
  <div class="routing-head" data-tour="routing">
    <span class="cell-sub">Tempo padrão total do roteiro: <b>{{ totalSeconds }} s</b> · {{ steps.length }} serviço(s) · {{ fmtNumber(perUnit, 2) }} min por unidade · {{ fmtNumber(setup, 0) }} min de preparação por lote</span>
    <div v-if="isDraft" class="filter-row">
      <button class="button ghost small" :disabled="disabled" title="Operação sem serviço do banco" @click="edit()"><Plus :size="13" /> Operação livre</button>
      <button class="button secondary small" :disabled="disabled" data-tour="routing-add-service" @click="picking = true; pickQuery = ''"><Plus :size="13" /> Adicionar serviço</button>
    </div>
  </div>
  <div class="table-scroll">
    <table class="dense">
      <thead><tr><th>#</th><th>Setor</th><th>SubSetor</th><th>Etapa</th><th>Operação</th><th>Instrução técnica</th><th class="num">Tempo padrão (s)</th><th v-if="isDraft && !disabled" /></tr></thead>
      <tbody>
        <tr v-for="(step, index) in steps" :key="step.id" class="clickable" :title="isDraft && !disabled ? 'Editar complementos da operação' : 'Ver operação'" @click="edit(step)">
          <td class="cell-sub">{{ (index + 1) * 10 }}</td>
          <td>{{ pathOf(serviceOf(step.serviceId)).sector }}</td>
          <td>{{ pathOf(serviceOf(step.serviceId)).subsector }}</td>
          <td>{{ pathOf(serviceOf(step.serviceId)).stage }}</td>
          <td>
            <b>{{ step.name }}</b><span v-if="step.firstPiece" class="status info" style="margin-left:6px">1ª peça</span>
            <small class="cell-sub">{{ store.resourceName(step.resourceId) }}<template v-if="step.toolId"> · <RouterLink :to="`/produtos/item/${step.toolId}?aba=ferramental`" class="code" @click.stop>{{ toolCode(step.toolId) }}</RouterLink></template><template v-if="step.setupMinutes"> · prep. {{ step.setupMinutes }} min</template><template v-if="!step.serviceId"> · sem serviço do banco</template></small>
          </td>
          <td @click.stop>
            <button type="button" class="status" :class="step.instructions.length ? 'neutral' : 'warning'" :title="step.instructions.length ? 'Ver instrução técnica' : 'Sem instrução técnica'" @click="reading = step">
              <AlertTriangle v-if="!step.instructions.length" :size="11" /><BookOpen v-else :size="11" /> {{ step.instructions.length ? `${step.instructions.length} passo(s)` : 'Sem instrução' }}{{ step.serviceInstructionVersion ? ` · v${step.serviceInstructionVersion}` : '' }}
            </button>
          </td>
          <td class="num">{{ stepSeconds(step) }}</td>
          <td v-if="isDraft && !disabled" @click.stop>
            <div class="row-actions">
              <button class="icon-plain" title="Subir" :disabled="index === 0" @click="store.moveRevisionStep(revision.id, step.id, -1)"><ArrowUp :size="14" /></button>
              <button class="icon-plain" title="Descer" :disabled="index === steps.length - 1" @click="store.moveRevisionStep(revision.id, step.id, 1)"><ArrowDown :size="14" /></button>
              <button class="icon-plain" title="Remover do roteiro" @click="store.removeRevisionStep(revision.id, step.id)"><Trash2 :size="14" /></button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <p v-if="!steps.length" class="empty-note">Nenhum serviço no roteiro. Os serviços vêm da estruturação da Engenharia.{{ isInjected(item) ? ' Inclua a operação de injeção com o molde.' : ' Sem roteiro, o produto não pode ser planejado nem aprovado pelo PCP.' }}</p>

  <BaseModal :open="picking" title="Adicionar serviço" subtitle="Os serviços vêm de Engenharia › Estruturação › Serviços. O tempo e a instrução seguem o banco." width="760px" @close="picking = false">
    <label class="search-inline"><Search :size="14" /><input v-model="pickQuery" placeholder="Buscar por operação, setor, subsetor ou etapa" /></label>
    <div class="table-scroll" style="max-height:380px;overflow:auto;margin-top:8px">
      <table class="dense">
        <thead><tr><th>Serviço</th><th>Estruturação</th><th class="num">Tempo padrão</th><th /></tr></thead>
        <tbody>
          <tr v-for="{ entry, path } in pickable" :key="entry.id" :class="{ clickable: !!entry.standardSeconds }" @click="entry.standardSeconds && addService(entry)">
            <td><b>{{ labelOf(entry) }}</b><small class="cell-sub code">{{ entry.code }}</small></td>
            <td class="cell-sub">{{ path.sector }} › {{ path.subsector }} › {{ path.stage }}</td>
            <td class="num"><span v-if="entry.standardSeconds">{{ entry.standardSeconds }} s</span><span v-else class="status warning">Sem tempo</span></td>
            <td class="num">
              <button v-if="entry.standardSeconds" class="button secondary small" type="button" @click.stop="addService(entry)">Adicionar</button>
              <RouterLink v-else :to="`/estruturacao/servicos/${entry.id}`" class="cell-sub" @click.stop>Definir tempo</RouterLink>
            </td>
          </tr>
          <tr v-if="!pickable.length"><td colspan="4" class="empty-note">Nenhum serviço de produção ativo{{ pickQuery ? ` para "${pickQuery}"` : '' }}.</td></tr>
        </tbody>
      </table>
    </div>
    <p class="cell-sub" style="margin-top:6px">Serviço sem tempo padrão não entra no roteiro: o planejamento, a OP e o custo usam esse tempo.</p>
  </BaseModal>

  <BaseModal :open="!!reading" :title="reading ? `Instrução técnica · ${reading.name}` : ''" :subtitle="reading?.serviceInstructionVersion ? `Versão ${reading.serviceInstructionVersion} gravada nesta operação` : 'Instrução gravada nesta operação'" width="620px" @close="reading = null">
    <template v-if="reading">
      <ol v-if="readingSteps(reading).length" class="instruction-read">
        <li v-for="(entry, index) in readingSteps(reading)" :key="entry.id">
          <span class="step-number">{{ index + 1 }}</span>
          <div>
            <p>{{ entry.text }}</p>
            <div v-if="entry.images.length" class="step-images">
              <figure v-for="image in entry.images" :key="image.id">
                <img v-if="image.dataUrl" :src="image.dataUrl" :alt="image.name" />
                <div v-else class="image-placeholder"><ImagePlus :size="16" /></div>
                <figcaption>{{ image.name }}</figcaption>
              </figure>
            </div>
          </div>
        </li>
      </ol>
      <p v-else class="empty-note">Esta operação não tem instrução técnica.</p>
      <RouterLink v-if="reading.serviceId" :to="`/estruturacao/servicos/${reading.serviceId}?aba=instrucao`" class="button secondary small" style="margin-top:10px">Abrir no banco de serviços</RouterLink>
    </template>
  </BaseModal>

  <BaseModal :open="editing !== ''" :title="modalTitle" width="720px"
    :subtitle="isDraft ? 'A operação entra na versão em rascunho.' : 'Versão liberada: dá para ler, sem alterar. Para mudar o roteiro, abra uma nova versão.'"
    @close="editing = ''">
    <form id="route-step" @submit.prevent="save">
      <fieldset class="layer" :disabled="disabled">
        <div class="form-grid three">
          <div class="field"><label>Operação</label><input v-model="form.name" :required="!form.serviceId" :disabled="!!chosenService" /><small v-if="chosenService">Segue a operação do serviço.</small></div>
          <div class="field"><label>Serviço do banco</label>
            <select v-model="form.serviceId"><option value="">Nenhum</option><option v-for="service in routingServices" :key="service.id" :value="service.id">{{ labelOf(service) }} · {{ service.code }}{{ service.status === 'Inativo' ? ' · inativo' : '' }}</option></select>
            <small>A operação guarda a versão da instrução deste momento.</small>
          </div>
          <div class="field"><label>Posto de trabalho</label><select v-model="form.resourceId" required @change="form.toolId = ''"><option v-for="resource in postos" :key="resource.id" :value="resource.id">{{ resource.name }}{{ resource.status === 'Inativo' ? ' · inativo' : '' }}</option></select><small>A lista vem de Administração do sistema → Postos e centros de custo. Posto inativo não entra em operação nova.</small></div>
          <div class="field"><label>Ferramental</label>
            <select v-model="form.toolId"><option value="">Nenhum</option><option v-for="tool in compatibleTools" :key="tool.id" :value="tool.id">{{ tool.code }} · {{ tool.name }}</option></select>
            <small>Só aparece o que é compatível com o posto.</small>
          </div>
          <div class="field"><label>Tempo por unidade (min)</label>
            <input v-if="moldTime !== undefined" :value="fmtNumber(moldTime, 4)" disabled />
            <input v-else-if="chosenService?.standardSeconds" :value="`${chosenService.standardSeconds} s`" disabled />
            <input v-else v-model.number="form.minutesPerUnit" type="number" min="0.001" step="0.001" />
            <small v-if="moldTime !== undefined">Calculado: ciclo ÷ cavidades ativas do molde.</small>
            <small v-else-if="chosenService?.standardSeconds">Tempo padrão do banco de serviços.</small>
          </div>
          <div class="field"><label>Preparação por lote (min)</label><input v-model.number="form.setupMinutes" type="number" min="0" step="1" /></div>
          <div class="field"><label>Equipe (pessoas)</label><input v-model.number="form.crew" type="number" min="0" step="1" /><small>0 = máquina sem operador dedicado.</small></div>
          <div class="field wide"><label>Instruções (uma por linha)</label><textarea v-model="form.instructions" rows="4" :disabled="!!chosenService && instructionLines(chosenService).length > 0" /><small v-if="chosenService && instructionLines(chosenService).length">Vêm da instrução técnica do serviço.</small></div>
        </div>
        <label class="check-line"><input v-model="form.firstPiece" type="checkbox" /> Exige liberação da primeira peça pela qualidade</label>
      </fieldset>
    </form>
    <template #footer>
      <button class="button secondary" type="button" @click="editing = ''">{{ disabled ? 'Fechar' : 'Cancelar' }}</button>
      <button v-if="!disabled" class="button" type="submit" form="route-step">{{ editing === 'new' ? 'Incluir operação' : 'Salvar operação' }}</button>
    </template>
  </BaseModal>
  <form v-if="isDraft && !disabled" class="filter-row" style="margin-top:10px" @submit.prevent="copy">
    <fieldset class="layer filter-row" style="flex:1">
      <select v-model="copyFrom" class="filter grow"><option v-for="source in sources" :key="source.id" :value="source.id">{{ source.code }} · {{ source.name }} ({{ source.routing!.length }} op.)</option></select>
      <button class="button secondary small" type="submit" :disabled="!copyFrom"><Copy :size="13" /> Copiar</button>
    </fieldset>
  </form>
  <p v-if="!isDraft" class="cell-sub" style="margin-top:6px">Versão liberada não muda. Para alterar o roteiro, abra uma nova versão: estrutura e roteiro são liberados juntos.</p>
</template>

<style scoped>
button.status { border: 0; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
.instruction-read { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.instruction-read li { display: grid; grid-template-columns: 30px minmax(0, 1fr); gap: 10px; border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; }
.instruction-read p { margin: 3px 0 0; }
.step-number { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--surface-chip); color: var(--navy); font-weight: 700; font-size: 12.5px; }
.step-images { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.step-images figure { margin: 0; width: 110px; }
.step-images img, .image-placeholder { width: 110px; height: 76px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border); background: #F2F6FA; display: grid; place-items: center; color: var(--muted); }
.step-images figcaption { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
