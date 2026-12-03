<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, PackageCheck, Search, Truck, X } from 'lucide-vue-next'
import BaseModal from '../components/BaseModal.vue'
import EmpresaBadge from '../components/EmpresaBadge.vue'
import { today } from '../domain/engine'
import { carrierChoices } from '../domain/partners'
import { shippingCards, shippingSummary, type ShippingCard, type ShippingStatus } from '../domain/shipping'
import { useErpStore } from '../stores/erp'
import { fmtDate, fmtNumber } from '../utils/format'

/**
 * Expedição: o pedido chega quando o planejamento cobriu todas as linhas. Quadro semanal de saídas,
 * embalagem das linhas prontas (parcial quando falta saldo), peso e coleta. A nota é do Omie.
 */
const store = useErpStore()
const search = ref('')
const weekOffset = ref(0)
const summaryOpen = ref<ShippingStatus | null>(null)
const openKey = ref<string | null>(null)
const carrier = ref('')
const weight = ref<number | undefined>()
const receiver = ref('')
const canManage = computed(() => store.can('modulo.expedicao.gerir'))
const carriers = computed(() => carrierChoices(store.state))

const normalize = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const partner = (id: string) => store.state.partners.find(entry => entry.id === id)
const cards = computed(() => shippingCards(store.state))
const filtered = computed(() => {
  const term = normalize(search.value)
  if (!term) return cards.value
  return cards.value.filter(card => [card.number, card.salesOrderId, store.partnerName(card.partnerId), partner(card.partnerId)?.document, card.carrier, card.invoice, card.status,
    ...card.items.flatMap(item => [store.item(item.itemId).code, store.itemLabel(item.itemId)])].some(value => normalize(value).includes(term)))
})
const summary = computed(() => shippingSummary(filtered.value))
const SUMMARY_LABEL: Record<ShippingStatus, string> = { Coletada: 'Propostas coletadas', 'Aguardando coleta': 'Aguardando coleta', 'Para embalagem': 'Para embalagem' }
const DATE_HEADER: Record<ShippingStatus, string> = { Coletada: 'Data da coleta', 'Aguardando coleta': 'Previsão de coleta', 'Para embalagem': 'Coleta estimada' }
const summaryCards = computed(() => summary.value.find(entry => entry.status === summaryOpen.value)?.cards ?? [])
const summaryDate = (card: ShippingCard) => card.collectedAt ?? card.collectionForecast ?? card.departure

/* Quadro semanal: segunda a sexta. */
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const DAY_NAMES = ['SEG', 'TER', 'QUA', 'QUI', 'SEX']
const days = computed(() => {
  const base = new Date(`${today()}T12:00:00`)
  base.setDate(base.getDate() - ((base.getDay() + 6) % 7) + weekOffset.value * 7)
  return DAY_NAMES.map((name, index) => {
    const date = new Date(base)
    date.setDate(base.getDate() + index)
    const value = iso(date)
    return { name, date: value, label: value.slice(8, 10) + '/' + value.slice(5, 7), cards: filtered.value.filter(card => card.departure === value) }
  })
})
const weekLabel = computed(() => `Saídas de ${days.value[0].label} a ${days.value[4].label}`)

/* Ficha do cartão */
const open = computed(() => cards.value.find(card => card.key === openKey.value))
const order = computed(() => open.value ? store.state.salesOrders.find(entry => entry.id === open.value!.salesOrderId) : undefined)
const waiting = computed(() => open.value?.items.filter(item => !item.ready).length ?? 0)
watch(openKey, () => {
  carrier.value = open.value?.carrier && open.value.carrier !== 'A definir' ? open.value.carrier : carriers.value[0] ?? ''
  weight.value = open.value?.weightKg
  receiver.value = ''
})
const origin = (item: ShippingCard['items'][number]) => [...item.opIds, ...(item.fromStock ? ['Estoque'] : [])].join(' + ') || 'Estoque'
const dash = (value?: string) => value ? fmtDate(value) : '—'

function pack() {
  if (!open.value) return
  const dispatch = store.packShipment(open.value.salesOrderId, carrier.value)
  if (dispatch && dispatch !== true) openKey.value = dispatch.id
}
function changeCarrier() {
  if (open.value?.dispatchId && carrier.value && carrier.value !== open.value.carrier) store.setDispatchCarrier(open.value.dispatchId, carrier.value)
}
async function collect() {
  if (open.value?.dispatchId) await store.collectShipment(open.value.dispatchId)
}
function deliver() {
  if (order.value) store.confirmDelivery(order.value.id, receiver.value)
}
</script>

<template>
  <section class="shipping-page">
    <label class="search-inline shipping-search">
      <Search :size="15" />
      <input v-model="search" placeholder="Buscar proposta, cliente, produto, transportadora..." aria-label="Buscar proposta, cliente, produto, transportadora" />
      <button v-if="search" type="button" class="icon-plain" title="Limpar busca" @click="search = ''"><X :size="14" /></button>
    </label>

    <div class="shipping-summary" data-tour="shipping-summary">
      <button v-for="entry in summary" :key="entry.status" type="button" class="summary-box" :class="entry.status === 'Coletada' ? 'collected' : entry.status === 'Aguardando coleta' ? 'waiting' : 'packing'" @click="summaryOpen = entry.status">
        <span class="summary-title">{{ SUMMARY_LABEL[entry.status] }}</span>
        <strong>{{ entry.cards.length }}</strong>
        <span class="summary-list">{{ entry.cards.length ? entry.cards.map(card => card.number).join(' · ') : 'Nenhuma proposta' }}</span>
      </button>
    </div>

    <section class="card flush shipping-board" data-tour="shipping-board">
      <header class="board-head">
        <h2>{{ weekLabel }}</h2>
        <div class="board-nav">
          <button type="button" class="button secondary small" @click="weekOffset--"><ChevronLeft :size="14" /> Semana anterior</button>
          <button type="button" class="button secondary small" @click="weekOffset = 0">Hoje</button>
          <button type="button" class="button secondary small" @click="weekOffset++">Próxima semana <ChevronRight :size="14" /></button>
        </div>
      </header>
      <div class="board-grid">
        <div v-for="day in days" :key="day.date" class="board-day" :class="{ today: day.date === today() }">
          <header>
            <span><strong>{{ day.name }}</strong> {{ day.label }}</span>
            <span class="day-count">{{ day.cards.length }}</span>
          </header>
          <p v-if="day.cards.length > 1" class="day-note">{{ day.cards.length }} propostas acumuladas</p>
          <p v-if="!day.cards.length" class="day-empty">Sem saídas</p>
          <button v-for="card in day.cards" :key="card.key" type="button" class="ship-card" :class="card.tone" @click="openKey = card.key">
            <span class="ship-card-head">
              <strong>{{ card.number }}</strong>
              <span v-if="card.partial" class="ship-flag">Parcial</span>
              <span v-if="card.late" class="ship-flag late">Atrasada</span>
            </span>
            <span class="ship-client">{{ store.partnerName(card.partnerId) }}</span>
            <span v-for="item in card.items" :key="item.lineId" class="ship-item">
              <span>{{ store.item(item.itemId).code }}</span>
              <span>{{ item.quantity }}</span>
              <span :class="item.ready ? 'ok' : 'wait'" :title="item.ready ? 'Saldo disponível' : 'Aguardando saldo em estoque'">{{ item.ready ? 'OK' : '—' }}</span>
            </span>
            <span class="ship-carrier"><Truck :size="12" /> {{ card.carrier }}</span>
          </button>
        </div>
      </div>
    </section>
  </section>

  <BaseModal :open="!!summaryOpen" :title="summaryOpen ? `${SUMMARY_LABEL[summaryOpen]} · ${summaryCards.length}` : ''" :subtitle="summaryOpen ? `Propostas na situação ${SUMMARY_LABEL[summaryOpen].toLowerCase()}.` : ''" width="720px" @close="summaryOpen = null">
    <table v-if="summaryCards.length">
      <thead><tr><th>Proposta</th><th>Cliente</th><th>{{ summaryOpen ? DATE_HEADER[summaryOpen] : '' }}</th><th>Nota fiscal</th></tr></thead>
      <tbody>
        <tr v-for="card in summaryCards" :key="card.key" class="clickable" @click="summaryOpen = null; openKey = card.key">
          <td><span class="cell-main">{{ card.number }}</span></td>
          <td><span class="cell-sub">{{ partner(card.partnerId)?.document }}</span>{{ store.partnerName(card.partnerId) }}</td>
          <td>{{ fmtDate(summaryDate(card)) }}</td>
          <td>{{ card.invoice ?? '—' }}</td>
        </tr>
      </tbody>
    </table>
    <p v-else class="empty-note">Nenhuma proposta nesta situação.</p>
  </BaseModal>

  <BaseModal :open="!!open" :title="open?.number ?? ''" :subtitle="open ? store.partnerName(open.partnerId) : ''" width="780px" @close="openKey = null">
    <template v-if="open">
      <p class="ship-meta">{{ partner(open.partnerId)?.document }} · {{ open.carrier }} · sai em {{ open.departure.slice(8, 10) }}/{{ open.departure.slice(5, 7) }}</p>
      <div class="ship-badges">
        <span class="ship-status" :class="open.tone">{{ open.status }}</span>
        <span class="ship-status" :class="open.dispatchId ? 'embalada' : 'neutral'">{{ open.dispatchId ? 'Embalada' : 'Não embalada' }}</span>
        <span v-if="open.partial" class="ship-status neutral">Embarque parcial</span>
        <span v-if="open.late" class="ship-status pendente">Saída atrasada</span>
        <EmpresaBadge :company-id="open.companyId" />
      </div>

      <table class="ship-lines">
        <thead><tr><th>Produto</th><th class="right">Qtde</th><th>Origem</th><th>Lote</th><th v-if="!open.dispatchId">Saldo</th></tr></thead>
        <tbody>
          <tr v-for="item in open.items" :key="item.lineId">
            <td><span class="cell-main">{{ store.itemLabel(item.itemId) }}</span><span class="cell-sub">{{ store.item(item.itemId).code }}</span></td>
            <td class="right">{{ item.quantity }}</td>
            <td>{{ origin(item) }}</td>
            <td>{{ item.lot ?? '—' }}</td>
            <td v-if="!open.dispatchId"><span :class="item.ready ? 'ok-text' : 'wait-text'">{{ item.ready ? 'Saldo disponível' : 'Aguardando saldo em estoque' }}</span></td>
          </tr>
        </tbody>
      </table>

      <dl class="ship-fields">
        <div><dt>Data de embalagem</dt><dd>{{ dash(open.packedAt) }}</dd></div>
        <div><dt>Data da nota</dt><dd>{{ dash(open.invoiceAt) }}</dd></div>
        <div><dt>Data da coleta</dt><dd>{{ dash(open.collectedAt) }}</dd></div>
        <div><dt>Nota fiscal</dt><dd>{{ open.invoice ?? '—' }}</dd></div>
        <div><dt>Volume (m³)</dt><dd>{{ fmtNumber(open.volumeM3, 3) }}</dd></div>
        <div><dt>Peso unitário (kg)</dt><dd>{{ fmtNumber(open.unitWeightKg, 3) }}</dd></div>
      </dl>

      <div v-if="!open.collectedAt && canManage" class="ship-row">
        <div class="field"><label>Transportadora</label>
          <select v-model="carrier" @change="changeCarrier"><option v-for="choice in carriers" :key="choice">{{ choice }}</option></select>
        </div>
      </div>
      <div class="ship-row">
        <div class="field"><label>Peso total (kg)</label><input v-model.number="weight" type="number" min="0" step="0.1" placeholder="Informar após a embalagem" :disabled="!open.dispatchId || !canManage" /></div>
        <button type="button" class="button secondary" :disabled="!open.dispatchId || !canManage || !weight" @click="store.setDispatchWeight(open.dispatchId!, weight)">Salvar peso</button>
      </div>

      <p v-if="!open.dispatchId && waiting && open.items.length > waiting" class="ship-note">Embarque parcial: {{ waiting }} produto(s) sem saldo continuam em Para embalagem.</p>
      <p v-if="!open.dispatchId && waiting === open.items.length" class="ship-note">Nenhum produto com saldo: aguarde a qualidade aprovar a OP ou o estoque ser reservado.</p>

      <div v-if="open.collectedAt && order?.shipment" class="ship-delivery">
        <p v-if="order.shipment.status === 'Entregue'">Entregue a {{ order.shipment.deliveredTo }} em {{ dash(order.shipment.deliveredAt) }}. A garantia conta a partir daqui.</p>
        <template v-else-if="(order.shipment.status === 'Expedido' || order.shipment.status === 'Faturado') && canManage">
          <div class="field"><label>Recebido por</label><input v-model="receiver" placeholder="Nome de quem recebeu" /></div>
          <button type="button" class="button secondary" :disabled="!receiver.trim()" @click="deliver">Confirmar entrega</button>
        </template>
      </div>
    </template>
    <template v-if="open && canManage && !open.collectedAt" #footer>
      <button v-if="!open.dispatchId" type="button" class="button" :disabled="waiting === open.items.length" @click="pack"><PackageCheck :size="15" /> Marcar como embalada</button>
      <button v-else type="button" class="button" @click="collect"><Truck :size="15" /> Registrar coleta</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.shipping-page { display: grid; gap: 14px; }
.shipping-search { max-width: 560px; }
.shipping-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.summary-box { display: grid; gap: 4px; text-align: left; padding: 14px 16px; border: 1px solid var(--border); border-radius: 12px; background: white; cursor: pointer; }
.summary-box:hover { border-color: #9AA3B2; }
.summary-box strong { font-size: 26px; color: #2C3051; line-height: 1.1; }
.summary-title { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: #6F7582; }
.summary-list { font-size: 12px; color: #4A5160; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.summary-box.collected { border-left: 4px solid #3F8C62; }
.summary-box.waiting { border-left: 4px solid #D9A21B; }
.summary-box.packing { border-left: 4px solid #C0574A; }
.board-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 16px 18px; border-bottom: 1px solid var(--border); }
.board-head h2 { margin: 0; font-size: 16px; color: #2C3051; }
.board-nav { display: flex; gap: 6px; flex-wrap: wrap; }
.board-nav .button { display: inline-flex; align-items: center; gap: 4px; }
.board-grid { display: grid; grid-template-columns: repeat(5, minmax(170px, 1fr)); gap: 10px; padding: 14px; overflow-x: auto; }
.board-day { display: flex; flex-direction: column; gap: 8px; min-height: 220px; padding: 10px; border: 1px solid var(--border); border-radius: 12px; background: #F8F9FA; }
.board-day.today { border: 2px solid #2C3051; background: white; }
.board-day header { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #4A5160; }
.day-count { min-width: 22px; padding: 1px 7px; border-radius: 999px; background: #E6E9EE; text-align: center; font-weight: 700; font-size: 11px; }
.day-note { margin: 0; font-size: 11px; font-weight: 600; color: #7A5A0B; }
.day-empty { margin: auto 0; text-align: center; font-size: 12px; color: #9AA3B2; }
.ship-card { display: grid; gap: 4px; text-align: left; padding: 10px; border: 1px solid var(--border); border-left-width: 4px; border-radius: 10px; background: white; cursor: pointer; font-size: 12px; }
.ship-card.embalada { border-left-color: #3F8C62; background: #F3FAF5; }
.ship-card.completa { border-left-color: #D9A21B; background: #FEFBF2; }
.ship-card.pendente { border-left-color: #C0574A; background: #FDF5F3; }
.ship-card-head { display: flex; align-items: center; gap: 6px; }
.ship-card-head strong { color: #2C3051; font-size: 13px; }
.ship-flag { padding: 0 6px; border-radius: 999px; background: #E6E9EE; color: #4A5160; font-size: 10px; font-weight: 700; }
.ship-flag.late { background: #FBE7E2; color: #9C3A2E; }
.ship-client { color: #4A5160; font-weight: 600; }
.ship-item { display: grid; grid-template-columns: 1fr auto 26px; gap: 6px; color: #4A5160; }
.ship-item .ok { color: #256047; font-weight: 700; text-align: right; }
.ship-item .wait { color: #9C3A2E; font-weight: 700; text-align: right; }
.ship-carrier { display: inline-flex; align-items: center; gap: 4px; color: #6F7582; }
.ship-meta { margin: 0 0 8px; font-size: 12px; color: #6F7582; }
.ship-badges { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 14px; }
.ship-status { padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; }
.ship-status.embalada { background: #E4F3E9; color: #256047; }
.ship-status.completa { background: #FDF3D6; color: #7A5A0B; }
.ship-status.pendente { background: #FBE7E2; color: #9C3A2E; }
.ship-status.neutral { background: #F1F3F6; color: #5A6270; }
.ship-lines { margin-bottom: 14px; }
.right { text-align: right; }
.ok-text { color: #256047; font-weight: 600; font-size: 12px; }
.wait-text { color: #9C3A2E; font-weight: 600; font-size: 12px; }
.ship-fields { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 0 0 14px; }
.ship-fields div { padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; }
.ship-fields dt { font-size: 11px; color: #6F7582; }
.ship-fields dd { margin: 2px 0 0; font-weight: 600; color: #2C3051; }
.ship-row { display: flex; align-items: flex-end; gap: 10px; margin-bottom: 10px; }
.ship-row .field { flex: 1; margin: 0; }
.ship-note { margin: 4px 0 0; padding: 8px 10px; border-radius: 8px; background: #FDF3D6; color: #7A5A0B; font-size: 12px; }
.ship-delivery { display: flex; align-items: flex-end; gap: 10px; margin-top: 10px; font-size: 12px; color: #4A5160; }
.ship-delivery .field { flex: 1; margin: 0; }
.ship-delivery p { margin: 0; }
.clickable { cursor: pointer; }
@media (max-width: 900px) { .shipping-summary { grid-template-columns: 1fr; } .ship-fields { grid-template-columns: 1fr 1fr; } }
</style>
