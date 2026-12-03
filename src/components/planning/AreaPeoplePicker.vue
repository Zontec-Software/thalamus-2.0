<script setup lang="ts">
import { computed, ref } from 'vue'
import { Search } from 'lucide-vue-next'
import { areaName } from '../../domain/planning'
import { useErpStore } from '../../stores/erp'

/** Pessoas com vínculo ativo em Pessoas. Quem já está noutra área sai de lá ao ser escolhido. */
const props = defineProps<{ modelValue: string[]; areaId?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()
const store = useErpStore()
const search = ref('')

const people = computed(() => store.state.persons
  .filter(person => store.state.employments.some(entry => entry.personId === person.id && entry.status === 'Ativo'))
  .map(person => {
    const area = store.state.productionAreas.find(entry => entry.id !== props.areaId && entry.personIds.includes(person.id))
    return { person, area: area ? areaName(store.state, area) : undefined }
  })
  .filter(entry => !search.value.trim() || entry.person.fullName.toLowerCase().includes(search.value.trim().toLowerCase()))
  .sort((a, b) => a.person.fullName.localeCompare(b.person.fullName, 'pt-BR')))

function toggle(id: string) {
  emit('update:modelValue', props.modelValue.includes(id) ? props.modelValue.filter(entry => entry !== id) : [...props.modelValue, id])
}
</script>

<template>
  <div class="people-picker">
    <label class="search-inline"><Search :size="14" /><input v-model="search" placeholder="Buscar pessoa" aria-label="Buscar pessoa" /></label>
    <ul>
      <li v-for="entry in people" :key="entry.person.id">
        <label>
          <input type="checkbox" :checked="modelValue.includes(entry.person.id)" @change="toggle(entry.person.id)" />
          <span>{{ entry.person.fullName }}</span>
          <small v-if="entry.area" class="cell-sub">em {{ entry.area }}</small>
        </label>
      </li>
      <li v-if="!people.length" class="cell-sub">Nenhuma pessoa com vínculo ativo em Pessoas.</li>
    </ul>
    <p class="cell-sub">{{ modelValue.length }} pessoa(s) escolhida(s).</p>
  </div>
</template>

<style scoped>
.people-picker { display: grid; gap: 8px; }
.people-picker ul { max-height: 220px; overflow-y: auto; margin: 0; padding: 4px 0; border: 1px solid var(--border); border-radius: 8px; list-style: none; }
.people-picker li { padding: 4px 10px; }
.people-picker li label { display: flex; align-items: center; justify-content: flex-start; gap: 8px; margin: 0; color: var(--ink); font-size: 13px; font-weight: 500; letter-spacing: 0; text-transform: none; cursor: pointer; }
.people-picker li input { flex: none; width: 16px; height: 16px; min-height: 0; margin: 0; padding: 0; }
.people-picker li span { flex: none; }
.people-picker li small { margin-left: auto; }
</style>
