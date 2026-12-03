import { describe, expect, it } from 'vitest'
import { catalogOf, openItemRevision, updateCore } from '../domain/catalog'
import { externalActions, requestPap } from '../domain/commercial'
import { addDays, today } from '../domain/engine'
import { moveChange, openChangeRevision } from '../domain/engineering'
import { tasksForRole } from '../domain/enterprise'
import { inspectionParameters, publishProduct, saveInspectionSteps } from '../domain/productRecord'
import {
  concludeRevisionRequest, createRevisionRequest, directRevisionRequest, papLate, removePapTask, revisionRecords, revisionRequestsPending,
  savePapTask, setPapTaskStatus, updateRevisionRequest,
} from '../domain/revisions'
import { createSeedState } from '../mocks/seed'

const deadline = () => addDays(today(), 15)

describe('pedido de revisão (PAP)', () => {
  it('nasce em avaliação com código sequencial e exige título, fim previsto e documento de origem', () => {
    const state = createSeedState()
    expect(() => createRevisionRequest(state, { origin: 'Ordem de produção', title: '', deadline: deadline(), originCode: 'OP-1' }, 'Eduardo')).toThrow(/título e o fim previsto/)
    expect(() => createRevisionRequest(state, { origin: 'Ordem de produção', title: 'Ajustar molde', deadline: '', originCode: 'OP-1' }, 'Eduardo')).toThrow(/título e o fim previsto/)
    expect(() => createRevisionRequest(state, { origin: 'Ordem de produção', title: 'Ajustar molde', deadline: addDays(today(), -1), originCode: 'OP-1' }, 'Eduardo')).toThrow(/passado/)
    expect(() => createRevisionRequest(state, { origin: 'Ordem de produção', title: 'Ajustar molde', deadline: deadline() }, 'Eduardo')).toThrow(/documento de origem/)
    expect(() => createRevisionRequest(state, { origin: 'Criação direta da área', title: 'Revisar', deadline: deadline(), itemIds: ['nao-existe'] }, 'Eduardo')).toThrow(/não encontrado/)
    const first = createRevisionRequest(state, { origin: 'Criação direta da área', title: 'Revisar a embalagem', deadline: deadline(), itemIds: ['pa-lite-ipad'] }, 'Eduardo')
    const second = createRevisionRequest(state, { origin: 'Projeto de gestão', title: 'Reduzir custo', deadline: deadline(), originCode: 'PRJ-26-014' }, 'Eduardo')
    expect(first).toMatchObject({ status: 'Em avaliação', originCode: 'Direto do sistema', itemIds: ['pa-lite-ipad'] })
    expect(Number(second.id.slice(4))).toBe(Number(first.id.slice(4)) + 1)
    expect(second.id).toMatch(/^PAP-\d{4}$/)
    expect(revisionRequestsPending(state).map(entry => entry.id)).toEqual(expect.arrayContaining([first.id, second.id]))
    expect(revisionRecords(state).some(entry => entry.id === first.id)).toBe(false)
  })

  it('nome e fim previsto mudam enquanto o pedido está aberto; atraso pelo fim previsto', () => {
    const state = createSeedState()
    const pap = createRevisionRequest(state, { origin: 'Criação direta da área', title: 'Revisar', deadline: deadline() }, 'Eduardo')
    expect(() => updateRevisionRequest(state, pap.id, { title: ' ' }, 'Eduardo')).toThrow(/vazio/)
    expect(() => updateRevisionRequest(state, pap.id, { title: 'Revisar' }, 'Eduardo')).toThrow(/Nada mudou/)
    updateRevisionRequest(state, pap.id, { title: 'Revisar a tampa', scope: 'Trocar o material' }, 'Eduardo')
    expect(pap).toMatchObject({ title: 'Revisar a tampa', scope: 'Trocar o material' })
    expect(papLate(pap)).toBe(false)
    expect(papLate(pap, addDays(pap.deadline, 1))).toBe(true)
    directRevisionRequest(state, pap.id, 'Recusar', 'Fora do escopo do ano', 'Eduardo')
    expect(() => updateRevisionRequest(state, pap.id, { title: 'Outro' }, 'Eduardo')).toThrow(/não muda mais/)
  })

  it('recusar exige o retorno e encerra; aceitar vira registro em andamento e abre a mudança com os produtos indicados', () => {
    const state = createSeedState()
    const refused = createRevisionRequest(state, { origin: 'Criação direta da área', title: 'Trocar cor', deadline: deadline() }, 'Eduardo')
    expect(() => directRevisionRequest(state, refused.id, 'Recusar', ' ', 'Eduardo')).toThrow(/retorno da recusa/)
    directRevisionRequest(state, refused.id, 'Recusar', 'Cliente desistiu', 'Eduardo')
    expect(refused).toMatchObject({ status: 'Recusado', refusal: 'Cliente desistiu' })
    expect(() => directRevisionRequest(state, refused.id, 'Aceitar', '', 'Eduardo')).toThrow(/em avaliação/)

    const pap = createRevisionRequest(state, { origin: 'Criação direta da área', title: 'Trocar parafuso da base', deadline: deadline(), itemIds: ['pa-lite-ipad'] }, 'Eduardo')
    directRevisionRequest(state, pap.id, 'Aceitar', '', 'Eduardo')
    const change = state.engineeringChanges.find(entry => entry.id === pap.changeId)!
    expect(pap.status).toBe('Em andamento')
    expect(change).toMatchObject({ papId: pap.id, stage: 'Solicitada', itemIds: ['pa-lite-ipad'] })
    expect(revisionRecords(state)[0].id).toBe(pap.id)
  })

  it('tarefas têm dono, aparecem em Minhas tarefas e o registro só conclui com a mudança encerrada e tudo concluído', () => {
    const state = createSeedState()
    const pap = createRevisionRequest(state, { origin: 'Criação direta da área', title: 'Trocar parafuso da base', deadline: deadline(), itemIds: ['pa-lite-ipad'] }, 'Eduardo')
    expect(() => savePapTask(state, pap.id, { description: 'Desenhar', responsibleId: 'u13' }, 'Eduardo')).toThrow(/depois do aceite/)
    directRevisionRequest(state, pap.id, 'Aceitar', '', 'Eduardo')
    expect(() => savePapTask(state, pap.id, { description: 'Desenhar' }, 'Eduardo')).toThrow(/responsável/)
    expect(() => savePapTask(state, pap.id, { description: 'Desenhar', responsibleId: 'u13', start: addDays(today(), 5), end: today() }, 'Eduardo')).toThrow(/depois do início/)
    const task = savePapTask(state, pap.id, { description: 'Desenhar a base', responsibleId: 'u13', start: addDays(today(), -5), end: addDays(today(), -1) }, 'Eduardo')
    const extra = savePapTask(state, pap.id, { description: 'Conferir fornecedor', responsibleId: 'u9' }, 'Eduardo')
    removePapTask(state, pap.id, extra.id, 'Eduardo')

    const mine = tasksForRole(state, 'Engenharia', 'u13').find(entry => entry.source === pap.id && entry.title.startsWith('Tarefa 1'))
    expect(mine).toMatchObject({ responsible: 'Eduardo Freitas', to: `/revisoes/${pap.id}` })
    expect(mine!.detail).toMatch(/atrasada/)
    expect(tasksForRole(state, 'Qualidade', 'u9').some(entry => entry.source === pap.id && entry.title.startsWith('Tarefa'))).toBe(false)

    expect(() => concludeRevisionRequest(state, pap.id, 'Eduardo')).toThrow(/Encerre a mudança/)
    const change = state.engineeringChanges.find(entry => entry.id === pap.changeId)!
    moveChange(state, change.id, 'Em análise', '', 'Eduardo', 'Engenharia')
    openChangeRevision(state, change.id, 'pa-lite-ipad', 'Eduardo', 'Engenharia')
    const lite = state.items.find(entry => entry.id === 'pa-lite-ipad')!
    updateCore(state, lite.id, { name: `${lite.name} rev`, type: lite.type, unit: lite.unit, classId: lite.catalog!.classId, companyId: lite.companyId ?? '' }, 'Eduardo', 'Engenharia')
    expect(() => publishProduct(state, lite.id, 'Eduardo', 'Engenharia')).toThrow(/quando ela for implementada/)
    moveChange(state, change.id, 'Implementada', '', 'Eduardo', 'Engenharia')
    expect(catalogOf(lite).history[0].events).toEqual(expect.arrayContaining([{ label: 'Origem da revisão', before: '—', after: change.id }]))
    expect(() => concludeRevisionRequest(state, pap.id, 'Eduardo')).toThrow(/tarefas/)
    setPapTaskStatus(state, pap.id, task.id, 'Concluído', 'Eduardo')
    expect(() => setPapTaskStatus(state, pap.id, task.id, 'Concluído', 'Eduardo')).toThrow(/já está/)
    concludeRevisionRequest(state, pap.id, 'Eduardo')
    expect(pap.status).toBe('Concluído')
    expect(() => savePapTask(state, pap.id, { description: 'Mais uma', responsibleId: 'u13' }, 'Eduardo')).toThrow()
    expect(() => concludeRevisionRequest(state, pap.id, 'Eduardo')).toThrow(/em andamento/)
  })

  it('o PAP pedido no CRM abre a mudança com os itens da oportunidade e a ação no CRM acompanha a situação', () => {
    const state = createSeedState()
    const opportunity = state.opportunities.find(entry => entry.id === 'OPP-26044')!
    const pap = requestPap(state, opportunity.id, { title: 'Adaptar o case', deadline: deadline() }, 'Camila')
    const row = () => externalActions(state, [opportunity]).find(entry => entry.key === pap.id)!
    expect(row()).toMatchObject({ kind: 'PAP', status: 'Em avaliação', responsible: 'Engenharia' })
    directRevisionRequest(state, pap.id, 'Aceitar', '', 'Eduardo')
    const change = state.engineeringChanges.find(entry => entry.id === pap.changeId)!
    expect(change.opportunityId).toBe(opportunity.id)
    expect(change.itemIds).toEqual(expect.arrayContaining(opportunity.itemIds ?? []))
    expect(row().status).toBe(`Em andamento · ${change.id} solicitada`)
    moveChange(state, change.id, 'Recusada', 'Sem viabilidade técnica', 'Eduardo', 'Engenharia')
    concludeRevisionRequest(state, pap.id, 'Eduardo')
    expect(row()).toMatchObject({ status: 'Concluído', situation: 'Entregue' })

    const refused = requestPap(state, opportunity.id, { title: 'Outra cor', deadline: deadline() }, 'Camila')
    directRevisionRequest(state, refused.id, 'Recusar', 'Cor fora do catálogo', 'Eduardo')
    expect(externalActions(state, [opportunity]).find(entry => entry.key === refused.id)!.status).toBe('Recusado: Cor fora do catálogo')
  })
})

describe('parâmetros de inspeção', () => {
  it('passos com texto e imagem entram pela revisão e a Qualidade lê só a versão publicada', () => {
    const state = createSeedState()
    const steps = [{ text: 'Conferir encaixe da tampa', images: [{ name: 'encaixe.png', dataUrl: 'data:image/png;base64,AAAA' }] }, { text: '', images: [] }]
    expect(() => saveInspectionSteps(state, 'pa-a11-imp', steps, 'Eduardo', 'Engenharia')).toThrow(/revisão/)
    openItemRevision(state, 'pa-a11-imp', 'Eduardo', 'Engenharia')
    expect(() => saveInspectionSteps(state, 'pa-a11-imp', [{ text: '', images: [{ name: 'solta.png' }] }], 'Eduardo', 'Engenharia')).toThrow(/texto da etapa/)
    expect(() => saveInspectionSteps(state, 'pa-a11-imp', [{ text: 'Foto', images: [{ name: 'doc.pdf', dataUrl: 'data:application/pdf;base64,AA' }] }], 'Eduardo', 'Engenharia')).toThrow(/não é uma imagem/)
    expect(() => saveInspectionSteps(state, 'pa-a11-imp', steps, 'Camila', 'Comercial')).toThrow()
    const before = inspectionParameters(state, 'pa-a11-imp')
    const saved = saveInspectionSteps(state, 'pa-a11-imp', steps, 'Eduardo', 'Engenharia')
    expect(saved).toHaveLength(1)
    expect(() => saveInspectionSteps(state, 'pa-a11-imp', steps, 'Eduardo', 'Engenharia')).toThrow(/Nada mudou/)
    expect(inspectionParameters(state, 'pa-a11-imp').steps).toEqual(before.steps)
    publishProduct(state, 'pa-a11-imp', 'Eduardo', 'Engenharia')
    const published = inspectionParameters(state, 'pa-a11-imp')
    expect(published.version).toBe(before.version + 1)
    expect(published.steps.map(step => step.text)).toEqual(['Conferir encaixe da tampa'])
    expect(published.steps[0].images[0].name).toBe('encaixe.png')
  })
})
