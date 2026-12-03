<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Link2, Plus, Search, Send } from 'lucide-vue-next'
import GenerateOrderModal from '../../components/planning/GenerateOrderModal.vue'
import NewProductionModal from '../../components/planning/NewProductionModal.vue'
import PlannedOrderModal from '../../components/planning/PlannedOrderModal.vue'
import PlanningLineModal from '../../components/planning/PlanningLineModal.vue'
import ReserveStockModal from '../../components/planning/ReserveStockModal.vue'
import { today } from '../../domain/engine'
import { planningGroups, planningLines, type PlanningBlock, type PlanningLine } from '../../domain/planning'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import { fmtDate, fmtNumber } from '../../utils/format'

/** Propostas em planejamento: o planejador gera a OP por produto, juntando linhas quando quiser. */
const store = useErpStore()
const ui = useUiStore()
const search = ref('')
const term = ref('')
const links = reactive<Record<string, boolean>>({})
const detail = ref<string | null>(null)
const reserving = ref<string | null>(null)
const generating = ref<string[] | null>(null)
const openOrder = ref<string | null>(null)
const newProduction = ref(false)
const canManage = computed(() => store.can('modulo.planejamento.gerir'))

const lines = computed(() => planningLines(store.state, ui.activeTenantId))
const filtered = computed(() => {
  const value = term.value.trim().toLowerCase()
  if (!value) return lines.value
  return lines.value.filter(line => {
    const item = store.item(line.itemId)
    return [line.document, item.code, store.itemLabel(item.id), line.partnerId ? store.partnerName(line.partnerId) : line.reason, line.deliveryDate ? fmtDate(line.deliveryDate) : '']
      .some(entry => String(entry ?? '').toLowerCase().includes(value))
  })
})
const groups = computed(() => planningGroups(filtered.value, links))

function summary(block: PlanningBlock) {
  const pending = block.lines.filter(line => line.produce > 0 && !line.sent)
  return { pending, blocked: pending.some(line => line.blocked), sent: !pending.length && block.lines.some(line => line.sent), opId: block.lines.find(line => line.opId)?.opId }
}
/** Saldo livre além do que a própria linha já reservou. */
const free = (line: PlanningLine) => Math.max(0, line.available - line.reserved)
const overdue = (line: PlanningLine) => Boolean(line.deliveryDate && !line.stockRequestId && line.deliveryDate < today())
function join(block: PlanningBlock) {
  links[block.lines.at(-1)!.id] = true
}
function split(block: PlanningBlock) {
  block.lines.forEach(line => { links[line.id] = false })
}
function setQuantity(line: PlanningLine, event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (line.stockRequestId && value !== line.quantity) store.setStockProductionQuantity(line.stockRequestId, value)
}
function openLine(line: PlanningLine, event: MouseEvent) {
  if ((event.target as HTMLElement).closest('button, input, a')) return
  detail.value = line.id
}
function generated(opId: string) {
  generating.value = null
  openOrder.value = opId
}
</script>

<template>
  <section class="card flush planning-card" data-tour="planning-table">
    <header class="planning-head">
      <h2>Planejamento</h2>
      <form class="planning-toolbar" @submit.prevent="term = search">
        <label class="search-inline planning-search"><Search :size="15" /><input v-model="search" placeholder="Buscar em todas as colunas" aria-label="Buscar em todas as colunas" /></label>
        <button type="submit" class="button secondary">Buscar</button>
        <button v-if="canManage" type="button" class="button" data-tour="planning-new" @click="newProduction = true"><Plus :size="15" /> Nova produção</button>
      </form>
    </header>

    <table class="planning-table">
      <colgroup>
        <col style="width: 11%" /><col style="width: 13%" /><col style="width: 21%" /><col style="width: 9%" />
        <col style="width: 10%" /><col style="width: 10%" /><col style="width: 14%" /><col style="width: 12%" />
      </colgroup>
      <thead>
        <tr><th>Proposta</th><th>Código</th><th>Produto</th><th class="center">Quantidade</th><th class="center">Entrega</th><th class="center">Disponível</th><th class="center">Produzir</th><th class="center">Enviar</th></tr>
      </thead>
      <tbody>
        <tr v-if="!groups.length"><td colspan="8" class="empty-note center">Nenhum produto em planejamento.</td></tr>
        <template v-for="group in groups" :key="group.key">
          <template v-for="(block, blockIndex) in group.blocks" :key="block.key">
            <tr
              v-for="(line, position) in block.lines" :key="line.id"
              :class="{ sent: line.sent, grouped: group.blocks.length > 1 || block.lines.length > 1 }"
              @click="openLine(line, $event)"
            >
              <td>
                <span v-if="line.stockRequestId" class="stock-tag" :title="line.reason === 'Estoque' ? 'Ordem vinculada ao estoque' : `Produção gerada manualmente — ${line.reason}`">{{ line.reason }}</span>
                <span v-else class="cell-main">{{ line.document }}</span>
                <span v-if="line.partnerId" class="cell-sub">{{ store.partnerName(line.partnerId) }}</span>
              </td>
              <td>{{ store.item(line.itemId).code }}</td>
              <td>{{ store.itemLabel(line.itemId) }}</td>
              <td class="center">
                <input
                  v-if="line.stockRequestId && !line.sent && canManage" class="qty-input" type="number" min="1" :value="line.quantity"
                  aria-label="Quantidade da produção" @change="setQuantity(line, $event)" @keydown.enter="($event.target as HTMLInputElement).blur()"
                />
                <template v-else>{{ fmtNumber(line.quantity) }}</template>
              </td>
              <td class="center" :class="{ late: overdue(line) && !line.sent }">{{ line.stockRequestId ? '' : line.deliveryDate ? fmtDate(line.deliveryDate) : '—' }}</td>
              <td class="center">
                <button
                  v-if="line.available > 0 && !line.sent && !line.stockRequestId && canManage" type="button" class="link-number"
                  title="Reservar estoque em expedição" @click="reserving = line.id"
                >{{ fmtNumber(free(line)) }}</button>
                <span v-else class="muted-number">{{ fmtNumber(free(line)) }}</span>
                <span v-if="line.reserved > 0" class="cell-sub">Reservado {{ fmtNumber(line.reserved) }}</span>
              </td>
              <td class="center">
                <span v-if="!(line.produce > 0)" class="muted-number">—</span>
                <div v-else class="produce-cell">
                  <strong>{{ fmtNumber(line.produce) }}</strong>
                  <span v-if="line.missingMaterial" class="block-chip amber">Falta material</span>
                  <span v-if="line.missingRouting" class="block-chip rose">Falta roteiro</span>
                </div>
              </td>
              <td v-if="position === 0" :rowspan="block.lines.length" class="center send-cell" :class="{ joined: block.lines.length > 1 }">
                <div class="send-actions">
                  <button v-if="summary(block).sent" type="button" class="op-chip" title="Ver propostas, arquivos e saldo desta OP" @click="openOrder = summary(block).opId!">
                    {{ summary(block).opId ?? 'Enviado' }}
                  </button>
                  <button v-else-if="summary(block).blocked" type="button" class="op-chip" disabled title="Envio bloqueado: resolva os impedimentos de material ou roteiro">
                    <Send :size="12" /> Gerar OP
                  </button>
                  <span v-else-if="!summary(block).pending.length" class="muted-number">—</span>
                  <button v-else-if="canManage" type="button" class="op-chip" title="Gerar ordem de produção" @click="generating = summary(block).pending.map(entry => entry.id)">
                    <Send :size="12" /> Gerar OP
                  </button>
                  <span v-else class="cell-sub">Pendente</span>
                  <button v-if="block.lines.length > 1 && !summary(block).sent && canManage" type="button" class="split" @click="split(block)">separar</button>
                </div>
                <button
                  v-if="blockIndex < group.blocks.length - 1 && !group.sent && canManage" type="button" class="join"
                  title="Juntar as ordens de produção deste produto" @click="join(block)"
                ><Link2 :size="10" /> Juntar</button>
              </td>
            </tr>
          </template>
        </template>
      </tbody>
    </table>

    <footer class="planning-foot">
      <p>{{ filtered.length }} item(ns)</p>
      <p>Avisos: roteiro pelo cadastro do produto na Engenharia, material pelo saldo livre dos componentes no Almoxarifado.</p>
    </footer>
  </section>

  <PlanningLineModal :line-id="detail" @close="detail = null" />
  <ReserveStockModal :line-id="reserving" @close="reserving = null" />
  <GenerateOrderModal :line-ids="generating" @close="generating = null" @generated="generated" />
  <PlannedOrderModal :op-id="openOrder" @close="openOrder = null" />
  <NewProductionModal :open="newProduction" @close="newProduction = false" />
</template>

<style scoped>
.planning-card { overflow: visible; }
.planning-head { padding: 20px 22px 14px; }
.planning-head h2 { margin: 0 0 12px; font-size: 22px; color: #2C3051; }
.planning-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.planning-search { flex: 1; min-width: 240px; }
.planning-table { width: 100%; table-layout: fixed; border-collapse: collapse; }
.planning-table th { background: #F8F9FA; font-size: 11px; letter-spacing: .04em; text-transform: uppercase; color: #2C3051; }
.planning-table td { vertical-align: middle; }
.planning-table tbody tr { cursor: pointer; }
.planning-table tbody tr:hover td { background: #f7f9fb; }
.planning-table tr.grouped td:first-child { border-left: 2px solid #DCD3EE; }
.planning-table tr.sent td { background: #F6F7F9; color: #9AA0A8; }
.planning-table tr.sent .cell-main { color: #9AA0A8; }
.center { text-align: center; }
.late { color: #b42318; font-weight: 700; }
.stock-tag, .op-chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border: 1px solid #D8CCEC; border-radius: 6px; background: #F3EDFA; color: #5B3F86; font-size: 11px; font-weight: 700; }
.op-chip:hover:not(:disabled) { background: #E8DEF7; }
.op-chip:disabled { border-color: var(--border); background: #F1F3F5; color: #8A9099; opacity: .7; cursor: not-allowed; }
.link-number { border: 0; background: transparent; color: #2C3051; font-size: 13.5px; font-weight: 700; cursor: pointer; }
.link-number:hover { text-decoration: underline; }
.muted-number { color: #6F7582; font-weight: 600; }
.produce-cell { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.produce-cell strong { color: var(--green-800); }
.block-chip { padding: 1px 7px; border-radius: 99px; font-size: 10.5px; font-weight: 700; white-space: nowrap; }
.block-chip.amber { border: 1px solid #F3D9A4; background: #FDF3E0; color: #6B4400; }
.block-chip.rose { border: 1px solid #F1C7C7; background: #FBEFEF; color: #7A1C1C; }
.send-cell { position: relative; }
.send-cell.joined { border-left: 1px solid var(--border); }
.send-actions { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.split { border: 0; background: transparent; color: #8A9099; font-size: 10px; cursor: pointer; }
.split:hover { color: #2C3051; }
.join { position: absolute; z-index: 2; bottom: 0; left: 50%; transform: translate(-50%, 50%); display: inline-flex; align-items: center; gap: 2px; padding: 1px 6px; border: 1px solid var(--border); border-radius: 99px; background: white; color: #8A9099; font-size: 9px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; cursor: pointer; }
.join:hover { border-color: #D8CCEC; color: #5B3F86; }
.qty-input { width: 72px; height: 30px; padding: 0 6px; border: 1px solid var(--border-control); border-radius: 6px; text-align: center; }
.planning-foot { padding: 10px 16px; border-top: 1px solid var(--border); font-size: 12px; color: #6F7582; }
.planning-foot p { margin: 2px 0; }
</style>
