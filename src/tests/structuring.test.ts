import { describe, expect, it } from 'vitest'
import { attributeCatalog, catalogOf, describeClass, ensureClassPath, openItemRevision, removeAttributeDefinition, saveAttributeDefinition, setItemAttributes } from '../domain/catalog'
import { saveRevisionStep } from '../domain/engineering'
import {
  createProductionSector, createProductionStage, createProductionSubsector, definitionRemovalPlan, removeProductionDefinition, sameName, updateProductionSubsector,
} from '../domain/productionDefinitions'
import {
  businessDaysBetween, createProductionService, instructionSteps, isDivergent, minutesFromSeconds, removeService, saveServiceInstructionSteps, serviceProductIds,
  servicePendency, serviceRealSeconds, similarServices, updateProductionService,
} from '../domain/services'
import { canOpen, moduleOf, NAVIGATION } from '../navigation'
import { createSeedState } from '../mocks/seed'
import type { ProductionOrder } from '../types/domain'

const TENANT = 'tenant-roboflex'
type State = ReturnType<typeof createSeedState>
const service = (state: State, id: string) => state.services.find(entry => entry.id === id)!
const draftOf = (state: State, itemId: string) => state.productRevisions.find(entry => entry.itemId === itemId && entry.status === 'Rascunho')
const releasedOf = (state: State, itemId: string) => state.productRevisions.find(entry => entry.itemId === itemId && entry.status === 'Liberada')
const draftFor = (state: State, itemId: string) => {
  if (!draftOf(state, itemId)) openItemRevision(state, itemId, 'Eduardo', 'Engenharia')
  return draftOf(state, itemId)!
}
const chainOf = (state: State, id: string) => {
  const entry = service(state, id)
  return { productionSectorId: entry.productionSectorId!, productionSubsectorId: entry.productionSubsectorId!, productionStageId: entry.productionStageId!, operation: entry.operation! }
}
const order = (id: string, itemId: string, quantity: number, startedAt: string, completedAt: string): ProductionOrder => ({
  id, kind: 'Montagem', salesOrderId: 'PV-TESTE', itemId, quantity, dueDate: completedAt.slice(0, 10), scheduledDate: startedAt.slice(0, 10),
  resourceId: 'mont1', status: 'Concluída', materials: [], operations: [], createdAt: startedAt, startedAt, completedAt,
})

describe('definições de produção', () => {
  it('recusa nome repetido sem olhar acento nem maiúscula e exige o setor do subsetor', () => {
    const state = createSeedState()
    expect(sameName('Manufatura', ' manufatúra ')).toBe(true)
    expect(() => createProductionSector(state, TENANT, 'MANUFATÚRA', [], 'Eduardo')).toThrow(/Já existe um setor/)
    expect(() => createProductionStage(state, TENANT, 'montagem', 'Eduardo')).toThrow(/Já existe uma etapa/)
    expect(() => createProductionSubsector(state, TENANT, 'PINTURA', 'pset-manufatura', 'Eduardo')).toThrow(/Já existe um subsetor/)
    expect(() => createProductionSubsector(state, TENANT, 'Serigrafia', '', 'Eduardo')).toThrow(/Escolha o setor/)
    const sub = createProductionSubsector(state, TENANT, 'Serigrafia', 'pset-manufatura', 'Eduardo')
    expect(sub.sectorId).toBe('pset-manufatura')
  })

  it('subsetor que muda de setor leva os serviços junto e registra no histórico', () => {
    const state = createSeedState()
    const sector = createProductionSector(state, TENANT, 'Expedição', ['psub-acabamento'], 'Eduardo')
    expect(state.productionSubsectors.find(entry => entry.id === 'psub-acabamento')!.sectorId).toBe(sector.id)
    const packing = service(state, 'sv-emb-hard')
    expect(packing.productionSectorId).toBe(sector.id)
    expect(packing.history!.at(-1)!.text).toBe('Setor alterado de Manufatura para Expedição (o subsetor Acabamento mudou de setor)')
    updateProductionSubsector(state, 'psub-acabamento', 'Acabamento', 'pset-manufatura', 'Eduardo')
    expect(packing.productionSectorId).toBe('pset-manufatura')
    expect(() => createProductionSector(state, TENANT, 'Outro', [], 'Eduardo')).not.toThrow()
  })

  it('remove em cascata e bloqueia quando um serviço está em uso', () => {
    const state = createSeedState()
    const plan = definitionRemovalPlan(state, 'setor', 'pset-producao')
    expect(plan.subsectors.map(entry => entry.id)).toEqual(expect.arrayContaining(['psub-injecao', 'psub-usinagem', 'psub-ferramentaria']))
    expect(plan.blocking.some(entry => entry.service.id === 'sv-reb')).toBe(true)
    expect(() => removeProductionDefinition(state, 'subsetor', 'psub-mecanica', 'Eduardo')).toThrow(/seguem em uso/)
    const removed = removeProductionDefinition(state, 'etapa', 'petp-gravacao', 'Eduardo')
    expect(removed.services.map(entry => entry.id)).toEqual(['sv-grav'])
    expect(state.services.some(entry => entry.id === 'sv-grav')).toBe(false)
    expect(state.productionStages.some(entry => entry.id === 'petp-gravacao')).toBe(false)
    removeProductionDefinition(state, 'subsetor', 'psub-usinagem', 'Eduardo')
    expect(state.services.some(entry => entry.id === 'sv-fur')).toBe(false)
  })
})

describe('banco de serviços', () => {
  it('nasce sem tempo e sem produto, avisa o parecido e ordena por pendência', () => {
    const state = createSeedState()
    expect(() => createProductionService(state, TENANT, { ...chainOf(state, 'sv-grav'), operation: '' }, 'Eduardo')).toThrow(/setor, subsetor, etapa e operação/)
    expect(() => createProductionService(state, TENANT, { ...chainOf(state, 'sv-grav'), productionSubsectorId: 'psub-injecao' }, 'Eduardo')).toThrow(/não pertence/)
    expect(similarServices(state, TENANT, { ...chainOf(state, 'sv-grav'), operation: 'gravação a laser' }).map(entry => entry.id)).toEqual(['sv-grav'])
    const created = createProductionService(state, TENANT, { ...chainOf(state, 'sv-grav'), operation: 'Gravação do número de série' }, 'Eduardo')
    expect(created.standardSeconds).toBeUndefined()
    expect(created.usableInRouting).toBe(true)
    expect(created.history!.map(entry => entry.text)).toEqual(['Serviço criado'])
    expect(serviceProductIds(state, created.id)).toEqual([])
    expect(servicePendency(service(state, 'sv-grav'))).toBe('sem-instrucao')
    expect(servicePendency(service(state, 'sv-encap'))).toBe('sem-tempo')
    expect(servicePendency(service(state, 'sv-fur'))).toBe('completo')
    expect(servicePendency(service(state, 'sv-fur'), 41)).toBe('divergente')
  })

  it('vincula produto pelo rascunho, com tempo padrão, sem mexer na revisão liberada', () => {
    const state = createSeedState()
    const fur = service(state, 'sv-fur')
    const input = { ...chainOf(state, 'sv-fur'), itemIds: ['pa-lite-ipad'] }
    expect(() => updateProductionService(state, 'sv-fur', { ...input, standardSeconds: undefined }, undefined, 'Eduardo')).toThrow(/Defina o tempo padrão/)
    const releasedBefore = JSON.stringify(releasedOf(state, 'pa-lite-ipad')?.routing)
    const result = updateProductionService(state, 'sv-fur', { ...input, standardSeconds: 30 }, undefined, 'Eduardo')
    const draft = state.productRevisions.find(entry => entry.id === result.revisionIds[0])!
    const step = draft.routing!.find(entry => entry.serviceId === 'sv-fur')!
    expect(step.minutesPerUnit).toBeCloseTo(0.5, 4)
    expect(step.name).toBe('Furação da base')
    expect(step.instructions).toEqual(['Fixar a base no dispositivo', 'Furar os quatro pontos de fixação'])
    expect(JSON.stringify(releasedOf(state, 'pa-lite-ipad')?.routing)).toBe(releasedBefore)
    expect(fur.history!.at(-1)!.text).toMatch(/^Produto vinculado: .+ \(.+\)$/)
    updateProductionService(state, 'sv-fur', { ...input, standardSeconds: 45 }, undefined, 'Eduardo')
    expect(draft.routing!.find(entry => entry.serviceId === 'sv-fur')!.minutesPerUnit).toBeCloseTo(minutesFromSeconds(45), 4)
    expect(fur.history!.at(-1)!.text).toBe('Tempo padrão alterado de 30 s para 45 s')
  })

  it('produto retirado pede escolha: excluir dele ou gerar serviço novo', () => {
    const state = createSeedState()
    const before = serviceProductIds(state, 'sv-emb-un')
    expect(before).toEqual(expect.arrayContaining(['pa-a11-imp', 'pa-lite-ipad']))
    const keep = { ...chainOf(state, 'sv-emb-un'), standardSeconds: 60, itemIds: ['pa-a11-imp'] }
    expect(() => updateProductionService(state, 'sv-emb-un', keep, undefined, 'Eduardo')).toThrow(/produto retirado/)
    expect(() => updateProductionService(state, 'sv-emb-un', keep, 'novo', 'Eduardo')).toThrow(/altere a operação/)
    const result = updateProductionService(state, 'sv-emb-un', { ...keep, operation: 'Embalagem unitária reforçada' }, 'novo', 'Eduardo')
    const created = service(state, result.newServiceId!)
    expect(created.operation).toBe('Embalagem unitária reforçada')
    expect(created.standardSeconds).toBeUndefined()
    expect(created.history![0].text).toBe('Serviço criado a partir da edição de "Embalagem unitária"')
    expect(serviceProductIds(state, created.id)).toEqual(['pa-a11-imp'])
    expect(service(state, 'sv-emb-un').operation).toBe('Embalagem unitária')
    expect(serviceProductIds(state, 'sv-emb-un')).not.toContain('pa-a11-imp')
    expect(serviceProductIds(state, 'sv-emb-un')).toContain('pa-lite-ipad')

    const other = createSeedState()
    updateProductionService(other, 'sv-sup', { ...chainOf(other, 'sv-sup'), standardSeconds: 180, itemIds: [] }, 'excluir', 'Eduardo')
    expect(draftOf(other, 'pa-lite-ipad')!.routing!.some(entry => entry.serviceId === 'sv-sup')).toBe(false)
    expect(releasedOf(other, 'pa-lite-ipad')?.routing?.some(entry => entry.serviceId === 'sv-sup') ?? true).toBe(true)
    expect(service(other, 'sv-sup').history!.at(-1)!.text).toMatch(/^Produto desvinculado:/)
  })

  it('exclui de vez o que ninguém cita e guarda como excluído o que está em uso', () => {
    const state = createSeedState()
    expect(removeService(state, 'sv-grav', 'Eduardo').kept).toBe(false)
    expect(state.services.some(entry => entry.id === 'sv-grav')).toBe(false)
    const result = removeService(state, 'sv-sup', 'Eduardo')
    expect(result.kept).toBe(true)
    expect(service(state, 'sv-sup').deletedAt).toBeTruthy()
    expect(service(state, 'sv-sup').status).toBe('Inativo')
    expect(draftOf(state, 'pa-lite-ipad')!.routing!.some(entry => entry.serviceId === 'sv-sup')).toBe(false)
    expect(() => removeService(state, 'sv-sup', 'Eduardo')).toThrow(/já excluído/)
  })

  it('instrução em passos numerados vira versão nova e chega ao rascunho dos produtos', () => {
    const state = createSeedState()
    const image = { name: 'etiqueta.png', dataUrl: 'data:image/png;base64,AAAA' }
    expect(() => saveServiceInstructionSteps(state, 'sv-grav', [{ text: '', images: [image] }], 'Eduardo')).toThrow(/texto da etapa 1/)
    expect(() => saveServiceInstructionSteps(state, 'sv-grav', [{ text: 'Limpar', images: [{ name: 'a.pdf', dataUrl: 'data:application/pdf;base64,AA' }] }], 'Eduardo')).toThrow(/não é uma imagem/)
    expect(() => saveServiceInstructionSteps(state, 'sv-grav', [{ text: 'Limpar', images: [{ name: 'g.png', dataUrl: `data:image/png;base64,${'A'.repeat(1_600_000)}` }] }], 'Eduardo')).toThrow(/limite/)
    saveServiceInstructionSteps(state, 'sv-grav', [{ text: 'Limpar a etiqueta', images: [image] }, { text: '', images: [] }], 'Eduardo')
    const grav = service(state, 'sv-grav')
    expect(instructionSteps(grav).map(entry => entry.text)).toEqual(['Limpar a etiqueta'])
    expect(grav.instructions.at(-1)!.text).toBe('1. Limpar a etiqueta')
    expect(grav.history!.at(-1)!.text).toBe('Instrução técnica incluída (1 passo)')
    expect(() => saveServiceInstructionSteps(state, 'sv-grav', [{ text: 'Limpar a etiqueta', images: [image] }], 'Eduardo')).toThrow(/Nada mudou/)

    const sup = service(state, 'sv-sup')
    const result = saveServiceInstructionSteps(state, 'sv-sup', [{ text: 'Encaixar o suporte', images: [] }, { text: 'Apertar os parafusos', images: [] }], 'Eduardo')
    const step = state.productRevisions.find(entry => entry.id === result.revisionIds[0])!.routing!.find(entry => entry.serviceId === 'sv-sup')!
    expect(step.instructions).toEqual(['Encaixar o suporte', 'Apertar os parafusos'])
    expect(step.serviceInstructionVersion).toBe(sup.instructions.at(-1)!.version)
  })

  it('tempo real sai das OPs concluídas, por dia útil de 8 h, com tolerância de 10 s', () => {
    const state = createSeedState()
    expect(businessDaysBetween('2026-10-16', '2026-10-19')).toBe(2)
    state.productionOrders = state.productionOrders.filter(entry => entry.itemId !== 'pa-lite-ipad')
    expect(serviceRealSeconds(state, 'sv-sup')).toBeUndefined()
    state.productionOrders.push(order('OP-T1', 'pa-lite-ipad', 40, '2026-10-12T11:00:00.000Z', '2026-10-13T20:00:00.000Z'))
    expect(serviceRealSeconds(state, 'sv-sup', '2026-11-30')).toBeCloseTo(720, 4)
    expect(serviceRealSeconds(state, 'sv-sup', '2026-10-12')).toBeUndefined()
    state.productionOrders.push(order('OP-T2', 'pa-lite-ipad', 10, '2026-10-14T11:00:00.000Z', '2026-10-14T20:00:00.000Z'))
    expect(serviceRealSeconds(state, 'sv-sup', '2026-11-30')).toBeCloseTo(864, 4)
    expect(isDivergent(180, 189)).toBe(false)
    expect(isDivergent(180, 191)).toBe(true)
    expect(isDivergent(undefined, 500)).toBe(false)
  })

  it('a OP grava início e conclusão para o tempo real', () => {
    const state = createSeedState()
    const done = state.productionOrders.find(entry => entry.salesOrderId === 'PV-2026-1033')!
    expect(done.status).toBe('Concluída')
    expect(done.startedAt).toBeTruthy()
    expect(done.completedAt).toBeTruthy()
    expect(done.completedAt! >= done.startedAt!).toBe(true)
  })

  it('a operação escolhida do banco traz nome, tempo, instrução e posto', () => {
    const state = createSeedState()
    const draft = draftFor(state, 'pa-lite-ipad')
    const step = saveRevisionStep(state, draft.id, { name: '', minutesPerUnit: 0, setupMinutes: 0, crew: 1, firstPiece: false, serviceId: 'sv-fur', instructions: [] }, 'Eduardo')
    expect(step.name).toBe('Furação da base')
    expect(step.minutesPerUnit).toBeCloseTo(0.5, 4)
    expect(step.instructions).toHaveLength(2)
    expect(state.resources.find(entry => entry.id === step.resourceId)?.kind).toBe('Montagem')
    expect(() => saveRevisionStep(state, draft.id, { name: '', minutesPerUnit: 0, setupMinutes: 0, crew: 1, firstPiece: false, serviceId: 'sv-encap', instructions: [] }, 'Eduardo')).toThrow(/maior que zero/)
  })
})

describe('campos do produto', () => {
  it('atributo de seleção precisa de opção e booleano só aceita Sim ou Não', () => {
    const state = createSeedState()
    const root = ensureClassPath(state, ['Produtos acabados'])
    const base = { unit: '', required: false, variantAxis: false, classIds: [root] }
    expect(() => saveAttributeDefinition(state, { ...base, label: 'Material', kind: 'Lista', options: [] }, 'Eduardo', 'Engenharia')).toThrow(/ao menos uma opção/)
    expect(() => saveAttributeDefinition(state, { ...base, label: 'Lote', kind: 'Texto', options: [], variantAxis: true }, 'Eduardo', 'Engenharia')).toThrow(/eixo de grade/)
    saveAttributeDefinition(state, { ...base, label: 'Garantia estendida', kind: 'Booleano', options: [] }, 'Eduardo', 'Engenharia')
    expect(() => setItemAttributes(state, 'pa-a11-ext', { 'Garantia estendida': 'Talvez' }, 'Eduardo')).toThrow(/Sim ou Não/)
    setItemAttributes(state, 'pa-a11-ext', { 'Garantia estendida': 'Sim' }, 'Eduardo')
    expect(catalogOf(state.items.find(entry => entry.id === 'pa-a11-ext')!.draft!).attributes['Garantia estendida']).toBe('Sim')
  })

  it('o vínculo entre atributo e classe é editado pelo atributo e protege valor gravado', () => {
    const state = createSeedState()
    const color = attributeCatalog(state).find(entry => entry.key === 'Cor')!
    expect(color.classIds.length).toBeGreaterThan(0)
    const root = ensureClassPath(state, ['Produtos acabados'])
    const base = { unit: '', required: false, variantAxis: false }
    expect(() => saveAttributeDefinition(state, { ...base, label: 'Peso', kind: 'Número', options: [], classIds: [] }, 'Eduardo', 'Engenharia')).toThrow(/ao menos uma classe/)
    expect(() => saveAttributeDefinition(state, { ...base, label: 'cor', kind: 'Texto', options: [], classIds: [root] }, 'Eduardo', 'Engenharia')).toThrow(/Já existe um atributo/)
    const elsewhere = state.itemClasses.find(entry => !color.classIds.includes(entry.id))!.id
    expect(() => saveAttributeDefinition(state, { ...color, key: 'Cor', options: color.options ?? [], unit: '', variantAxis: !!color.variantAxis, classIds: [elsewhere] }, 'Eduardo', 'Engenharia')).toThrow(/já têm valor/)
    const leaf = state.itemClasses.find(entry => entry.parentId === root)!.id
    saveAttributeDefinition(state, { ...base, label: 'Peso', kind: 'Número', options: [], unit: 'g', classIds: [root, leaf] }, 'Eduardo', 'Engenharia')
    expect(attributeCatalog(state).find(entry => entry.key === 'Peso')!.classIds).toEqual([root, leaf])
    saveAttributeDefinition(state, { ...base, key: 'Peso', label: 'Peso', kind: 'Número', options: [], unit: 'g', classIds: [leaf] }, 'Eduardo', 'Engenharia')
    expect(attributeCatalog(state).find(entry => entry.key === 'Peso')!.classIds).toEqual([leaf])
    expect(() => saveAttributeDefinition(state, { ...base, label: 'Outro', kind: 'Texto', options: [], classIds: [root] }, 'Ana', 'Comercial')).toThrow(/Engenharia e Gestor/)
    removeAttributeDefinition(state, 'Peso', 'Eduardo', 'Engenharia')
    expect(attributeCatalog(state).some(entry => entry.key === 'Peso')).toBe(false)
    expect(() => removeAttributeDefinition(state, 'Cor', 'Eduardo', 'Engenharia')).toThrow(/já têm valor/)
  })

  it('a classe ganha descrição', () => {
    const state = createSeedState()
    const root = ensureClassPath(state, ['Produtos acabados'])
    describeClass(state, root, 'Tudo o que vai para o cliente', 'Eduardo', 'Engenharia')
    expect(state.itemClasses.find(entry => entry.id === root)!.description).toBe('Tudo o que vai para o cliente')
    expect(() => describeClass(state, root, 'Tudo o que vai para o cliente ', 'Eduardo', 'Engenharia')).toThrow(/Nada mudou/)
    expect(() => describeClass(state, root, 'Outra', 'Ana', 'Comercial')).toThrow(/Engenharia e Gestor/)
  })
})

describe('menu da Engenharia', () => {
  const engineering = NAVIGATION.find(group => group.label === 'Engenharia')!

  it('tem Estruturação, Produtos e Revisões na barra; P&D sai da barra', () => {
    expect(engineering.items.filter(entry => entry.bar !== false).map(entry => entry.label)).toEqual(['Estruturação', 'Produtos', 'Revisões'])
    expect(engineering.items.find(entry => entry.label === 'Projetos de P&D')?.bar).toBe(false)
  })

  it('quem só tem Serviços abre a Estruturação pela seção de serviços', () => {
    const structuring = engineering.items.find(entry => entry.label === 'Estruturação')!
    expect(canOpen(structuring, module => module === 'Serviços')).toBe(true)
    expect(canOpen(structuring, () => false)).toBe(false)
    expect(moduleOf('/estruturacao/servicos/sv-mont')).toBe('Serviços')
    expect(moduleOf('/estruturacao/campos')).toBe('Produtos')
  })
})
