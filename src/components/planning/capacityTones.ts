import type { CardStatus, DayStatus } from '../../domain/planning'

/** Cores do painel de capacidade: distúrbio, atenção, bom planejamento ou ociosidade da área no dia. */
export interface CapacityTone {
  key: Exclude<DayStatus, 'livre'>
  label: string
  bar: string
  text: string
  badgeBg: string
  cardBorder: string
  cardBg: string
}

export const CAPACITY_TONES: CapacityTone[] = [
  { key: 'sobrecarga', label: 'Distúrbio (acima de 100%)', bar: '#C93B2B', text: '#8A2318', badgeBg: '#FDE8E4', cardBorder: '#F0C4BC', cardBg: '#FEF7F5' },
  { key: 'atencao', label: 'Atenção (80 a 100%)', bar: '#D9A21B', text: '#7A5A0B', badgeBg: '#FDF3D6', cardBorder: '#EEDCA6', cardBg: '#FEFBF2' },
  { key: 'equilibrado', label: 'Bem planejado (50 a 80%)', bar: '#3F8C62', text: '#256047', badgeBg: '#E4F3E9', cardBorder: '#C6E3D1', cardBg: '#F6FBF8' },
  { key: 'ocioso', label: 'Ociosidade (abaixo de 50%)', bar: '#E0705F', text: '#9C3A2E', badgeBg: '#FBE7E2', cardBorder: '#F0CCC4', cardBg: '#FEF9F7' },
]

export const toneOf = (status: DayStatus) => CAPACITY_TONES.find(tone => tone.key === status)

/** Cartão da OP no calendário da fábrica: concluída, em produção hoje ou programada. */
export const CARD_TONES: Record<CardStatus, { border: string; bg: string; text: string }> = {
  concluido: { border: '#B7D9C4', bg: '#EAF5EE', text: '#2F5D45' },
  hoje: { border: '#E8D9A6', bg: '#FBF5DF', text: '#6B5620' },
  programado: { border: '#E6C6A8', bg: '#FBF0E4', text: '#7A4A22' },
}
