<style scoped>
.panel-controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.temp-grid { display: grid; gap: 10px; }
.temp-tile { display: flex; justify-content: space-between; align-items: center; border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; background: white; cursor: pointer; font: inherit; text-align: left; }
.temp-tile strong { font: 700 18px Outfit; color: #1F2D3A; display: block; }
.temp-tile small { color: var(--muted); font-size: 11.5px; }
.temp-tile[data-temp="Quente"] { border-left: 4px solid #c2410c; }
.temp-tile[data-temp="Morno"] { border-left: 4px solid #d97706; }
.temp-tile[data-temp="Frio"] { border-left: 4px solid #3a58a3; }
.temp-tile.on[data-temp="Quente"] { background: #fdeee9; }
.temp-tile.on[data-temp="Morno"] { background: #fff6e9; }
.temp-tile.on[data-temp="Frio"] { background: #EEF4FB; }
.sales-funnel-row small { color: var(--muted); font-size: 11px; white-space: nowrap; }
.expand-row td { background: #F6F9FD; }
.expand-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px 18px; padding: 6px 2px; }
.expand-grid span { display: block; font-size: 10.5px; font-weight: 700; letter-spacing: .5px; text-transform: uppercase; color: var(--muted); }
.more-readings { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12.5px; color: var(--muted); margin: 4px 2px 0; }
.goal-month.frozen input { background: #f3f5f7; }
</style>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Target } from 'lucide-vue-next'
import BaseModal from '../../components/BaseModal.vue'
import StatusBadge from '../../components/StatusBadge.vue'
import { attentionList, commercialProposals, conversionOf, frozenMonths, goalOf, nextActionOf, openSince, rateGoal, salesFunnel } from '../../domain/commercial'
import { billingForMonth, conquestsIn, openLegacyImportIssues, partnersWithoutOwner } from '../../domain/crmRoutine'
import { today } from '../../domain/engine'
import { CRM_TEMPERATURES, PRODUCT_STAGES, SOLUTION_STAGES, funnelOf, opportunityIsOpen } from '../../domain/enterprise'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import type { OpportunityTemperature } from '../../types/domain'
import { fmtCurrency, fmtDate } from '../../utils/format'
import { crmScope, useCrmScope } from './shared'

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const stageColors = ['#a8521b', '#c47a3a', '#5b47b0', '#2c7368', '#36703e', '#2a5f9e', '#6b3d8f']

const store = useErpStore()
const ui = useUiStore()
const router = useRouter()
const { opportunities: scoped, tenantIds, canTeam, companies, defaultCompanyId, companyName, companyOfRecord } = useCrmScope()
const ownerFilter = computed(() => canTeam.value ? (crmScope.owner ? [crmScope.owner] : undefined) : [ui.sessionUserId])

/** "Todas as empresas" (vazio) soma as empresas ativas; a padrão abre selecionada. */
const company = ref(defaultCompanyId.value)
const companyIds = computed(() => company.value ? [company.value] : companies.value.map(entry => entry.id))
const opportunities = computed(() => scoped.value.filter(entry => companyIds.value.includes(companyOfRecord(entry))))

const year = Number(today().slice(0, 4))
const month = ref(Number(today().slice(5, 7)) - 1)
const period = ref<'month' | 'quarter' | 'year'>('month')
const temperature = ref<OpportunityTemperature | ''>('')
const expanded = ref('')

/* Faturamento do período: meta aprovada contra as notas elegíveis. */
const periodMonths = computed(() => {
  if (period.value === 'year') return Array.from({ length: 12 }, (_, index) => index)
  if (period.value === 'quarter') {
    const start = Math.floor(month.value / 3) * 3
    return [start, start + 1, start + 2]
  }
  return [month.value]
})
const monthKey = (index: number) => `${year}-${String(index + 1).padStart(2, '0')}`
const title = computed(() => period.value === 'month' ? `Faturamento de ${MONTHS[month.value].toLowerCase()}`
  : period.value === 'quarter' ? `Faturamento do ${Math.floor(month.value / 3) + 1}º trimestre de ${year}` : `Faturamento de ${year}`)
const billing = computed(() => periodMonths.value.map(index => billingForMonth(store.state, tenantIds.value, monthKey(index), ownerFilter.value, today(), companyIds.value)))
const goal = computed(() => goalOf(store.state, ui.activeTenantId, companyIds.value, year))
const approvedGoal = computed(() => billing.value.every(entry => entry.goal === null) ? null : billing.value.reduce((sum, entry) => sum + (entry.goal ?? 0), 0))
const workingGoal = computed(() => periodMonths.value.reduce((total, index) => total + goal.value.months[index], 0))
const pending = computed(() => goal.value.pending.length > 0)
const actual = computed(() => billing.value.every(entry => entry.actual === null) ? null : billing.value.reduce((sum, entry) => sum + (entry.actual ?? 0), 0))
const ratio = computed(() => approvedGoal.value && actual.value !== null ? actual.value / approvedGoal.value : null)
const gap = computed(() => approvedGoal.value !== null && actual.value !== null ? Math.max(0, approvedGoal.value - actual.value) : null)
const notes = computed(() => billing.value.reduce((sum, entry) => sum + entry.eligible.length, 0))
const openOpportunities = computed(() => opportunities.value.filter(opportunityIsOpen))
const openProposals = computed(() => {
  const ids = new Set(opportunities.value.map(entry => entry.id))
  return commercialProposals(store.state).filter(row => !!row.opportunityId && ids.has(row.opportunityId) && !!row.proposal && !['Faturada', 'Cancelada'].includes(row.stage))
})
const conversion = computed(() => conversionOf(opportunities.value))
const pct = (value: number | null) => value === null ? '—' : `${Math.round(value * 1000) / 10}%`

/* Soluções Zontec: aparece com "Todas as empresas" ou com a Zontec escolhida. */
const showSolutions = computed(() => !company.value || /zontec/i.test(companyName(company.value)))
const solutionOpen = computed(() => openOpportunities.value.filter(entry => funnelOf(entry) === 'Soluções'))
const contracted = computed(() => periodMonths.value.reduce((sum, index) => sum + conquestsIn(store.state, tenantIds.value, monthKey(index), ownerFilter.value, companyIds.value).mrr, 0))

/* Funil, temperatura e oportunidades. */
const stages = computed(() => crmScope.funnel === 'Soluções' ? SOLUTION_STAGES.filter(stage => stage !== 'Implantação') : PRODUCT_STAGES)
const filtered = computed(() => opportunities.value.filter(entry => !temperature.value || (entry.temperature ?? 'Frio') === temperature.value))
const funnelRows = computed(() => {
  const rows = salesFunnel(filtered.value.filter(entry => stages.value === PRODUCT_STAGES ? funnelOf(entry) === 'Produtos' : funnelOf(entry) === 'Soluções'), stages.value)
  const peak = Math.max(1, ...rows.map(row => row.count))
  return rows.map((row, index) => {
    const half = (row.count === 0 ? 0.18 : 0.42 + 0.58 * (row.count / peak)) * (1 - (index / Math.max(1, rows.length - 1)) * 0.52) * 48
    const next = rows[index + 1]
    const nextHalf = next ? (next.count === 0 ? 0.18 : 0.42 + 0.58 * (next.count / peak)) * (1 - ((index + 1) / Math.max(1, rows.length - 1)) * 0.52) * 48 : half * 0.62
    const bottom = nextHalf > half ? half * 0.9 : Math.max(nextHalf, half * 0.72)
    return { ...row, color: stageColors[index], points: `${50 - half},0.6 ${50 + half},0.6 ${50 + bottom},19.4 ${50 - bottom},19.4` }
  })
})
/** Temperatura: oportunidades em aberto e ganhas; perdidas ficam de fora. */
const byTemperature = (value: OpportunityTemperature) => opportunities.value.filter(entry => entry.stage !== 'Perdido' && (entry.temperature ?? 'Frio') === value)
const attention = computed(() => attentionList(filtered.value, today()))
const pendencyTone = (value: string) => value === 'Em dia' ? 'success' : value === 'Ação vencida' ? 'danger' : 'warning'
const untriaged = computed(() => canTeam.value && store.can('crm.carteira.gerir') ? partnersWithoutOwner(store.state).length : 0)
const legacyPending = computed(() => canTeam.value && store.can('crm.carteira.gerir') ? openLegacyImportIssues(store.state).length : 0)

/* Meta da empresa escolhida, ou de todas, dividida igualmente ao gravar. */
const canApprove = computed(() => store.can('crm.meta.aprovar') && pending.value && goal.value.pending.every(entry => entry.savedBy !== ui.userName))
const frozen = computed(() => frozenMonths(year))
const goalForm = reactive({ open: false, total: 0, months: [] as number[] })
function editGoal() {
  goalForm.months = goal.value.months.map(value => Math.round(value))
  goalForm.total = goalForm.months.reduce((sum, value) => sum + value, 0)
  goalForm.open = true
}
const goalSum = computed(() => goalForm.months.reduce((sum, value) => sum + (Number(value) || 0), 0))
watch(goalSum, value => { if (goalForm.open) goalForm.total = value })
function spread() {
  goalForm.months = rateGoal(Number(goalForm.total) || 0, goalForm.months.map(value => Number(value) || 0), frozen.value)
}
function saveGoal() {
  if (store.saveSalesGoal(ui.activeTenantId, company.value, year, goalForm.months.map(value => Number(value) || 0))) goalForm.open = false
}
const pick = (value: OpportunityTemperature) => { temperature.value = temperature.value === value ? '' : value }
</script>

<template>
  <article class="card item-hero" data-tour="crm-goal">
    <div class="section-head" style="margin-top:0">
      <div>
        <h2>{{ title }}</h2>
        <p>Notas fiscais conciliadas com o Omie, sem intercompany, canceladas e devolvidas.</p>
      </div>
      <div class="panel-controls">
        <select v-model="company" class="filter" aria-label="Empresa" data-tour="crm-company">
          <option value="">Todas as empresas</option>
          <option v-for="entry in companies" :key="entry.id" :value="entry.id">{{ entry.tradeName }}</option>
        </select>
        <select v-if="period !== 'year'" v-model.number="month" class="filter" aria-label="Mês"><option v-for="(name, index) in MONTHS" :key="name" :value="index">{{ name }}</option></select>
        <div class="segmented">
          <button :class="{ active: period === 'month' }" @click="period = 'month'">Mensal</button>
          <button :class="{ active: period === 'quarter' }" @click="period = 'quarter'">Trimestral</button>
          <button :class="{ active: period === 'year' }" @click="period = 'year'">Anual</button>
        </div>
        <button v-if="canApprove" class="button small" @click="store.approveSalesGoal(ui.activeTenantId, companyIds, year)">Aprovar meta</button>
        <button class="button secondary small" @click="editGoal"><Target :size="14" /> Definir metas</button>
      </div>
    </div>
    <p v-if="pending" class="notice warning">Há meta gravada esperando a aprovação de outra pessoa. Até lá ela não mede o atingimento.</p>
    <div class="kpi-strip">
      <div class="kpi"><span>Meta</span><strong>{{ approvedGoal === null ? (workingGoal ? fmtCurrency(workingGoal) : '—') : fmtCurrency(approvedGoal) }}</strong><small>{{ approvedGoal === null && workingGoal ? 'aguarda aprovação' : company ? companyName(company) : 'todas as empresas' }}</small></div>
      <div class="kpi"><span>Faturado</span><strong>{{ actual === null ? 'Sem conciliação' : fmtCurrency(actual) }}</strong><small>{{ notes }} nota(s) conciliada(s) no Omie</small></div>
      <div class="kpi warning"><span>Atingimento</span><strong>{{ pct(ratio) }}</strong><small>sobre a meta selecionada</small></div>
      <div class="kpi" :class="{ danger: (gap ?? 0) > 0 }"><span>Faltante</span><strong>{{ gap === null ? '—' : fmtCurrency(gap) }}</strong><small>para a meta do período</small></div>
      <div class="kpi"><span>Em aberto</span><strong>{{ fmtCurrency(openOpportunities.reduce((sum, entry) => sum + entry.value, 0)) }}</strong><small style="display:block">{{ openOpportunities.length }} oportunidades</small><small style="display:block">{{ openProposals.length }} propostas</small></div>
      <div class="kpi"><span>Conversão</span><strong>{{ pct(conversion.rate) }}</strong><small>{{ conversion.won }} ganho(s) · {{ conversion.lost }} perdido(s)</small></div>
    </div>
  </article>

  <article v-if="showSolutions" class="card" data-tour="crm-solutions">
    <div class="section-head" style="margin-top:0"><div><h2>Soluções Zontec</h2><p>Mensalidade e implantação da trilha Soluções.</p></div></div>
    <div class="kpi-strip" style="border-top:0; padding-top:0">
      <div class="kpi"><span>MRR estimado em aberto</span><strong>{{ fmtCurrency(solutionOpen.reduce((sum, entry) => sum + (entry.mrr ?? 0), 0)) }}</strong><small>{{ solutionOpen.length }} oportunidade(s)</small></div>
      <div class="kpi"><span>Implantação em aberto</span><strong>{{ fmtCurrency(solutionOpen.reduce((sum, entry) => sum + entry.value, 0)) }}</strong></div>
      <div class="kpi"><span>MRR contratado</span><strong>{{ fmtCurrency(contracted) }}</strong><small>aceites do período</small></div>
    </div>
  </article>

  <p v-if="untriaged || legacyPending" class="notice">
    <template v-if="untriaged">{{ untriaged }} cliente(s) ativo(s) sem vendedor na carteira. </template>
    <template v-if="legacyPending">{{ legacyPending }} oportunidade(s) importada(s) do CRM anterior sem vendedor. </template>
    <RouterLink to="/crm/equipe" class="link">Fazer a triagem</RouterLink>
  </p>

  <div class="grid-equal">
    <article class="card">
      <div class="section-head" style="margin-top:0"><div><h2>Funil de vendas</h2><p>Quantidade e valor por fase.</p></div><StatusBadge :value="temperature || 'Todas'" /></div>
      <div class="sales-funnel">
        <div v-for="row in funnelRows" :key="row.stage" class="sales-funnel-row">
          <span>{{ row.stage }}</span>
          <svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><polygon :points="row.points" :fill="row.color" /></svg>
          <b>{{ row.count }}</b>
          <small>{{ fmtCurrency(row.value) }}</small>
        </div>
      </div>
    </article>
    <article class="card">
      <div class="section-head" style="margin-top:0"><div><h2>Temperatura</h2><p>Em aberto e ganhas. Clique para filtrar o funil e a lista.</p></div></div>
      <div class="temp-grid">
        <button v-for="value in CRM_TEMPERATURES" :key="value" type="button" class="temp-tile" :data-temp="value" :class="{ on: temperature === value }" :aria-pressed="temperature === value" @click="pick(value)">
          <div><StatusBadge :value="value" /><small style="display:block; margin-top:4px">{{ byTemperature(value).length }} oportunidade(s)</small></div>
          <strong>{{ fmtCurrency(byTemperature(value).reduce((sum, entry) => sum + entry.value, 0)) }}</strong>
        </button>
      </div>
    </article>
  </div>

  <article class="card flush" data-tour="crm-attention">
    <div class="section-head"><div><h2>Oportunidades</h2><p>Em aberto, com a pendência primeiro{{ temperature ? `. Só ${temperature.toLowerCase()}` : '' }}.</p></div></div>
    <table class="dense">
      <thead><tr><th>Código</th><th>Oportunidade</th><th>Cliente</th><th>Vendedor</th><th>Fase</th><th>Previsão</th><th>Pendência</th><th>Empresa</th></tr></thead>
      <tbody>
        <template v-for="{ entry, pendency } in attention" :key="entry.id">
          <tr class="clickable" :class="{ selected: expanded === entry.id }" @click="expanded = expanded === entry.id ? '' : entry.id">
            <td><span class="code">{{ entry.id }}</span></td>
            <td><span class="cell-main">{{ entry.title }}</span></td>
            <td>{{ store.partnerName(entry.partnerId) }}</td>
            <td>{{ store.userName(entry.ownerId) }}</td>
            <td><StatusBadge :value="entry.stage" /></td>
            <td :class="{ 'risk-text': entry.expectedClose < today() }">{{ fmtDate(entry.expectedClose) }}</td>
            <td><StatusBadge :value="pendency" :tone="pendencyTone(pendency)" /></td>
            <td>{{ companyName(companyOfRecord(entry)) }}</td>
          </tr>
          <tr v-if="expanded === entry.id" class="expand-row">
            <td colspan="8">
              <div class="expand-grid">
                <div><span>Status</span>{{ entry.statusNote || 'Em andamento' }}</div>
                <div><span>Tempo em aberto</span>{{ openSince(store.state, entry).days }} dias, desde {{ fmtDate(openSince(store.state, entry).since) }} ({{ openSince(store.state, entry).from }})</div>
                <div><span>Valor</span>{{ fmtCurrency(entry.value) }}</div>
                <div><span>Próxima ação</span>{{ nextActionOf(entry)?.text ?? '—' }}<template v-if="nextActionOf(entry)"> · {{ fmtDate(nextActionOf(entry)!.at) }}</template></div>
              </div>
              <div class="filter-row" style="justify-content:flex-end"><button class="button small" @click.stop="router.push(`/crm/oportunidade/${entry.id}`)">Abrir oportunidade</button></div>
            </td>
          </tr>
        </template>
      </tbody>
    </table>
    <p v-if="!attention.length" class="empty-note">Nenhuma oportunidade encontrada.</p>
  </article>

  <p class="more-readings">
    Outras leituras:
    <RouterLink to="/crm/faturamento">Faturamento por competência</RouterLink>
    <RouterLink to="/crm/canais">Canais</RouterLink>
    <RouterLink v-if="canTeam" to="/crm/equipe">Equipe</RouterLink>
  </p>

  <BaseModal :open="goalForm.open" :title="`Meta de ${year}`" subtitle="Depois de gravada, outra pessoa aprova." width="660px" @close="goalForm.open = false">
    <p v-if="!company" class="notice">Com Todas as empresas, cada mês aberto é dividido igualmente entre {{ companies.map(entry => entry.tradeName).join(', ') }}.</p>
    <div class="form-grid">
      <div class="field"><label>Empresa</label><input :value="company ? companyName(company) : 'Todas as empresas'" disabled /></div>
      <div class="field">
        <label>Soma do ano</label>
        <input v-model.number="goalForm.total" type="number" min="0" style="font: 700 18px Outfit" />
        <small>Os meses abaixo somam {{ fmtCurrency(goalSum) }}.</small>
      </div>
    </div>
    <div class="filter-row" style="margin:4px 0 12px"><button type="button" class="button secondary small" :disabled="frozen >= 12" @click="spread">Ratear igualmente</button><span class="cell-sub">Divide a soma entre os meses que ainda não passaram.</span></div>
    <div class="form-grid">
      <div v-for="(name, index) in MONTHS" :key="name" class="field goal-month" :class="{ frozen: index < frozen }">
        <label>{{ name }}</label>
        <input v-model.number="goalForm.months[index]" type="number" min="0" :disabled="index < frozen" />
        <small v-if="index < frozen">Congelada</small>
      </div>
    </div>
    <template #footer>
      <button class="button secondary" @click="goalForm.open = false">Cancelar</button>
      <button class="button" :disabled="!(goalSum > 0) || frozen >= 12" @click="saveGoal">Gravar meta</button>
    </template>
  </BaseModal>
</template>
