<script setup lang="ts">
const year = defineModel<string>('year', { required: true })
const fromMonth = defineModel<number>('from', { required: true })
const toMonth = defineModel<number>('to', { required: true })
withDefaults(defineProps<{ years?: string[]; months?: boolean }>(), { years: () => ['2025', '2026', '2027'], months: true })

const labels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

function setFrom(value: number) {
  fromMonth.value = value
  if (toMonth.value < value) toMonth.value = value
}
function setTo(value: number) {
  toMonth.value = value
  if (fromMonth.value > value) fromMonth.value = value
}
</script>

<template>
  <div class="period-bar" data-tour="period-scope">
    <div class="period-pick">
      <select v-model="year" class="filter" aria-label="Ano"><option v-for="entry in years" :key="entry">{{ entry }}</option></select>
      <template v-if="months">
        <select class="filter" aria-label="Mês inicial" :value="fromMonth" @change="setFrom(Number(($event.target as HTMLSelectElement).value))">
          <option v-for="(label, index) in labels" :key="label" :value="index + 1">{{ label }}</option>
        </select>
        <span class="cell-sub">até</span>
        <select class="filter" aria-label="Mês final" :value="toMonth" @change="setTo(Number(($event.target as HTMLSelectElement).value))">
          <option v-for="(label, index) in labels" :key="label" :value="index + 1">{{ label }}</option>
        </select>
      </template>
    </div>
  </div>
</template>
