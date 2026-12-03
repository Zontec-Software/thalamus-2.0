export const fmtDate = (value: string) => new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('pt-BR')

export const fmtShortDate = (value: string) =>
  new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')

export const fmtTime = (value: string) => new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function fmtDateTime(value: string) {
  const date = new Date(value)
  const today = new Date()
  const sameDay = date.toDateString() === today.toDateString()
  return sameDay ? `Hoje, ${fmtTime(value)}` : `${date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${fmtTime(value)}`
}

export const fmtCurrency = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const fmtNumber = (value: number, digits = 0) => value.toLocaleString('pt-BR', { maximumFractionDigits: digits })

export function fmtDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = String(Math.floor(total / 3600)).padStart(2, '0')
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
  const seconds = String(total % 60).padStart(2, '0')
  return `${hours}:${minutes}:${seconds}`
}

export function daysUntil(date: string) {
  const target = new Date(`${date}T12:00:00`).getTime()
  const now = new Date()
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12).getTime()
  return Math.round((target - base) / 86400000)
}

const TONES: Record<string, string> = {
  sincronizado: 'success', Concluída: 'success', Disponível: 'success', Recebida: 'success', Faturado: 'success', Produzindo: 'success', Encerrada: 'success', Planejada: 'success', Aprovada: 'success', Conferido: 'success',
  pendente: 'warning', Pausada: 'warning', Parada: 'warning', Inspeção: 'warning', 'Em cotação': 'warning', 'Aguardando conferência': 'warning', 'Em análise': 'warning', 'Em execução': 'info', Aberta: 'danger',
  erro: 'danger', 'Aguardando material': 'danger', Manutenção: 'danger', Urgente: 'danger',
  Liberada: 'info', 'Em produção': 'info', 'Pedido emitido': 'info', Expedido: 'info', Alta: 'warning', Solicitada: 'neutral',
  Atendida: 'success', Recebido: 'success', Concluído: 'success', Baixado: 'success', Conquista: 'success', Ganha: 'success', Aceita: 'success', Ativo: 'success', Operando: 'success', Aprovado: 'success',
  'Em atendimento': 'info', 'Recebido parcial': 'info', 'Em andamento': 'info', Proposta: 'info', Elaboração: 'info', Desenvolvimento: 'info', Agendada: 'info', Enviada: 'info',
  Prospecção: 'neutral', Quente: 'danger', Morno: 'warning', Frio: 'info',
  'Aguardando aprovação': 'warning', 'Aguardando peça': 'warning', 'Em criação': 'warning', Rascunho: 'warning', Planejado: 'warning', Aberto: 'warning', Parado: 'warning', 'Em manutenção': 'danger',
  Cancelada: 'neutral', Cancelado: 'neutral', Perdida: 'danger', Recusada: 'danger', Vencido: 'danger', Inativo: 'neutral', Expirada: 'neutral', 'Conta bloqueada': 'neutral', 'Em desligamento': 'warning',
  Triagem: 'info', Entrevista: 'info', Selecionado: 'warning', Efetivado: 'success', Encerrado: 'neutral', Falha: 'danger', Atrasado: 'danger', Sugerido: 'info', Devolvido: 'success', Ativa: 'success', Suspensa: 'neutral',
  ignorado: 'neutral', 'Novo contato': 'neutral', Qualificação: 'info', Levantamento: 'info', Ganho: 'success', Perdido: 'danger',
  'Em aprovação': 'warning', Vencida: 'neutral', 'Aguardando análise': 'warning', Confirmado: 'info', 'Parcialmente expedido': 'info', Entregue: 'success',
  Bloqueado: 'danger', Rejeitada: 'danger', Substituída: 'neutral', Pendente: 'warning', Válido: 'success', Locado: 'info', 'Em contagem': 'info', Conciliado: 'success',
  Discovery: 'info', 'Cálculo de custo': 'info', Demonstração: 'warning', Conquistado: 'success', Implantação: 'success', Conciliada: 'success', Parcial: 'warning', 'Sem conciliação': 'danger',
  Validada: 'success', 'Em conferência': 'warning', Devolvida: 'danger', Registrada: 'neutral', Respondido: 'success',
  'Em planejamento': 'info', Expedição: 'warning', Faturada: 'success',
  Conforme: 'success', Divergência: 'warning', Avaria: 'danger', Incompleto: 'warning', Thalamus: 'info', Omie: 'info',
  'Em revisão': 'info', 'Em criação ou revisão': 'warning', 'Em avaliação': 'warning', Recusado: 'danger',
}

export const statusTone = (value: string) => TONES[value] ?? 'neutral'
