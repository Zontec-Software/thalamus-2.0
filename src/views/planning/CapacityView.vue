<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import BaseModal from '../../components/BaseModal.vue'
import PlannedOrderModal from '../../components/planning/PlannedOrderModal.vue'
import { CAPACITY_TONES, toneOf, type CapacityTone } from '../../components/planning/capacityTones'
import { addDays, today } from '../../domain/engine'
import { WEEK_LABELS, capacityWeek, dayUsage, mondayOf, usageTone, type AreaWeek } from '../../domain/planning'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import { fmtNumber } from '../../utils/format'

/** Painel de capacidade: um cartão por área, com a ocupação dos cinco dias da semana em barras. */
const store = useErpStore()
const ui = useUiStore()
const week = ref(mondayOf(today()))
const panel = computed(() => capacityWeek(store.state, week.value, ui.activeTenantId))
const short = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`
const hours = (minutes: number) => fmtNumber(minutes / 60, 1)

const occupancyTone = computed(() => toneOf(usageTone(panel.value.occupancy))!)
const overloadTone = toneOf('sobrecarga')!
const idleTone = toneOf('ocioso')!
const indicatorStyle = (tone?: CapacityTone) => tone ? { borderColor: tone.cardBorder, background: tone.cardBg } : {}

function weekTone(label: string) {
  if (label.startsWith('Sobrecarga')) return overloadTone
  if (label === 'Ocioso') return idleTone
  return toneOf('equilibrado')!
}
type Day = AreaWeek['days'][number]
const percent = (day: Day) => Math.round(dayUsage(day.minutes, day.capacity) * 100)
const barHeight = (day: Day) => day.minutes <= 0 ? 0 : Math.min(100, Math.max(8, percent(day)))
const barLabel = (day: Day) => day.minutes <= 0 ? '—' : day.capacity > 0 ? `${percent(day)}%` : 's/equipe'
function peak(row: AreaWeek) {
  return row.days.reduce<Day | undefined>((best, day) => day.minutes > 0 && (!best || dayUsage(day.minutes, day.capacity) > dayUsage(best.minutes, best.capacity)) ? day : best, undefined)
}

const dayOpen = ref<{ area: string; day: Day } | null>(null)
const dayOrders = computed(() => (dayOpen.value?.day.opIds ?? []).map(id => store.state.productionOrders.find(op => op.id === id)).filter(op => !!op))
const openOrder = ref<string | null>(null)
</script>

<template>
  <section class="card flush capacity-card" data-tour="capacity-panel">
    <header class="capacity-head"><h2>Painel de capacidade</h2></header>
    <div class="capacity-bar">
      <strong>Semana de {{ short(panel.days[0]) }} a {{ short(panel.days[4]) }}</strong>
      <div class="week-nav">
        <button type="button" class="button secondary small" aria-label="Semana anterior" @click="week = addDays(week, -7)"><ChevronLeft :size="15" /></button>
        <button type="button" class="button secondary small" @click="week = mondayOf(today())">Hoje</button>
        <button type="button" class="button secondary small" aria-label="Próxima semana" @click="week = addDays(week, 7)"><ChevronRight :size="15" /></button>
      </div>
    </div>

    <div class="indicators">
      <div class="indicator"><span>OPs na semana</span><strong>{{ panel.opCount }}</strong></div>
      <div class="indicator" :style="indicatorStyle(occupancyTone)"><span>Ocupação média</span><strong :style="{ color: occupancyTone.text }">{{ panel.occupancy }}%</strong></div>
      <div class="indicator" :style="indicatorStyle(panel.overloaded ? overloadTone : undefined)"><span>Áreas em sobrecarga</span><strong :style="panel.overloaded ? { color: overloadTone.text } : {}">{{ panel.overloaded }}</strong></div>
      <div class="indicator" :style="indicatorStyle(panel.idle ? idleTone : undefined)"><span>Áreas ociosas</span><strong :style="panel.idle ? { color: idleTone.text } : {}">{{ panel.idle }}</strong></div>
    </div>

    <div class="capacity-legend">
      <span v-for="tone in CAPACITY_TONES" :key="tone.key"><i :style="{ background: tone.bar }" />{{ tone.label }}</span>
    </div>

    <p v-if="!panel.areas.length" class="empty-note center">Cadastre uma área para acompanhar a capacidade.</p>
    <div v-else class="area-grid">
      <article
        v-for="row in panel.areas" :key="row.area.id" class="cap-area"
        :style="{ borderColor: weekTone(row.label).cardBorder, background: weekTone(row.label).cardBg }"
      >
        <header>
          <div>
            <h3>{{ row.name }}</h3>
            <p>{{ row.people }} pessoa{{ row.people === 1 ? '' : 's' }} · {{ hours(row.capacity) }}h por dia</p>
          </div>
          <span class="week-badge" :style="{ background: weekTone(row.label).badgeBg, color: weekTone(row.label).text }">{{ row.label }}</span>
        </header>
        <div class="cap-bars">
          <button
            v-for="(day, index) in row.days" :key="day.date" type="button" class="cap-bar"
            :aria-label="`Ver OPs de ${row.name} em ${day.label}`" :title="day.opIds.length ? `OPs: ${day.opIds.join(', ')}` : 'Sem OPs programadas'"
            @click="dayOpen = { area: row.name, day }"
          >
            <span class="bar-value" :style="{ color: toneOf(day.status)?.text ?? '#9AA1AA' }">{{ barLabel(day) }}</span>
            <span class="bar-track"><span class="bar-fill" :style="{ height: `${barHeight(day)}%`, background: toneOf(day.status)?.bar ?? 'transparent' }" /></span>
            <span class="bar-day">{{ WEEK_LABELS[index] }} {{ day.date.slice(8, 10) }}</span>
          </button>
        </div>
        <p class="area-foot">
          <template v-if="peak(row)">
            Pico em {{ peak(row)!.label }}:
            <strong>{{ peak(row)!.capacity > 0 ? `${percent(peak(row)!)}%` : 'sem equipe' }}</strong>
            · {{ hours(peak(row)!.minutes) }}h{{ peak(row)!.capacity > 0 ? ` de ${hours(peak(row)!.capacity)}h` : '' }}
            · {{ peak(row)!.opIds.length }} OP{{ peak(row)!.opIds.length === 1 ? '' : 's' }}
          </template>
          <template v-else>Sem OPs programadas nesta semana.</template>
        </p>
      </article>
    </div>
    <footer class="capacity-foot">Capacidade = pessoas da área × 8 h por dia útil. A carga vem do roteiro das OPs (tempo por peça × quantidade × pessoas na operação, mais a preparação), distribuída na janela da OP.</footer>
  </section>

  <BaseModal
    :open="Boolean(dayOpen)" :title="dayOpen ? `${dayOpen.area} · ${dayOpen.day.label}` : ''" width="560px"
    :subtitle="dayOrders.length ? `${dayOrders.length} OP${dayOrders.length === 1 ? '' : 's'} programada${dayOrders.length === 1 ? '' : 's'} para este dia.` : 'Nenhuma OP programada para este dia.'"
    @close="dayOpen = null"
  >
    <table v-if="dayOrders.length">
      <thead><tr><th>OP</th><th>Produto</th><th class="right">Quantidade</th></tr></thead>
      <tbody>
        <tr v-for="op in dayOrders" :key="op!.id" class="clickable" @click="openOrder = op!.id; dayOpen = null">
          <td><strong>{{ op!.id }}</strong></td>
          <td><span class="cell-main">{{ store.itemLabel(op!.itemId) }}</span><span class="cell-sub">{{ store.item(op!.itemId).code }}</span></td>
          <td class="right"><strong>{{ fmtNumber(op!.quantity) }}</strong></td>
        </tr>
      </tbody>
    </table>
  </BaseModal>
  <PlannedOrderModal :op-id="openOrder" @close="openOrder = null" />
</template>

<style scoped>
th { position: static; }
.capacity-head { padding: 20px 22px 0; }
.capacity-head h2 { margin: 0; font-size: 22px; color: #2C3051; }
.capacity-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 22px; font-size: 13px; color: #2C3051; }
.week-nav { display: flex; gap: 6px; }
.indicators { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; padding: 0 22px 12px; }
.indicator { display: grid; gap: 2px; padding: 9px 12px; border: 1px solid var(--border); border-radius: 10px; background: #F8F9FA; }
.indicator span { font-size: 10px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: #6F7582; }
.indicator strong { font-size: 20px; color: #2C3051; }
.capacity-legend { display: flex; flex-wrap: wrap; gap: 6px 16px; padding: 0 22px 14px; font-size: 11px; font-weight: 600; color: #5A6270; }
.capacity-legend span { display: inline-flex; align-items: center; gap: 6px; }
.capacity-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 99px; }
.area-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; padding: 0 22px 16px; }
.cap-area { padding: 16px; border: 1px solid; border-radius: 12px; }
.cap-area header { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.cap-area h3 { margin: 0; font-size: 14px; color: #2C3051; }
.cap-area header p { margin: 2px 0 0; font-size: 11px; color: #6F7582; }
.week-badge { flex-shrink: 0; padding: 2px 8px; border-radius: 99px; font-size: 10px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; }
.cap-bars { display: flex; align-items: flex-end; gap: 8px; margin-top: 16px; }
.cap-bar { display: flex; flex: 1; flex-direction: column; align-items: center; gap: 4px; padding: 4px 0; border: 0; border-radius: 6px; background: transparent; cursor: pointer; }
.cap-bar:hover { background: rgba(255, 255, 255, .7); }
.bar-value { font-size: 10px; font-weight: 800; }
.bar-track { display: flex; align-items: flex-end; width: 100%; height: 72px; overflow: hidden; border-radius: 6px; background: #F1F3F6; }
.bar-fill { display: block; width: 100%; border-radius: 6px; }
.bar-day { font-size: 10px; color: #6F7582; }
.area-foot { margin: 12px 0 0; padding-top: 8px; border-top: 1px solid #EDF0F3; font-size: 11px; color: #6F7582; }
.area-foot strong { color: #2C3051; }
.capacity-foot { padding: 10px 16px; border-top: 1px solid var(--border); font-size: 12px; color: #6F7582; }
.center { text-align: center; }
.right { text-align: right; }
.clickable { cursor: pointer; }
</style>
