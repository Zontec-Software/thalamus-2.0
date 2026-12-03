<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { AlertTriangle, Check, ChevronRight, Plus, RotateCcw, Sparkles, Trash2, X } from 'lucide-vue-next'
import CrumbBack from '../components/CrumbBack.vue'
import StatusBadge from '../components/StatusBadge.vue'
import { today } from '../domain/engine'
import { DIRECT_ORIGIN, papLate, taskLate } from '../domain/revisions'
import { useErpStore } from '../stores/erp'
import { useUiStore } from '../stores/ui'
import type { PapStatus, PapTask } from '../types/domain'
import { fmtDate, fmtDateTime } from '../utils/format'
import ChangeDetail from './products/ChangeDetail.vue'

const store = useErpStore()
const ui = useUiStore()
const route = useRoute()
const todayIso = today()

const pap = computed(() => store.state.revisionRequests.find(entry => entry.id === route.params.papId))
const change = computed(() => pap.value?.changeId ? store.state.engineeringChanges.find(entry => entry.id === pap.value!.changeId) : undefined)
const open = computed(() => pap.value?.status === 'Em avaliação' || pap.value?.status === 'Em andamento')
const canManage = computed(() => store.can('produtos.manufatura.gerir'))
const canDirect = computed(() => store.can('produtos.ciclo.gerir'))
const STATUS_TONE: Record<PapStatus, string> = { 'Em avaliação': 'warning', 'Em andamento': 'info', Concluído: 'success', Recusado: 'danger' }

const data = reactive({ title: '', deadline: '', scope: '' })
watch(pap, value => { if (value) Object.assign(data, { title: value.title, deadline: value.deadline, scope: value.scope }) }, { immediate: true })
const dirty = computed(() => !!pap.value && (data.title !== pap.value.title || data.deadline !== pap.value.deadline || data.scope !== pap.value.scope))
function saveData() {
  if (pap.value) store.updateRevisionRequest(pap.value.id, { title: data.title, deadline: data.deadline, scope: data.scope })
}
function compile() {
  if (!pap.value) return
  const text = store.compileRevisionScope(pap.value.id)
  if (typeof text === 'string') data.scope = text
}

const refusing = ref(false)
const feedback = ref('')
function accept() {
  if (pap.value) store.directRevisionRequest(pap.value.id, 'Aceitar')
}
function refuse() {
  if (pap.value && store.directRevisionRequest(pap.value.id, 'Recusar', feedback.value) !== undefined) {
    refusing.value = false
    feedback.value = ''
  }
}
const concluding = ref(false)
function conclude() {
  if (pap.value && store.concludeRevisionRequest(pap.value.id) !== undefined) concluding.value = false
}

const users = computed(() => store.state.users.filter(user => user.active !== false).sort((a, b) => a.name.localeCompare(b.name)))
const task = reactive({ id: '', description: '', responsibleId: '', start: '', end: '' })
const editingTask = ref(false)
function startTask(entry?: PapTask) {
  Object.assign(task, entry
    ? { id: entry.id, description: entry.description, responsibleId: entry.responsibleId ?? '', start: entry.start ?? '', end: entry.end ?? '' }
    : { id: '', description: '', responsibleId: '', start: todayIso, end: '' })
  editingTask.value = true
}
function saveTask() {
  if (!pap.value) return
  if (store.savePapTask(pap.value.id, { ...task, id: task.id || undefined }) !== undefined) editingTask.value = false
}
const lateTasks = computed(() => pap.value?.tasks.filter(entry => taskLate(entry)) ?? [])
const canTouch = (entry: PapTask) => canManage.value || entry.responsibleId === ui.sessionUserId

const originLink = computed(() => {
  const value = pap.value
  if (!value || value.originCode === DIRECT_ORIGIN) return undefined
  if (value.opportunityId) return `/crm/oportunidade/${value.opportunityId}`
  if (value.origin === 'Projeto de gestão') return '/projetos'
  return undefined
})
</script>

<template>
  <nav class="crumb-bar" aria-label="Caminho">
    <CrumbBack fallback="/revisoes" title="Voltar para Revisões" />
    <RouterLink to="/revisoes" class="crumb">Revisões</RouterLink>
    <ChevronRight :size="14" class="sep" />
    <span class="crumb here">{{ pap ? `${pap.id} · ${pap.title}` : 'Pedido não encontrado' }}</span>
  </nav>
  <div v-if="!pap" class="card empty-note">
    Pedido de revisão não encontrado.
    <div style="margin-top:10px"><RouterLink to="/revisoes" class="button secondary">Voltar a Revisões</RouterLink></div>
  </div>
  <template v-else>
    <article class="card" data-tour="pap-header">
      <div class="section-head" style="padding:0">
        <div>
          <span class="eyebrow">{{ pap.id }} · {{ pap.status === 'Em avaliação' ? 'Pedido de revisão' : 'Registro de revisão' }}</span>
          <h2 style="margin:2px 0 0">{{ pap.title }}</h2>
        </div>
        <div class="filter-row">
          <StatusBadge :value="pap.status" :tone="STATUS_TONE[pap.status]" />
          <span v-if="papLate(pap)" class="status danger"><AlertTriangle :size="12" /> Atrasado</span>
        </div>
      </div>

      <fieldset class="layer" :disabled="!open || !canManage" style="margin-top:14px">
        <div class="form-grid">
          <div class="field wide"><label>Nome</label><input v-model="data.title" /></div>
          <div class="field"><label>Fim previsto</label><input v-model="data.deadline" type="date" /></div>
          <div class="field"><label>Origem</label>
            <div class="static-value">{{ pap.origin }} · <RouterLink v-if="originLink" :to="originLink">{{ pap.originCode }}</RouterLink><span v-else>{{ pap.originCode }}</span></div>
          </div>
          <div class="field"><label>Solicitante</label><div class="static-value">{{ pap.requestedBy }}</div></div>
          <div class="field"><label>Criação</label><div class="static-value">{{ fmtDateTime(pap.createdAt) }}</div></div>
          <div v-if="pap.itemIds?.length" class="field wide"><label>Produtos indicados</label>
            <div class="static-value"><RouterLink v-for="itemId in pap.itemIds" :key="itemId" :to="`/produtos/item/${itemId}`" style="margin-right:10px">{{ store.itemLabel(itemId) }}</RouterLink></div>
          </div>
          <div v-if="pap.refusal" class="field wide"><label>Retorno da recusa</label><div class="static-value">{{ pap.refusal }}<span class="cell-sub"> · {{ pap.decidedBy }}</span></div></div>
        </div>

        <div class="field wide" style="margin-top:12px" data-tour="pap-scope">
          <div class="field-head">
            <label>Escopo</label>
            <button v-if="pap.opportunityId" type="button" class="button ghost small" @click="compile"><Sparkles :size="13" /> Compilar com IA</button>
          </div>
          <textarea v-model="data.scope" rows="5" placeholder="O que a revisão precisa entregar" />
          <small v-if="pap.opportunityId">A compilação junta a motivação e a solução da oportunidade. Nesta demonstração é um texto montado, não uma IA.</small>
        </div>
        <button v-if="dirty" type="button" class="button" style="margin-top:10px" @click="saveData">Salvar dados</button>
      </fieldset>
    </article>

    <article v-if="pap.status === 'Em avaliação'" class="card" style="margin-top:16px" data-tour="pap-direct">
      <h3 class="drawer-title" style="margin-top:0">Direcionar</h3>
      <p class="cell-sub">Aceitar transforma o pedido em registro em andamento e abre a mudança de engenharia. Recusar exige o retorno para quem pediu.</p>
      <div v-if="!refusing" class="filter-row">
        <button class="button" :disabled="!canDirect" @click="accept"><Check :size="14" /> Aceitar</button>
        <button class="button secondary" :disabled="!canDirect" @click="refusing = true"><X :size="14" /> Recusar</button>
        <span v-if="!canDirect" class="cell-sub">Quem direciona: perfil com a gestão do ciclo do produto.</span>
      </div>
      <form v-else class="filter-row" @submit.prevent="refuse">
        <input v-model="feedback" class="filter grow" placeholder="Retorno da recusa" required />
        <button class="button" type="submit">Recusar</button>
        <button class="button ghost" type="button" @click="refusing = false">Cancelar</button>
      </form>
    </article>

    <article v-if="pap.status !== 'Em avaliação' && pap.status !== 'Recusado'" class="card" style="margin-top:16px" data-tour="pap-tasks">
      <div class="section-head" style="padding:0">
        <div><h3 class="drawer-title" style="margin:0">Tarefas</h3><p class="cell-sub">Cada tarefa tem dono e aparece em Minhas tarefas com a fonte {{ pap.id }}.</p></div>
        <button v-if="pap.status === 'Em andamento' && canManage" class="button secondary small" @click="startTask()"><Plus :size="13" /> Nova tarefa</button>
      </div>
      <p v-if="lateTasks.length" class="notice warning" style="margin-top:10px"><AlertTriangle :size="14" /> {{ lateTasks.length }} tarefa(s) passaram do fim previsto: {{ lateTasks.map(entry => entry.responsibleName).join(', ') }}.</p>
      <table class="dense" style="margin-top:10px">
        <thead><tr><th>Tarefa</th><th>Descrição</th><th>Responsável</th><th>Início</th><th>Fim</th><th>Status</th><th /></tr></thead>
        <tbody>
          <tr v-for="(entry, index) in pap.tasks" :key="entry.id">
            <td>Tarefa {{ index + 1 }}</td>
            <td>{{ entry.description }}</td>
            <td>{{ entry.responsibleName ?? '—' }}</td>
            <td>{{ entry.start ? fmtDate(entry.start) : '—' }}</td>
            <td :class="{ warn: taskLate(entry) }">{{ entry.end ? fmtDate(entry.end) : '—' }}<span v-if="taskLate(entry)" class="cell-sub">atrasada</span></td>
            <td><StatusBadge :value="entry.status" :tone="entry.status === 'Concluído' ? 'success' : taskLate(entry) ? 'danger' : 'info'" /></td>
            <td>
              <div v-if="pap.status === 'Em andamento'" class="row-actions">
                <button v-if="entry.status !== 'Concluído'" class="button ghost small" :disabled="!canTouch(entry)" @click="store.setPapTaskStatus(pap.id, entry.id, 'Concluído')"><Check :size="12" /> Concluir</button>
                <button v-else class="button ghost small" :disabled="!canTouch(entry)" @click="store.setPapTaskStatus(pap.id, entry.id, 'Em andamento')"><RotateCcw :size="12" /> Reabrir</button>
                <button v-if="canManage" class="button ghost small" @click="startTask(entry)">Editar</button>
                <button v-if="canManage" class="icon-plain" title="Remover tarefa" @click="store.removePapTask(pap.id, entry.id)"><Trash2 :size="14" /></button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!pap.tasks.length" class="empty-note">Nenhuma tarefa ainda.</p>
      <form v-if="editingTask" class="form-grid" style="margin-top:12px" @submit.prevent="saveTask">
        <div class="field wide"><label>Descrição</label><input v-model="task.description" required /></div>
        <div class="field"><label>Responsável</label>
          <select v-model="task.responsibleId" required><option value="">Escolha</option><option v-for="user in users" :key="user.id" :value="user.id">{{ user.name }} · {{ user.sector }}</option></select>
        </div>
        <div class="field"><label>Início</label><input v-model="task.start" type="date" /></div>
        <div class="field"><label>Fim</label><input v-model="task.end" type="date" :min="task.start || undefined" /></div>
        <div class="drawer-actions wide">
          <button class="button" type="submit">{{ task.id ? 'Salvar tarefa' : 'Incluir tarefa' }}</button>
          <button class="button secondary" type="button" @click="editingTask = false">Cancelar</button>
        </div>
      </form>

      <div v-if="pap.status === 'Em andamento'" class="conclude-box">
        <template v-if="!concluding">
          <button class="button" :disabled="!canDirect" @click="concluding = true">Concluir registro</button>
          <span class="cell-sub">Pede a mudança encerrada e todas as tarefas concluídas.</span>
        </template>
        <template v-else>
          <span>Concluir {{ pap.id }}? Não há volta: o registro fica só para consulta.</span>
          <button class="button" @click="conclude">Confirmar</button>
          <button class="button ghost" @click="concluding = false">Cancelar</button>
        </template>
      </div>
      <p v-else-if="pap.concludedAt" class="cell-sub" style="margin-top:10px">Concluído por {{ pap.concludedBy }} em {{ fmtDateTime(pap.concludedAt) }}.</p>
    </article>

    <article v-if="change" class="card" style="margin-top:16px" data-tour="pap-change">
      <h3 class="drawer-title" style="margin-top:0">Mudança de engenharia ligada</h3>
      <ChangeDetail :change="change" />
    </article>

    <article class="card" style="margin-top:16px">
      <h3 class="drawer-title" style="margin-top:0">Histórico</h3>
      <div v-for="(entry, index) in pap.history" :key="index" class="list-row static">
        <div><strong>{{ entry.text }}</strong><span>{{ entry.actor }} · {{ fmtDateTime(entry.at) }}</span></div>
      </div>
    </article>
  </template>
</template>

<style scoped>
.static-value { min-height: 34px; display: flex; align-items: center; flex-wrap: wrap; gap: 2px; font-size: 13.5px; }
.conclude-box { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border); }
</style>
