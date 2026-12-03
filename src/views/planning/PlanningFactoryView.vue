<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronDown, ChevronLeft, ChevronRight, Plus, Search, Trash2, Users } from 'lucide-vue-next'
import BaseModal from '../../components/BaseModal.vue'
import AreaPeoplePicker from '../../components/planning/AreaPeoplePicker.vue'
import PlannedOrderModal from '../../components/planning/PlannedOrderModal.vue'
import { CARD_TONES } from '../../components/planning/capacityTones'
import { addDays, today } from '../../domain/engine'
import { HOURS_PER_PERSON, WEEK_LABELS, areaName, areaPeople, factoryCards, mondayOf, productionAreas, weekOf } from '../../domain/planning'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'

/** Fábrica: áreas de produção com as pessoas de Pessoas e o calendário semanal das OPs por área. */
const store = useErpStore()
const ui = useUiStore()
const canManage = computed(() => store.can('modulo.planejamento.gerir'))

const areasOpen = ref(false)
const areas = computed(() => productionAreas(store.state, ui.activeTenantId).map(area => ({ area, name: areaName(store.state, area), people: areaPeople(store.state, area) })))
const totalPeople = computed(() => areas.value.reduce((sum, entry) => sum + entry.people.length, 0))

const newSubsector = ref('')
const newPeople = ref<string[]>([])
const freeSubsectors = computed(() => store.state.productionSubsectors
  .filter(subsector => !store.state.productionAreas.some(area => area.tenantId === ui.activeTenantId && area.subsectorId === subsector.id))
  .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')))
function addArea() {
  if (!newSubsector.value) { ui.notify('error', 'Informe o nome da área.'); return }
  if (store.createProductionArea(newSubsector.value, newPeople.value)) { newSubsector.value = ''; newPeople.value = [] }
}

const editing = ref<string | null>(null)
const editingPeople = ref<string[]>([])
const editingName = computed(() => areas.value.find(entry => entry.area.id === editing.value)?.name ?? '')
function startEdit(areaId: string) {
  editing.value = areaId
  editingPeople.value = [...(store.state.productionAreas.find(area => area.id === areaId)?.personIds ?? [])]
}
function saveEdit() {
  if (editing.value && store.setAreaPeople(editing.value, editingPeople.value)) editing.value = null
}
const removing = ref<string | null>(null)
function remove() {
  if (removing.value && store.removeProductionArea(removing.value)) removing.value = null
}

const week = ref(mondayOf(today()))
const days = computed(() => weekOf(week.value))
const short = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`
const search = ref('')
const cards = computed(() => factoryCards(store.state, ui.activeTenantId))
function cardsOf(areaId: string, date: string) {
  const list = cards.value[areaId]?.[date] ?? []
  const term = search.value.trim().toLowerCase()
  if (!term) return list
  return list.filter(card => [card.opId, store.item(card.itemId).code, store.itemLabel(card.itemId)].some(value => value.toLowerCase().includes(term)))
}
const openOrder = ref<string | null>(null)
</script>

<template>
  <section class="card flush factory-card">
    <button type="button" class="areas-toggle" :aria-expanded="areasOpen" data-tour="factory-areas" @click="areasOpen = !areasOpen">
      <span><ChevronDown :size="16" :class="{ closed: !areasOpen }" /> <strong>Áreas de produção</strong></span>
      <span class="cell-sub">{{ areas.length }} área(s) · {{ totalPeople }} pessoa(s)</span>
    </button>
    <div v-if="areasOpen">
      <form v-if="canManage" class="area-form" @submit.prevent="addArea">
        <div class="field">
          <label for="new-area">Nome da área</label>
          <select id="new-area" v-model="newSubsector">
            <option value="">Subsetor de produção</option>
            <option v-for="subsector in freeSubsectors" :key="subsector.id" :value="subsector.id">{{ subsector.name }}</option>
          </select>
          <small>A área é um subsetor de produção da Estruturação. As etapas do roteiro caem na área pelo subsetor do serviço.</small>
        </div>
        <div class="field"><label>Pessoas alocadas</label><AreaPeoplePicker v-model="newPeople" /></div>
        <button type="submit" class="button"><Plus :size="15" /> Adicionar área</button>
      </form>
      <table>
        <thead><tr><th>Área</th><th>Pessoas alocadas</th><th style="width: 60px"></th></tr></thead>
        <tbody>
          <tr v-if="!areas.length"><td colspan="3" class="empty-note center">Nenhuma área cadastrada.</td></tr>
          <tr v-for="entry in areas" :key="entry.area.id">
            <td><span class="cell-main">{{ entry.name }}</span></td>
            <td>
              <div class="area-people">
                <span class="people-count"><Users :size="13" /> {{ entry.people.length }}</span>
                <span class="cell-sub">{{ entry.people.map(person => person.fullName).join(', ') || 'Sem equipe' }}</span>
                <button v-if="canManage" type="button" class="button ghost small" @click="startEdit(entry.area.id)">Editar</button>
              </div>
            </td>
            <td class="right">
              <button v-if="canManage" type="button" class="icon-plain" :aria-label="`Remover ${entry.name}`" title="Remover área" @click="removing = entry.area.id"><Trash2 :size="16" /></button>
            </td>
          </tr>
        </tbody>
      </table>
      <footer class="factory-foot">{{ areas.length }} área(s) · {{ totalPeople }} pessoa(s) alocada(s). As pessoas vêm de Pessoas; só quem tem vínculo ativo conta, {{ HOURS_PER_PERSON }} h por dia.</footer>
    </div>
  </section>

  <section class="card flush factory-card" data-tour="factory-calendar">
    <header class="calendar-head">
      <h2>Calendário de produção</h2>
      <RouterLink class="button secondary small" to="/capacidade">Painel de capacidade</RouterLink>
    </header>
    <div class="calendar-bar">
      <label class="search-inline calendar-search"><Search :size="15" /><input v-model="search" placeholder="Buscar por OP, código ou produto" aria-label="Buscar por ordem de produção, código ou produto" /></label>
      <div class="week-nav">
        <strong>Semana de {{ short(days[0]) }} a {{ short(days[4]) }}</strong>
        <button type="button" class="button secondary small" aria-label="Semana anterior" @click="week = addDays(week, -7)"><ChevronLeft :size="15" /></button>
        <button type="button" class="button secondary small" @click="week = mondayOf(today())">Hoje</button>
        <button type="button" class="button secondary small" aria-label="Próxima semana" @click="week = addDays(week, 7)"><ChevronRight :size="15" /></button>
      </div>
    </div>
    <div class="calendar-scroll">
      <table class="calendar">
        <thead>
          <tr><th class="area-col" aria-hidden="true"></th><th v-for="(date, index) in days" :key="date" class="center" :class="{ today: date === today() }">{{ WEEK_LABELS[index] }} {{ date.slice(8, 10) }}</th></tr>
        </thead>
        <tbody>
          <tr v-if="!areas.length"><td colspan="6" class="empty-note center">Cadastre uma área para montar o calendário da fábrica. <button v-if="canManage" type="button" class="button secondary small" @click="areasOpen = true">Criar área</button></td></tr>
          <tr v-for="entry in areas" :key="entry.area.id">
            <th scope="row" class="area-col"><span class="area-row"><span class="area-name">{{ entry.name }}</span><span class="people-badge">{{ entry.people.length }}</span></span></th>
            <td v-for="date in days" :key="date">
              <button
                v-for="card in cardsOf(entry.area.id, date)" :key="card.key" type="button" class="op-card"
                :style="{ borderColor: CARD_TONES[card.status].border, background: CARD_TONES[card.status].bg, color: CARD_TONES[card.status].text }"
                :title="`Abrir ${card.opId} — ${store.item(card.itemId).code}`" @click="openOrder = card.opId"
              >
                <strong>{{ card.opId }}</strong><span>{{ store.item(card.itemId).code }}</span>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <footer class="factory-foot legend">
      <span><i :style="{ background: CARD_TONES.concluido.bg, borderColor: CARD_TONES.concluido.border }" /> Concluída</span>
      <span><i :style="{ background: CARD_TONES.hoje.bg, borderColor: CARD_TONES.hoje.border }" /> Em produção</span>
      <span><i :style="{ background: CARD_TONES.programado.bg, borderColor: CARD_TONES.programado.border }" /> Programada</span>
    </footer>
  </section>

  <PlannedOrderModal :op-id="openOrder" editable-dates @close="openOrder = null" />

  <BaseModal :open="Boolean(editing)" :title="`Pessoas de ${editingName}`" subtitle="Quem já está noutra área sai de lá." @close="editing = null">
    <AreaPeoplePicker v-if="editing" v-model="editingPeople" :area-id="editing" />
    <template #footer>
      <button type="button" class="button secondary" @click="editing = null">Cancelar</button>
      <button type="button" class="button" @click="saveEdit">Salvar</button>
    </template>
  </BaseModal>

  <BaseModal :open="Boolean(removing)" title="Remover área?" subtitle="As OPs continuam; as etapas dessa área deixam de contar na capacidade." @close="removing = null">
    <template #footer>
      <button type="button" class="button secondary" @click="removing = null">Manter</button>
      <button type="button" class="button danger" @click="remove">Remover área</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.factory-card { margin-bottom: 16px; overflow: visible; }
.areas-toggle { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 20px; border: 0; background: transparent; text-align: left; cursor: pointer; }
.areas-toggle:hover { background: #f8f9fa; }
.areas-toggle > span:first-child { display: flex; align-items: center; gap: 8px; color: #2C3051; }
.areas-toggle .closed { transform: rotate(-90deg); }
.area-form { display: grid; grid-template-columns: minmax(200px, 280px) minmax(260px, 1fr) auto; align-items: start; gap: 12px; padding: 4px 20px 16px; }
.area-form .button { margin-top: 22px; }
.area-people { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.people-count, .people-badge { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border-radius: 99px; background: #EDF2F7; color: #5A6270; font-size: 11px; font-weight: 700; }
.right { text-align: right; }
.center { text-align: center; }
.factory-foot { padding: 10px 16px; border-top: 1px solid var(--border); font-size: 12px; color: #6F7582; }
.calendar-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 20px 22px 4px; }
.calendar-head h2 { margin: 0; font-size: 22px; color: #2C3051; }
.calendar-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 22px 12px; }
.calendar-search { min-width: 260px; max-width: 340px; flex: 1; }
.week-nav { display: flex; align-items: center; gap: 6px; font-size: 13px; color: #2C3051; }
.week-nav strong { margin-right: 6px; }
.calendar-scroll { overflow-x: auto; }
.calendar { width: 100%; min-width: 760px; table-layout: fixed; border-collapse: collapse; }
.calendar th { position: static; background: #F8F9FA; font-size: 11px; letter-spacing: .04em; text-transform: uppercase; color: #2C3051; }
.calendar th.today { box-shadow: inset 0 -2px 0 var(--green-800); }
.calendar td, .calendar thead th + th { border-left: 1px solid var(--border); }
.calendar td { vertical-align: top; padding: 6px; }
.area-col { width: 180px; }
.calendar tbody th { vertical-align: top; background: white; text-transform: none; letter-spacing: 0; font-weight: 400; }
.area-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.area-name { text-transform: none; letter-spacing: 0; font-size: 13px; font-weight: 700; color: #2C3051; }
.op-card { display: block; width: 100%; margin-bottom: 6px; padding: 5px 8px; border: 1px solid; border-radius: 8px; text-align: left; cursor: pointer; }
.op-card:hover { box-shadow: 0 2px 6px rgba(20, 30, 50, .12); }
.op-card strong { display: block; font-size: 11px; line-height: 1.2; }
.op-card span { display: block; overflow: hidden; margin-top: 2px; font-size: 11px; line-height: 1.2; text-overflow: ellipsis; white-space: nowrap; }
.legend { display: flex; flex-wrap: wrap; gap: 14px; }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.legend i { display: inline-block; width: 12px; height: 12px; border: 1px solid; border-radius: 3px; }
</style>
