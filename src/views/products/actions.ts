import { catalogOf, itemFlags, publicationIssues } from '../../domain/catalog'
import type { ErpState } from '../../domain/engine'
import type { Item } from '../../types/domain'

export type ProductActionKind = 'Publicar' | 'Completar' | 'Estrutura' | 'Fiscal' | 'Mudança' | 'Pedido de revisão' | 'Ciclo'

export interface ProductAction {
  id: string
  kind: ProductActionKind
  title: string
  detail: string
  productId?: string
  changeId?: string
  papId?: string
  aba?: string
}

const FLAG_ACTION: Record<string, { feature: string; title: string; aba: string; kind: ProductActionKind }> = {
  'Sem NCM': { feature: 'produtos.fiscal.gerir', title: 'Informar o NCM', aba: 'fiscal', kind: 'Fiscal' },
  'Sem CEST': { feature: 'produtos.fiscal.gerir', title: 'Informar o CEST', aba: 'fiscal', kind: 'Fiscal' },
  'GTIN × NCM divergente': { feature: 'produtos.fiscal.gerir', title: 'Alinhar GTIN e NCM', aba: 'fiscal', kind: 'Fiscal' },
  'Fiscal em conflito com o Omie': { feature: 'produtos.fiscal.gerir', title: 'Resolver conflito fiscal com o Omie', aba: 'fiscal', kind: 'Fiscal' },
  'Sem estrutura': { feature: 'produtos.manufatura.gerir', title: 'Montar a estrutura', aba: 'manufatura', kind: 'Estrutura' },
  'Sem roteiro': { feature: 'produtos.manufatura.gerir', title: 'Montar o roteiro', aba: 'manufatura', kind: 'Estrutura' },
  'Sem EAN': { feature: 'produtos.nucleo.gerir', title: 'Informar o EAN', aba: 'nucleo', kind: 'Completar' },
  'Sem preço': { feature: 'produtos.comercial.gerir', title: 'Informar o preço', aba: 'comercial', kind: 'Completar' },
  'Atributos pendentes': { feature: 'produtos.nucleo.gerir', title: 'Completar atributos obrigatórios', aba: 'nucleo', kind: 'Completar' },
  'Ferramental incompleto': { feature: 'produtos.ferramental.gerir', title: 'Completar o ferramental', aba: 'ferramental', kind: 'Completar' },
  'Inativo com saldo': { feature: 'produtos.ciclo.gerir', title: 'Tratar saldo de produto inativo', aba: 'ciclo', kind: 'Ciclo' },
}

const closedChange = (stage: string) => stage === 'Implementada' || stage === 'Recusada'
const productDetail = (item: Item) => `${item.code} · ${item.name}`

/** Pendências do cadastro que o perfil atual pode resolver. Quem não tem a funcionalidade não vê a linha. */
export function productActions(state: ErpState, can: (feature: string) => boolean, actorName: string): ProductAction[] {
  void actorName
  const actions: ProductAction[] = []
  const live = state.items.filter(item => !catalogOf(item).deletedAt)

  for (const item of live) {
    const working = item.draft ?? (catalogOf(item).lifecycle === 'Em criação ou revisão' ? item : undefined)
    const specific: ProductAction[] = []
    for (const flag of itemFlags(state, working ?? item)) {
      const mapped = FLAG_ACTION[flag]
      if (!mapped || !can(mapped.feature)) continue
      specific.push({ id: `${item.id}-${flag}`, kind: mapped.kind, title: mapped.title, detail: productDetail(item), productId: item.id, aba: mapped.aba })
    }
    if (working && can('produtos.ciclo.gerir')) {
      const origin = catalogOf(working).revisionOrigin
      const issues = publicationIssues(state, working)
      if (origin?.kind !== 'ECO') {
        specific.push({
          id: `${item.id}-publicar`,
          kind: 'Publicar',
          title: issues.length ? 'Completar para publicar' : item.draft ? 'Publicar a revisão' : 'Publicar o cadastro',
          detail: issues.length ? `${productDetail(item)} · falta ${issues.join(', ')}` : productDetail(item),
          productId: item.id,
          aba: issues.length ? 'ciclo' : undefined,
        })
      }
    } else if (working && !specific.length && can('produtos.nucleo.gerir')) {
      specific.push({ id: `${item.id}-criacao`, kind: 'Completar', title: item.draft ? 'Completar a revisão' : 'Concluir o cadastro', detail: productDetail(item), productId: item.id, aba: 'nucleo' })
    }
    if (catalogOf(item).fiscalSync?.status === 'Enviar ao Omie' && can('produtos.fiscal.gerir')) {
      specific.push({ id: `${item.id}-enviar-fiscal`, kind: 'Fiscal', title: 'Enviar o fiscal ao Omie', detail: productDetail(item), productId: item.id, aba: 'fiscal' })
    }
    actions.push(...specific)
  }

  for (const change of state.engineeringChanges.filter(entry => !closedChange(entry.stage))) {
    let title = ''
    if (change.stage === 'Solicitada' && can('produtos.manufatura.gerir')) title = 'Analisar mudança de engenharia'
    else if (change.stage === 'Em análise' && can('produtos.ciclo.gerir')) title = 'Implementar e publicar a mudança'
    else if (change.stage === 'Em análise' && can('produtos.manufatura.gerir')) title = 'Abrir as revisões da mudança'
    if (!title) continue
    const codes = change.itemIds.map(id => state.items.find(item => item.id === id)?.code).filter(Boolean).join(', ')
    actions.push({ id: change.id, kind: 'Mudança', title, detail: `${change.id} · ${change.title}${codes ? ` · ${codes}` : ''}`, changeId: change.id, productId: change.itemIds[0], aba: 'mudancas' })
  }

  if (can('produtos.ciclo.gerir')) {
    for (const pap of state.revisionRequests.filter(entry => entry.status === 'Em avaliação')) {
      actions.push({ id: pap.id, kind: 'Pedido de revisão', title: 'Direcionar pedido de revisão', detail: `${pap.id} · ${pap.title} · ${pap.origin}`, papId: pap.id })
    }
  }

  return actions.sort((a, b) => a.kind.localeCompare(b.kind, 'pt-BR') || a.title.localeCompare(b.title, 'pt-BR') || a.detail.localeCompare(b.detail, 'pt-BR'))
}
