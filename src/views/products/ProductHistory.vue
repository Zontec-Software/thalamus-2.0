<script setup lang="ts">
import { computed } from 'vue'
import { catalogOf } from '../../domain/catalog'
import type { Item } from '../../types/domain'

/** Uma linha por publicação ou inativação: quem, quando, a versão e cada campo "antes → depois". */
const props = defineProps<{ item: Item }>()
const history = computed(() => catalogOf(props.item).history)
const when = (at: string) => `${at.slice(0, 10).split('-').reverse().join('/')} ${at.slice(11, 16)}`
</script>

<template>
  <ol v-if="history.length" class="product-history">
    <li v-for="entry in history" :key="entry.id">
      <header><b>{{ entry.version ? `Versão v${entry.version}` : 'Situação' }}</b><span>{{ entry.actor }} · {{ when(entry.at) }}</span></header>
      <ul>
        <li v-for="(event, index) in entry.events" :key="index"><span class="field">{{ event.label }}</span> {{ event.before }} <span class="arrow">→</span> <b>{{ event.after }}</b></li>
      </ul>
    </li>
  </ol>
  <p v-else class="empty-note">Ainda não publicado. A primeira publicação cria a versão v1.</p>
</template>

<style scoped>
.product-history { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.product-history > li { border: 1px solid #E2E8F0; border-radius: 12px; padding: 10px 12px; }
.product-history header { display: flex; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
.product-history header span { color: #5B6B80; font-size: 12.5px; }
.product-history ul { margin: 0; padding-left: 16px; display: grid; gap: 3px; font-size: 13px; }
.product-history .field { color: #5B6B80; margin-right: 4px; }
.product-history .arrow { color: #94A3B8; margin: 0 2px; }
</style>
