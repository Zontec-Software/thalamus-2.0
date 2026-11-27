<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import BaseModal from '../../components/BaseModal.vue'
import { today } from '../../domain/engine'
import { useErpStore } from '../../stores/erp'

/** Concluir uma ação com a evidência do que aconteceu. Reunião e visita pedem os participantes; recompra, o próximo passo. */
const props = defineProps<{ open: boolean; opportunityId: string; activityId: string }>()
const emit = defineEmits<{ close: [] }>()
const store = useErpStore()

const activity = computed(() => store.state.opportunities.find(entry => entry.id === props.opportunityId)?.activities.find(entry => entry.id === props.activityId))
const needsPeople = computed(() => activity.value?.type === 'Reunião' || activity.value?.type === 'Visita')
const needsNext = computed(() => activity.value?.type === 'Recompra')
const form = reactive({ summary: '', participants: '', nextStep: '' })
watch(() => [props.open, props.activityId], () => Object.assign(form, { summary: '', participants: '', nextStep: '' }))
const ready = computed(() => form.summary.trim().length >= 3 && (!needsPeople.value || !!form.participants.trim()) && (!needsNext.value || !!form.nextStep.trim()))

function save() {
  if (!activity.value || !ready.value) return
  const done = store.completeActivity(props.opportunityId, props.activityId, {
    occurredOn: today(), summary: form.summary, participants: form.participants || undefined, nextStep: form.nextStep || undefined,
  })
  if (done) emit('close')
}
</script>

<template>
  <BaseModal :open="open" title="Evidência da ação" :subtitle="activity ? `${activity.type} · ${activity.text}` : ''" width="480px" @close="emit('close')">
    <div class="field"><label>Evidência</label><textarea v-model="form.summary" rows="4" placeholder="O que aconteceu e o resultado"></textarea></div>
    <div v-if="needsPeople" class="field"><label>Participantes</label><input v-model="form.participants" placeholder="Quem esteve presente" /></div>
    <div v-if="needsNext" class="field"><label>Próximo passo</label><input v-model="form.nextStep" placeholder="Vira uma tarefa de 3 dias" /></div>
    <template #footer>
      <button class="button secondary" @click="emit('close')">Cancelar</button>
      <button class="button" :disabled="!ready" @click="save">Concluir ação</button>
    </template>
  </BaseModal>
</template>
