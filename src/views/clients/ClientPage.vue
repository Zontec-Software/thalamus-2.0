<style scoped>
.client-hero { padding: 20px 24px; margin-bottom: 14px; }
.client-head { display: flex; gap: 16px; align-items: flex-start; }
.client-avatar { width: 56px; height: 56px; border-radius: 14px; background: var(--navy); color: #fff; display: grid; place-items: center; font: 700 18px Outfit; flex: none; }
.client-head h2 { margin: 0; font: 700 22px Outfit; letter-spacing: -.3px; color: var(--navy); }
.client-head .cell-sub { display: block; margin-top: 3px; font-size: 13px; }
.client-pending { display: inline-flex; align-items: center; gap: 4px; margin-top: 6px; padding: 2px 9px; border-radius: 999px; background: #FFF3D6; color: #8A5A00; font-size: 11px; font-weight: 600; cursor: help; }
.client-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 20px; }
.client-tile { border: 1px solid transparent; border-radius: 12px; background: #F4F6F9; padding: 12px 16px; min-width: 0; }
.client-tile.pending { border-color: #F0B429; background: #FFF8E6; }
.client-tile > span { display: block; font-size: 11px; font-weight: 700; letter-spacing: .5px; text-transform: uppercase; color: var(--muted); }
.client-tile select, .client-tile strong { display: block; max-width: 100%; margin-top: 4px; border: 0; background: transparent; padding: 0; font: 700 20px Outfit; color: var(--navy); }
.client-tile select { width: 100%; appearance: none; padding-right: 22px; cursor: pointer; text-overflow: ellipsis; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236F7582' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right center; }
.client-tile select:disabled { cursor: default; opacity: 1; background-image: none; }
.client-tile small { display: block; margin-top: 4px; font-size: 12px; color: var(--muted); }
.client-panel { padding: 0; overflow: hidden; }
.client-panel .orc-tabs { margin: 0; padding: 0 12px; }
.client-body { padding: 20px 24px; }
.client-columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.client-columns > section:first-child { padding-right: 24px; border-right: 1px solid var(--border); }
.client-columns > section:last-child { padding-left: 24px; }
.lookup-note { display: flex; align-items: center; gap: 6px; margin: 0; font-size: 12px; color: var(--muted); }
.client-contacts { border-top: 1px solid var(--border); margin-top: 8px; padding-top: 18px; }
.contact-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 12px; }
.contact-mail { display: flex; align-items: flex-end; gap: 6px; }
.contact-mail .field { flex: 1; }
.contact-mail .icon-plain { margin-bottom: 20px; }
.client-foot { display: flex; justify-content: flex-end; gap: 8px; border-top: 1px solid var(--border); margin-top: 18px; padding-top: 18px; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.field.missing input, .field.missing select { border-color: #F0B429; background: #FFF8E6; }
.client-body .partner-h-row + table { margin-bottom: 18px; }
@media (max-width: 900px) {
  .client-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .client-columns { grid-template-columns: 1fr; }
  .client-columns > section:first-child { padding-right: 0; border-right: 0; }
  .client-columns > section:last-child { padding-left: 0; }
  .contact-row { grid-template-columns: 1fr; }
}
</style>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AlertTriangle, ChevronRight, FileText, Loader2, Paperclip, Plus, Trash2, X } from 'lucide-vue-next'
import CrumbBack from '../../components/CrumbBack.vue'
import StatusBadge from '../../components/StatusBadge.vue'
import { BRAZIL_STATES, lookupCnpj, maskCnpj, maskCpf, onlyDigits, validCnpj } from '../../domain/brazil'
import { averageTicket, clientRelation, suggestVertical } from '../../domain/commercial'
import { currentOwnerOf } from '../../domain/crmEffort'
import { COMMERCIAL_CLASSES } from '../../domain/crmRoutine'
import { today } from '../../domain/engine'
import { maskPhone } from '../../domain/organization'
import { CLIENT_VERTICALS, PERSON_LABEL, clientMissing, clientPendencies } from '../../domain/partners'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import type { CommercialClass, PartnerContact } from '../../types/domain'
import { fmtCurrency, fmtDate, fmtDateTime } from '../../utils/format'
import { useCompanies } from '../crm/shared'

type Tab = 'cadastro' | 'personalizacao' | 'relacao' | 'historico'
const TABS: { id: Tab; label: string }[] = [
  { id: 'cadastro', label: 'Cadastro' }, { id: 'personalizacao', label: 'Personalização' }, { id: 'relacao', label: 'Relação' }, { id: 'historico', label: 'Histórico' },
]

const store = useErpStore()
const ui = useUiStore()
const route = useRoute()
const router = useRouter()
const { companies, companyName } = useCompanies()

const partner = computed(() => store.state.partners.find(entry => entry.id === route.params.id))
const tab = computed<Tab>(() => TABS.some(entry => entry.id === route.query.aba) ? route.query.aba as Tab : 'cadastro')
const setTab = (id: Tab) => router.replace({ query: { ...route.query, aba: id === 'cadastro' ? undefined : id } })
const ownerId = computed(() => partner.value ? currentOwnerOf(partner.value) : undefined)
/** O aviso da aba Cadastro conta seis campos; o selo e os destaques mostram todas as pendências. */
const missing = computed(() => partner.value ? clientMissing(partner.value) : [])
const pendencies = computed(() => partner.value ? clientPendencies(partner.value, ownerId.value) : [])
const initials = computed(() => (partner.value?.name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase())
const seat = computed(() => partner.value?.addresses.find(entry => entry.purpose === 'Sede') ?? partner.value?.addresses[0])
const ticket = computed(() => partner.value ? averageTicket(store.state, partner.value.id) : { value: null, count: 0 })
const sellers = computed(() => store.crmSellers([ui.activeTenantId]))
const canWallet = computed(() => store.can('crm.carteira.gerir'))
const canEdit = computed(() => store.can('modulo.parceiros.gerir') || store.can('modulo.crm.gerir'))

/* Aba Cadastro: edição local, gravada de uma vez. */
const form = reactive({
  personType: 'Jurídica' as 'Física' | 'Jurídica', legalName: '', tradeName: '', document: '', companyId: '',
  address: { line: '', number: '', district: '', zip: '', city: '', state: '' }, contacts: [] as PartnerContact[],
})
const lookup = reactive({ busy: false, note: '', last: '' })
function load() {
  const current = partner.value
  if (!current) return
  const address = seat.value
  Object.assign(form, {
    personType: current.personType, legalName: current.legalName, tradeName: current.tradeName, document: current.document, companyId: current.companyId ?? '',
    address: { line: address?.line ?? '', number: address?.number ?? '', district: address?.district ?? '', zip: address?.zip ?? '', city: address?.city ?? '', state: address?.state ?? '' },
    contacts: current.contacts.length ? current.contacts.map(entry => ({ ...entry })) : [{ name: '', duty: '', email: '', phone: '' }],
  })
  Object.assign(lookup, { busy: false, note: '', last: onlyDigits(current.document) })
}
watch(() => partner.value?.id, load, { immediate: true })
const lacks = (field: string) => pendencies.value.includes(field)
const addContact = () => form.contacts.push({ name: '', duty: '', email: '', phone: '' })
const maskDocument = () => { form.document = form.personType === 'Física' ? maskCpf(form.document) : maskCnpj(form.document) }
function pickPersonType() {
  form.document = ''
  lookup.note = ''
}

/* CNPJ novo e válido consulta a base pública e preenche só o que está vazio, menos a razão social. */
watch(() => onlyDigits(form.document), async digits => {
  if (form.personType !== 'Jurídica' || digits.length !== 14 || digits === lookup.last) return
  lookup.last = digits
  if (!validCnpj(digits)) { lookup.note = 'CNPJ inválido.'; return }
  lookup.busy = true
  lookup.note = ''
  const result = await lookupCnpj(digits)
  lookup.busy = false
  if (!result.ok) { lookup.note = 'CNPJ não localizado na base pública.'; return }
  const card = result.value
  form.legalName = card.legalName || form.legalName
  form.tradeName = form.tradeName || card.tradeName
  Object.assign(form.address, {
    line: card.street || form.address.line, number: card.number || form.address.number, district: card.district || form.address.district,
    zip: card.zip || form.address.zip, city: card.city || form.address.city, state: card.state || form.address.state,
  })
  const main = form.contacts[0]
  if (main) Object.assign(main, { phone: main.phone || card.phone || '', email: main.email || card.email || '' })
  const vertical = partner.value?.vertical ? '' : suggestVertical(card.activity)
  lookup.note = `Dados preenchidos com a consulta pública do CNPJ${vertical ? `. Segmento sugerido: ${vertical}` : ''}.`
})

function saveRegistration() {
  if (!partner.value) return
  const contacts = form.contacts.filter(entry => entry.name.trim() || entry.email?.trim() || entry.phone?.trim())
  if (store.saveClientRegistration(partner.value.id, { ...form, companyId: form.companyId || undefined, contacts })) load()
}

/* Cabeçalho: classe, segmento e vendedor gravam ao escolher. */
function pickClass(event: Event) {
  if (partner.value) store.setCommercialClass(partner.value.id, (event.target as HTMLSelectElement).value as CommercialClass)
}
function pickVertical(event: Event) {
  if (partner.value) store.setPartnerVertical(partner.value.id, (event.target as HTMLSelectElement).value)
}
function pickOwner(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (partner.value && value && value !== ownerId.value) store.assignPartnerOwner(partner.value.id, value, today())
}

/* Aba Personalização. */
const sending = reactive({ id: '' })
const readFile = (file: File) => new Promise<{ name: string; mime: string; size: number; dataUrl?: string }>(resolve => {
  const reader = new FileReader()
  reader.onload = () => resolve({ name: file.name, mime: file.type, size: file.size, dataUrl: file.size < 400_000 ? String(reader.result) : undefined })
  reader.readAsDataURL(file)
})
async function pickFiles(patternId: string, event: Event) {
  const input = event.target as HTMLInputElement
  if (!partner.value || !input.files?.length) return
  sending.id = patternId
  const files = await Promise.all(Array.from(input.files).map(readFile))
  input.value = ''
  store.addPatternFiles(partner.value.id, patternId, files)
  sending.id = ''
}

/* Aba Personalização: dados da empresa de cada padrão gravam ao sair do campo. */
function savePattern(patternId: string, field: 'cnpj' | 'companyName' | 'responsible', event: Event) {
  const current = partner.value?.patterns?.find(entry => entry.id === patternId)
  if (!partner.value || !current) return
  const input = event.target as HTMLInputElement
  const value = field === 'cnpj' ? maskCnpj(input.value) : input.value.trim()
  if (value === (current[field] ?? '')) return
  const patch = { cnpj: current.cnpj, companyName: current.companyName, responsible: current.responsible, [field]: value }
  if (!store.updatePartnerPattern(partner.value.id, patternId, patch)) input.value = current[field] ?? ''
}

/* Aba Relação: as propostas e os pedidos (propostas aprovadas em diante), com a nota vinculada. */
const relation = computed(() => partner.value ? clientRelation(store.state, partner.value.id) : { proposals: [], orders: [] })
type RelationRow = (typeof relation.value.proposals)[number]
function openDocument(row: RelationRow) {
  if (row.proposal) router.push(`/pedidos/proposta/${row.proposal.id}`)
  else if (row.order) ui.orderDrawer = row.order.id
}

/* Aba Histórico: linha do tempo "descrição • usuário". */
const history = computed(() => {
  if (!partner.value) return []
  const audit = partner.value.audit.map(entry => ({ at: entry.at, text: entry.before !== undefined || entry.after !== undefined ? `${entry.text}: ${entry.before ?? '—'} → ${entry.after ?? '—'}` : entry.text, actor: entry.actor }))
  const events = store.state.events.filter(entry => entry.ref === partner.value!.id).map(entry => ({ at: entry.at, text: entry.text, actor: entry.actor }))
  return [...audit, ...events].sort((a, b) => b.at.localeCompare(a.at))
})
</script>

<template>
  <div v-if="!partner" class="card"><p class="empty-note">Cliente não encontrado. <RouterLink to="/clientes" class="link">Voltar para Parceiros</RouterLink></p></div>
  <template v-else>
    <nav class="crumb-bar" aria-label="Caminho">
      <CrumbBack fallback="/clientes" title="Voltar para Parceiros" />
      <RouterLink to="/clientes" class="crumb">Parceiros</RouterLink>
      <ChevronRight :size="14" class="sep" />
      <span class="crumb here">{{ partner.name }}</span>
    </nav>

    <article class="card client-hero" data-tour="client-header">
      <div class="client-head">
        <span class="client-avatar" aria-hidden="true">{{ initials }}</span>
        <div>
          <h2>{{ partner.name }}</h2>
          <span class="cell-sub">{{ [seat?.city, seat?.state].filter(Boolean).join('/') || 'Cidade não informada' }}</span>
          <span v-if="pendencies.length" class="client-pending" :title="`Falta preencher: ${pendencies.join(', ')}`"><AlertTriangle :size="13" /> Cadastro incompleto</span>
        </div>
      </div>
      <div class="client-metrics">
        <div class="client-tile" :class="{ pending: lacks('classe') }">
          <span>Classe</span>
          <select :value="partner.commercialClass ?? ''" :disabled="!canWallet" aria-label="Classe" @change="pickClass"><option value="" disabled></option><option v-for="value in COMMERCIAL_CLASSES" :key="value" :value="value">{{ value }}</option></select>
          <small>Faixa comercial</small>
        </div>
        <div class="client-tile" :class="{ pending: lacks('segmento') }">
          <span>Segmento</span>
          <select :value="partner.vertical ?? ''" :disabled="!canEdit" aria-label="Segmento" @change="pickVertical"><option value="" disabled>Selecionar</option><option v-for="value in CLIENT_VERTICALS" :key="value" :value="value">{{ value }}</option></select>
          <small>Atuação do cliente</small>
        </div>
        <div class="client-tile">
          <span>Ticket médio</span>
          <strong>{{ ticket.value === null ? '—' : fmtCurrency(ticket.value) }}</strong>
          <small>{{ ticket.count ? `${ticket.count} ${ticket.count === 1 ? 'pedido' : 'pedidos'} com nota fiscal` : 'Nenhum pedido com nota fiscal' }}</small>
        </div>
        <div class="client-tile" :class="{ pending: lacks('vendedor') }">
          <span>Vendedor</span>
          <select :value="ownerId ?? ''" :disabled="!canWallet" aria-label="Vendedor" @change="pickOwner"><option value="" disabled>Selecionar</option><option v-for="link in sellers" :key="link.id" :value="link.userId">{{ store.userName(link.userId) }}</option></select>
          <small>Dono da carteira</small>
        </div>
      </div>
    </article>

    <article class="card client-panel">
      <nav class="orc-tabs" role="tablist" aria-label="Seções do cliente" data-tour="client-tabs">
        <button v-for="entry in TABS" :key="entry.id" type="button" role="tab" :aria-selected="tab === entry.id" :class="{ on: tab === entry.id }" @click="setTab(entry.id)">{{ entry.label }}</button>
      </nav>

      <form v-if="tab === 'cadastro'" class="client-body" data-tour="client-registration" @submit.prevent="saveRegistration">
        <p v-if="missing.length" class="notice warning">
          Cadastro incompleto: {{ missing.length }} {{ missing.length === 1 ? 'campo destacado ainda falta ser preenchido.' : 'campos destacados ainda faltam ser preenchidos.' }}
        </p>
        <div class="client-columns">
          <section class="form-grid">
            <div class="field"><label for="cli-rua">Rua</label><input id="cli-rua" v-model="form.address.line" placeholder="Logradouro" :disabled="!canEdit" /></div>
            <div class="field"><label for="cli-numero">Nº</label><input id="cli-numero" v-model="form.address.number" placeholder="Número" :disabled="!canEdit" /></div>
            <div class="field"><label for="cli-bairro">Bairro</label><input id="cli-bairro" v-model="form.address.district" placeholder="Bairro" :disabled="!canEdit" /></div>
            <div class="field"><label for="cli-cep">CEP</label><input id="cli-cep" v-model="form.address.zip" placeholder="00000-000" :disabled="!canEdit" /></div>
            <div class="field" :class="{ missing: lacks('cidade') }"><label for="cli-cidade">Cidade</label><input id="cli-cidade" v-model="form.address.city" placeholder="Cidade" :disabled="!canEdit" /></div>
            <div class="field" :class="{ missing: lacks('estado') }"><label for="cli-estado">Estado</label><select id="cli-estado" v-model="form.address.state" :disabled="!canEdit"><option value="">UF</option><option v-for="uf in BRAZIL_STATES" :key="uf.uf" :value="uf.uf">{{ uf.uf }} · {{ uf.name }}</option></select></div>
          </section>
          <section class="form-grid">
            <div class="field"><label for="cli-fantasia">Nome fantasia</label><input id="cli-fantasia" v-model="form.tradeName" placeholder="Como o cliente é conhecido" :disabled="!canEdit" /></div>
            <div class="field" :class="{ missing: lacks('nome') }"><label for="cli-razao">Razão social</label><input id="cli-razao" v-model="form.legalName" placeholder="Nome jurídico" :disabled="!canEdit" /></div>
            <div class="field"><label for="cli-pessoa">Pessoa</label><select id="cli-pessoa" v-model="form.personType" :disabled="!canEdit" @change="pickPersonType"><option value="Jurídica">{{ PERSON_LABEL['Jurídica'] }}</option><option value="Física">{{ PERSON_LABEL['Física'] }}</option></select></div>
            <div class="field" :class="{ missing: lacks('CPF/CNPJ') }"><label for="cli-doc">{{ form.personType === 'Física' ? 'CPF' : 'CNPJ' }}</label><input id="cli-doc" v-model="form.document" :placeholder="form.personType === 'Física' ? '000.000.000-00' : '00.000.000/0000-00'" :disabled="!canEdit" @input="maskDocument" /></div>
            <div class="field" :class="{ missing: lacks('parceria') }"><label for="cli-parceria">Parceria</label><select id="cli-parceria" v-model="form.companyId" :disabled="!canEdit"><option value="" disabled>Selecionar</option><option v-for="company in companies" :key="company.id" :value="company.id">{{ company.tradeName }}</option></select></div>
            <p v-if="lookup.busy || lookup.note" class="lookup-note wide"><Loader2 v-if="lookup.busy" :size="13" class="spin" />{{ lookup.busy ? 'Consultando CNPJ…' : lookup.note }}</p>
          </section>
        </div>

        <div class="client-contacts">
          <div v-for="(contact, index) in form.contacts" :key="index" class="contact-row">
            <div class="field" :class="{ missing: index === 0 && lacks('contato principal') }"><label :for="`cli-contato-${index}`">{{ index === 0 ? 'Contato' : `Contato ${index + 1}` }}</label><input :id="`cli-contato-${index}`" v-model="contact.name" placeholder="Nome do contato" :disabled="!canEdit" /></div>
            <div class="field" :class="{ missing: index === 0 && lacks('e-mail ou telefone') }"><label :for="`cli-fone-${index}`">Telefone</label><input :id="`cli-fone-${index}`" :value="contact.phone" placeholder="(00) 0000-0000" :disabled="!canEdit" @input="contact.phone = maskPhone(($event.target as HTMLInputElement).value)" /></div>
            <div class="contact-mail">
              <div class="field" :class="{ missing: index === 0 && lacks('e-mail ou telefone') }"><label :for="`cli-mail-${index}`">E-mail</label><input :id="`cli-mail-${index}`" v-model="contact.email" type="email" placeholder="contato@empresa.com.br" :disabled="!canEdit" /></div>
              <button v-if="canEdit" type="button" class="icon-plain" :title="`Remover ${contact.name || 'contato'}`" @click="form.contacts.splice(index, 1)"><Trash2 :size="15" /></button>
            </div>
          </div>
          <button v-if="canEdit" type="button" class="button secondary small" @click="addContact"><Plus :size="13" /> Adicionar contato</button>
        </div>

        <div v-if="canEdit" class="client-foot">
          <button type="button" class="button secondary" @click="load">Desfazer</button>
          <button type="submit" class="button">Salvar cadastro</button>
        </div>
      </form>

      <div v-else-if="tab === 'personalizacao'" class="client-body" data-tour="client-patterns">
        <div class="partner-h-row">
          <p class="cell-sub">Cada item da proposta escolhe um padrão do cliente. O padrão em proposta em andamento não pode ser excluído.</p>
          <button v-if="canEdit" type="button" class="button secondary small" @click="store.addPartnerPattern(partner.id)"><Plus :size="13" /> Adicionar padrão</button>
        </div>
        <div class="info-cards">
          <div v-for="(pattern, position) in partner.patterns ?? []" :key="pattern.id" class="info-card">
            <strong>Padrão {{ position + 1 }}<button v-if="canEdit" type="button" class="icon-plain" :title="`Excluir Padrão ${position + 1}`" @click="store.removePartnerPattern(partner.id, pattern.id)"><Trash2 :size="14" /></button></strong>
            <div class="field"><label>CNPJ</label><input :value="pattern.cnpj ?? ''" placeholder="00.000.000/0000-00" :disabled="!canEdit" @change="savePattern(pattern.id, 'cnpj', $event)" /></div>
            <div class="field"><label>Nome da empresa</label><input :value="pattern.companyName ?? ''" placeholder="O que este padrão atende" :disabled="!canEdit" @change="savePattern(pattern.id, 'companyName', $event)" /></div>
            <div class="field"><label>Responsável</label><input :value="pattern.responsible ?? ''" :disabled="!canEdit" @change="savePattern(pattern.id, 'responsible', $event)" /></div>
            <span v-for="file in pattern.files" :key="file.id">
              <FileText :size="12" />
              <a v-if="file.dataUrl" :href="file.dataUrl" :download="file.name" target="_blank" rel="noopener">{{ file.name }}</a>
              <template v-else>{{ file.name }}</template>
              <button v-if="canEdit" type="button" class="icon-plain" :title="`Remover ${file.name}`" @click="store.removePatternFile(partner.id, pattern.id, file.id)"><X :size="12" /></button>
            </span>
            <span v-if="!pattern.files.length" class="cell-sub">Nenhum arquivo inserido.</span>
            <label v-if="canEdit" class="button secondary small"><Paperclip :size="13" /> {{ sending.id === pattern.id ? 'Enviando…' : 'Inserir arquivos' }}<input type="file" multiple hidden :disabled="sending.id === pattern.id" @change="pickFiles(pattern.id, $event)" /></label>
          </div>
          <p v-if="!(partner.patterns ?? []).length" class="empty-note">Nenhum padrão cadastrado ainda.</p>
        </div>
      </div>

      <div v-else-if="tab === 'relacao'" class="client-body" data-tour="client-relation">
        <div class="partner-h-row"><h3 class="partner-h">Propostas</h3></div>
        <table class="dense">
          <thead><tr><th>Proposta</th><th>Data de criação</th><th>Valor</th><th>Etapa</th></tr></thead>
          <tbody>
            <tr v-for="row in relation.proposals" :key="row.key" class="clickable" @click="openDocument(row)">
              <td><span class="code">{{ row.number }}</span><span class="cell-sub">versão {{ row.version }}</span></td>
              <td>{{ fmtDate(row.date) }}</td>
              <td>{{ fmtCurrency(row.value) }}</td>
              <td><StatusBadge :value="row.stage" /></td>
            </tr>
          </tbody>
        </table>
        <p v-if="!relation.proposals.length" class="empty-note">Nenhuma proposta registrada para {{ partner.name }}.</p>
        <div class="partner-h-row"><h3 class="partner-h">Pedidos</h3></div>
        <table class="dense">
          <thead><tr><th>Pedido</th><th>Data de criação</th><th>Valor</th><th>Etapa</th><th>Nota vinculada</th></tr></thead>
          <tbody>
            <tr v-for="row in relation.orders" :key="row.key" class="clickable" @click="openDocument(row)">
              <td><span class="code">{{ row.order?.id ?? row.number }}</span><span class="cell-sub">{{ row.number }} · {{ companyName(row.companyId) }}</span></td>
              <td>{{ fmtDate(row.date) }}</td>
              <td>{{ fmtCurrency(row.value) }}</td>
              <td><StatusBadge :value="row.stage" /></td>
              <td>{{ row.invoice ?? '—' }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="!relation.orders.length" class="empty-note">Nenhum pedido registrado para {{ partner.name }}.</p>
      </div>

      <div v-else class="client-body" data-tour="client-history">
        <ol class="timeline">
          <li v-for="(entry, index) in history" :key="index"><i /><div><strong>{{ entry.text }} • {{ entry.actor }}</strong><span>{{ fmtDateTime(entry.at) }}</span></div></li>
          <li v-if="!history.length"><i /><div><strong>Cadastro de demonstração</strong></div></li>
        </ol>
      </div>
    </article>
  </template>
</template>
