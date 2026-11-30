<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus } from 'lucide-vue-next'
import StatusBadge from './StatusBadge.vue'
import { useCnpjLookup } from '../composables/useCnpjLookup'
import { useErpStore } from '../stores/erp'
import { useUiStore } from '../stores/ui'
import type { Company } from '../types/domain'

const store = useErpStore()
const ui = useUiStore()
const lookup = useCnpjLookup()
const { form, states, cities, identified, consulting, note, onDocument, onState } = lookup
const editingId = ref<string | null>(null)

const canManage = computed(() => store.can('modulo.empresas.gerir'))
const companies = computed(() => store.state.companies.filter(entry => entry.tenantId === ui.activeTenantId))
const connectionOf = (companyId: string) => store.state.omieConnections.find(entry => entry.companyId === companyId)

function start(entry?: Company) {
  editingId.value = entry?.id ?? ''
  if (entry) void lookup.fill(entry)
  else lookup.reset()
}
function cancel() {
  editingId.value = null
  lookup.reset()
}
const payload = (entry: Company) => ({ id: entry.id, legalName: entry.legalName, tradeName: entry.tradeName, document: entry.document, state: entry.state, city: entry.city })
function save() {
  if (!identified.value || !form.state || !form.city) return
  if (store.saveCompany({ id: editingId.value || undefined, ...form })) cancel()
}
const makeDefault = (entry: Company) => store.saveCompany({ ...payload(entry), isDefault: true })
const toggleStatus = (entry: Company) => store.setCompanyStatus(entry.id, entry.status === 'Ativa' ? 'Inativa' : 'Ativa')
</script>

<template>
  <div class="toolbar">
    <p>As empresas que operam dentro deste tenant (Roboflex, Zontec...). Usuários, parceiros, produtos e pessoas são comuns a todas. O registro que carrega a empresa segue para o Omie dela; o que não carrega usa a empresa padrão.</p>
    <button v-if="canManage" data-tour="new-record" class="button" @click="start()"><Plus :size="15" /> Nova empresa</button>
  </div>

  <article class="card flush" data-tour="record-list">
    <div v-if="editingId !== null" class="inline-form">
      <div class="form-grid">
        <div class="field wide">
          <label>CNPJ<span class="required-mark" title="Obrigatório">*</span></label>
          <input :value="form.document" class="filter" inputmode="numeric" autocomplete="off" placeholder="00.000.000/0001-00" required @input="onDocument" />
          <p class="hint">{{ consulting ? 'Consultando o cadastro do CNPJ…' : note }}</p>
        </div>
        <div class="field"><label>Razão social<span class="required-mark" title="Obrigatório">*</span></label><input v-model="form.legalName" class="filter" :disabled="!identified" required /></div>
        <div class="field"><label>Nome fantasia</label><input v-model="form.tradeName" class="filter" :disabled="!identified" /></div>
        <div class="field"><label>Estado<span class="required-mark" title="Obrigatório">*</span></label>
          <select v-model="form.state" class="filter" :disabled="!identified" required @change="onState">
            <option v-for="state in states" :key="state.uf" :value="state.uf">{{ state.name }}</option>
          </select>
        </div>
        <div class="field"><label>Cidade<span class="required-mark" title="Obrigatório">*</span></label>
          <select v-model="form.city" class="filter" :disabled="!identified || !form.state" required>
            <option v-for="city in cities" :key="city" :value="city">{{ city }}</option>
          </select>
        </div>
      </div>
      <div class="filter-row"><button class="button" @click="save">Salvar</button><button class="button secondary" @click="cancel">Cancelar</button></div>
    </div>
    <table>
      <thead><tr><th>Empresa</th><th>CNPJ</th><th>Omie</th><th>Situação</th><th></th></tr></thead>
      <tbody>
        <tr v-for="entry in companies" :key="entry.id">
          <td>
            <span class="cell-main">{{ entry.tradeName }}<span v-if="entry.isDefault" class="chip active" style="margin-left:8px" title="Usada quando o registro não carrega empresa">Padrão</span></span>
            <span class="cell-sub">{{ entry.legalName }} · {{ entry.city }}<template v-if="entry.state">/{{ entry.state }}</template></span>
          </td>
          <td>{{ entry.document }}</td>
          <td><span class="status" :class="connectionOf(entry.id)?.status === 'Simulada' ? 'success' : 'neutral'">{{ connectionOf(entry.id)?.status ?? 'Sem chave' }}</span></td>
          <td><StatusBadge :value="entry.status" /></td>
          <td>
            <div v-if="canManage" class="filter-row">
              <button class="button secondary small" @click="start(entry)">Editar</button>
              <button v-if="!entry.isDefault && entry.status === 'Ativa'" class="button secondary small" @click="makeDefault(entry)">Tornar padrão</button>
              <button v-if="!entry.isDefault" class="button secondary small" @click="toggleStatus(entry)">{{ entry.status === 'Ativa' ? 'Inativar' : 'Reativar' }}</button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="!companies.length" class="empty-note">Nenhuma empresa cadastrada.</p>
  </article>
</template>
