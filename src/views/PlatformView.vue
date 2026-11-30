<script setup lang="ts">
import { reactive } from 'vue'
import { useRouter } from 'vue-router'
import { Building2 } from 'lucide-vue-next'
import { useCnpjLookup } from '../composables/useCnpjLookup'
import { useErpStore } from '../stores/erp'

const store = useErpStore()
const router = useRouter()
const lookup = useCnpjLookup()
const { form: company, states, cities, identified, consulting, note, onDocument, onState } = lookup
const admin = reactive({ name: '', email: '' })

const companiesOf = (tenantId: string) => store.state.companies.filter(entry => entry.tenantId === tenantId)

function createTenant() {
  if (!identified.value || !company.state || !company.city) return
  const id = store.createTenant({ ...company, adminName: admin.name, adminEmail: admin.email })
  if (!id) return
  lookup.reset()
  admin.name = ''
  admin.email = ''
}
function openTenant(id: string) {
  store.enterCompany(id)
  router.push('/')
}
</script>

<template>
  <div class="toolbar" data-tour="platform-intro"><p>O usuário mestre abre o tenant, a organização que usa o ERP. Ele não opera o ERP. O tenant nasce com a empresa padrão, o perfil Admin e o primeiro administrador. As demais empresas (Roboflex, Zontec...) e as chaves do Omie são cadastradas dentro dele, na Administração.</p></div>

  <section class="grid-2">
    <article class="card">
      <div class="section-head"><div><h2><Building2 :size="18" /> Tenants</h2><p>Na prática há um só. Dentro dele ficam as empresas (Roboflex, Zontec...).</p></div></div>
      <table>
        <thead><tr><th>Tenant</th><th>Documento</th><th>Empresas</th><th></th></tr></thead>
        <tbody>
          <tr v-for="tenant in store.state.tenants" :key="tenant.id">
            <td><span class="cell-main">{{ tenant.tradeName }}</span><span class="cell-sub">{{ tenant.legalName }} · {{ tenant.city }}<template v-if="tenant.state">/{{ tenant.state }}</template></span></td>
            <td>{{ tenant.document }}</td>
            <td>{{ companiesOf(tenant.id).map(entry => entry.tradeName).join(' · ') || '—' }}</td>
            <td><button class="button small" @click="openTenant(tenant.id)">Entrar</button></td>
          </tr>
        </tbody>
      </table>
    </article>
    <article class="card">
      <div class="section-head"><div><h2>Novo tenant</h2><p>Cria o tenant, a empresa padrão, o Admin com todas as funcionalidades do código e o primeiro usuário.</p></div></div>
      <div class="form-grid">
        <div class="field wide">
          <label>CNPJ<span class="required-mark" title="Obrigatório">*</span></label>
          <input :value="company.document" class="filter" inputmode="numeric" autocomplete="off" placeholder="00.000.000/0001-00" required @input="onDocument" />
          <p class="hint">{{ consulting ? 'Consultando o cadastro do CNPJ…' : note }}</p>
        </div>
        <div class="field"><label>Razão social<span class="required-mark" title="Obrigatório">*</span></label><input v-model="company.legalName" class="filter" :disabled="!identified" required /></div>
        <div class="field"><label>Nome fantasia</label><input v-model="company.tradeName" class="filter" :disabled="!identified" /></div>
        <div class="field"><label>Estado<span class="required-mark" title="Obrigatório">*</span></label>
          <select v-model="company.state" class="filter" :disabled="!identified" required @change="onState">
            <option v-for="state in states" :key="state.uf" :value="state.uf">{{ state.name }}</option>
          </select>
        </div>
        <div class="field"><label>Cidade<span class="required-mark" title="Obrigatório">*</span></label>
          <select v-model="company.city" class="filter" :disabled="!identified || !company.state" required>
            <option v-for="city in cities" :key="city" :value="city">{{ city }}</option>
          </select>
        </div>
        <div class="field"><label>Primeiro administrador<span class="required-mark" title="Obrigatório">*</span></label><input v-model="admin.name" class="filter" :disabled="!identified" required /></div>
        <div class="field"><label>E-mail<span class="required-mark" title="Obrigatório">*</span></label><input v-model="admin.email" class="filter" type="email" :disabled="!identified" required /></div>
      </div>
      <button class="button small" @click="createTenant">Cadastrar tenant</button>
    </article>
  </section>
</template>
