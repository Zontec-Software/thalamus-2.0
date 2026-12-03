<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { Archive, CheckCircle2, PencilRuler } from 'lucide-vue-next'
import { PRODUCT_BLOCKS, catalogOf, productBlocks, type ProductBlockId } from '../../domain/catalog'
import { useErpStore } from '../../stores/erp'

const store = useErpStore()
const router = useRouter()

const ICON = { revisao: PencilRuler, ativo: CheckCircle2, inativo: Archive }
const TONE = { revisao: 'warning', ativo: 'success', inativo: 'neutral' }

const counts = computed(() => {
  const counts: Record<ProductBlockId, number> = { revisao: 0, ativo: 0, inativo: 0 }
  for (const item of store.state.items) {
    if (catalogOf(item).deletedAt) continue
    for (const block of productBlocks(item)) counts[block] += 1
  }
  return counts
})
</script>

<template>
  <section class="product-blocks" data-tour="product-blocks">
    <button v-for="block in PRODUCT_BLOCKS" :key="block.id" type="button" class="product-block" :class="TONE[block.id]" @click="router.push(`/produtos/situacao/${block.id}`)">
      <span class="block-icon"><component :is="ICON[block.id]" :size="20" /></span>
      <strong>{{ block.label }}</strong>
      <small>{{ block.description }}</small>
      <b class="block-count">{{ counts[block.id] }}</b>
    </button>
  </section>
</template>

<style scoped>
.product-blocks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.product-block { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; text-align: left; padding: 18px 18px 20px; border-radius: 18px; border: 1px solid #E2E8F0; background: white; cursor: pointer; transition: box-shadow .2s, transform .2s; }
.product-block:hover { box-shadow: 0 10px 24px rgba(15, 23, 42, .1); transform: translateY(-1px); }
.product-block strong { font: 700 18px Outfit; color: #1D2B3A; }
.product-block small { font-size: 13px; color: #5B6B80; line-height: 1.4; }
.block-icon { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: #F1F5F9; color: #33465E; margin-bottom: 4px; }
.product-block.warning .block-icon { background: #FFF4E0; color: #B25E09; }
.product-block.success .block-icon { background: #E6F6EC; color: #1D7A43; }
.block-count { position: absolute; top: 16px; right: 18px; font: 700 28px Outfit; color: #1D2B3A; }
@media (max-width: 900px) { .product-blocks { grid-template-columns: 1fr; } }
</style>
