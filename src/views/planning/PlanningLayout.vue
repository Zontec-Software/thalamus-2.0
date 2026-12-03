<script setup lang="ts">
import { useRoute } from 'vue-router'

const route = useRoute()
const links = [
  { to: '/planejamento', label: 'Propostas', exact: true },
  { to: '/planejamento/fabrica', label: 'Fábrica' },
]
const current = (link: { to: string; exact?: boolean }) => link.exact ? route.path === link.to : route.path.startsWith(link.to)
</script>

<template>
  <nav class="orc-tabs" data-tour="planning-tabs">
    <RouterLink v-for="link in links" :key="link.to" :to="link.to" :class="{ on: current(link) }">{{ link.label }}</RouterLink>
  </nav>
  <RouterView />
</template>
