<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { AlertTriangle, Check, Search, ShieldX, X } from 'lucide-vue-next'
import BaseModal from '../components/BaseModal.vue'
import StatusBadge from '../components/StatusBadge.vue'
import { SCRAP_REASONS } from '../domain/engine'
import { inspectionAllowed, inspectionChecklist, qualityRows, situationOf, type OpQualityStatus, type QualityRow } from '../domain/quality'
import { useErpStore } from '../stores/erp'
import { useUiStore } from '../stores/ui'
import type { InspectionDecision, InspectionRecord, InspectionStage, NonConformity } from '../types/domain'
import { fmtDate, fmtDateTime } from '../utils/format'

/** Todas as OPs de montagem com as inspeções inicial e final. O checklist vem dos parâmetros de inspeção do produto. */
const store = useErpStore()
const ui = useUiStore()
const search = ref('')
const openId = ref<string | null>(null)
const analyzing = ref<NonConformity | null>(null)
const action = ref('')
const canManage = computed(() => store.can('modulo.qualidade.gerir'))

const normalize = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const rows = computed(() => qualityRows(store.state))
const filtered = computed(() => {
  const term = normalize(search.value)
  if (!term) return rows.value
  return rows.value.filter(row => [row.op.id, store.item(row.op.itemId).code, store.itemLabel(row.op.itemId), row.op.quantity, situationOf(row.initial), situationOf(row.final), row.status]
    .some(value => normalize(value).includes(term)))
})
const open = computed(() => rows.value.find(row => row.op.id === openId.value))
const STATUS_CLASS: Record<OpQualityStatus, string> = { 'Não iniciou': 'idle', 'Em andamento': 'running', Concluída: 'done' }

/* Registro da inspeção na ficha da OP */
const form = reactive({
  stage: null as InspectionStage | null, checks: {} as Record<string, boolean>, reason: '', evidence: '',
  rejectQuantity: 1, defect: SCRAP_REASONS[3],
})
const checklist = computed(() => open.value ? inspectionChecklist(store.state, open.value.op.itemId) : undefined)
const ressalvas = computed(() => Object.values(form.checks).filter(ok => !ok).length)
watch(openId, () => { form.stage = null })
function startForm(stage: InspectionStage) {
  if (!checklist.value) return
  Object.assign(form, { stage, reason: '', evidence: '', rejectQuantity: 1, defect: SCRAP_REASONS[3], checks: Object.fromEntries(checklist.value.items.map(item => [item, true])) })
}
function pickEvidence(event: Event) {
  form.evidence = (event.target as HTMLInputElement).files?.[0]?.name ?? ''
}
function submit(decision: InspectionDecision) {
  if (!open.value || !form.stage) return
  const saved = store.registerInspection({
    opId: open.value.op.id, stage: form.stage, decision, reason: form.reason, evidence: form.evidence,
    checks: Object.entries(form.checks).map(([item, ok]) => ({ item, ok })),
    rejectQuantity: decision === 'Reprovada' && form.stage === 'Final' ? form.rejectQuantity : undefined,
    defect: decision === 'Reprovada' ? (form.stage === 'Final' ? form.defect : form.reason) : undefined,
  })
  if (saved) form.stage = null
}
const allowed = (row: QualityRow, stage: InspectionStage) => canManage.value && inspectionAllowed(store.state, row.op, stage)
const recordOf = (row: QualityRow, stage: InspectionStage): InspectionRecord | undefined => stage === 'Inicial' ? row.initial : row.final

function saveAnalysis(close: boolean) {
  if (!analyzing.value) return
  if (!action.value.trim()) return ui.notify('error', 'Descreva a ação corretiva')
  store.updateNc(analyzing.value.id, close ? 'Encerrada' : 'Em análise', action.value)
  analyzing.value = null
}
</script>

<template>
  <section class="card flush quality-card" data-tour="inspections">
    <header class="quality-head">
      <h2>Qualidade</h2>
      <label class="search-inline quality-search"><Search :size="15" /><input v-model="search" placeholder="Buscar OP, produto, quantidade, inspeção ou situação" aria-label="Buscar OP, produto, quantidade, inspeção ou situação" /></label>
    </header>
    <table class="quality-table">
      <thead>
        <tr><th>OP</th><th>Código</th><th>Produto</th><th class="right">Qtde</th><th>Inspeção inicial</th><th>Inspeção final</th><th>Situação</th></tr>
      </thead>
      <tbody>
        <tr v-if="!filtered.length">
          <td colspan="7" class="empty-note">{{ search ? 'Nenhuma OP encontrada para a busca.' : 'Nenhuma OP gerada. Gere uma OP no planejamento para acompanhar a qualidade.' }}</td>
        </tr>
        <tr v-for="row in filtered" :key="row.op.id" :class="STATUS_CLASS[row.status]" @click="openId = row.op.id">
          <td class="op-cell">{{ row.op.id }}</td>
          <td>{{ store.item(row.op.itemId).code }}</td>
          <td>{{ store.itemLabel(row.op.itemId) }}</td>
          <td class="right strong">{{ row.op.quantity }}</td>
          <td v-for="stage in (['Inicial', 'Final'] as const)" :key="stage">
            <span class="insp-badge" :class="situationOf(recordOf(row, stage)).toLowerCase()">
              <Check v-if="situationOf(recordOf(row, stage)) === 'OK'" :size="12" />
              <AlertTriangle v-else-if="situationOf(recordOf(row, stage)) === 'Extraordinária'" :size="12" />
              <ShieldX v-else-if="situationOf(recordOf(row, stage)) === 'Reprovada'" :size="12" />
              {{ situationOf(recordOf(row, stage)) }}
            </span>
          </td>
          <td><span class="op-status" :class="STATUS_CLASS[row.status]">{{ row.status }}</span></td>
        </tr>
      </tbody>
    </table>
    <footer class="quality-foot"><p>{{ filtered.length }} OP(s)</p></footer>
  </section>

  <article class="card flush" data-tour="nc-table">
    <div class="section-head"><div><h2>Não conformidades</h2><p>Abertas pela reprovação da inspeção final e pela assistência em garantia: causa e ação corretiva</p></div></div>
    <table>
      <thead><tr><th>NC</th><th>OP / item</th><th>Qtd.</th><th>Problema</th><th>Ação corretiva</th><th>Aberta em</th><th>Situação</th><th></th></tr></thead>
      <tbody>
        <tr v-for="nc in store.state.nonConformities" :key="nc.id">
          <td><span class="cell-main">{{ nc.id }}</span></td>
          <td>{{ nc.opId }}<span class="cell-sub">{{ store.itemLabel(nc.itemId) }}</span></td>
          <td>{{ nc.quantity }}</td>
          <td>{{ nc.reason }}</td>
          <td>{{ nc.action ?? '—' }}</td>
          <td>{{ fmtDateTime(nc.createdAt) }}</td>
          <td><StatusBadge :value="nc.status" /></td>
          <td><button v-if="nc.status !== 'Encerrada' && canManage" class="button secondary small" @click="analyzing = nc; action = nc.action ?? ''">Tratar</button></td>
        </tr>
      </tbody>
    </table>
    <p v-if="!store.state.nonConformities.length" class="empty-note">Nenhuma não conformidade registrada.</p>
  </article>

  <BaseModal :open="!!open" :title="open?.op.id ?? ''" :subtitle="open ? `${store.itemLabel(open.op.itemId)} · ${store.item(open.op.itemId).code} · ${open.op.quantity} un.` : ''" width="760px" @close="openId = null">
    <template v-if="open">
      <div class="insp-head">
        <span class="op-status big" :class="STATUS_CLASS[open.status]">{{ open.status }}</span>
        <span class="cell-sub">Programada de {{ fmtDate(open.start) }} a {{ fmtDate(open.end) }}</span>
      </div>
      <div class="insp-grid">
        <section v-for="stage in (['Inicial', 'Final'] as const)" :key="stage" class="insp-card">
          <header>
            <h4>Inspeção {{ stage.toLowerCase() }}</h4>
            <span class="insp-badge" :class="situationOf(recordOf(open, stage)).toLowerCase()">{{ situationOf(recordOf(open, stage)) }}</span>
          </header>

          <template v-if="form.stage === stage && checklist">
            <p class="insp-source">{{ checklist.standard ? 'Checklist padrão: o produto não tem parâmetros de inspeção na Engenharia.' : `Parâmetros de inspeção do produto, versão ${checklist.version}.` }}</p>
            <ul class="insp-checks editing">
              <li v-for="item in checklist.items" :key="item">
                <span>{{ item }}</span>
                <span class="insp-toggle">
                  <button type="button" :class="{ on: form.checks[item] }" @click="form.checks[item] = true"><Check :size="12" /> OK</button>
                  <button type="button" :class="{ on: !form.checks[item], bad: !form.checks[item] }" @click="form.checks[item] = false"><X :size="12" /> Ressalva</button>
                </span>
              </li>
            </ul>
            <label class="insp-evidence">
              <span>Evidência fotográfica</span>
              <input type="file" accept="image/*" @change="pickEvidence" />
            </label>
            <div class="field"><label>{{ ressalvas ? 'Motivo da liberação extraordinária ou do defeito' : 'Observação' }}</label><textarea v-model="form.reason" rows="2" /></div>
            <div v-if="stage === 'Final'" class="form-grid">
              <div class="field"><label>Unidades reprovadas</label><input v-model.number="form.rejectQuantity" type="number" min="1" :max="open.op.quantity" /></div>
              <div class="field"><label>Defeito</label><select v-model="form.defect"><option v-for="reason in SCRAP_REASONS" :key="reason">{{ reason }}</option></select></div>
            </div>
            <div class="insp-actions">
              <button type="button" class="button secondary small" @click="form.stage = null">Cancelar</button>
              <button type="button" class="button danger small" @click="submit('Reprovada')"><ShieldX :size="13" /> Reprovar</button>
              <button v-if="ressalvas" type="button" class="button small" @click="submit('Extraordinária')"><AlertTriangle :size="13" /> Liberação extraordinária</button>
              <button v-else type="button" class="button small" @click="submit('OK')"><Check :size="13" /> Liberar OK</button>
            </div>
          </template>

          <template v-else-if="recordOf(open, stage)">
            <dl class="insp-meta">
              <div><dt>Operador</dt><dd>{{ recordOf(open, stage)!.operator }}</dd></div>
              <div><dt>Data e hora</dt><dd>{{ fmtDateTime(recordOf(open, stage)!.at) }}</dd></div>
            </dl>
            <p v-if="recordOf(open, stage)!.decision !== 'OK' && (recordOf(open, stage)!.reason || recordOf(open, stage)!.defect)" class="insp-reason">
              {{ recordOf(open, stage)!.decision === 'Reprovada' ? `${recordOf(open, stage)!.rejectQuantity ? `${recordOf(open, stage)!.rejectQuantity} un. · ` : ''}${recordOf(open, stage)!.defect ?? recordOf(open, stage)!.reason}${recordOf(open, stage)!.ncId ? ` · ${recordOf(open, stage)!.ncId} e retrabalho` : ''}` : recordOf(open, stage)!.reason }}
            </p>
            <div class="insp-photo">
              <strong>Evidência fotográfica</strong>
              <span>{{ recordOf(open, stage)!.evidence ?? 'Imagem registrada na inspeção' }}</span>
            </div>
            <ul class="insp-checks">
              <li v-for="check in recordOf(open, stage)!.checks" :key="check.item">
                <span>{{ check.item }}</span>
                <span v-if="check.ok" class="ok"><Check :size="13" /> OK</span>
                <span v-else class="bad"><X :size="13" /> Ressalva</span>
              </li>
            </ul>
            <button v-if="allowed(open, stage)" type="button" class="button secondary small insp-again" @click="startForm(stage)">Inspecionar de novo</button>
          </template>

          <template v-else>
            <p class="insp-empty">Inspeção ainda não realizada.</p>
            <button v-if="allowed(open, stage)" type="button" class="button small" @click="startForm(stage)">Registrar inspeção {{ stage.toLowerCase() }}</button>
          </template>
        </section>
      </div>
    </template>
  </BaseModal>

  <BaseModal :open="!!analyzing" :title="`Tratar ${analyzing?.id}`" :subtitle="analyzing ? `${analyzing.reason} · ${analyzing.quantity} un. · ${analyzing.opId}` : ''" @close="analyzing = null">
    <div class="field"><label>Causa e ação corretiva</label><textarea v-model="action" rows="4" placeholder="Ex.: ajustar pressão de recalque da injetora 02 e reforçar inspeção da primeira peça"></textarea></div>
    <template #footer>
      <button class="button secondary" @click="saveAnalysis(false)">Salvar em análise</button>
      <button class="button" @click="saveAnalysis(true)">Encerrar NC</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.quality-card { margin-bottom: 16px; }
.quality-head { padding: 20px 22px 14px; }
.quality-head h2 { margin: 0 0 12px; font-size: 22px; color: #2C3051; }
.quality-search { max-width: 520px; }
.quality-table { width: 100%; border-collapse: collapse; }
.quality-table th { background: #F8F9FA; font-size: 11px; letter-spacing: .04em; text-transform: uppercase; color: #6F7582; }
.quality-table tbody tr { cursor: pointer; }
.quality-table tbody tr:hover td { background: #F8F9FA; }
.quality-table td.op-cell { border-left: 3px solid #B8BFC9; font-weight: 700; color: #2C3051; }
.quality-table tr.running td { background: #FEFBF2; }
.quality-table tr.running td.op-cell { border-left-color: #D9A21B; }
.quality-table tr.done td { opacity: .55; }
.quality-table tr.done td.op-cell { border-left-color: #3F8C62; }
.right { text-align: right; }
.strong { font-weight: 700; color: #2C3051; }
.quality-foot { padding: 10px 16px; border-top: 1px solid var(--border); font-size: 12px; color: #6F7582; }
.quality-foot p { margin: 0; }
.insp-badge, .op-status { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; white-space: nowrap; }
.insp-badge.pendente { background: #F1F3F6; color: #6F7582; font-weight: 600; }
.insp-badge.ok { background: #E4F3E9; color: #256047; }
.insp-badge.extraordinária { background: #FBE7E2; color: #9C3A2E; }
.insp-badge.reprovada { background: #9C3A2E; color: white; }
.op-status.idle { background: #F1F3F6; color: #5A6270; }
.op-status.running { background: #FDF3D6; color: #7A5A0B; }
.op-status.done { background: #E4F3E9; color: #256047; }
.op-status.big { padding: 4px 10px; text-transform: uppercase; letter-spacing: .04em; }
.insp-head { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
.insp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 12px; }
.insp-card { border: 1px solid var(--border); border-radius: 12px; padding: 14px; background: white; }
.insp-card header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.insp-card h4 { margin: 0; font-size: 13px; color: #2C3051; }
.insp-meta { margin: 12px 0 0; display: grid; gap: 4px; font-size: 12px; }
.insp-meta div { display: flex; justify-content: space-between; gap: 8px; }
.insp-meta dt { color: #6F7582; }
.insp-meta dd { margin: 0; font-weight: 600; color: #2C3051; }
.insp-reason { margin: 12px 0 0; padding: 8px 10px; border-radius: 8px; background: #FBE7E2; color: #9C3A2E; font-size: 11.5px; font-weight: 600; }
.insp-photo { margin-top: 12px; height: 96px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; border: 1px dashed #C9CED6; border-radius: 8px; background: #F8F9FA; color: #8A9099; font-size: 11px; }
.insp-checks { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 4px; font-size: 12px; }
.insp-checks li { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #4A5160; }
.insp-checks .ok { display: inline-flex; align-items: center; gap: 3px; font-weight: 600; color: #256047; }
.insp-checks .bad { display: inline-flex; align-items: center; gap: 3px; font-weight: 600; color: #9C3A2E; }
.insp-checks.editing li { padding: 4px 0; border-bottom: 1px solid #EDF0F3; }
.insp-toggle { display: inline-flex; gap: 4px; }
.insp-toggle button { display: inline-flex; align-items: center; gap: 3px; padding: 2px 8px; border: 1px solid var(--border); border-radius: 6px; background: white; color: #6F7582; font-size: 11px; font-weight: 600; cursor: pointer; }
.insp-toggle button.on { border-color: #3F8C62; background: #E4F3E9; color: #256047; }
.insp-toggle button.on.bad { border-color: #C0574A; background: #FBE7E2; color: #9C3A2E; }
.insp-source { margin: 10px 0 0; font-size: 11.5px; color: #6F7582; }
.insp-evidence { display: grid; gap: 4px; margin: 12px 0 8px; font-size: 11px; font-weight: 600; color: #6F7582; }
.insp-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; margin-top: 10px; }
.insp-empty { margin: 12px 0; font-size: 12px; color: #6F7582; }
.insp-again { margin-top: 12px; }
</style>
