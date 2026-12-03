<style scoped>
.client-tools { position: static; transform: none; justify-content: flex-end; flex-wrap: wrap; padding: 14px 18px 14px; margin-bottom: 4px; }
.client-tools .grow { flex: 1 1 240px; min-width: 0; }
.cnpj-row { display: flex; gap: 8px; }
.cnpj-row input { flex: 1; }
</style>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Plus, Search } from 'lucide-vue-next'
import BaseModal from '../../components/BaseModal.vue'
import { lookupCnpj, maskCnpj, maskCpf, onlyDigits, validCnpj } from '../../domain/brazil'
import { suggestVertical } from '../../domain/commercial'
import { currentOwnerOf } from '../../domain/crmEffort'
import { clientPendencies } from '../../domain/partners'
import { useErpStore } from '../../stores/erp'
import type { BusinessPartner } from '../../types/domain'
import TablePager from '../products/TablePager.vue'
import { usePager } from '../products/shared'
import { useCompanies } from '../crm/shared'

const store = useErpStore()
const router = useRouter()
const typed = ref('')
const query = ref('')

const { companies, defaultCompanyId, companyName, companyOfRecord } = useCompanies()
const clients = computed(() => store.state.partners.filter(entry => entry.roles.includes('Cliente')))
const seat = (partner: BusinessPartner) => partner.addresses.find(entry => entry.purpose === 'Sede') ?? partner.addresses[0]
const ownerOf = (partner: BusinessPartner) => currentOwnerOf(partner)
const partnership = (partner: BusinessPartner) => companyName(companyOfRecord(partner))
const haystack = (partner: BusinessPartner) => [partner.name, partner.legalName, partner.document, seat(partner)?.city, seat(partner)?.state, partner.vertical, partner.commercialClass,
  ownerOf(partner) ? store.userName(ownerOf(partner)!) : '', ...partner.contacts.flatMap(entry => [entry.name, entry.email, entry.phone]), partnership(partner)].join(' ').toLowerCase()
/** Um texto só, procurado em todas as colunas. */
const filtered = computed(() => {
  const term = query.value.trim().toLowerCase()
  return clients.value.filter(entry => !term || haystack(entry).includes(term)).sort((a, b) => a.name.localeCompare(b.name))
})
const { page, size, pages, slice } = usePager(filtered, 25, 'clientes')

/* Novo parceiro: PJ consulta a Receita sozinha ao completar 14 dígitos; sem retorno, salva com a razão social digitada. */
const blank = () => ({ personType: 'Jurídica' as 'Física' | 'Jurídica', document: '', legalName: '', tradeName: '', contactName: '', email: '', phone: '', companyId: defaultCompanyId.value, vertical: '', address: undefined as undefined | { line: string; number?: string; district?: string; zip?: string; city: string; state: string } })
const form = reactive({ open: false, looking: false, lookupNote: '', ...blank() })
function openNew() {
  Object.assign(form, blank(), { open: true, lookupNote: '' })
}
let consulted = ''
const maskDocument = () => {
  form.document = form.personType === 'Física' ? maskCpf(form.document) : maskCnpj(form.document)
  const digits = onlyDigits(form.document)
  if (form.personType === 'Jurídica' && digits.length === 14 && digits !== consulted) void consult()
  if (digits.length < 14) form.lookupNote = ''
}
async function consult() {
  const digits = onlyDigits(form.document)
  consulted = digits
  if (!validCnpj(digits)) { form.lookupNote = 'CNPJ inválido.'; return }
  form.looking = true
  form.lookupNote = 'Consultando CNPJ...'
  const result = await lookupCnpj(digits)
  form.looking = false
  if (!result.ok) { form.lookupNote = 'CNPJ não localizado na base pública.'; return }
  const card = result.value
  form.legalName = card.legalName
  form.tradeName = card.tradeName
  form.vertical = suggestVertical(card.activity)
  form.address = { line: card.street ?? '', number: card.number, district: card.district, zip: card.zip, city: card.city, state: card.state }
  if (!form.email && card.email) form.email = card.email
  if (!form.phone && card.phone) form.phone = card.phone
  form.lookupNote = `${card.legalName}${form.vertical ? ` · Segmento sugerido: ${form.vertical}` : ''}`
}
const documentOk = computed(() => onlyDigits(form.document).length === (form.personType === 'Física' ? 11 : 14))
const contactOk = computed(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) || onlyDigits(form.phone).length >= 10)
const ready = computed(() => documentOk.value && !form.looking && !!form.legalName.trim() && !!form.contactName.trim() && contactOk.value && !!form.companyId)
function save() {
  const partner = store.createClient({
    personType: form.personType, document: form.document, legalName: form.legalName, tradeName: form.tradeName, contactName: form.contactName,
    email: form.email, phone: form.phone, companyId: form.companyId, vertical: form.vertical || undefined, address: form.address,
  })
  if (partner && partner !== true) form.open = false
}
</script>

<template>
  <article class="card flush" data-tour="record-list">
    <form class="list-tools client-tools" @submit.prevent="query = typed">
      <input v-model="typed" class="filter grow" placeholder="Buscar em todas as colunas" aria-label="Buscar clientes" />
      <button type="submit" class="button secondary"><Search :size="14" /> Buscar</button>
      <button v-if="store.can('modulo.parceiros.gerir') || store.can('modulo.crm.gerir')" type="button" class="button" data-tour="new-record" @click="openNew"><Plus :size="14" /> Novo parceiro</button>
    </form>

    <table class="dense">
      <thead><tr><th>Cliente</th><th>Cidade</th><th>Segmento</th><th>Classe</th><th>Vendedor</th><th>Contato principal</th><th>Empresa</th></tr></thead>
      <tbody>
        <tr v-for="partner in slice" :key="partner.id" class="clickable" @click="router.push(`/clientes/${partner.id}`)">
          <td>
            <RouterLink :to="`/clientes/${partner.id}`" class="cell-main" @click.stop>{{ partner.name }}</RouterLink>
            <span v-if="clientPendencies(partner, ownerOf(partner)).length" class="status warning" :title="`Falta preencher: ${clientPendencies(partner, ownerOf(partner)).join(', ')}`">Cadastro incompleto</span>
          </td>
          <td>{{ [seat(partner)?.city, seat(partner)?.state].filter(Boolean).join('/') || '—' }}</td>
          <td>{{ partner.vertical ?? '—' }}</td>
          <td>{{ partner.commercialClass ?? '' }}</td>
          <td>{{ ownerOf(partner) ? store.userName(ownerOf(partner)!) : '—' }}</td>
          <td><span class="cell-main">{{ partner.contacts[0]?.name ?? '—' }}</span><span class="cell-sub">{{ partner.contacts[0]?.email || partner.contacts[0]?.phone || '' }}</span></td>
          <td>{{ partnership(partner) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="!filtered.length" class="empty-note">Nenhum parceiro encontrado.</p>
    <TablePager v-model:page="page" v-model:size="size" :pages="pages" :range="`${filtered.length} cliente(s)`" />
  </article>

  <BaseModal :open="form.open" title="Novo parceiro" subtitle="O CNPJ é consultado ao completar 14 dígitos. Sem retorno, informe a razão social. Quem cadastra fica como vendedor da carteira." width="620px" @close="form.open = false">
    <div class="form-grid">
      <div class="field">
        <label>Tipo</label>
        <div class="segmented">
          <button type="button" :class="{ active: form.personType === 'Jurídica' }" @click="form.personType = 'Jurídica'; form.document = ''; form.legalName = ''">Pessoa jurídica</button>
          <button type="button" :class="{ active: form.personType === 'Física' }" @click="form.personType = 'Física'; form.document = ''; form.legalName = ''">Pessoa física</button>
        </div>
      </div>
      <div class="field">
        <label>{{ form.personType === 'Física' ? 'CPF' : 'CNPJ' }}</label>
        <div class="cnpj-row">
          <input v-model="form.document" :placeholder="form.personType === 'Física' ? '000.000.000-00' : '00.000.000/0000-00'" @input="maskDocument" />
        </div>
        <small v-if="form.lookupNote">{{ form.lookupNote }}</small>
      </div>
      <div class="field wide">
        <label>{{ form.personType === 'Física' ? 'Nome' : 'Razão social' }}</label>
        <input v-model="form.legalName" :placeholder="form.personType === 'Jurídica' ? 'Preenchida pela consulta do CNPJ ou digitada' : ''" />
      </div>
      <div class="field"><label>Contato principal</label><input v-model="form.contactName" /></div>
      <div class="field"><label>Parceria</label><select v-model="form.companyId"><option v-for="company in companies" :key="company.id" :value="company.id">{{ company.tradeName }}</option></select></div>
      <div class="field"><label>E-mail</label><input v-model="form.email" type="email" /></div>
      <div class="field"><label>Telefone</label><input v-model="form.phone" placeholder="(00) 00000-0000" /></div>
    </div>
    <p v-if="!contactOk && (form.email || form.phone)" class="notice warning">Informe um e-mail válido ou um telefone com DDD.</p>
    <template #footer>
      <button class="button secondary" @click="form.open = false">Cancelar</button>
      <button class="button" :disabled="!ready" @click="save">Salvar parceiro</button>
    </template>
  </BaseModal>
</template>
