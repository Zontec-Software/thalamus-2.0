<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import BaseModal from '../components/BaseModal.vue'
import StatusBadge from '../components/StatusBadge.vue'
import { catalogOf, situationLabel } from '../domain/catalog'
import { today } from '../domain/engine'
import { DIRECT_ORIGIN, PAP_ORIGINS, papLate, revisionRecords, revisionRequestsPending } from '../domain/revisions'
import { useErpStore } from '../stores/erp'
import type { PapOrigin, PapStatus, RevisionRequest } from '../types/domain'
import { fmtDate } from '../utils/format'

const store = useErpStore()
const route = useRoute()
const router = useRouter()
const todayIso = today()

const pending = computed(() => revisionRequestsPending(store.state))
const records = computed(() => revisionRecords(store.state))
const recordFilter = ref<PapStatus | ''>('')
const shownRecords = computed(() => records.value.filter(pap => !recordFilter.value || pap.status === recordFilter.value))
const RECORD_STATUSES: PapStatus[] = ['Em andamento', 'Concluído', 'Recusado']
const recordCount = (status: PapStatus) => records.value.filter(pap => pap.status === status).length
/** Produtos com cadastro em criação ou com revisão aberta, de onde veio cada um. */
const inRevision = computed(() => store.state.items
  .filter(item => !catalogOf(item).deletedAt && (item.draft || catalogOf(item).lifecycle === 'Em criação ou revisão'))
  .map(item => ({ item, origin: catalogOf(item.draft ?? item).revisionOrigin }))
  .sort((a, b) => a.item.code.localeCompare(b.item.code)))

const STATUS_TONE: Record<PapStatus, string> = { 'Em avaliação': 'warning', 'Em andamento': 'info', Concluído: 'success', Recusado: 'danger' }
const originLabel = (pap: RevisionRequest) => pap.originCode === DIRECT_ORIGIN ? pap.origin : `${pap.origin} · ${pap.originCode}`
const canCreate = computed(() => store.can('produtos.manufatura.gerir'))

const creating = ref(false)
const form = reactive({ origin: 'Criação direta da área' as PapOrigin, originCode: '', title: '', deadline: '', scope: '', itemId: '' })
const products = computed(() => store.state.items.filter(item => !catalogOf(item).deletedAt).sort((a, b) => a.code.localeCompare(b.code)))
const ORIGIN_HINT: Record<PapOrigin, string> = {
  'Ordem de produção': 'Número da OP que pediu a revisão',
  'Oportunidade comercial': 'Número da oportunidade (OPP-…)',
  'Projeto de gestão': 'Código do projeto (PRJ-…)',
  'Criação direta da área': DIRECT_ORIGIN,
}
function openForm(itemId = '') {
  Object.assign(form, { origin: 'Criação direta da área', originCode: '', title: '', deadline: '', scope: '', itemId })
  creating.value = true
}
watch(() => route.query.novo, value => {
  if (value && canCreate.value) openForm(typeof route.query.produto === 'string' ? route.query.produto : '')
}, { immediate: true })
function closeForm() {
  creating.value = false
  if (route.query.novo) router.replace({ query: {} })
}
function save() {
  const opportunityId = form.origin === 'Oportunidade comercial' && store.state.opportunities.some(entry => entry.id === form.originCode.trim()) ? form.originCode.trim() : undefined
  const created = store.createRevisionRequest({
    origin: form.origin, originCode: form.originCode, title: form.title, deadline: form.deadline, scope: form.scope,
    opportunityId, itemIds: form.itemId ? [form.itemId] : undefined,
  })
  if (created && typeof created === 'object') {
    creating.value = false
    router.push(`/revisoes/${created.id}`)
  }
}
</script>

<template>
  <div class="toolbar">
    <p>Toda revisão de produto entra por um pedido (PAP). A Engenharia direciona: aceito, vira registro em andamento com a mudança e as tarefas; recusado, volta com o retorno.</p>
  </div>

  <article class="card flush" data-tour="pap-requests">
    <div class="section-head">
      <div><h2>Pedidos de revisão</h2><p>Em avaliação: aguardam o direcionamento da Engenharia.</p></div>
      <button v-if="canCreate" class="button" @click="openForm()"><Plus :size="14" /> Novo pedido</button>
    </div>
    <table>
      <thead><tr><th>Código PAP</th><th>Título</th><th>Origem</th><th>Criação</th><th>Fim previsto</th><th>Status</th></tr></thead>
      <tbody>
        <tr v-for="pap in pending" :key="pap.id" class="clickable" @click="router.push(`/revisoes/${pap.id}`)">
          <td><span class="cell-main code">{{ pap.id }}</span></td>
          <td>{{ pap.title }}<span class="cell-sub">por {{ pap.requestedBy }}</span></td>
          <td>{{ originLabel(pap) }}</td>
          <td>{{ fmtDate(pap.createdAt.slice(0, 10)) }}</td>
          <td :class="{ warn: papLate(pap) }">{{ fmtDate(pap.deadline) }}<span v-if="papLate(pap)" class="cell-sub">atrasado</span></td>
          <td><StatusBadge :value="pap.status" :tone="STATUS_TONE[pap.status]" /></td>
        </tr>
      </tbody>
    </table>
    <p v-if="!pending.length" class="empty-note">Nenhum pedido aguardando avaliação.</p>
  </article>

  <article class="card flush" style="margin-top:16px" data-tour="pap-records">
    <div class="section-head">
      <div><h2>Registros de revisão</h2><p>Em andamento, depois concluídos; os recusados ficam ao final.</p></div>
      <div class="filter-row">
        <button class="chip" :class="{ active: !recordFilter }" @click="recordFilter = ''">Todos <b>{{ records.length }}</b></button>
        <button v-for="status in RECORD_STATUSES" :key="status" class="chip" :class="{ active: recordFilter === status }" @click="recordFilter = status">{{ status }} <b>{{ recordCount(status) }}</b></button>
      </div>
    </div>
    <table>
      <thead><tr><th>Código PAP</th><th>Título</th><th>Origem</th><th>Criação</th><th>Fim previsto</th><th>Status</th></tr></thead>
      <tbody>
        <tr v-for="pap in shownRecords" :key="pap.id" class="clickable" @click="router.push(`/revisoes/${pap.id}`)">
          <td><span class="cell-main code">{{ pap.id }}</span><span v-if="pap.changeId" class="cell-sub">{{ pap.changeId }}</span></td>
          <td>{{ pap.title }}<span class="cell-sub">{{ pap.tasks.filter(task => task.status === 'Concluído').length }}/{{ pap.tasks.length }} tarefa(s)</span></td>
          <td>{{ originLabel(pap) }}</td>
          <td>{{ fmtDate(pap.createdAt.slice(0, 10)) }}</td>
          <td :class="{ warn: papLate(pap) }">{{ fmtDate(pap.deadline) }}<span v-if="papLate(pap)" class="cell-sub">atrasado</span></td>
          <td><StatusBadge :value="pap.status" :tone="STATUS_TONE[pap.status]" /><span v-if="pap.refusal" class="cell-sub">{{ pap.refusal }}</span></td>
        </tr>
      </tbody>
    </table>
    <p v-if="!shownRecords.length" class="empty-note">Nenhum registro com esse filtro.</p>
  </article>

  <article class="card flush" style="margin-top:16px" data-tour="pap-products">
    <div class="section-head"><div><h2>Produtos em criação ou revisão</h2><p>Cadastros que ainda não foram publicados. A versão publicada segue valendo até a publicação.</p></div></div>
    <table>
      <thead><tr><th>Código</th><th>Descrição</th><th>Status</th><th>Origem</th><th>Versão publicada</th></tr></thead>
      <tbody>
        <tr v-for="row in inRevision" :key="row.item.id" class="clickable" @click="router.push(`/produtos/item/${row.item.id}`)">
          <td><span class="cell-main code">{{ row.item.code }}</span></td>
          <td>{{ (row.item.draft ?? row.item).name }}</td>
          <td><StatusBadge :value="situationLabel(row.item.draft ?? row.item)" :tone="row.item.draft ? 'info' : 'warning'" /></td>
          <td><RouterLink v-if="row.origin?.kind === 'PAP'" :to="`/revisoes/${row.origin.id}`" @click.stop>{{ row.origin.id }}</RouterLink><span v-else>{{ row.origin?.id ?? 'Direto no cadastro' }}</span></td>
          <td>{{ catalogOf(row.item).publishedVersion ? `v${catalogOf(row.item).publishedVersion}` : '—' }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="!inRevision.length" class="empty-note">Nenhum produto em criação ou revisão.</p>
  </article>

  <BaseModal :open="creating" title="Novo pedido de revisão" subtitle="Nasce em avaliação. A Engenharia aceita ou recusa com retorno." width="560px" @close="closeForm">
    <form class="form-grid" @submit.prevent="save">
      <div class="field wide"><label>Origem</label>
        <div class="segmented">
          <button v-for="origin in PAP_ORIGINS" :key="origin" type="button" :class="{ active: form.origin === origin }" @click="form.origin = origin">{{ origin }}</button>
        </div>
      </div>
      <div class="field wide"><label>Documento de origem</label>
        <input v-if="form.origin !== 'Criação direta da área'" v-model="form.originCode" :placeholder="ORIGIN_HINT[form.origin]" required />
        <input v-else :value="DIRECT_ORIGIN" disabled />
      </div>
      <div class="field wide"><label>Título</label><input v-model="form.title" required placeholder="O que precisa ser revisto" /></div>
      <div class="field"><label>Fim previsto</label><input v-model="form.deadline" type="date" :min="todayIso" required /></div>
      <div class="field"><label>Produto (opcional)</label>
        <select v-model="form.itemId"><option value="">Nenhum</option><option v-for="item in products" :key="item.id" :value="item.id">{{ item.code }} · {{ item.name }}</option></select>
      </div>
      <div class="field wide"><label>Escopo (opcional)</label><textarea v-model="form.scope" rows="3" placeholder="O que se espera da revisão" /></div>
      <div class="drawer-actions wide">
        <button class="button" type="submit">Criar pedido</button>
        <button class="button secondary" type="button" @click="closeForm">Cancelar</button>
      </div>
    </form>
  </BaseModal>
</template>
