<script setup lang="ts">
import { computed } from 'vue'
import { Send } from 'lucide-vue-next'
import { LIFECYCLE, catalogOf, editorsLabel, openPendencies, publicationIssues, situationLabel } from '../../../domain/catalog'
import { useErpStore } from '../../../stores/erp'
import type { Item } from '../../../types/domain'
import ProductHistory from '../ProductHistory.vue'

const props = defineProps<{ item: Item }>()
const store = useErpStore()

/** A aba recebe o que a página mostra (revisão ou publicada); ciclo e histórico são do produto. */
const live = computed(() => store.state.items.find(entry => entry.id === props.item.id) ?? props.item)
const catalog = computed(() => catalogOf(live.value))
const working = computed(() => live.value.draft ?? (catalog.value.lifecycle === 'Em criação ou revisão' ? live.value : undefined))
const life = computed(() => working.value ? 'Em criação ou revisão' : catalog.value.lifecycle)
const issues = computed(() => working.value ? publicationIssues(store.state, working.value) : [])
const pendencies = computed(() => openPendencies(store.state, live.value.id))
const portraits = computed(() => store.state.supplierHomologations.filter(entry => entry.itemId === live.value.id))
const canCycle = computed(() => store.can('produtos.ciclo.gerir') && !catalog.value.deletedAt)
</script>

<template>
  <div class="life-track" data-tour="product-life">
    <span v-for="step in LIFECYCLE" :key="step" :class="{ current: life === step, past: life === 'Inativo' && step === 'Ativo' }">{{ step }}</span>
  </div>
  <p class="cell-sub">
    {{ situationLabel(working ?? live) }}<template v-if="catalog.publishedVersion"> · versão publicada v{{ catalog.publishedVersion }}</template>.
    Cada publicação cria a próxima versão do cadastro inteiro. Quem publica, inativa e abre revisão: {{ editorsLabel('ciclo') }}.
  </p>

  <template v-if="working">
    <h3 class="drawer-title">Para publicar</h3>
    <p v-if="issues.length" class="notice warning">Faltam: {{ issues.join(' · ') }}</p>
    <p v-else class="notice success">Todos os campos obrigatórios estão preenchidos. Na publicação, o sistema compara com a versão publicada e recusa se nada mudou.</p>
    <p v-if="live.draft" class="cell-sub">A versão v{{ catalog.publishedVersion }} continua valendo em compra, produção e venda até a publicação.</p>
  </template>

  <div class="drawer-actions">
    <button v-if="catalog.lifecycle === 'Ativo'" class="button secondary" :disabled="!canCycle" @click="store.publishItem(live.id)"><Send :size="14" /> Reenviar ao Omie</button>
  </div>

  <div v-if="catalog.lifecycle === 'Inativo' && pendencies.length" class="notice info" style="margin-top:10px">
    <b>Isto continua até o fim. A inativação não cancela:</b>
    <div v-for="entry in pendencies" :key="entry">· {{ entry }}</div>
  </div>
  <p v-if="catalog.lifecycle === 'Inativo'" class="notice info" style="margin-top:10px">Inativo não entra em proposta, compra, pedido nem OP nova. Para reativar, abra uma revisão e publique: a publicação cria a próxima versão.</p>

  <h3 class="drawer-title">Histórico de versões</h3>
  <ProductHistory :item="live" />

  <section v-if="live.type === '01'" class="layer">
    <h3 class="drawer-title">Retrato de homologação do fornecedor</h3>
    <p class="cell-sub">Leitura do outro submódulo, por fornecedor. Não se edita nem se decide aqui.</p>
    <div v-for="portrait in portraits" :key="portrait.id" class="list-row static">
      <div>
        <strong>{{ store.partnerName(portrait.partnerId) }} · {{ portrait.status }}</strong>
        <span>{{ portrait.reference }}<template v-if="portrait.validUntil"> · até {{ portrait.validUntil }}</template><template v-if="portrait.tests"> · {{ portrait.tests }}</template></span>
      </div>
    </div>
    <p v-if="!portraits.length" class="empty-note">Sem retrato de homologação para este produto. A decisão fica no submódulo de homologação.</p>
  </section>
</template>
