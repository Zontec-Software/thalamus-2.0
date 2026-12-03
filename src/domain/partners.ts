import type { ErpState } from './engine'
import { DomainError, getItem, log, nextId, now } from './engine'
import type { AbcSuggestion, AddressPurpose, BusinessPartner, PartnerAddress, PartnerContact, PartnerPattern, PartnerRoleName, Role } from '../types/domain'

export interface NewPartnerInput {
  personType: 'Física' | 'Jurídica'
  legalName: string
  tradeName: string
  document: string
  /** Brasil quando ausente. Qualquer outro nome é parceiro estrangeiro, sem CPF/CNPJ. */
  country?: string
  roles: PartnerRoleName[]
  contacts: PartnerContact[]
  addresses: PartnerAddress[]
  /** O usuário viu o aviso de documento repetido e decidiu criar outro registro. */
  forceDuplicate?: boolean
  vertical?: string
}

export const CLIENT_VERTICALS = ['Mineração', 'Siderurgia', 'Florestal', 'Papel e celulose', 'Saúde', 'Indústria', 'Logística', 'Agronegócio'] as const

const digits = (value: string) => value.replace(/\D/g, '')

export function roleStatus(partner: BusinessPartner, role: PartnerRoleName) {
  return partner.roleStatus[role] ?? (partner.roles.includes(role) ? 'Ativo' : undefined)
}

export function roleIsOpen(partner: BusinessPartner, role: PartnerRoleName) {
  return partner.roles.includes(role) && roleStatus(partner, role) === 'Ativo'
}

export function openPartners(state: ErpState, role: PartnerRoleName) {
  return state.partners.filter(partner => roleIsOpen(partner, role))
}

/** Em cadastro quando ainda não há papel; Inativo só quando todo papel atribuído está inativo. */
export function phaseOf(partner: BusinessPartner): 'Em cadastro' | 'Ativo' | 'Inativo' {
  if (!partner.roles.length) return 'Em cadastro'
  const statuses = partner.roles.map(role => roleStatus(partner, role))
  if (statuses.every(status => status === 'Inativo')) return 'Inativo'
  if (statuses.some(status => status === 'Ativo')) return 'Ativo'
  return 'Em cadastro'
}

export function partnerCountry(value?: string) {
  const country = (value ?? '').trim()
  if (!country || country.toLowerCase() === 'brasil') return 'Brasil'
  return country
}

export function duplicatePartner(state: ErpState, document: string, exceptId?: string) {
  const trimmed = document.trim()
  if (!trimmed) return undefined
  const key = digits(trimmed)
  if (key.length === 11 || key.length === 14) {
    return state.partners.find(partner => partner.id !== exceptId && digits(partner.document) === key)
  }
  const folded = trimmed.toLowerCase()
  return state.partners.find(partner => partner.id !== exceptId && partner.document.trim().toLowerCase() === folded)
}

function assertDocument(document: string, country: string) {
  const trimmed = document.trim()
  if (!trimmed) return ''
  if (country === 'Brasil' && digits(trimmed).length !== 11 && digits(trimmed).length !== 14) {
    throw new DomainError('Informe o CPF (11 dígitos) ou o CNPJ (14 dígitos), ou deixe em branco.')
  }
  return trimmed
}

function mirror(partner: BusinessPartner) {
  const main = partner.contacts[0]
  const seat = partner.addresses.find(entry => entry.purpose === 'Sede') ?? partner.addresses[0]
  partner.name = partner.tradeName.trim() || partner.legalName.trim()
  partner.contact = main?.name ?? ''
  partner.email = main?.email ?? ''
  partner.phone = main?.phone || undefined
  partner.city = seat ? [seat.city, seat.state].filter(Boolean).join(', ') : partner.city
  partner.status = partner.roles.some(role => roleStatus(partner, role) === 'Ativo') ? 'Ativo' : 'Inativo'
}

function audit(partner: BusinessPartner, actor: string, text: string, before?: string, after?: string) {
  partner.audit.unshift({ at: now(), actor, text, before, after })
}

export function createPartner(state: ErpState, input: NewPartnerInput, actor: string) {
  const legalName = input.legalName.trim()
  const tradeName = input.tradeName.trim()
  const country = partnerCountry(input.country)
  const document = assertDocument(input.document, country)
  if (legalName.length < 2) throw new DomainError('Informe a razão social ou o nome')
  const existing = duplicatePartner(state, document)
  if (existing && !input.forceDuplicate) {
    throw new DomainError(`Já existe um parceiro com este documento: ${existing.name}. Abra esse cadastro ou confirme que quer outro registro.`)
  }
  const partner: BusinessPartner = {
    id: `bp${String(state.counters.BP = (state.counters.BP ?? 0) + 1)}`,
    personType: input.personType,
    legalName,
    tradeName: tradeName || legalName,
    name: '',
    document,
    country,
    roles: [...new Set(input.roles)],
    roleStatus: Object.fromEntries(input.roles.map(role => [role, 'Ativo'])) as BusinessPartner['roleStatus'],
    contacts: input.contacts.filter(entry => entry.name.trim()).map(entry => ({ ...entry, name: entry.name.trim() })),
    addresses: input.addresses.filter(entry => entry.city.trim() || entry.line.trim() || entry.state.trim()).map(normalizeAddress),
    city: '',
    vertical: input.roles.includes('Cliente') ? input.vertical || undefined : undefined,
    contact: '',
    email: '',
    status: 'Ativo',
    origin: 'Cadastro',
    createdAt: now(),
    createdBy: actor,
    audit: [],
    abcSuggestions: [],
  }
  mirror(partner)
  audit(partner, actor, partner.roles.length ? `Cadastro criado com papel ${partner.roles.join(' e ')}` : 'Cadastro criado sem papel, em cadastro')
  state.partners.unshift(partner)
  log(state, 'Cadastros', actor, `${partner.name} cadastrado${partner.roles.length ? ` (${partner.roles.join(', ')})` : ' sem papel'}`, undefined, partner.id)
  return partner
}

export function updatePartnerMaster(state: ErpState, id: string, patch: { legalName: string; tradeName: string; document: string; personType: 'Física' | 'Jurídica'; country?: string }, actor: string) {
  const partner = findPartner(state, id)
  const before = `${partner.legalName} · ${partner.document}`
  const country = partnerCountry(patch.country ?? partner.country)
  const document = assertDocument(patch.document, country)
  if (patch.legalName.trim().length < 2) throw new DomainError('Informe a razão social ou o nome')
  const existing = duplicatePartner(state, document, id)
  if (existing) throw new DomainError(`Este documento já é de ${existing.name}`)
  partner.legalName = patch.legalName.trim()
  partner.tradeName = patch.tradeName.trim() || partner.legalName
  partner.document = document
  partner.country = country
  partner.personType = patch.personType
  mirror(partner)
  const after = `${partner.legalName} · ${partner.document}`
  if (before !== after) audit(partner, actor, 'Dados gerais alterados', before, after)
  return partner
}

export function setPartnerVertical(state: ErpState, id: string, vertical: string, actor: string) {
  const partner = findPartner(state, id)
  if (!partner.roles.includes('Cliente')) throw new DomainError('A vertical fica no papel Cliente')
  const next = vertical.trim()
  if (next && !CLIENT_VERTICALS.includes(next as typeof CLIENT_VERTICALS[number])) throw new DomainError('Vertical desconhecida')
  const before = partner.vertical ?? ''
  partner.vertical = next || undefined
  if (before !== (partner.vertical ?? '')) audit(partner, actor, 'Vertical alterada', before || '—', partner.vertical ?? '—')
  return partner
}

export function addContact(state: ErpState, id: string, contact: PartnerContact, actor: string) {
  const partner = findPartner(state, id)
  if (!contact.name.trim()) throw new DomainError('Informe o nome do contato')
  partner.contacts.push({ ...contact, name: contact.name.trim() })
  mirror(partner)
  audit(partner, actor, `Contato incluído: ${contact.name.trim()}`)
  return partner
}

export interface ClientRegistrationInput {
  personType: 'Física' | 'Jurídica'
  legalName: string
  tradeName: string
  document: string
  /** Empresa do cadastro interno que atende o cliente (Parceria). */
  companyId?: string
  address: Omit<PartnerAddress, 'purpose'>
  contacts: PartnerContact[]
}

export const PERSON_LABEL: Record<BusinessPartner['personType'], string> = { Jurídica: 'Pessoa jurídica', Física: 'Pessoa física' }
const contactsKey = (contacts: PartnerContact[]) => JSON.stringify(contacts.map(entry => [entry.name ?? '', entry.phone ?? '', entry.email ?? '']))

/**
 * Salva de uma vez a aba Cadastro do cliente: dados gerais, endereço da sede, parceria e contatos.
 * Cada campo mudado vai ao histórico como "Alteração de <campo> de A para B"; os contatos, como "Alteração de contatos".
 */
export function saveClientRegistration(state: ErpState, id: string, input: ClientRegistrationInput, actor: string) {
  const partner = findPartner(state, id)
  const country = partnerCountry(partner.country)
  const document = assertDocument(input.document, country)
  if (input.legalName.trim().length < 2) throw new DomainError('Informe a razão social ou o nome')
  const existing = duplicatePartner(state, document, id)
  if (existing) throw new DomainError(`Este documento já é de ${existing.name}`)
  const contacts = input.contacts.map(entry => ({ ...entry, name: entry.name.trim(), email: entry.email.trim(), phone: entry.phone.trim() })).filter(entry => entry.name || entry.email || entry.phone)
  if (contacts.some(entry => !entry.name)) throw new DomainError('Todo contato precisa de nome')
  if (input.companyId && !state.companies.some(entry => entry.id === input.companyId)) throw new DomainError('Empresa da parceria não encontrada')
  const seatIndex = partner.addresses.findIndex(entry => entry.purpose === 'Sede')
  const seat = seatIndex >= 0 ? partner.addresses[seatIndex] : partner.addresses[0]
  const address = { line: input.address.line.trim(), number: input.address.number?.trim() || undefined, district: input.address.district?.trim() || undefined, zip: input.address.zip?.trim() || undefined, city: input.address.city.trim(), state: input.address.state.trim().toUpperCase() }
  const companyName = (id?: string) => state.companies.find(entry => entry.id === id)?.tradeName ?? ''
  const changes: [string, string, string][] = [
    ['nome fantasia', partner.tradeName, input.tradeName.trim() || input.legalName.trim()],
    ['razão social', partner.legalName, input.legalName.trim()],
    ['pessoa', PERSON_LABEL[partner.personType], PERSON_LABEL[input.personType]],
    ['CPF/CNPJ', partner.document, document],
    ['parceria', companyName(partner.companyId), companyName(input.companyId)],
    ['rua', seat?.line ?? '', address.line],
    ['número', seat?.number ?? '', address.number ?? ''],
    ['bairro', seat?.district ?? '', address.district ?? ''],
    ['CEP', seat?.zip ?? '', address.zip ?? ''],
    ['cidade', seat?.city ?? '', address.city],
    ['estado', seat?.state ?? '', address.state],
  ]
  const contactsChanged = contactsKey(partner.contacts) !== contactsKey(contacts)
  Object.assign(partner, { legalName: input.legalName.trim(), tradeName: input.tradeName.trim() || input.legalName.trim(), personType: input.personType, document, companyId: input.companyId || undefined })
  const hasAddress = address.line || address.city || address.state
  if (seatIndex >= 0) partner.addresses[seatIndex] = { purpose: 'Sede', ...address }
  else if (hasAddress) partner.addresses.unshift({ purpose: 'Sede', ...address })
  partner.contacts = contacts.map(entry => ({ ...entry, duty: entry.duty ?? '' }))
  mirror(partner)
  for (const [field, before, after] of changes) if (before !== after) audit(partner, actor, `Alteração de ${field} de ${before || '—'} para ${after || '—'}`, before || '—', after || '—')
  if (contactsChanged) audit(partner, actor, 'Alteração de contatos')
  return partner
}

/**
 * O que falta no cadastro do cliente: nome, documento, cidade, estado, contato e canal (e-mail ou telefone).
 * São estes seis que marcam "Cadastro incompleto" e contam no aviso da ficha.
 */
export function clientMissing(partner: BusinessPartner) {
  const seat = partner.addresses.find(entry => entry.purpose === 'Sede') ?? partner.addresses[0]
  const main = partner.contacts[0]
  const missing: string[] = []
  if (!partner.legalName.trim()) missing.push('nome')
  if (!partner.document.trim()) missing.push('documento')
  if (!seat?.city) missing.push('cidade')
  if (!seat?.state) missing.push('estado')
  if (!main?.name) missing.push('contato')
  if (!main?.email && !main?.phone) missing.push('canal')
  return missing
}

/** Pendências do selo "Cadastro incompleto" da lista: os seis campos acima mais segmento, classe, vendedor e parceria. */
export function clientPendencies(partner: BusinessPartner, ownerId?: string) {
  const seat = partner.addresses.find(entry => entry.purpose === 'Sede') ?? partner.addresses[0]
  const main = partner.contacts[0]
  const missing: string[] = []
  if (!partner.legalName.trim()) missing.push('nome')
  if (!partner.document.trim()) missing.push('CPF/CNPJ')
  if (!seat?.city) missing.push('cidade')
  if (!seat?.state) missing.push('estado')
  if (!partner.vertical) missing.push('segmento')
  if (!partner.commercialClass) missing.push('classe')
  if (!ownerId) missing.push('vendedor')
  if (!main?.name) missing.push('contato principal')
  if (!main?.email && !main?.phone) missing.push('e-mail ou telefone')
  if (!partner.companyId) missing.push('parceria')
  return missing
}

/** Endereço com os mesmos campos da ficha do cliente; número, bairro e CEP em branco não são gravados. */
export function normalizeAddress(address: PartnerAddress): PartnerAddress {
  return {
    purpose: address.purpose, line: address.line.trim(), number: address.number?.trim() || undefined, district: address.district?.trim() || undefined,
    zip: address.zip?.trim() || undefined, city: address.city.trim(), state: address.state.trim().toUpperCase(),
  }
}

/** Logradouro, número e bairro numa linha; cidade, estado e CEP na outra. */
export function addressLines(address: PartnerAddress) {
  const street = [[address.line, address.number].filter(Boolean).join(', '), address.district].filter(Boolean).join(' · ')
  const place = [address.city, address.state, address.zip ? `CEP ${address.zip}` : ''].filter(Boolean).join(' · ')
  return { street, place }
}

export function addAddress(state: ErpState, id: string, address: PartnerAddress, actor: string) {
  const partner = findPartner(state, id)
  if (!address.city.trim() && !address.line.trim() && !address.state.trim()) throw new DomainError('Informe a cidade ou o logradouro')
  partner.addresses.push(normalizeAddress(address))
  mirror(partner)
  audit(partner, actor, `Endereço incluído (${address.purpose})`)
  return partner
}

/** Regra do sistema oficial: até 10 MB por arquivo, nestes formatos. Na demonstração o conteúdo só cabe abaixo de `PATTERN_DEMO_LIMIT`. */
export const PATTERN_FILE_FORMATS = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'svg', 'ai', 'eps', 'cdr', 'zip']
export const PATTERN_FILE_BYTES = 10 * 1024 * 1024
const PATTERN_DEMO_LIMIT = 450_000

/** Próximo código livre. Padrões e arquivos de carga inicial já ocupam os primeiros números. */
function freshId(state: ErpState, prefix: string, taken: Set<string>) {
  let id = nextId(state, prefix)
  while (taken.has(id)) id = nextId(state, prefix)
  return id
}
const takenIds = (state: ErpState) => new Set(state.partners.flatMap(entry => (entry.patterns ?? []).flatMap(pattern => [pattern.id, ...pattern.files.map(file => file.id)])))

function patternsOf(partner: BusinessPartner) {
  if (!partner.roles.includes('Cliente')) throw new DomainError('Padrão de personalização é do papel Cliente')
  return (partner.patterns ??= [])
}

/** Novo padrão vazio, com o nome na sequência: Padrão 1, Padrão 2. */
export function addPartnerPattern(state: ErpState, partnerId: string, actor: string) {
  const partner = findPartner(state, partnerId)
  const list = patternsOf(partner)
  const next = Math.max(0, ...list.map(entry => Number(entry.name.replace(/\D/g, '')) || 0)) + 1
  const pattern: PartnerPattern = { id: freshId(state, 'PAD', takenIds(state)), name: `Padrão ${next}`, files: [] }
  list.push(pattern)
  audit(partner, actor, `${pattern.name} incluído`)
  return pattern
}

/** Dados da empresa que o padrão atende. CNPJ, quando informado, tem 14 dígitos. */
export function updatePartnerPattern(state: ErpState, partnerId: string, patternId: string, patch: Pick<PartnerPattern, 'cnpj' | 'companyName' | 'responsible'>, actor: string) {
  const partner = findPartner(state, partnerId)
  const pattern = patternsOf(partner).find(entry => entry.id === patternId)
  if (!pattern) throw new DomainError('Padrão não encontrado')
  const cnpj = patch.cnpj?.trim() ?? pattern.cnpj ?? ''
  if (cnpj && digits(cnpj).length !== 14) throw new DomainError('O CNPJ do padrão tem 14 dígitos')
  const next = { cnpj: cnpj || undefined, companyName: (patch.companyName ?? pattern.companyName ?? '').trim() || undefined, responsible: (patch.responsible ?? pattern.responsible ?? '').trim() || undefined }
  const changed = (['cnpj', 'companyName', 'responsible'] as const).filter(key => (pattern[key] ?? '') !== (next[key] ?? ''))
  if (!changed.length) return pattern
  Object.assign(pattern, next)
  audit(partner, actor, `${pattern.name}: dados da empresa atualizados`)
  return pattern
}

/** Padrão em proposta aberta não sai: a linha ficaria apontando para nada. */
export function removePartnerPattern(state: ErpState, partnerId: string, patternId: string, actor: string) {
  const partner = findPartner(state, partnerId)
  const list = patternsOf(partner)
  const pattern = list.find(entry => entry.id === patternId)
  if (!pattern) throw new DomainError('Padrão não encontrado')
  const inUse = state.proposals.some(entry => ['Rascunho', 'Em aprovação', 'Enviada'].includes(entry.status) && entry.lines.some(line => line.patternId === patternId))
  if (inUse) throw new DomainError(`${pattern.name} está em uma proposta em andamento. Troque o padrão na proposta antes de excluir`)
  partner.patterns = list.filter(entry => entry.id !== patternId)
  audit(partner, actor, `${pattern.name} excluído`)
  return partner
}

export function addPatternFiles(state: ErpState, partnerId: string, patternId: string, files: { name: string; size: number; mime?: string; dataUrl?: string }[], actor: string) {
  const partner = findPartner(state, partnerId)
  const pattern = patternsOf(partner).find(entry => entry.id === patternId)
  if (!pattern) throw new DomainError('Padrão não encontrado')
  if (!files.length) throw new DomainError('Escolha ao menos um arquivo')
  const taken = takenIds(state)
  for (const file of files) {
    const name = file.name.trim()
    if (!name) throw new DomainError('O arquivo precisa de um nome')
    const extension = name.split('.').at(-1)?.toLowerCase() ?? ''
    if (!PATTERN_FILE_FORMATS.includes(extension)) throw new DomainError(`Formato não aceito: ${name}`)
    if (file.size > PATTERN_FILE_BYTES) throw new DomainError(`O arquivo deve ter até 10 MB: ${name}`)
    pattern.files.push({ id: freshId(state, 'ARQ', taken), name, size: file.size, mime: file.mime, at: now(), dataUrl: file.size <= PATTERN_DEMO_LIMIT ? file.dataUrl : undefined })
  }
  audit(partner, actor, `${pattern.name}: ${files.length} arquivo(s) inserido(s)`)
  return pattern
}

export function removePatternFile(state: ErpState, partnerId: string, patternId: string, fileId: string, actor: string) {
  const partner = findPartner(state, partnerId)
  const pattern = patternsOf(partner).find(entry => entry.id === patternId)
  if (!pattern) throw new DomainError('Padrão não encontrado')
  const file = pattern.files.find(entry => entry.id === fileId)
  if (!file) throw new DomainError('Arquivo não encontrado')
  pattern.files = pattern.files.filter(entry => entry.id !== fileId)
  audit(partner, actor, `${pattern.name}: ${file.name} removido`)
  return pattern
}

type ManagedRole = 'Cliente' | 'Fornecedor' | 'Transportadora'

/** Nome gravado no embarque quando o cliente retira. Não é um parceiro. */
export const PICKUP_CARRIER = 'Retirada pelo cliente'

/** Parceiros com o papel Transportadora ativo, mais a retirada pelo cliente. */
export function carrierChoices(state: ErpState) {
  return [...openPartners(state, 'Transportadora').map(partner => partner.name), PICKUP_CARRIER]
}

export function assertShipmentCarrier(state: ErpState, carrier: string) {
  if (!carrierChoices(state).includes(carrier)) {
    throw new DomainError('Escolha uma transportadora com o papel ativo, ou a retirada pelo cliente.')
  }
}

export function addRole(state: ErpState, id: string, role: ManagedRole, actor: string) {
  const partner = findPartner(state, id)
  if (partner.roles.includes(role) && roleStatus(partner, role) !== 'Inativo') throw new DomainError(`O papel ${role} já está neste cadastro`)
  if (!partner.roles.includes(role)) partner.roles.push(role)
  partner.roleStatus[role] = 'Ativo'
  mirror(partner)
  audit(partner, actor, `Papel ${role} atribuído`, roleStatus(partner, role), 'Ativo')
  log(state, 'Cadastros', actor, `${partner.name}: papel ${role}`, undefined, partner.id)
  return partner
}

/** Inativa só o papel. O outro papel, o histórico e as operações já abertas ficam. */
export function inactivateRole(state: ErpState, id: string, role: ManagedRole, reason: string, actor: string) {
  const partner = findPartner(state, id)
  if (!partner.roles.includes(role)) throw new DomainError(`Este parceiro não tem o papel ${role}`)
  if (roleStatus(partner, role) === 'Inativo') throw new DomainError(`O papel ${role} já está inativo`)
  if (!reason.trim()) throw new DomainError('Informe o motivo')
  partner.roleStatus[role] = 'Inativo'
  mirror(partner)
  audit(partner, actor, `Papel ${role} inativado. ${reason.trim()}`, 'Ativo', 'Inativo')
  log(state, 'Cadastros', actor, `${partner.name}: ${role} inativado. Novas solicitações deste papel ficam bloqueadas.`, undefined, partner.id)
  return partner
}

export function assertClientOpen(state: ErpState, partnerId: string) {
  const partner = findPartner(state, partnerId)
  if (!partner.roles.includes('Cliente')) throw new DomainError('Este parceiro não é cliente')
  if (roleStatus(partner, 'Cliente') === 'Inativo') throw new DomainError('Cliente inativo: novas solicitações não são aceitas. O que já está em andamento segue até o fim.')
  if (roleStatus(partner, 'Cliente') !== 'Ativo') throw new DomainError('Cliente ainda em cadastro: o papel precisa estar ativo para uma solicitação nova.')
}

export function assertSupplierOpen(state: ErpState, partnerId: string) {
  const partner = findPartner(state, partnerId)
  if (!partner.roles.includes('Fornecedor')) throw new DomainError('Este parceiro não é fornecedor')
  if (roleStatus(partner, 'Fornecedor') === 'Inativo') throw new DomainError('Fornecedor inativo: novas compras e contratações não são aceitas. O que já está em andamento segue até o fim.')
  if (roleStatus(partner, 'Fornecedor') !== 'Ativo') throw new DomainError('Fornecedor ainda em cadastro: o papel precisa estar ativo para uma solicitação nova.')
}

/** Compra de matéria-prima C1 só com fornecedor homologado para aquele item. C2 e C3 não exigem registro. */
export function assertPurchaseAllowed(state: ErpState, supplierId: string, itemId: string) {
  assertSupplierOpen(state, supplierId)
  const item = getItem(state, itemId)
  if (item.type !== '01' || item.criticality !== 'C1') return
  const homologated = state.supplierHomologations.some(entry => entry.partnerId === supplierId && entry.itemId === itemId && entry.status === 'Homologado')
  if (!homologated) {
    const partner = findPartner(state, supplierId)
    throw new DomainError(`${partner.name} não está homologado para ${item.code} (${item.name}), matéria-prima C1. A compra fica bloqueada.`)
  }
}

export function setItemCriticality(state: ErpState, itemId: string, value: '' | 'C1' | 'C2' | 'C3', actor: string) {
  const item = getItem(state, itemId)
  if (item.type !== '01') throw new DomainError('C1, C2 e C3 valem só para matéria-prima')
  const before = item.criticality ?? 'sem classe'
  item.criticality = value || undefined
  log(state, 'Produtos', actor, `${item.code}: criticidade ${before} → ${value || 'sem classe'}. Os critérios objetivos ainda não foram definidos.`, undefined, item.id)
  return item
}

export function clientSalesBase(state: ErpState, partnerId: string) {
  const orders = state.salesOrders.filter(order => order.customerId === partnerId).slice().sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
  const total = orders.reduce((sum, order) => sum + order.value, 0)
  return {
    orders,
    count: orders.length,
    total,
    from: orders[0]?.receivedAt.slice(0, 10),
    to: orders.at(-1)?.receivedAt.slice(0, 10),
  }
}

export function supplierReceiptBase(state: ErpState, partnerId: string) {
  const orders = state.purchaseOrders.filter(order => order.supplierId === partnerId)
  const received = orders.filter(order => order.received > 0)
  const open = orders.filter(order => order.status !== 'Recebido' && order.status !== 'Cancelado')
  return {
    received,
    open,
    volume: received.reduce((sum, order) => sum + order.received, 0),
    from: received.map(order => order.createdAt).sort()[0]?.slice(0, 10),
    to: received.map(order => order.createdAt).sort().at(-1)?.slice(0, 10),
  }
}

export function homologationsOf(state: ErpState, partnerId: string) {
  return state.supplierHomologations.filter(entry => entry.partnerId === partnerId)
}

/** Atualização anual do faturamento. Sem os limites A/B/C, nenhuma classe é sugerida. */
export function registerAnnualBilling(state: ErpState, partnerId: string, year: string, actor: string) {
  const partner = findPartner(state, partnerId)
  if (!partner.roles.includes('Cliente')) throw new DomainError('A classificação ABC é do papel Cliente')
  if (partner.abcSuggestions.some(entry => entry.year === year && entry.status === 'Pendente')) throw new DomainError(`O faturamento de ${year} já está aguardando decisão`)
  const billing = clientSalesBase(state, partnerId).orders.filter(order => order.receivedAt.startsWith(year)).reduce((sum, order) => sum + order.value, 0)
  const suggestion: AbcSuggestion = {
    id: nextId(state, 'ABC'),
    year,
    billing,
    status: 'Pendente',
    createdAt: now(),
    note: 'Limites A, B e C ainda não definidos. Nenhuma classe foi sugerida e a classe vigente não muda.',
  }
  partner.abcSuggestions.unshift(suggestion)
  audit(partner, actor, `Faturamento de ${year} registrado para reclassificação`, undefined, String(billing))
  log(state, 'Cadastros', actor, `${partner.name}: alerta de reclassificação ABC de ${year}. Sem limites, nenhuma classe foi sugerida.`, undefined, partner.id)
  return suggestion
}

export function decideAbcSuggestion(state: ErpState, partnerId: string, suggestionId: string, approve: boolean, role: Role, actor: string) {
  if (role !== 'Comercial' && role !== 'Admin') throw new DomainError('A reclassificação ABC é do Coordenador Comercial')
  const partner = findPartner(state, partnerId)
  const suggestion = partner.abcSuggestions.find(entry => entry.id === suggestionId)
  if (!suggestion || suggestion.status !== 'Pendente') throw new DomainError('Sugestão não encontrada ou já decidida')
  if (approve && !suggestion.suggestedClass) throw new DomainError('Não há classe sugerida. Os limites A, B e C ainda não foram definidos, então a classe vigente permanece.')
  suggestion.status = approve ? 'Aprovada' : 'Recusada'
  suggestion.decidedBy = actor
  suggestion.decidedAt = now()
  if (approve && suggestion.suggestedClass) {
    const before = partner.abcClass ?? 'sem classe'
    partner.abcClass = suggestion.suggestedClass
    partner.abcDecidedBy = actor
    partner.abcDecidedAt = suggestion.decidedAt
    audit(partner, actor, `Classe ABC aprovada para ${suggestion.suggestedClass}`, before, suggestion.suggestedClass)
  } else {
    audit(partner, actor, `Sugestão ABC de ${suggestion.year} recusada. A classe vigente permanece.`)
  }
  return partner
}

export function findPartner(state: ErpState, id: string) {
  const partner = state.partners.find(entry => entry.id === id)
  if (!partner) throw new DomainError('Parceiro não encontrado')
  return partner
}

export const ADDRESS_PURPOSES: AddressPurpose[] = ['Sede', 'Cobrança', 'Entrega', 'Correspondência', 'Pedido', 'Recebimento', 'Faturamento']
