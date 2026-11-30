import { reactive, ref } from 'vue'

const FIRST_NOTE = 'Comece pelo CNPJ. O nome, o estado e a cidade vêm dessa consulta.'

export function maskCnpj(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 14)
  let masked = digits.slice(0, 2)
  if (digits.length > 2) masked += `.${digits.slice(2, 5)}`
  if (digits.length > 5) masked += `.${digits.slice(5, 8)}`
  if (digits.length > 8) masked += `/${digits.slice(8, 12)}`
  if (digits.length > 12) masked += `-${digits.slice(12, 14)}`
  return masked
}

const fold = (value: string) => value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/**
 * Cadastro de empresa pelo CNPJ: a Receita (BrasilAPI) devolve razão social, fantasia, estado e cidade, e o IBGE
 * lista os municípios. É consulta externa de verdade; o resto da tela continua simulado no mockup.
 */
export function useCnpjLookup() {
  const form = reactive({ legalName: '', tradeName: '', document: '', state: '', city: '' })
  const states = ref<{ uf: string; name: string }[]>([])
  const cities = ref<string[]>([])
  const identified = ref(false)
  const consulting = ref(false)
  const note = ref(FIRST_NOTE)
  let lookupSeq = 0

  async function loadStates() {
    try {
      const response = await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome')
      if (!response.ok) return
      const data = await response.json() as { sigla: string; nome: string }[]
      states.value = data.map(entry => ({ uf: entry.sigla, name: entry.nome }))
    } catch { /* sem rede, a lista de estados fica vazia */ }
  }
  void loadStates()

  async function loadCities(uf: string, seq: number) {
    cities.value = []
    if (!uf) return
    try {
      const response = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`)
      if (seq !== lookupSeq || !response.ok) return
      const data = await response.json() as { nome: string }[]
      cities.value = data.map(entry => entry.nome).sort((a, b) => a.localeCompare(b, 'pt-BR'))
    } catch { /* sem rede, a lista de cidades fica vazia */ }
  }

  function reset() {
    lookupSeq++
    Object.assign(form, { legalName: '', tradeName: '', document: '', state: '', city: '' })
    cities.value = []
    identified.value = false
    consulting.value = false
    note.value = FIRST_NOTE
  }

  /** Abre uma empresa já cadastrada para edição, sem nova consulta. */
  async function fill(entry: { legalName: string; tradeName: string; document: string; state?: string; city: string }) {
    const seq = ++lookupSeq
    Object.assign(form, { legalName: entry.legalName, tradeName: entry.tradeName, document: entry.document, state: entry.state ?? '', city: entry.city })
    identified.value = true
    consulting.value = false
    note.value = ''
    await loadCities(form.state, seq)
  }

  async function onDocument(event: Event) {
    form.document = maskCnpj((event.target as HTMLInputElement).value)
    const digits = form.document.replace(/\D/g, '')
    const seq = ++lookupSeq
    Object.assign(form, { legalName: '', tradeName: '', state: '', city: '' })
    cities.value = []
    identified.value = false
    if (digits.length !== 14) {
      consulting.value = false
      note.value = FIRST_NOTE
      return
    }
    consulting.value = true
    note.value = 'Consultando o cadastro do CNPJ…'
    try {
      const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digits}`)
      if (seq !== lookupSeq) return
      if (response.status === 404) { note.value = 'CNPJ não encontrado na Receita Federal.'; return }
      if (!response.ok) { note.value = 'Não foi possível consultar o CNPJ agora. Tente de novo.'; return }
      const data = await response.json() as { razao_social?: string; nome_fantasia?: string; uf?: string; municipio?: string; descricao_situacao_cadastral?: string }
      form.legalName = data.razao_social ?? ''
      form.tradeName = data.nome_fantasia ?? ''
      form.state = (data.uf ?? '').toUpperCase()
      await loadCities(form.state, seq)
      if (seq !== lookupSeq) return
      form.city = cities.value.find(city => fold(city) === fold(data.municipio ?? '')) ?? ''
      identified.value = true
      note.value = data.descricao_situacao_cadastral && data.descricao_situacao_cadastral.toUpperCase() !== 'ATIVA' ? `Situação na Receita: ${data.descricao_situacao_cadastral}` : ''
      if (!form.city) note.value = 'Escolha a cidade. O município informado pela Receita não coincidiu com a lista.'
    } catch {
      if (seq === lookupSeq) note.value = 'Não foi possível consultar o CNPJ agora. Tente de novo.'
    } finally {
      if (seq === lookupSeq) consulting.value = false
    }
  }

  async function onState() {
    const seq = lookupSeq
    form.city = ''
    await loadCities(form.state, seq)
  }

  return { form, states, cities, identified, consulting, note, onDocument, onState, reset, fill }
}
