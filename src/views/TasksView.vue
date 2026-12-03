<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import BaseModal from '../components/BaseModal.vue'
import StatusBadge from '../components/StatusBadge.vue'
import { filterTasks, taskSummary, type MyTask, type TaskTab } from '../domain/commercial'
import { useErpStore } from '../stores/erp'
import { useUiStore, type RecordKind } from '../stores/ui'
import { fmtDate } from '../utils/format'
import ActivityEvidenceModal from './crm/ActivityEvidenceModal.vue'

const store = useErpStore()
const ui = useUiStore()
const router = useRouter()

/* Tudo o que é da pessoa ou do perfil dela, de qualquer área; quem decide o que entra é o domínio. */
const tasks = computed(() => store.myTasks())
const summary = computed(() => taskSummary(tasks.value))
const tab = ref<TaskTab>('fazer')
const type = ref('Todas')
const TABS = computed<{ id: TaskTab; label: string; count: number }[]>(() => [
  { id: 'fazer', label: 'A fazer', count: summary.value.pendentes },
  { id: 'demandas', label: 'Demandas', count: summary.value.demandas },
  { id: 'concluidas', label: 'Concluídas', count: summary.value.concluidas },
  { id: 'ajustes', label: 'Ajustes de registro', count: summary.value.devolvidos },
])
const inTab = computed(() => filterTasks(tasks.value, tab.value))
const types = computed(() => ['Todas', ...new Set(inTab.value.map(task => task.type))])
const visible = computed(() => filterTasks(tasks.value, tab.value, types.value.includes(type.value) ? type.value : 'Todas'))
function pickTab(id: TaskTab) {
  tab.value = id
  type.value = 'Todas'
}

const TONE: Record<MyTask['situation'], string> = { Devolvida: 'danger', Vencida: 'danger', Hoje: 'warning', 'A vencer': 'info', Entregue: 'success', Concluída: 'success' }
function open(task: MyTask) {
  if (task.record) ui.openRecord(task.record.kind as RecordKind, task.record.id)
  else if (task.to) router.push(task.to)
}

const completing = reactive({ opportunityId: '', activityId: '' })
const correcting = reactive({ id: '', note: '', reason: '' })
function correct() {
  if (store.correctEffort(correcting.id, correcting.note)) Object.assign(correcting, { id: '', note: '', reason: '' })
}
</script>

<template>
  <div class="kpi-strip" style="border-top:0; padding-top:0; margin-bottom:14px" data-tour="task-summary">
    <div class="kpi"><span>Para hoje</span><strong>{{ summary.paraHoje }}</strong><small>tarefas e retornos de canal</small></div>
    <div class="kpi" :class="{ danger: summary.vencidas > 0 }"><span>Ações vencidas</span><strong>{{ summary.vencidas }}</strong><small>priorize o retorno</small></div>
    <div class="kpi"><span>Demandas abertas</span><strong>{{ summary.demandas }}</strong><small>acompanhe o setor de apoio</small></div>
    <div class="kpi" :class="{ warning: summary.devolvidos > 0 }"><span>Registros devolvidos</span><strong>{{ summary.devolvidos }}</strong><small>ajuste a evidência</small></div>
  </div>

  <article class="card" data-tour="task-list">
    <nav class="orc-tabs" role="tablist" aria-label="Visões das tarefas">
      <button v-for="entry in TABS" :key="entry.id" type="button" role="tab" :aria-selected="tab === entry.id" :class="{ on: tab === entry.id }" @click="pickTab(entry.id)">{{ entry.label }} <b v-if="entry.count">{{ entry.count }}</b></button>
    </nav>
    <div class="filter-row" style="margin-bottom:12px">
      <button v-for="entry in types" :key="entry" type="button" class="chip" :class="{ active: type === entry }" @click="type = entry">{{ entry }}</button>
    </div>
    <table class="dense">
      <thead><tr><th>Fonte</th><th>Atividade</th><th>Tipo</th><th>Responsável</th><th>Prazo</th><th>Situação</th><th></th></tr></thead>
      <tbody>
        <tr v-for="task in visible" :key="task.key" class="clickable" @click="open(task)">
          <td><span class="code">{{ task.source }}</span><span class="cell-sub">{{ task.entity }}</span></td>
          <td>{{ task.title }}</td>
          <td>{{ task.type }}</td>
          <td>{{ task.responsible }}</td>
          <td>{{ task.due ? fmtDate(task.due) : '—' }}</td>
          <td><StatusBadge :value="task.situation" :tone="TONE[task.situation]" /></td>
          <td class="row-end" @click.stop>
            <button v-if="task.complete" type="button" class="button small" @click="Object.assign(completing, task.complete)">Concluir</button>
            <button v-else-if="task.correct" type="button" class="button small" @click="Object.assign(correcting, { id: task.correct.effortId, note: task.correct.note, reason: task.correct.reason })">Corrigir</button>
            <button v-else-if="task.acknowledge" type="button" class="button small" @click="store.acknowledgeBudgetAlert(task.acknowledge)">Ciente</button>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="!visible.length" class="empty-note">Nenhuma tarefa nesta visão.</p>
  </article>

  <ActivityEvidenceModal :open="!!completing.activityId" :opportunity-id="completing.opportunityId" :activity-id="completing.activityId" @close="Object.assign(completing, { opportunityId: '', activityId: '' })" />
  <BaseModal :open="!!correcting.id" title="Corrigir registro devolvido" :subtitle="correcting.reason ? `Motivo da supervisão: ${correcting.reason}` : ''" width="520px" @close="correcting.id = ''">
    <div class="field"><label>Registro corrigido</label><textarea v-model="correcting.note" rows="4"></textarea></div>
    <template #footer><button class="button secondary" @click="correcting.id = ''">Cancelar</button><button class="button" :disabled="!correcting.note.trim()" @click="correct">Reenviar para conferência</button></template>
  </BaseModal>
</template>
