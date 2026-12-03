<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { moduleFeature } from '../../navigation'
import { useErpStore } from '../../stores/erp'

const store = useErpStore()
const route = useRoute()
const recordOpen = computed(() => /^\/estruturacao\/servicos\/[^/]+/.test(route.path))

const links = computed(() => [
  store.can(moduleFeature('Produtos')) && { to: '/estruturacao/campos', label: 'Campos' },
  store.can(moduleFeature('Serviços')) && { to: '/estruturacao/servicos', label: 'Serviços' },
].filter((link): link is { to: string; label: string } => !!link))
</script>

<template>
  <nav v-if="!recordOpen" class="orc-tabs" data-tour="structuring-tabs">
    <RouterLink v-for="link in links" :key="link.to" :to="link.to" :class="{ on: route.path.startsWith(link.to) }">{{ link.label }}</RouterLink>
  </nav>
  <RouterView />
</template>
