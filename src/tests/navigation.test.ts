import { describe, expect, it } from 'vitest'
import { AREAS, areaDestination, areaOf, moduleOf, ownsItem } from '../navigation'

const area = (id: string) => AREAS.find(entry => entry.id === id)!

describe('mapa da área', () => {
  it('abre o mapa quando há mais de uma tela liberada', () => {
    expect(areaDestination(area('engenharia'), () => true)).toBe('/area/engenharia')
  })

  it('abre a tela direto quando o perfil só tem uma', () => {
    expect(areaDestination(area('comercial'), module => module === 'Vendas')).toBe('/pedidos')
  })

  it('esconde a área quando nenhuma tela está liberada', () => {
    expect(areaDestination(area('comercial'), () => false)).toBeUndefined()
  })

  it('patrimônio e serviços abrem o mapa com as telas novas e entram direto quando o perfil só tem uma', () => {
    expect(areaDestination(area('patrimonio'), () => true)).toBe('/area/patrimonio')
    expect(areaDestination(area('servicos'), () => true)).toBe('/area/servicos')
    expect(areaDestination(area('patrimonio'), module => module === 'Ativos')).toBe('/ativos')
    expect(areaDestination(area('servicos'), module => module === 'Assistência Técnica')).toBe('/assistencia')
  })

  it('propostas ficam na ficha da oportunidade, fora do menu', () => {
    const destinations = AREAS.flatMap(entry => entry.groups.flatMap(group => group.items.map(item => item.to)))
    expect(destinations).not.toContain('/crm/propostas')
  })

  it('o menu do Comercial é Painel, CRM, Pedidos e Clientes, nessa ordem', () => {
    const labels = area('comercial').groups.flatMap(group => group.items.map(item => item.label))
    expect(labels).toEqual(['Painel', 'CRM', 'Pedidos', 'Clientes'])
  })

  it('cada tela do CRM cai num só item do menu', () => {
    const items = area('comercial').groups.flatMap(group => group.items)
    const owner = (path: string) => items.filter(item => ownsItem(item, path)).map(item => item.label)
    expect(owner('/crm')).toEqual(['Painel'])
    expect(owner('/crm/faturamento')).toEqual(['Painel'])
    expect(owner('/crm/canais')).toEqual(['Painel'])
    expect(owner('/crm/equipe')).toEqual(['Painel'])
    expect(owner('/crm/oportunidades')).toEqual(['CRM'])
    expect(owner('/crm/funil')).toEqual(['CRM'])
    expect(owner('/crm/oportunidade/OPP-1')).toEqual(['CRM'])
    expect(owner('/pedidos')).toEqual(['Pedidos'])
    expect(owner('/pedidos/proposta/PRP-1')).toEqual(['Pedidos'])
    expect(owner('/clientes/PAR-1')).toEqual(['Clientes'])
    expect(items.some(item => item.to === '/crm/tarefas')).toBe(false)
    expect(moduleOf('/crm/canais')).toBe('CRM')
  })

  it('mantém a porta de quem abriu o cadastro de parceiros', () => {
    expect(areaOf('/clientes', 'suprimentos')?.id).toBe('comercial')
    expect(areaOf('/parceiros', 'suprimentos')?.id).toBe('suprimentos')
  })
})
