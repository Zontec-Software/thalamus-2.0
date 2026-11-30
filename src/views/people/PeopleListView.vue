<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Search } from 'lucide-vue-next'
import DirectoryAlert from './DirectoryAlert.vue'
import PersonPhoto from './PersonPhoto.vue'
import StatusBadge from '../../components/StatusBadge.vue'
import { sectorOf } from '../../domain/enterprise'
import { directManager } from '../../domain/organization'
import { useErpStore } from '../../stores/erp'
import { useUiStore } from '../../stores/ui'
import type { User } from '../../types/domain'

type Filter = 'todos' | 'sem-posicao' | 'desligamento' | 'bloqueada'

const store = useErpStore()
const ui = useUiStore()
const router = useRouter()
const filter = ref<Filter>('todos')
const sector = ref('')
const query = ref('')

const companySectors = computed(() => store.state.sectors.filter(entry => entry.tenantId === ui.activeTenantId))
const staff = computed(() => store.state.users.filter(entry => !entry.platformMaster && entry.homeTenantId === ui.activeTenantId))
const leaving = (user: User) => store.state.offboardings.some(entry => entry.userId === user.id && entry.status === 'Em andamento')
const situation = (user: User) => leaving(user) ? 'Em desligamento' : user.active === false ? 'Conta bloqueada' : 'Ativo'
const matches: Record<Filter, (user: User) => boolean> = {
  todos: () => true,
  'sem-posicao': user => !user.positionId,
  desligamento: leaving,
  bloqueada: user => user.active === false && !leaving(user),
}
const filters = computed(() => [
  { id: 'todos' as const, label: 'Todos', count: staff.value.length },
  { id: 'sem-posicao' as const, label: 'Sem posição', count: staff.value.filter(matches['sem-posicao']).length },
  { id: 'desligamento' as const, label: 'Em desligamento', count: staff.value.filter(matches.desligamento).length },
  { id: 'bloqueada' as const, label: 'Conta bloqueada', count: staff.value.filter(matches.bloqueada).length },
])
const text = (value: string) => !query.value || value.toLowerCase().includes(query.value.toLowerCase())
const people = computed(() => staff.value.filter(entry =>
  matches[filter.value](entry)
  && (!sector.value || sectorOf(store.state, entry)?.name === sector.value)
  && text(`${entry.name} ${entry.email ?? ''} ${positionName(entry.positionId) ?? ''}`)))
const positionName = (id?: string) => store.state.positions.find(entry => entry.id === id)?.name
const managerOf = (user: User) => directManager(store.state, user)?.name ?? '—'

const tenantName = computed(() => store.state.tenants.find(entry => entry.id === ui.activeTenantId)?.tradeName ?? 'esta empresa')

</script>

<template>
  <article class="card flush" data-tour="record-list">
    <div class="section-head">
      <div>
        <h2>Colaboradores</h2>
        <p>Quem trabalha em {{ tenantName }}. A coluna mostra a posição que a pessoa ocupa. O cargo é o dessa vaga.</p>
      </div>
      <button data-tour="new-record" class="button" @click="router.push('/pessoas/nova')">Nova pessoa</button>
    </div>
    <DirectoryAlert />
    <div class="partner-filters">
      <label class="search-inline"><Search :size="15" /><input v-model="query" placeholder="Nome, e-mail ou posição" /></label>
      <select v-model="sector" class="filter"><option value="">Todos os setores</option><option v-for="entry in companySectors" :key="entry.id" :value="entry.name">{{ entry.name }}</option></select>
      <div class="chip-row" style="margin:0">
        <button v-for="entry in filters" :key="entry.id" type="button" class="chip" :class="{ active: filter === entry.id }" @click="filter = entry.id">{{ entry.label }} <b>{{ entry.count }}</b></button>
      </div>
    </div>

      <table class="dense">
        <thead><tr><th>Pessoa</th><th>Setor e posição que ocupa</th><th>Gestor direto</th><th>Turno</th><th>Situação</th></tr></thead>
        <tbody>
          <tr v-for="user in people" :key="user.id" class="clickable" @click="router.push(`/pessoas/pessoa/${user.personId ?? user.id}`)">
            <td><div class="person-cell"><PersonPhoto :name="user.name" :photo="store.state.persons.find(entry => entry.id === user.personId)?.photo" size="row" /><div><span class="cell-main">{{ user.name }}</span><span class="cell-sub">{{ user.email ?? 'Usa só o tablet' }}</span></div></div></td>
            <td><span class="cell-main">{{ user.sector }}</span><span class="cell-sub" :class="{ 'warn-text': !user.positionId }">{{ positionName(user.positionId) ?? 'Sem posição' }}</span></td>
            <td>{{ managerOf(user) }}</td>
            <td>{{ user.shift }}</td>
            <td><StatusBadge :value="situation(user)" /></td>
          </tr>
        </tbody>
      </table>
      <p v-if="!people.length" class="empty-note">Ninguém com esse filtro.</p>
  </article>

</template>
