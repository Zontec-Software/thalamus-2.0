<script setup lang="ts">
import { computed, ref } from 'vue'
import { definitionName } from '../../domain/productionDefinitions'
import { currentInstruction, instructionLines, serviceLabel } from '../../domain/services'
import { useErpStore } from '../../stores/erp'
import { fmtNumber } from '../../utils/format'

/** Roteiro de produção: setor, subsetor, etapa e operação vêm do banco de serviços da Estruturação. */
const props = defineProps<{ steps: { id: string; name: string; minutesPerUnit: number; setupMinutes?: number; crew?: number; serviceId?: string; instructions: string[] }[]; quantity: number }>()
const store = useErpStore()
const open = ref<string | null>(null)

const rows = computed(() => props.steps.map(step => {
  const service = store.state.services.find(entry => entry.id === step.serviceId)
  const lines = service ? instructionLines(service) : step.instructions
  return {
    step, service, lines, version: service ? currentInstruction(service)?.version : undefined,
    sector: definitionName(store.state, 'setor', service?.productionSectorId),
    subsector: definitionName(store.state, 'subsetor', service?.productionSubsectorId),
    stage: definitionName(store.state, 'etapa', service?.productionStageId),
    operation: service ? serviceLabel(service) : step.name,
  }
}))
const perUnit = computed(() => props.steps.reduce((sum, step) => sum + step.minutesPerUnit * Math.max(1, step.crew ?? 1), 0))
const total = computed(() => props.steps.reduce((sum, step) => sum + step.minutesPerUnit * Math.max(1, step.crew ?? 1) * props.quantity + (step.setupMinutes ?? 0), 0))
function minutes(value: number) {
  if (value < 60) return `${fmtNumber(value, 2)} min`
  const hours = Math.floor(value / 60)
  const rest = Math.round(value - hours * 60)
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}
</script>

<template>
  <p v-if="!steps.length" class="empty-note">Roteiro de produção não cadastrado na Engenharia.</p>
  <template v-else>
    <table>
      <thead><tr><th>Setor</th><th>SubSetor</th><th>Etapa</th><th>Operação</th><th>Instrução técnica</th><th>Tempo padrão</th></tr></thead>
      <tbody>
        <template v-for="row in rows" :key="row.step.id">
          <tr>
            <td>{{ row.sector }}</td>
            <td>{{ row.subsector }}</td>
            <td>{{ row.stage }}</td>
            <td><span class="cell-main">{{ row.operation }}</span></td>
            <td>
              <button v-if="row.lines.length" type="button" class="button ghost small" @click="open = open === row.step.id ? null : row.step.id">
                Inst. Técnica{{ row.version ? ` · ${row.version}` : '' }}
              </button>
              <span v-else class="cell-sub">—</span>
            </td>
            <td>{{ minutes(row.step.minutesPerUnit) }}/un<span v-if="row.step.setupMinutes" class="cell-sub">preparação {{ minutes(row.step.setupMinutes) }}</span></td>
          </tr>
          <tr v-if="open === row.step.id" class="instruction-row">
            <td colspan="6"><ol><li v-for="(line, index) in row.lines" :key="index">{{ line }}</li></ol></td>
          </tr>
        </template>
      </tbody>
    </table>
    <p class="cell-sub routing-foot">Tempo padrão do roteiro: {{ minutes(perUnit) }} · para {{ fmtNumber(quantity) }} un: {{ minutes(total) }}</p>
  </template>
</template>

<style scoped>
th { position: static; }
.instruction-row td { background: #f7f9fb; }
.instruction-row ol { margin: 0; padding-left: 18px; font-size: 12.5px; line-height: 1.6; }
.routing-foot { margin: 0; padding: 8px 12px 10px; }
</style>
