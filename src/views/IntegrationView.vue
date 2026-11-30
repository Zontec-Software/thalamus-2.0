<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { CheckCircle2, CloudDownload, RotateCcw, TriangleAlert } from 'lucide-vue-next'
import MetricCard from '../components/MetricCard.vue'
import StatusBadge from '../components/StatusBadge.vue'
import { OWNERSHIP } from '../services/omie/gateway'
import { OMIE_ENTITIES } from '../domain/registry'
import { useErpStore } from '../stores/erp'
import { useUiStore } from '../stores/ui'
import type { OmieEntity, OmieEntitySource } from '../types/domain'
import { fmtDateTime } from '../utils/format'

const store = useErpStore()
const ui = useUiStore()
const syncing = ref(false)
const filter = ref<'todos' | 'erro' | 'pendente' | 'ignorado'>('todos')

const logs = computed(() => store.state.syncLogs.filter(log => filter.value === 'todos' || log.status === filter.value))
type SourceValue = OmieEntitySource['source']
type DirectionValue = OmieEntitySource['direction']
const companies = computed(() => store.state.companies.filter(entry => entry.tenantId === ui.activeTenantId))
const connections = computed(() => store.state.omieConnections.filter(entry => entry.tenantId === ui.activeTenantId))
const anyConnected = computed(() => connections.value.some(entry => entry.status === 'Simulada'))
const canKeys = computed(() => store.can('integracao.chave.gerir'))
const freeCompanies = computed(() => companies.value.filter(entry => entry.status === 'Ativa' && !connections.value.some(connection => connection.companyId === entry.id)))
const key = reactive({ open: false, id: '', companyId: '', appKey: '', accountLabel: '', secret: '' })
const maskKey = (value: string) => value.length > 6 ? `${value.slice(0, 3)}••••${value.slice(-3)}` : value ? '••••' : '—'
function editKey(id?: string) {
  const current = connections.value.find(entry => entry.id === id)
  Object.assign(key, { open: true, id: current?.id ?? '', companyId: current?.companyId ?? freeCompanies.value[0]?.id ?? '', appKey: current?.appKey ?? '', accountLabel: current?.accountLabel ?? '', secret: '' })
}
function saveKey() {
  if (store.saveOmieKey({ id: key.id || undefined, companyId: key.companyId, appKey: key.appKey, accountLabel: key.accountLabel, secretProvided: key.secret.length > 0 })) {
    key.open = false
    key.secret = ''
  }
}
const canDecide = computed(() => store.can('integracao.fonte.decidir'))
const sourceOf = (entity: OmieEntity) => store.state.omieSources.find(entry => entry.tenantId === ui.activeTenantId && entry.entity === entity)
function decide(entity: OmieEntity, source: SourceValue, direction?: DirectionValue) {
  const fitting: DirectionValue = source === 'Thalamus' && direction === 'Receber' ? 'Enviar' : source === 'Omie' && direction === 'Enviar' ? 'Receber' : direction ?? 'Bidirecional'
  store.setOmieSource(entity, source, fitting)
}
const count = (status: string) => store.state.syncLogs.filter(log => log.status === status).length

async function sync() {
  syncing.value = true
  await store.syncOmie()
  syncing.value = false
}

function reset() {
  if (confirm('Restaurar todos os dados da demonstração para o cenário inicial?')) store.resetDemo()
}
</script>

<template>
  <div class="toolbar">
    <p>Uma única camada de integração (backend) com fila e reprocessamento. Cada dado tem uma fonte oficial: nada é digitado duas vezes. Sem Omie, o Thalamus funciona sozinho.</p>
    <div class="filter-row">
      <button class="button secondary" @click="reset"><RotateCcw :size="14" /> Restaurar demonstração</button>
      <button class="button" :disabled="syncing" @click="sync"><CloudDownload :size="15" /> {{ syncing ? 'Consultando…' : 'Sincronizar agora' }}</button>
    </div>
  </div>

  <section class="metrics">
    <MetricCard label="Sincronizados" :value="count('sincronizado')" detail="Últimas transações" :icon="CheckCircle2" trend="positive" />
    <MetricCard label="Pendentes" :value="count('pendente')" detail="Na fila de envio" :icon="CloudDownload" />
    <MetricCard label="Com erro" :value="count('erro')" detail="Exigem correção de cadastro" :icon="TriangleAlert" :trend="count('erro') ? 'negative' : 'positive'" />
    <MetricCard label="Pedidos aguardando no Omie" :value="store.state.omieQueue.length" detail="Aprovados, ainda não importados" :icon="CloudDownload" />
  </section>

  <article class="card flush" data-tour="sync-table">
    <div class="section-head">
      <div><h2>Transações com o Omie</h2><p>Erros ficam visíveis e podem ser reprocessados após a correção</p></div>
      <div class="filter-row">
        <button v-for="option in (['todos', 'erro', 'pendente', 'ignorado'] as const)" :key="option" class="chip" :class="{ active: filter === option }" @click="filter = option">{{ option }}</button>
      </div>
    </div>
    <table>
      <thead><tr><th>Quando</th><th>Entidade</th><th>Referência</th><th>Direção</th><th>Mensagem</th><th>Situação</th><th></th></tr></thead>
      <tbody>
        <tr v-for="log in logs" :key="log.id">
          <td>{{ fmtDateTime(log.at) }}</td><td>{{ log.entity }}</td><td><span class="cell-main">{{ log.reference }}</span></td><td>{{ log.direction }}</td>
          <td>{{ log.message }}</td><td><StatusBadge :value="log.status" /></td>
          <td><button v-if="log.status === 'erro'" class="button secondary small" @click="store.retrySync(log.id)">Reprocessar</button></td>
        </tr>
      </tbody>
    </table>
    <p v-if="!logs.length" class="empty-note">Nenhuma transação neste filtro.</p>
  </article>

  <article class="card flush" data-tour="integration-keys">
    <div class="section-head">
      <div><h2>Chaves do Omie por empresa</h2><p>Cada empresa tem a sua conta no Omie. O registro que carrega a empresa vai para a chave dela; o que não carrega usa a empresa padrão. O segredo é aceito e descartado: o navegador só guarda que ele foi informado. A chamada real ao Omie continua simulada.</p></div>
      <button v-if="canKeys" class="button small" :disabled="!freeCompanies.length" :title="freeCompanies.length ? '' : 'Todas as empresas ativas já têm chave'" @click="editKey()">Nova chave</button>
    </div>
    <div v-if="key.open" class="inline-form">
      <div class="form-grid">
        <div class="field"><label>Empresa</label>
          <select v-model="key.companyId" class="filter" :disabled="!!key.id">
            <option v-for="company in (key.id ? companies : freeCompanies)" :key="company.id" :value="company.id">{{ company.tradeName }}</option>
          </select>
        </div>
        <div class="field"><label>Chave da aplicação</label><input v-model="key.appKey" class="filter" autocomplete="off" /></div>
        <div class="field"><label>Nome da conta</label><input v-model="key.accountLabel" class="filter" /></div>
        <div class="field"><label>Segredo</label><input v-model="key.secret" class="filter" type="password" autocomplete="new-password" placeholder="Informe para marcar como definido" /></div>
      </div>
      <div class="filter-row"><button class="button" :disabled="!key.companyId || !key.appKey.trim()" @click="saveKey">Salvar chave</button><button class="button secondary" @click="key.open = false">Cancelar</button></div>
    </div>
    <table>
      <thead><tr><th>Empresa</th><th>Conta</th><th>Chave</th><th>Segredo</th><th>Situação</th><th></th></tr></thead>
      <tbody>
        <tr v-for="company in companies" :key="company.id">
          <template v-for="connection in [connections.find(entry => entry.companyId === company.id)]" :key="connection?.id ?? company.id">
            <td><span class="cell-main">{{ company.tradeName }}</span><span class="cell-sub">{{ company.document }}<template v-if="company.isDefault"> · padrão</template></span></td>
            <td>{{ connection?.accountLabel || '—' }}</td>
            <td><span class="code">{{ connection ? maskKey(connection.appKey) : '—' }}</span></td>
            <td>{{ connection ? (connection.secretDefined ? 'definido' : 'ausente') : '—' }}</td>
            <td><StatusBadge :value="connection?.status ?? 'Não configurada'" /></td>
            <td>
              <div v-if="canKeys" class="filter-row">
                <button v-if="connection" class="button secondary small" @click="editKey(connection.id)">Editar</button>
                <button v-else-if="company.status === 'Ativa'" class="button secondary small" @click="editKey(); key.companyId = company.id">Cadastrar chave</button>
                <button v-if="connection" class="button secondary small" @click="store.removeOmieKey(connection.id)">Remover</button>
              </div>
            </td>
          </template>
        </tr>
      </tbody>
    </table>
    <p v-if="!companies.length" class="empty-note">Cadastre as empresas em Cadastros gerais antes das chaves.</p>
    <p v-if="!canKeys" class="empty-note">Seu perfil consulta. As chaves são de quem tem "Gerir chaves do Omie".</p>
  </article>
  <article class="card flush" data-tour="integration-sources">
    <div class="section-head">
      <div><h2>Fonte oficial por entidade</h2><p>{{ anyConnected ? 'A fonte vale para todas as empresas. Pendente desliga a sincronização daquela entidade até alguém decidir.' : 'Nenhuma empresa com chave Omie: tudo fica só no Thalamus.' }}</p></div>
      <StatusBadge :value="anyConnected ? 'Simulada' : 'Não configurada'" />
    </div>
    <table>
      <thead><tr><th>Entidade</th><th>Fonte</th><th>Sentido</th><th>Decidido por</th></tr></thead>
      <tbody>
        <tr v-for="entity in OMIE_ENTITIES" :key="entity">
          <td><span class="cell-main">{{ entity }}</span></td>
          <td>
            <select class="filter" :value="sourceOf(entity)?.source ?? 'Pendente'" :disabled="!canDecide" @change="decide(entity, ($event.target as HTMLSelectElement).value as SourceValue, sourceOf(entity)?.direction)">
              <option>Thalamus</option><option>Omie</option><option>Pendente</option>
            </select>
          </td>
          <td>
            <select class="filter" :value="sourceOf(entity)?.direction ?? 'Bidirecional'" :disabled="!canDecide || (sourceOf(entity)?.source ?? 'Pendente') === 'Pendente'" @change="decide(entity, sourceOf(entity)?.source ?? 'Pendente', ($event.target as HTMLSelectElement).value as DirectionValue)">
              <option>Enviar</option><option>Receber</option><option>Bidirecional</option>
            </select>
          </td>
          <td>{{ sourceOf(entity)?.decidedBy ? `${sourceOf(entity)!.decidedBy} · ${fmtDateTime(sourceOf(entity)!.decidedAt!)}` : '—' }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="!canDecide" class="empty-note">Seu perfil consulta. A decisão é de quem tem "Decidir fonte oficial".</p>
  </article>

  <article class="card flush" data-tour="integration-rules">
    <div class="section-head"><div><h2>Quem é dono de cada dado</h2><p>Regra que evita divergência entre Omie e Thalamus</p></div></div>
    <table>
      <thead><tr><th>Dado</th><th>Dono</th><th>Direção</th><th>Gatilho</th></tr></thead>
      <tbody>
        <tr v-for="rule in OWNERSHIP" :key="rule.data">
          <td><span class="cell-main">{{ rule.data }}</span></td>
          <td><StatusBadge :value="rule.owner" :tone="rule.owner === 'Omie' ? 'info' : 'success'" /></td>
          <td>{{ rule.direction }}</td><td>{{ rule.trigger }}</td>
        </tr>
      </tbody>
    </table>
  </article>
</template>
