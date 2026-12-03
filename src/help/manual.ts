import type { Component } from 'vue'
import { IconComercial, IconEngenharia, IconFinancas, IconGestao, IconOperacoes, IconServicos, IconSuprimentos } from '../icons/ds'
import {
  BookMarked, Compass,
} from 'lucide-vue-next'

/** Trechos entre **asteriscos** são renderizados em negrito. */
export type ManualBlock =
  | { kind: 'p'; text: string }
  | { kind: 'steps'; title?: string; items: string[] }
  | { kind: 'list'; title?: string; items: string[] }
  | { kind: 'rules'; title?: string; items: string[] }
  | { kind: 'table'; title?: string; head: string[]; rows: string[][] }
  | { kind: 'flow'; title?: string; items: string[] }
  | { kind: 'note'; tone: 'info' | 'tip' | 'warning'; text: string }

export interface ManualSection {
  id: string
  title: string
  summary: string
  roles?: string[]
  screens?: { label: string; to: string }[]
  tour?: string
  blocks: ManualBlock[]
  related?: string[]
}

export interface ManualChapter {
  id: string
  title: string
  icon: Component
  intro: string
  sections: ManualSection[]
}

export const MANUAL: ManualChapter[] = [
  {
    id: 'inicio', title: 'Primeiros passos', icon: Compass,
    intro: 'O que é o sistema, como ele está organizado e como se movimentar nele.',
    sections: [
      {
        id: 'visao-geral', title: 'O que é o Thalamus 2.0',
        summary: 'O sistema de produção da Roboflex e a divisão de responsabilidades com o Omie.',
        blocks: [
          { kind: 'p', text: 'O Thalamus 2.0 é o sistema de **produção e operação** da Roboflex. Ele cuida de tudo o que acontece entre a proposta aceita e a carga expedida: cadastro técnico dos produtos, planejamento, compras de material, chão de fábrica, qualidade, manutenção, assistência e o acompanhamento operacional dos custos.' },
          { kind: 'p', text: 'O **Omie** continua sendo o sistema fiscal e financeiro oficial. Os dois conversam por integração e cada dado tem um único dono, para que ninguém precise digitar a mesma informação duas vezes.' },
          {
            kind: 'table', title: 'Quem é dono de cada informação',
            head: ['Informação', 'Dono', 'O que o outro sistema faz'],
            rows: [
              ['Pedido de venda', 'Thalamus', 'Nasce no aceite da proposta e vai ao Omie na confirmação, quando a empresa usa o Omie'],
              ['Nota fiscal (NF-e) e faturamento', 'Omie', 'O Thalamus pede a emissão na coleta de cada embarque e recebe o número da nota'],
              ['Apuração fiscal: CST e alíquota aplicados na nota', 'Omie', 'A matriz fiscal do Thalamus apenas sugere, para conferência'],
              ['Contas a pagar e a receber, banco e fiscal', 'Omie', 'O Thalamus lê o pagamento e o recebimento como realizado do orçamento'],
              ['Cadastro técnico do produto (estrutura, roteiro, camadas)', 'Thalamus', 'O Omie recebe o cadastro do produto ativo'],
              ['Cadastro fiscal do produto: NCM, Ex-TIPI, CEST, origem, benefícios e reforma', 'Compartilhado (mão dupla)', 'Nasce no Thalamus; alteração feita no Omie volta, e mudança simultânea vira conflito a decidir'],
              ['Códigos de barras, tabelas de preço e mídia do produto', 'Thalamus', 'O Omie recebe quando o produto é publicado'],
              ['Ordens de produção, apontamentos e qualidade', 'Thalamus', 'Não vão ao Omie'],
              ['Pedido de compra e ajuste de estoque', 'Thalamus', 'São enviados ao Omie com o motivo'],
            ],
          },
          { kind: 'note', tone: 'info', text: 'Nesta demonstração o Omie é simulado, mas segue o mesmo contrato que a integração real vai usar.' },
        ],
        related: ['integracao-omie', 'processo-ponta-a-ponta'],
      },
      {
        id: 'navegacao', title: 'Áreas, módulos e navegação',
        summary: 'Tela inicial, barra de módulos, menu do módulo, busca e notificações.',
        screens: [{ label: 'Tela inicial', to: '/' }],
        tour: '/',
        blocks: [
          { kind: 'p', text: 'O sistema tem **dez módulos**, em duas faixas. A **cadeia de valor** segue o pedido: Comercial, Engenharia, Suprimentos, Operações e Serviços e Contratos. O **apoio** sustenta todas as etapas: Pessoas, Patrimônio, Finanças, Gestão e Administração do sistema. A tela inicial mostra um bloco por módulo. Cada bloco tem atalhos para as telas mais usadas. O nome apagado é um processo previsto, ainda sem tela. O clique no bloco, fora dos atalhos, destaca esse módulo na própria tela e mostra uma linha sobre cada atalho. O atalho abre a tela.' },
          {
            kind: 'list', title: 'Elementos fixos da tela',
            items: [
              '**Barra superior**: marca, nome da área (volta ao mapa da área), seta para trocar de área, busca geral, Minhas tarefas, perfil, sino de notificações e o botão de ajuda.',
              '**Barra de módulos**: faixa escura logo abaixo do topo, com as telas do módulo em que você está. A tela aberta fica sublinhada. À direita fica o indicador do Omie, que mostra se há falhas de integração.',
              '**Abas do módulo**: Portfólio e Orçamentos têm as telas internas numa faixa no topo, com a tela aberta sublinhada. Na ficha do produto, as abas do módulo somem e as seções do produto aparecem na mesma faixa horizontal.',
            ],
          },
          {
            kind: 'steps', title: 'Para chegar a uma tela',
            items: [
              'Na tela inicial, clique no bloco da área para ver o detalhe de cada atalho. O atalho abre a tela direto.',
              'No mapa, escolha o módulo. Módulo sem permissão não aparece.',
              'Na barra de módulos, dá para trocar de módulo sem voltar ao mapa.',
              'Se o módulo tiver abas no topo, escolha a tela interna.',
              'O nome da área, acima do título, volta ao mapa. A seta ao lado troca de área.',
            ],
          },
          { kind: 'p', text: 'A **busca** do topo encontra pedidos, ordens de produção, produtos, oportunidades, demandas, projetos, chamados e pessoas. O resultado abre o registro direto: a ficha à direita ou, no caso de produtos, pessoas e oportunidades, a página do cadastro.' },
          { kind: 'note', tone: 'tip', text: 'O número vermelho no sino junta chamados do chão de fábrica, o limiar do orçamento e as decisões do seu perfil. No saldo excedido, a justificativa e os botões decidem ali; o clique no restante abre Ações. No limiar, Ciente encerra o aviso e o clique no restante abre a categoria.' },
        ],
        related: ['perfis', 'fichas'],
      },
      {
        id: 'perfis', title: 'Perfis e permissões',
        summary: 'O que cada perfil enxerga e como a permissão é conferida.',
        screens: [{ label: 'Gestão de acesso', to: '/organizacao' }],
        blocks: [
          { kind: 'p', text: 'Acesso é definido por **funcionalidades** agrupadas em perfis. Uma pessoa pode ter vários perfis na mesma empresa, e as funcionalidades se somam. O perfil de sistema **Admin** não pode ser apagado nem perder permissões: ele sempre recebe tudo, inclusive funcionalidades adicionadas depois.' },
          {
            kind: 'table', title: 'Acesso padrão por perfil',
            head: ['Perfil', 'Módulos liberados'],
            rows: [
              ['Admin', 'Todos, inclusive orçamento, categorias e liberação de saldo excedido'],
              ['Gestor', 'Todos, inclusive a liberação de saldo excedido e a decisão das avaliações de projeto pedidas pelo Comercial'],
              ['Comercial', 'CRM, Pedidos, Clientes, Expedição (só consulta), Produtos. No CRM vê e registra só a própria carteira e o próprio esforço; grava a meta, que outra pessoa aprova'],
              ['Supervisão comercial', 'CRM da equipe: valida ou devolve evidências, faz a triagem e a classe da carteira, mantém a régua e o vínculo comercial. Não valida o próprio registro nem aprova a meta que salvou'],
              ['Engenharia', 'Produtos, Serviços, Ativos, Projetos'],
              ['PCP', 'Painel, Fluxo do pedido, Vendas, Produtos, Planejamento (gera e cancela OP, reserva estoque, cuida das áreas de produção), Ordens de produção, Demandas, Injeção, Montagem, Indicadores'],
              ['Compras', 'Painel, Demandas, Compras, Almoxarifado, Orçamentos, Produtos'],
              ['Almoxarifado', 'Almoxarifado, Compras, Demandas, Ordens de produção, Produtos'],
              ['Líder de produção', 'Painel, Fluxo do pedido, Planejamento, Ordens de produção, Demandas, Injeção, Montagem, Qualidade, Manutenção'],
              ['Qualidade', 'Qualidade (registra a inspeção inicial e a final e trata não conformidades), Ordens de produção, Indicadores'],
              ['Expedição', 'Expedição (embala, pesa, troca a transportadora, registra a coleta e a entrega), Vendas'],
              ['Manutenção', 'Manutenção, Ativos, Serviços, Demandas, Injeção'],
              ['Assistência', 'Assistência técnica, Serviços, Demandas, Almoxarifado'],
              ['Financeiro', 'DRE, Orçamentos (com setor utilizador), Projetos, Indicadores, Produtos'],
              ['Operador', 'Somente o tablet do posto'],
            ],
          },
          { kind: 'p', text: 'A funcionalidade representa uma ação de negócio, não cada botão: por exemplo, consultar Orçamentos, gerir orçamento, liberar saldo excedido, gerir acessos ou gerir as chaves do Omie. A tela pergunta quais perfis da empresa têm aquela funcionalidade. A lista de perfis Financeiro, Gestor e demais existe só no cenário de demonstração. Numa empresa nova, o único perfil inicial é o Admin; os outros são criados nesta tela.' },
          { kind: 'p', text: 'O cargo fica na vaga e o setor agrupa as vagas. Nenhum dos dois abre o botão. Quem decide a ação é o perfil.' },
          { kind: 'note', tone: 'info', text: 'Na demonstração, apenas o Admin vê **Visualizar como** no topo. Ela serve para conferir a interface de outro perfil, sem trocar a identidade nem os acessos reais. Na API real, qualquer impersonação exigirá justificativa e auditoria.' },
        ],
        related: ['organizacao', 'permissoes-camada'],
      },
      {
        id: 'fichas', title: 'Fichas, linha do tempo e rastreabilidade',
        summary: 'Como os registros se ligam uns aos outros.',
        blocks: [
          { kind: 'p', text: 'Quase todo registro abre uma **ficha** no painel à direita: proposta, demanda, pedido de compra, chamado, projeto, orçamento e ativo. Pedidos de venda e ordens de produção abrem o painel do pedido. Produto, parceiro, serviço, pessoa e oportunidade abrem a própria página. Posto abre uma janela sobre a lista.' },
          {
            kind: 'list', title: 'O que toda ficha mostra',
            items: [
              '**Ações principais** no topo, já filtradas pelo que a situação permite.',
              '**Vínculos**: de onde o registro veio e o que ele gerou. Cada vínculo abre a ficha correspondente, e o botão voltar retorna à anterior.',
              '**Linha do tempo**: cada evento com quem fez, quando e em qual módulo.',
            ],
          },
          { kind: 'p', text: 'Com isso dá para seguir um caminho completo sem sair do lugar, por exemplo: chamado de assistência → pedido de venda → OP que produziu o lote → não conformidade → demanda da peça → pedido de compra → categoria do orçamento.' },
        ],
      },
      {
        id: 'tarefas', title: 'Minhas tarefas',
        summary: 'A fila de trabalho de cada perfil.',
        screens: [{ label: 'Minhas tarefas', to: '/tarefas' }],
        tour: '/tarefas',
        blocks: [
          { kind: 'p', text: 'Minhas tarefas reúne tudo o que é seu ou do seu perfil, de qualquer área, numa tabela só. Os quatro cartões do topo contam **Para hoje** (tarefas e retornos de canal), **Ações vencidas** (priorize o retorno), **Demandas abertas** (acompanhe o setor de apoio) e **Registros devolvidos** (ajuste a evidência). O número do botão Minhas tarefas, no topo, é o total da aba A fazer.' },
          {
            kind: 'table', title: 'Abas',
            head: ['Aba', 'O que mostra'],
            rows: [
              ['A fazer', 'Ações das oportunidades em aberto, oportunidade sem próxima ação, demandas, PAP e avaliações de projeto pedidas, e as tarefas das outras áreas (planejar, comprar, aprovar, receber, ciente de orçamento).'],
              ['Demandas', 'As demandas pedidas nas oportunidades, com a situação que o setor de apoio informa.'],
              ['Concluídas', 'Ações concluídas e pedidos entregues pelo módulo dono.'],
              ['Ajustes de registro', 'Evidências devolvidas pela supervisão, com **Corrigir**.'],
            ],
          },
          { kind: 'p', text: 'A tabela tem Fonte (código e cliente ou entidade), Atividade, Tipo, Responsável, Prazo e Situação: Vencida, Hoje, A vencer, Concluída, Entregue ou Devolvida. O filtro de tipo começa em Todas e lista só os tipos presentes. Clicar na linha abre a origem. **Concluir** abre a Evidência da ação, que pede ao menos 3 letras.' },
          { kind: 'rules', items: ['A tarefa some sozinha quando o trabalho é feito, em qualquer tela.', 'A área seguinte é avisada automaticamente: ninguém precisa mudar status à mão.', 'Admin e Gestor veem as tarefas de todas as áreas; os demais, as do próprio perfil e as próprias ações.'] },
        ],
      },
      {
        id: 'ajuda', title: 'Guias interativos e esta central',
        summary: 'Tour de cada tela, manual e perguntas frequentes.',
        screens: [{ label: 'Central de ajuda', to: '/ajuda' }],
        blocks: [
          { kind: 'p', text: 'Cada tela importante tem um **guia interativo**, que destaca os elementos um por um. Ele abre sozinho na primeira visita e pode ser reaberto pelo botão de ajuda (?) no topo, ou pela lista "Guias por módulo" na Central de ajuda.' },
          { kind: 'p', text: 'Este **manual** explica os processos com mais detalhe que o guia. Use o índice à esquerda, a busca, ou os botões **Abrir tela** e **Ver guia** de cada seção.' },
        ],
      },
    ],
  },

  {
    id: 'cadastros', title: 'Cadastros', icon: IconEngenharia,
    intro: 'A base compartilhada: produtos, estruturas, serviços, pessoas, postos, ativos e gestão de acesso.',
    sections: [
      {
        id: 'itens-conceitos', title: 'Cadastro de produtos: núcleo e camadas',
        summary: 'Um código por produto, com camadas que dependem do tipo.',
        roles: ['Engenharia', 'Gestor'],
        screens: [{ label: 'Portfólio', to: '/produtos' }],
        tour: '/produtos',
        blocks: [
          { kind: 'p', text: 'Tudo o que a empresa produz, compra, vende ou usa é um **produto** com um único código. O produto tem um **núcleo**, comum a todos os tipos (código, descrição, tipo, unidade base, classificação), e **camadas** que só aparecem quando o tipo precisa delas.' },
          {
            kind: 'table', title: 'Tipos de produto e camadas',
            head: ['Tipo', 'Natureza', 'Camadas', 'Observação'],
            rows: [
              ['00 · Mercadoria para Revenda', 'Bem', 'Estoque, unidades, comercial, fiscal, mídia, projetos', 'Comprada e revendida, sem transformação'],
              ['01 · Matéria Prima', 'Bem', 'Estoque, unidades, fiscal, mídia, projetos', 'Comprada e incorporada ao produto; entra no planejamento. Criticidade C1 exige fornecedor homologado'],
              ['02 · Embalagem', 'Bem', 'Estoque, unidades, fiscal, mídia, projetos', 'Embalagem de expedição; entra no planejamento'],
              ['03 · Produto em Processo', 'Bem', 'Estoque, unidades, estrutura e roteiro, fiscal, mídia, projetos', 'Fabricado e ainda em processo. Com molde, a falta vira OP de injeção'],
              ['04 · Produto Acabado', 'Bem', 'Estoque, unidades, estrutura e roteiro, comercial, fiscal, mídia, projetos', 'Vendido. Precisa de estrutura, roteiro, EAN e preço. Kit físico é produto acabado com unidade kit. Kit virtual usa a natureza Kit virtual: sem estoque e sem roteiro, explode na proposta aceita'],
              ['06 · Produto Intermediário', 'Bem', 'Estoque, unidades, estrutura e roteiro, fiscal, mídia, projetos', 'Fabricado e consumido na montagem seguinte. Com molde, a falta vira OP de injeção'],
              ['07 · Material de Uso e Consumo', 'Bem', 'Estoque, unidades, fiscal, mídia, projetos', 'Uso interno; não entra na estrutura do produto vendido'],
              ['08 · Ativo Imobilizado', 'Imobilizado', 'Fiscal, mídia, projetos', 'Não é vendido nem entra no planejamento. Molde, gabarito e dispositivo ganham a seção Ferramental'],
            ],
          },
          {
            kind: 'list', title: 'As telas do módulo Produtos',
            items: [
              '**Portfólio**: a entrada mostra três blocos com a contagem. **Em criação ou revisão** reúne o produto novo ainda não publicado e o produto ativo com uma revisão aberta. **Ativos** são os produtos liberados para uso. **Inativos** são os fora de linha ou substituídos. Cada bloco abre a lista com Código, Descrição, Classe (Família), Tipo, Empresa e, no bloco em revisão, o Status. A busca procura em todas as colunas, e **Novo produto** fica no bloco em criação ou revisão.',
              '**Ficha do produto**: abre ao clicar numa linha. No topo ficam a foto, a situação e os indicadores (custo, saldo, lead time, roteiro, onde é usado, mudanças); cada indicador leva à seção correspondente. Abaixo, as seções ficam numa faixa horizontal: Identificação, Engenharia, Logística, Comercial e fiscal, Documentos e Governança. O número marca o que pede ação.',
              '**Classificação e atributos**: saíram de Produtos e moram em Engenharia › Estruturação › Campos. O endereço antigo leva para lá.',
              '**Ações**: o que o perfil logado pode fazer agora. Entram publicar, cadastro incompleto, estrutura e roteiro, fiscal, pedido de revisão (PAP), mudança de engenharia e ciclo. Quem não tem a funcionalidade não vê a linha. A matriz fiscal e o SPED ficam nesta aba para quem gere o fiscal. Estoque e ferramental continuam na página do produto.',
            ],
          },
          {
            kind: 'list', title: 'Encontrar produtos numa base grande',
            items: [
              'A busca aceita código, descrição, descrição comercial, qualquer código de barras (EAN, DUN, UPC), marca, linha e NCM.',
              'Os filtros combinam tipo, situação, nó da classificação (inclui os nós filhos), marca, categoria de e-commerce, curva ABC e pendência (sem NCM, sem CEST, sem estrutura, sem roteiro, sem EAN, sem preço, GTIN × NCM divergente, versão em rascunho). Nessas colunas a lista troca a opção, e a linha em branco limpa. Preço e saldo comparam maior, menor e igual. A data de alteração compara depois, antes, a partir de e até.',
              'Clique no cabeçalho para ordenar por código, descrição, saldo, data de alteração ou situação.',
              'Em **Colunas**, escolha o que aparece: tipo, classificação, unidade, saldo, NCM, EAN, marca, curva ABC, preço vigente, grade, versão do registro, alterado por e pendências. A escolha fica salva no navegador.',
              'A lista é paginada em 25, 50 ou 100 produtos por página. Os filtros continuam valendo quando você abre um produto e volta.',
            ],
          },
        ],
        related: ['criar-item', 'ciclo-vida', 'permissoes-camada'],
      },
      {
        id: 'criar-item', title: 'Criar um produto',
        summary: 'Do cadastro em criação até a primeira publicação.',
        roles: ['Engenharia', 'Gestor'],
        screens: [{ label: 'Portfólio', to: '/produtos' }],
        blocks: [
          {
            kind: 'steps',
            items: [
              'Em Produtos → Portfólio, clique em **Novo produto**.',
              'Escolha a empresa (ela decide para qual Omie o produto vai) e o tipo, que mostra a descrição de cada código. Informe a descrição, a unidade base e a classe (família).',
              'Se já existir produto com descrição parecida, o sistema lista os candidatos. Confira: se for o mesmo produto, cancele e use o existente. Se for outro, confirme com **É outro produto, criar**.',
              'O produto nasce **Em criação ou revisão**, com código sequencial (RF-10007, RF-10008…) e abre a página dele.',
              'Preencha os campos que o tipo pede. Os blocos que não se aplicam ao tipo ficam travados. Para produto acabado e kit, abra a primeira versão da estrutura na aba Estrutura e roteiro.',
              'A aba **Ciclo e versões** lista o que falta. Sem pendência, clique em **Publicar**: o produto vira **Ativo** na versão v1.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'O código não tem significado e nunca muda. Quem organiza é a classificação.',
              'Só Engenharia e Gestor criam produtos.',
              'Só produto **Ativo** entra em pedido, proposta, compra, demanda e produção.',
              'O tipo não muda depois da primeira publicação.',
              'Descrição parecida gera aviso, não bloqueio: a decisão é de quem cadastra.',
            ],
          },
        ],
        related: ['ciclo-vida', 'classificacao'],
      },
      {
        id: 'classificacao', title: 'Classificação em árvore',
        summary: 'Grupos, subgrupos e famílias sem limite de profundidade, em Estruturação › Campos.',
        roles: ['Engenharia', 'Gestor'],
        screens: [{ label: 'Estruturação › Campos', to: '/estruturacao/campos' }],
        blocks: [
          { kind: 'p', text: 'A classificação é uma árvore livre (por exemplo, Componentes › Elétricos › Cabos). Ela serve para organizar, filtrar e fazer relatórios. Reclassificar um produto não muda o código dele. Cada linha da árvore mostra a descrição da classe e os primeiros atributos dela.' },
          {
            kind: 'steps', title: 'Manter a árvore',
            items: [
              'Abra Engenharia → Estruturação → Campos. Use as setas para abrir e fechar os nós, ou **Expandir tudo**.',
              'Clique no nome de um nó para selecioná-lo. À direita aparecem a contagem de produtos (no nó e incluindo os filhos) e as ações.',
              'Para criar um filho, digite o nome em **Novo filho**. Para criar um nó de primeiro nível, use **Criar raiz** abaixo da árvore.',
              'Para renomear, edite o nome e salve. Em **Descrição**, explique para que serve a classe.',
              '**Ver produtos na lista** abre a lista de produtos já filtrada por aquele nó.',
            ],
          },
          { kind: 'rules', items: ['Não pode haver dois nós com o mesmo nome no mesmo nível.', 'Só nó sem filhos e sem produtos pode ser removido. Para esvaziar um nó, reclassifique os produtos em lote na lista.'] },
        ],
        related: ['acoes-lote', 'atributos'],
      },
      {
        id: 'atributos', title: 'Atributos por classe',
        summary: 'Características técnicas definidas no nó e herdadas pelos produtos.',
        roles: ['Engenharia', 'Gestor'],
        screens: [{ label: 'Estruturação › Campos', to: '/estruturacao/campos' }],
        tour: '/estruturacao/campos',
        blocks: [
          { kind: 'p', text: 'Cada nó da classificação pode definir **atributos**: Linha, Modelo de device e Cor nos produtos acabados; Grau de proteção nos cases; Peso da peça nas peças injetadas. O produto herda os atributos do nó dele e de todos os nós acima.' },
          {
            kind: 'steps', title: 'Definir um atributo',
            items: [
              'Em Engenharia → Estruturação → Campos, selecione o nó e clique em **Atributo**. Para trazer um atributo que já existe em outra classe, use **Vincular atributo existente**.',
              'Informe o nome e o tipo: **Texto**, **Número** (com unidade), **Seleção** (com as opções) ou **Booleano** (Sim ou Não).',
              'Marque **Obrigatório** se o produto não pode ser publicado sem ele.',
              'Marque **Eixo de variação** se o atributo diferencia variantes de uma grade (por exemplo, Cor). Só Seleção vira eixo.',
              'Na tabela **Atributos**, abaixo da árvore, cada atributo mostra as opções e as classes em que vale. **Editar** marca e desmarca classes.',
              'Na ficha do produto, em **Geral e atributos**, preencha os valores.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'Atributo obrigatório vazio impede a publicação e aparece na lista "Para publicar" da aba Ciclo e versões.',
              'Seleção precisa de ao menos uma opção, e o valor precisa ser uma delas; número precisa ser numérico; booleano aceita Sim ou Não.',
              'O atributo vale para ao menos uma classe. O nome não se repete na classificação.',
              'Não dá para remover um atributo, nem desmarcar uma classe dele, se algum produto já preencheu.',
              'Na variante de uma grade, o eixo de variação é fixo: muda-se pela grade, não pelo produto.',
              'Ao criar uma grade, os eixos já vêm sugeridos pelos atributos marcados como eixo de variação.',
            ],
          },
        ],
        related: ['classificacao', 'grade'],
      },
      {
        id: 'camada-estoque', title: 'Estoque, filiais e lotes',
        summary: 'Endereço, mínimo, controles de lote e validade, saldo negativo.',
        roles: ['Almoxarifado', 'Compras', 'Engenharia', 'Gestor'],
        screens: [{ label: 'Estoque e unidades', to: '/produtos/estoque' }],
        blocks: [
          { kind: 'p', text: 'A aba **Estoque e unidades** da página do produto mostra o saldo, o reservado para OPs, o disponível e o mínimo. Abaixo ficam os parâmetros da Matriz, as filiais, os lotes com saldo, as unidades alternativas, um conversor e as últimas movimentações.' },
          {
            kind: 'table', title: 'Parâmetros',
            head: ['Campo', 'Para que serve'],
            rows: [
              ['Endereço', 'Onde o produto fica no almoxarifado da Matriz'],
              ['Estoque mínimo', 'Abaixo dele o produto aparece como crítico e pode gerar demanda'],
              ['Lead time', 'Dias até a compra chegar; usado para estimar datas'],
              ['Lote mínimo e múltiplo de compra', 'A necessidade de compra sobe para o lote mínimo e arredonda para o múltiplo (ex.: precisa 130, mínimo 100, múltiplo 25 → compra 150). O mínimo não pode ser menor que o múltiplo'],
              ['Peso líquido e peso bruto', 'Em kg, usados na expedição. O bruto não pode ser menor que o líquido. Obrigatórios para publicar quando o tipo tem o bloco de peso'],
              ['Altura, largura e profundidade', 'Dimensões em cm; o sistema calcula o volume para frete e armazenagem'],
              ['Categoria de orçamento e patrimoniado', 'Bloco Suprimentos: a categoria (9 opções) é obrigatória para publicar nos tipos comprados; patrimoniado marca o bem que entra no patrimônio'],
              ['Controla lote', 'Cada entrada gera um lote, e cada baixa registra os lotes usados'],
              ['Controla validade', 'Além do lote, guarda o vencimento e consome primeiro o que vence antes (FEFO)'],
              ['Controla número de série', 'Marca produtos rastreados unidade a unidade'],
              ['Permite saldo negativo', 'Só com essa opção uma baixa pode deixar o saldo abaixo de zero'],
            ],
          },
          {
            kind: 'rules',
            items: [
              '**Sem saldo negativo**: sem a opção ligada, qualquer baixa que deixaria o saldo abaixo de zero é recusada, com o saldo atual na mensagem. Vale para separação, atendimento de demanda, peça de assistência, expedição e ajuste.',
              '**FEFO**: com validade ligada, a baixa consome primeiro o lote que vence antes; empatando, o recebido antes. Sem validade, consome pelo recebimento mais antigo.',
              'Os lotes usados ficam gravados na movimentação e na linha de material da OP, para rastreio.',
              'Ao ligar o controle de lote num produto que já tem saldo, o saldo vira um lote L-SALDO.',
              'Não dá para desligar o controle de lote enquanto houver lote com saldo.',
            ],
          },
          { kind: 'p', text: 'Na tabela **Filiais**, habilite o produto em Itabira ou Vitória com endereço e mínimo próprios. Filial habilitada exige endereço.' },
          { kind: 'p', text: 'A aba também mostra a **curva ABC** e o **giro** do produto nos últimos 90 dias (veja a seção Custo-padrão e curva ABC). Produtos comprados, sem estrutura, têm aqui o lançamento do custo-padrão.' },
          { kind: 'note', tone: 'tip', text: 'O saldo, os lotes e as unidades ficam na aba Estoque e unidades da página do produto. Essa lista não está nas abas do módulo.' },
        ],
        related: ['unidades', 'almoxarifado'],
      },
      {
        id: 'unidades', title: 'Unidades e conversões',
        summary: 'Comprar numa unidade, produzir e estocar em outra.',
        screens: [{ label: 'Estoque e unidades', to: '/produtos/estoque' }],
        blocks: [
          { kind: 'p', text: 'Todo produto tem uma **unidade base**, em que o saldo é guardado. Unidades alternativas servem para contextos específicos: comprar parafuso em cento ou milheiro, consumir em kit de 8, vender em caixa.' },
          {
            kind: 'steps', title: 'Cadastrar uma conversão',
            items: ['Na aba Estoque e unidades, vá até Unidades alternativas.', 'Escolha o contexto (Compra, Produção, Estoque ou Venda), a unidade e o fator.', 'O fator sempre diz quantas unidades base cabem em uma alternativa: 1 milheiro = 1000 un.', 'Use o **Conversor** logo abaixo para conferir.'],
          },
          { kind: 'rules', items: ['O fator tem de ser maior que zero.', 'A unidade alternativa não pode ser igual à base.', 'Não existe conversão em cadeia: de cento para milheiro, converta passando pela unidade base.'] },
        ],
      },
      {
        id: 'estrutura-versoes', title: 'Estrutura e roteiro: versões com vigência',
        summary: 'Alteração controlada da lista de materiais.',
        roles: ['Engenharia', 'PCP', 'Gestor'],
        screens: [{ label: 'Ações', to: '/produtos/acoes' }],
        blocks: [
          { kind: 'p', text: 'A **estrutura** (lista de materiais) diz quais componentes e quantidades formam um produto acabado, em processo, intermediário ou kit. Ela nunca é editada direto: cada alteração nasce como uma **versão** (A, B, C…), é conferida e liberada com uma data de vigência. As versões anteriores ficam guardadas.' },
          {
            kind: 'flow', title: 'Situações de uma versão',
            items: ['Rascunho', 'Programada (liberada com data futura)', 'Vigente', 'Substituída'],
          },
          {
            kind: 'steps', title: 'Alterar a estrutura de um produto',
            items: [
              'Abra o produto e vá para a aba **Estrutura e roteiro**.',
              'As versões aparecem em linha no topo da aba. Clique em **Nova versão**, informe o motivo e confirme. Ela nasce como cópia da vigente.',
              'Na aba **Estrutura**, ajuste quantidade e perda direto na linha, inclua componentes pela última linha da tabela ou remova com a lixeira. A tabela mostra o que é novo, o que mudou ("era 8"), o que foi removido e o custo de material por unidade.',
              'A versão em rascunho entra em vigor junto com a publicação do produto. Em produto ativo, abrir a revisão do cadastro (**Editar**) já abre o rascunho da estrutura.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'Só existe uma versão em rascunho por produto. Conclua ou descarte antes de abrir outra.',
              'Só componente **ativo** entra numa versão nova. Serviço e imobilizado não entram.',
              'O produto não pode ser componente de si mesmo, nem de um componente que já o usa (o sistema detecta o ciclo).',
              'Quantidade tem de ser maior que zero.',
              'Cada linha aceita um **% de perda** (de 0 a 99). A necessidade vira quantidade × (1 + perda) por unidade produzida, e é ela que entra na OP, no planejamento de materiais e no custo da estrutura.',
                            'A vigência não pode começar no passado. Com a data de hoje, a versão entra em vigor na hora; com data futura, fica **programada** e a atual vale até a véspera.',
              'Enquanto houver uma versão programada, não é possível publicar outra.',
              'A ordem de produção grava a versão com que foi aberta. OPs já abertas não mudam quando uma versão nova entra em vigor.',
            ],
          },
          { kind: 'p', text: 'O **roteiro** é a sequência de operações de fabricação (injetar, montar, testar, embalar). Ele faz parte da **versão**, junto com a estrutura: cada versão tem o seu roteiro, e os dois entram em vigor juntos. Cada operação tem posto, tempo por unidade, preparação (setup), equipe, ferramental, instruções para o tablet e a marca de **inspeção de primeira peça**.' },
          {
            kind: 'steps', title: 'Manter o roteiro e os prazos',
            items: [
              'Selecione a versão em rascunho na seção **Estrutura e roteiro** e abra a aba **Roteiro**. Um ponto laranja na aba indica que o roteiro mudou em relação à versão comparada.',
              'A tabela mostra Setor, SubSetor, Etapa, Operação, Instrução técnica e Tempo padrão (s), com o **Tempo padrão total do roteiro** no topo. O botão da instrução abre os passos que a operação guardou.',
              '**Adicionar serviço** abre o banco de serviços da Engenharia, com busca. A operação nasce com a operação, o tempo padrão e a instrução do serviço, no posto de montagem padrão (injetora no item injetado).',
              'Clique na operação para abrir o detalhe e ajustar os complementos: posto, ferramental, preparação, equipe e primeira peça. Na versão vigente o painel só mostra. **Operação livre** inclui uma etapa sem serviço do banco. Para injeção, escolha o molde: o tempo por peça é calculado pelo ciclo dividido pelas cavidades ativas.',
              'Use as setas para mudar a ordem e a lixeira para tirar uma operação. **Copiar roteiro de outro produto** traz as operações de um produto parecido.',
              'Em **Comparar com**, escolha outra versão para ver o que mudou na estrutura e no roteiro.',
              'Em **Prazos de fabricação**, informe o prazo de produção em dias. A data sugerida da proposta passa a ser esse prazo somado ao maior lead time de compra entre os componentes da estrutura vigente.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'Produto acabado estocado não é publicado com roteiro vazio. Kit virtual não tem roteiro.',
              'Operação com molde só aceita injetora compatível com aquele molde.',
              'O posto vem de Administração do sistema → Postos e centros de custo. Posto inativo não entra em operação nova; a operação que já o usa permanece.',
                            'Operação com serviço do banco segue a operação, o tempo padrão (segundos convertidos em minutos) e a instrução do serviço; o molde continua mandando no tempo da injeção. Serviço sem tempo padrão não entra no roteiro.',
              'Mudança feita no banco de serviços chega ao roteiro pela versão em rascunho do produto, aberta ou reaproveitada pelo sistema.',
              'Revisão ligada a uma mudança de engenharia só é publicada pela própria mudança, ao implementar.',
            ],
          },
        ],
        related: ['planejar-pedido', 'ordens-producao', 'ferramental', 'mudancas-engenharia', 'postos'],
      },
      {
        id: 'revisoes', title: 'Revisões: pedidos de revisão (PAP)',
        summary: 'A porta de entrada de toda revisão de produto: pedido, direcionamento, tarefas e conclusão.',
        roles: ['Engenharia', 'PCP', 'Comercial', 'Gestor'],
        screens: [{ label: 'Revisões', to: '/revisoes' }],
        tour: '/revisoes',
        blocks: [
          { kind: 'p', text: 'Toda revisão de produto começa num **pedido de revisão (PAP)**. A tela tem três partes: **Pedidos de revisão** (em avaliação), **Registros de revisão** (em andamento, concluídos e recusados) e os **produtos em criação ou revisão**, com a origem de cada revisão.' },
          { kind: 'flow', title: 'Situações do PAP', items: ['Em avaliação', 'Em andamento', 'Concluído', 'ou Recusado'] },
          {
            kind: 'steps', title: 'Do pedido à conclusão',
            items: [
              'Clique em **Novo pedido**. Escolha a origem (ordem de produção, oportunidade comercial, projeto de gestão ou criação direta da área), informe o documento de origem, o título e o fim previsto. O código sai sequencial (PAP-0001…).',
              'Abra o pedido. Nome e fim previsto são editáveis enquanto ele está aberto. O **Escopo** pode ser escrito ou montado com **Compilar com IA** a partir da oportunidade.',
              'Em **Direcionar**, **Aceitar** transforma o pedido em registro Em andamento e abre a mudança de engenharia ligada a ele, com os produtos indicados. **Recusar** exige o retorno da recusa, que fica no pedido.',
              'Inclua as **tarefas** (descrição, responsável, início e fim). Cada uma aparece em Minhas tarefas do responsável, com a fonte PAP-xxxx. Tarefa vencida fica marcada como atrasada.',
              'Conduza a mudança de engenharia no próprio pedido. Ao implementar, as revisões dos produtos são publicadas.',
              'Com a mudança encerrada e as tarefas concluídas, clique em **Concluir**. Não há volta.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'Título e fim previsto são obrigatórios; o fim previsto não fica no passado.',
              'O PAP pedido numa oportunidade nasce aqui com a origem "Oportunidade comercial", e a ação no CRM acompanha a situação dele.',
              'Criar o pedido e cuidar das tarefas é de quem gere a manufatura do produto. Direcionar e concluir é de quem gere o ciclo.',
              'O pedido de venda guarda a versão publicada de cada produto no momento do aceite.',
            ],
          },
          { kind: 'note', tone: 'info', text: 'Compilar com IA é simulado nesta demonstração: o texto junta a motivação e a solução registradas na oportunidade.' },
        ],
        related: ['mudancas-engenharia', 'ciclo-vida', 'projetos-pd'],
      },
      {
        id: 'projetos-pd', title: 'Projetos de P&D',
        summary: 'Desenvolvimento de produto com item provisório.',
        roles: ['Engenharia', 'Gestor'],
        screens: [{ label: 'Projetos de P&D', to: '/pd' }],
        tour: '/pd',
        blocks: [
          { kind: 'p', text: 'Os projetos de P&D ficam na Engenharia (fora da barra: abrem pelo mapa da área e pela tela inicial); os corporativos, em Gestão. Cada projeto tem escopo, prioridade, marcos, resultado e entregáveis. O item novo nasce com **código provisório**, em criação, e não entra em venda até ser publicado.' },
          { kind: 'p', text: 'Ao fim, registre o **resultado e os entregáveis** na ficha do projeto.' },
        ],
        related: ['projetos', 'revisoes', 'ciclo-vida'],
      },
      {
        id: 'ferramental', title: 'Ferramental: moldes, gabaritos e dispositivos',
        summary: 'Produto de engenharia usado no roteiro. O ativo de manutenção é outro cadastro e o vínculo é opcional.',
        roles: ['Engenharia', 'PCP', 'Manutenção', 'Gestor'],
        screens: [{ label: 'Ferramental', to: '/produtos/ferramental' }],
        tour: '/produtos/ferramental',
        blocks: [
          { kind: 'p', text: 'Molde, gabarito e dispositivo são **ativos imobilizados (tipo 08)** com a seção **Ferramental** na ficha do produto. Esse produto guarda o que a engenharia usa no roteiro: cavidades, ciclo, postos compatíveis, dono e desgaste no custo. O roteiro aponta para este produto.' },
          { kind: 'p', text: 'O bem físico que a manutenção acompanha fica em **Ativos**: contador de golpes, preventiva e ordem de serviço. O campo **Ativo na manutenção** liga os dois quando o ativo já existe. A opção inicial é **Não vinculado**. Cavidade, ciclo, posto e custo valem sem esse vínculo. A lista só mostra ativos já cadastrados; esta tela não cria o ativo. Dá para gravar o ferramental agora e apontar o ativo depois. O cadastro de Ativos ainda não foi revisto, então criar o ativo a partir daqui fica para essa revisão.' },
          {
            kind: 'table', title: 'Dados do ferramental',
            head: ['Campo', 'Para que serve'],
            rows: [
              ['Cavidades nominais e ativas', 'Bloqueie uma cavidade com defeito sem mudar o molde; o tempo por peça sobe quando a revisão do molde é publicada'],
              ['Ciclo padrão', 'Segundos por golpe; tempo por peça = ciclo ÷ cavidades ativas'],
              ['Peso do golpe', 'Peças mais canal de alimentação'],
              ['Injetoras ou postos compatíveis', 'O roteiro só aceita postos ativos deste cadastro. Molde só aceita injetora'],
              ['Vida útil e valor', 'Com os dois, o custo inclui o desgaste por peça (só ferramental da Roboflex)'],
              ['Dono', 'Roboflex ou cliente; ferramental de cliente exige o nome do cliente e não entra no custo'],
              ['Ativo na manutenção', 'Opcional. De onde vêm o contador de golpes e a preventiva, quando o ativo já existe'],
            ],
          },
          {
            kind: 'rules',
            items: [
              'Para entrar em roteiro, o molde precisa de cavidades, ciclo e ao menos um posto compatível. O ativo de manutenção não entra nessa exigência.',
              'Sem o ativo vinculado, o contador de golpes fica em zero e a preventiva automática por vida útil não dispara.',
              'Os dados do ferramental mudam numa revisão do molde. Ao publicar, o sistema recalcula o tempo das operações que o usam, nos roteiros vigentes e nas versões em rascunho. OPs já abertas mantêm o tempo com que nasceram.',
              'A lista marca em vermelho o ferramental acima de 85% da vida útil, contada pelos golpes do ativo vinculado.',
            ],
          },
        ],
        related: ['estrutura-versoes', 'postos', 'ativos', 'manutencao', 'custo-padrao'],
      },
      {
        id: 'mudancas-engenharia', title: 'Mudanças de engenharia (ECO)',
        summary: 'Alteração de estrutura, roteiro ou ferramental com impacto avaliado e data de efetividade.',
        roles: ['Engenharia', 'PCP', 'Gestor'],
        screens: [{ label: 'Ações', to: '/produtos/acoes' }],
        tour: '/produtos/acoes',
        blocks: [
          { kind: 'p', text: 'A **mudança de engenharia** nasce do aceite de um pedido de revisão (PAP). Ela reúne o motivo, os produtos, o destino do estoque atual e a data em que a versão nova passa a valer.' },
          { kind: 'flow', title: 'Etapas da mudança', items: ['Solicitada', 'Em análise', 'Implementada', 'ou Recusada'] },
          {
            kind: 'steps', title: 'Conduzir uma mudança',
            items: [
              'Aceite o pedido de revisão em Revisões: a mudança abre Solicitada, com os produtos do pedido. Ajuste destino do estoque e data de efetividade em **Editar**.',
              'A tabela **Impacto hoje** mostra, por produto, saldo, OPs abertas, pedidos, compras e onde é usado (todos os níveis acima).',
              'Clique em **Iniciar análise** e use **Abrir revisão** em cada produto: a revisão do cadastro nasce ligada à mudança. Ajuste o produto na ficha dele.',
              'Clique em **Implementar e publicar**: todas as revisões ligadas são publicadas juntas, cada uma numa versão nova do produto.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'Implementar exige quem gere o ciclo do produto e uma revisão aberta, com alguma alteração, para cada produto da mudança.',
              'Recusar (ou **Devolver**) exige motivo e descarta as revisões ligadas. A recusa fica no histórico.',
              'Revisão ligada a uma mudança não é publicada pela ficha do produto, só pela implementação.',
            ],
          },
        ],
        related: ['estrutura-versoes', 'ferramental'],
      },
      {
        id: 'custos-engenharia', title: 'Custo calculado pela engenharia',
        summary: 'Material, máquina, mão de obra, preparação e desgaste de ferramental.',
        roles: ['Engenharia', 'Gestor', 'Financeiro'],
        screens: [{ label: 'Portfólio', to: '/produtos' }],
        blocks: [
          { kind: 'p', text: 'A seção **Custos** da ficha calcula o custo por unidade a partir da estrutura vigente e do roteiro, e compara com o custo-padrão.' },
          {
            kind: 'table', title: 'Como cada parcela é calculada',
            head: ['Parcela', 'Cálculo'],
            rows: [
              ['Material', 'Custo dos componentes × necessidade (com perda)'],
              ['Máquina', 'Tempo por unidade × custo-hora do posto'],
              ['Mão de obra', 'Tempo por unidade × equipe × R$ 38,00/h'],
              ['Preparação', 'Setup × (custo-hora do posto + mão de obra) ÷ lote'],
              ['Ferramental', 'Valor ÷ vida útil ÷ cavidades ativas (só ferramental da Roboflex)'],
            ],
          },
          { kind: 'p', text: 'O lote padrão é 200 unidades ou o lote mínimo do produto; mude o lote na própria seção para ver o efeito da preparação.' },
        ],
        related: ['custo-padrao', 'ferramental'],
      },
      {
        id: 'embalagem', title: 'Níveis de embalagem',
        summary: 'Unidade, caixa, master e palete, com GTIN, peso e medidas.',
        roles: ['Engenharia', 'Expedição', 'Gestor'],
        screens: [{ label: 'Portfólio', to: '/produtos' }],
        blocks: [
          { kind: 'p', text: 'A seção **Embalagem** descreve como o produto é embalado em cada nível: quantas unidades, qual embalagem do catálogo, GTIN (EAN/DUN), peso e medidas.' },
          {
            kind: 'rules',
            items: [
              'O nível Unidade contém sempre 1.',
              'Cada nível acima contém mais unidades que o anterior, em múltiplo inteiro (10 por caixa, 400 por master = 40 caixas).',
              'O GTIN não pode se repetir entre níveis nem entre produtos.',
              'O material de cada nível precisa ser um produto do tipo 02 · Embalagem.',
            ],
          },
        ],
        related: ['codigos-barras', 'expedicao'],
      },
      {
        id: 'comercial-fiscal', title: 'Camada comercial: descrição, marca e categorias',
        summary: 'O que o cliente enxerga e as dimensões de análise.',
        roles: ['Comercial', 'Gestor'],
        screens: [{ label: 'Portfólio', to: '/produtos' }],
        blocks: [
          { kind: 'p', text: 'A aba **Comercial** guarda a **descrição comercial**, a **marca**, a **linha comercial** e as **categorias de e-commerce**. Abaixo ficam os códigos de barras, os preços por tabela e a grade. A nota fiscal sai pelo Omie.' },
          {
            kind: 'list', title: 'Dimensões de análise',
            items: [
              '**Marca** e **linha** (por exemplo, Roboflex Hard › Extreme) são livres e aparecem como filtro e coluna na lista.',
              '**Categorias** são várias por produto, separadas por vírgula. Os botões abaixo do campo sugerem as categorias já usadas, para evitar grafias diferentes.',
              'Nenhuma dessas dimensões mexe no código nem na classificação: elas servem para filtrar, relatar e publicar no e-commerce.',
            ],
          },
        ],
        related: ['codigos-barras', 'precos', 'grade'],
      },
      {
        id: 'codigos-barras', title: 'Códigos de barras',
        summary: 'EAN-13, DUN-14 e códigos internos, com um principal.',
        roles: ['Comercial', 'Gestor'],
        blocks: [
          { kind: 'p', text: 'Um produto pode ter vários códigos: o **EAN-13** da unidade, o **DUN-14** da caixa de embarque, um **EAN-8** ou um **UPC-A** de importação. Cada código pertence a uma unidade (un, cx10…) e um deles é o **principal**, que vai para o Omie e para a etiqueta.' },
          {
            kind: 'steps',
            items: [
              'Na aba Comercial, em **Códigos de barras**, escolha o tipo e a unidade.',
              'Digite o código ou use **Gerar próximo EAN**, que pega o próximo número livre do prefixo da empresa (78912345) e calcula o dígito verificador.',
              'Use **Tornar principal** para trocar o código principal.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'O código precisa ter o dígito verificador correto e o tamanho do tipo.',
              'O código é único em todo o cadastro, inclusive nas revisões abertas: o sistema recusa um código já usado por outro produto e diz qual.',
              'Produto acabado estocado não pode ficar sem código principal. Kit virtual não exige EAN.',
              '**GTIN × NCM**: o EAN registrado no cadastro nacional (CCG) traz um NCM. Se o NCM do produto for diferente, a lista mostra a pendência "GTIN × NCM divergente".',
            ],
          },
        ],
        related: ['comercial-fiscal', 'camada-fiscal'],
      },
      {
        id: 'precos', title: 'Tabelas de preço e vigência',
        summary: 'Preço por tabela, unidade e data.',
        roles: ['Comercial', 'Gestor'],
        blocks: [
          { kind: 'p', text: 'Cada preço pertence a uma **tabela** (Padrão, E-commerce, Exportação em dólar, ou outra que você criar), a uma **unidade** (a base ou uma conversão de venda, como caixa com 10) e a um período de **vigência**. O histórico nunca é apagado.' },
          {
            kind: 'steps',
            items: [
              'Na aba Comercial, em **Preços por tabela**, escolha a tabela, a unidade, o valor e a data de início.',
              'Clique em **Lançar preço**. O preço vigente é encerrado na véspera da nova data.',
              'Um preço futuro aparece na coluna Próximo e pode ser cancelado até começar a valer; o anterior volta a ficar aberto.',
              'Use **Nova tabela** para criar uma tabela com moeda e canal próprios.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'A data de início não pode estar no passado nem ser igual ou anterior a outro preço já lançado na mesma tabela e unidade.',
              'Produto acabado e kit virtual precisam de preço vigente na **tabela padrão** para serem publicados. Serviço fica no cadastro de serviços. Produto ativo sem preço aparece com a pendência "Sem preço".',
              'A proposta comercial puxa o preço vigente da tabela padrão. Sem preço, usa o custo com a margem padrão.',
            ],
          },
        ],
        related: ['custo-padrao', 'propostas', 'kits'],
      },
      {
        id: 'custo-padrao', title: 'Custo-padrão e curva ABC',
        summary: 'Custo com vigência, custo calculado pela estrutura e classificação ABC.',
        roles: ['Engenharia', 'Compras', 'Gestor'],
        blocks: [
          { kind: 'p', text: 'O **custo-padrão** é lançado com valor, data de início e motivo. Produto fabricado tem o lançamento na aba Estrutura e roteiro; produto comprado, na aba Estoque e unidades. Lançamento com data de hoje vale na hora; com data futura, entra em vigor sozinho na data.' },
          { kind: 'p', text: 'Para produto com estrutura, a seção mostra também o **custo calculado**: a soma dos componentes com as perdas, e a diferença em relação ao custo-padrão, para saber quando é hora de revisar.' },
          {
            kind: 'table', title: 'Curva ABC',
            head: ['Classe', 'Critério'],
            rows: [
              ['A', 'Produtos que somam até 80% do valor consumido nos últimos 90 dias'],
              ['B', 'De 80% a 95%'],
              ['C', 'O restante, inclusive produtos sem saída no período'],
            ],
          },
          { kind: 'p', text: 'O valor consumido é a soma das saídas de estoque multiplicadas pelo custo. O **giro** é a quantidade que saiu dividida pelo saldo atual. A classe aparece no Núcleo, na aba Estoque, como coluna e como filtro da lista.' },
        ],
        related: ['camada-estoque', 'precos'],
      },
      {
        id: 'camada-fiscal', title: 'Camada fiscal, benefícios e reforma tributária',
        summary: 'NCM, Ex-TIPI, CEST, origem, benefícios por UF e cClassTrib com vigência.',
        roles: ['Financeiro', 'Gestor'],
        screens: [{ label: 'Ações', to: '/produtos/acoes' }],
        blocks: [
          { kind: 'p', text: 'A aba **Fiscal** guarda o **NCM** (validado contra a tabela oficial), o **Ex-TIPI** quando há exceção de IPI, o **CEST** quando o NCM tem substituição tributária, a **origem** da mercadoria e o GTIN tributável quando ele é diferente do principal.' },
          {
            kind: 'rules',
            items: [
              'NCM fora da tabela é recusado.',
              'NCM com substituição tributária exige CEST. Ao escolher o NCM, o CEST sugerido é preenchido.',
              'Ex-TIPI tem 2 ou 3 dígitos e só existe com NCM.',
              'Serviço não tem NCM, CEST nem origem; só a classe da reforma.',
            ],
          },
          {
            kind: 'list', title: 'Reforma tributária (IBS/CBS)',
            items: [
              'O **cClassTrib** não é digitado direto: cada mudança é um lançamento com a classe, a redução de IBS, a redução de CBS e a data de início.',
              'O lançamento com data de hoje vale na hora; o futuro entra em vigor sozinho. Lançamentos futuros podem ser cancelados.',
            ],
          },
          { kind: 'p', text: 'Em **Benefícios fiscais por UF**, registre o benefício (por exemplo, crédito presumido ou redução de base), a UF, a base legal e, se houver, a data de término. Benefício vencido deixa de aparecer na sugestão de tributação.' },
          { kind: 'p', text: 'A tabela **Tributação sugerida** mostra, para venda dentro do estado, venda para outros estados, transferência e remessa, o CFOP, o CST, as alíquotas e a regra da matriz fiscal que venceu. O produto sugere; quem decide é a operação.' },
          { kind: 'note', tone: 'warning', text: 'Em produto ativo, NCM, CEST e origem mudam numa revisão. A publicação com mudança fiscal deixa o produto em Enviar ao Omie.' },
          {
            kind: 'table', title: 'Sincronização com o Omie (mão dupla)',
            head: ['Situação', 'O que significa', 'O que fazer'],
            rows: [
              ['Sincronizado', 'NCM, CEST, origem, Ex-TIPI e cClassTrib iguais nos dois lados', 'Nada'],
              ['Enviar ao Omie', 'O fiscal mudou no Thalamus e ainda não foi enviado', 'Clicar em **Enviar ao Omie**'],
              ['Conflito', 'Os dois lados mudaram ao mesmo tempo', 'Comparar campo a campo e escolher **Manter o Thalamus** ou **Aceitar o Omie**'],
            ],
          },
          {
            kind: 'rules',
            items: [
              'Alteração feita no Omie em produto sincronizado é aplicada no Thalamus e registrada na auditoria.',
              'Alteração no Omie com envio pendente do Thalamus vira conflito; nada é sobrescrito sozinho.',
              'Em criação não sincroniza: o produto vai ao Omie da empresa dele na primeira publicação.',
              'Produto em conflito aparece na pendência "Fiscal em conflito com o Omie" e na aba Ações, para quem gere o fiscal.',
            ],
          },
        ],
        related: ['matriz-fiscal', 'ciclo-vida', 'codigos-barras', 'integracao-omie'],
      },
      {
        id: 'matriz-fiscal', title: 'Matriz fiscal e SPED',
        summary: 'Regras de tributação por operação e o arquivo do Bloco 0.',
        roles: ['Financeiro', 'Gestor'],
        screens: [{ label: 'Ações', to: '/produtos/acoes' }],
        blocks: [
          { kind: 'p', text: 'A **matriz fiscal** (Produtos → Ações → Matriz fiscal) é a tabela de regras: operação, UF de origem, UF de destino, prefixo de NCM, CFOP, CST e alíquotas de ICMS, IPI, PIS e COFINS. Ela espelha a matriz do Omie, que continua emitindo a nota. Só quem gere o fiscal vê essa ferramenta.' },
          {
            kind: 'rules', title: 'Qual regra vale',
            items: [
              'Vence a regra mais específica: NCM com mais dígitos pesa mais, depois UF de destino exata, depois UF de origem exata.',
              'Regra sem NCM e com UF "*" é a regra genérica, usada quando nenhuma outra casa.',
              'O CST final junta a origem do produto (0, 1, 2…) com o CST da regra.',
            ],
          },
          {
            kind: 'list', title: 'SPED · registro 0200',
            items: [
              'A aba **SPED** gera os registros **0190** (unidades), **0200** (produtos) e **0220** (fatores de conversão) da EFD ICMS/IPI a partir do cadastro ativo.',
              'Produto em criação e kit virtual ficam fora.',
              'Produto sem NCM aparece no aviso acima do arquivo, porque o 0200 sairia incompleto.',
              '**Baixar .txt** gera o arquivo no formato do SPED, pronto para conferência. Cada produto também tem a prévia na própria aba Fiscal.',
            ],
          },
        ],
        related: ['camada-fiscal'],
      },
      {
        id: 'grade', title: 'Grade de variações',
        summary: 'Cor, modelo de tablet ou tamanho como produtos reais.',
        roles: ['Engenharia', 'Gestor'],
        blocks: [
          { kind: 'p', text: 'Uma **grade** agrupa variações de um mesmo produto. Cada combinação (por exemplo, Case Impact na cor Laranja) é um **produto real**, com código, EAN, preço, estoque e estrutura próprios. O produto que deu origem é o **produto-modelo**.' },
          {
            kind: 'steps',
            items: [
              'No produto acabado ou kit físico, abra a aba Comercial e vá até **Grade (variações)**.',
              'Dê o nome do modelo e os eixos, um por linha, no formato "Cor: Preto, Laranja, Azul" (até 3 eixos). Os atributos da classe marcados como eixo de variação já vêm preenchidos.',
              'Diga qual valor de cada eixo o produto-modelo tem e clique em **Criar grade**.',
              'A matriz mostra as combinações. Marque as que quer criar, ou deixe sem marcar para gerar todas as que faltam.',
              'As variantes nascem em criação e são publicadas como qualquer produto.',
            ],
          },
          { kind: 'rules', items: ['As variantes herdam fiscal, marca, linha, categorias, dimensões, lotes e unidades do produto-modelo.', 'EAN, preço, estrutura e foto são de cada variante.', 'Um produto só pertence a uma grade, e a mesma combinação não é gerada duas vezes.'] },
        ],
        related: ['comercial-fiscal', 'ciclo-vida'],
      },
      {
        id: 'kits', title: 'Kits virtuais na venda',
        summary: 'Como o kit vira componentes no pedido e na expedição.',
        roles: ['Comercial', 'Expedição'],
        blocks: [
          { kind: 'p', text: 'O **kit virtual** é vendido como um produto, mas não tem estoque. A composição tem produtos (aba Estrutura) e, se for o caso, **Serviços do kit**, escolhidos no banco de serviços. Ao aceitar a proposta, cada linha de kit é **explodida** nos componentes da estrutura vigente: a quantidade é multiplicada pela do kit e o preço do kit é rateado pelo preço de cada componente (preço da tabela padrão no produto, preço do banco no serviço).' },
          { kind: 'p', text: 'Antes de enviar e antes do aceite, a proposta mostra **O que o pedido vai receber**: código, descrição, unidade, quantidade, preço rateado e se a linha é produto ou serviço. Se algo impede o aceite, o motivo aparece ali em texto claro.' },
          {
            kind: 'rules',
            items: [
              'O aceite é recusado, e nada é gravado, quando o kit não tem composição, quando um componente ou serviço não está ativo, quando um deles não tem preço ou está sem quantidade. O rateio não usa custo no lugar do preço.',
              'Só serviço ativo e liberado para venda entra no kit. Produto fabricado continua com o serviço no roteiro.',
              'As linhas explodidas ficam marcadas com o kit de origem. As de produto são planejadas e baixadas do estoque na expedição.',
              'A linha de serviço não gera OP, reserva nem embarque. No Omie ela vai como serviço, e a NFS-e é emitida lá.',
            ],
          },
        ],
        related: ['propostas', 'expedicao'],
      },
      {
        id: 'midia-projetos', title: 'Mídia e vínculo com projetos',
        summary: 'Fotos, desenhos e fichas; rastreio de P&D por produto.',
        roles: ['Engenharia', 'Comercial', 'Gestor'],
        blocks: [
          { kind: 'p', text: 'A aba **Mídia** guarda fotos, desenhos e fichas técnicas. A primeira foto vira a **principal** e aparece no cabeçalho do produto; use **Principal** para trocar e as setas para ordenar. Nesta demonstração, cada arquivo tem até 439 KB.' },
          { kind: 'p', text: 'Desenho, ficha técnica e **instrução de trabalho** podem apontar a versão da estrutura a que se referem e ser marcados como **vai na OP**, para acompanhar a ordem de produção.' },
          { kind: 'p', text: 'A aba **Projetos** liga o produto a um ou mais projetos, cada vínculo com a atividade da EAP (marco) e uma observação. Os cartões mostram, por projeto, os pedidos de compra e as demandas, com a previsão ainda aberta e o realizado pago.' },
          {
            kind: 'rules',
            items: [
              'Mídia é editada por Engenharia, Comercial e Gestor; projetos, por Engenharia e Gestor.',
              'Todo vínculo de projeto precisa apontar a atividade da EAP.',
              'O mesmo projeto e a mesma atividade não são vinculados duas vezes.',
            ],
          },
        ],
        related: ['projetos', 'ciclo-vida'],
      },
      {
        id: 'ciclo-vida', title: 'Ciclo e versões do produto',
        summary: 'Três situações. Cada publicação versiona o cadastro inteiro.',
        roles: ['Engenharia', 'Financeiro', 'PCP', 'Comercial', 'Gestor'],
        screens: [{ label: 'Portfólio', to: '/produtos' }],
        tour: '/produtos',
        blocks: [
          { kind: 'flow', title: 'Situações do produto', items: ['Em criação ou revisão', 'Ativo', 'Inativo'] },
          { kind: 'p', text: 'O produto novo nasce **Em criação ou revisão** e vira **Ativo** na primeira publicação (v1). Para mudar um produto ativo, abre-se uma **revisão**: o cadastro inteiro é copiado, a cópia volta a ficar em criação ou revisão e a versão publicada continua valendo para venda, compra e produção. Cada nova publicação cria a versão seguinte (v2, v3…), e o histórico guarda o que mudou, com o antes e o depois de cada campo. Não há segundo aprovador nem homologação por área: quem gere o ciclo publica.' },
          {
            kind: 'table', title: 'O que cada situação permite',
            head: ['Situação', 'Venda, compra, produção e consumo', 'Edição'],
            rows: [
              ['Em criação ou revisão (nunca publicado)', 'Não', 'Livre, conforme o bloco e a permissão'],
              ['Ativo com revisão aberta', 'Sim, pela versão publicada', 'A revisão é editada; a versão publicada fica como está'],
              ['Ativo', 'Sim', 'Só por revisão'],
              ['Inativo', 'Não', 'Só por revisão, que volta a ativar ao publicar'],
            ],
          },
          {
            kind: 'steps', title: 'Revisar e publicar',
            items: [
              'Na ficha do produto ativo, clique em **Editar**. A revisão abre e a ficha passa a mostrar a cópia em revisão. **Ver versão publicada** alterna para a que vale hoje.',
              'Altere o que precisa. Os blocos que o tipo não usa ficam travados e não são exigidos.',
              'A aba **Ciclo e versões** lista o que falta para publicar. Sem pendência, clique em **Publicar**.',
              'Se nada mudou em relação à versão publicada, o sistema avisa: "Nenhuma alteração identificada em relação à versão publicada."',
              '**Descartar revisão** apaga a cópia e mantém a versão publicada.',
            ],
          },
          {
            kind: 'table', title: 'Obrigatórios para publicar, por tipo',
            head: ['Bloco', 'Exigido quando'],
            rows: [
              ['Descrição, unidade, classe e empresa', 'Sempre'],
              ['NCM e origem; CEST quando o NCM tem substituição tributária', 'Sempre, exceto serviço'],
              ['Peso líquido, peso bruto e medidas', 'Produto acabado (04); travado nos demais tipos'],
              ['Categoria de orçamento (Suprimentos)', 'Revenda, matéria-prima, embalagem, intermediário, consumo e imobilizado; travado em processo (03) e acabado (04)'],
              ['Preço de venda na tabela padrão', 'Produto acabado e kit virtual (04); travado nos demais tipos'],
              ['Estrutura e roteiro', 'Em processo (03), acabado (04) e intermediário (06)'],
              ['Atributos obrigatórios da família', 'Sempre que a classe os marca'],
            ],
          },
          {
            kind: 'list', title: 'Inativar',
            items: [
              '**Inativar** é de quem gere o ciclo, só para produto Ativo, sem revisão aberta, e exige **Justificativa**, que fica no histórico. Não cria versão nova.',
              'Depois da inativação, estoque, ordens e pedidos já abertos seguem; nada novo entra com o produto.',
              'Para voltar a usar, abra uma revisão e publique: o produto volta a Ativo na versão seguinte.',
            ],
          },
          { kind: 'note', tone: 'info', text: 'A primeira publicação, e toda publicação que muda NCM, CEST, origem, Ex-TIPI ou cClassTrib, deixa o produto em **Enviar ao Omie**. A homologação de fornecedor de matéria-prima é de outro submódulo e aparece aqui como retrato somente leitura.' },
        ],
        related: ['revisoes', 'mudancas-engenharia', 'parametros-inspecao', 'acoes-lote'],
      },
      {
        id: 'parametros-inspecao', title: 'Parâmetros de inspeção',
        summary: 'Passos com texto e imagens que a Qualidade lê na versão publicada.',
        roles: ['Engenharia', 'Qualidade', 'Gestor'],
        screens: [{ label: 'Portfólio', to: '/produtos' }],
        blocks: [
          { kind: 'p', text: 'A aba **Parâmetros de inspeção**, no grupo Engenharia da ficha, guarda os passos que a inspeção segue: o texto de cada etapa e as imagens de referência. Ela existe para produto físico.' },
          {
            kind: 'rules',
            items: [
              'Etapa só com imagem é recusada: toda etapa tem texto.',
              'Os passos entram pela revisão e só valem para a Qualidade depois da publicação.',
              'Quem edita é quem gere a manufatura do produto.',
            ],
          },
          { kind: 'note', tone: 'info', text: 'Nesta demonstração a imagem fica guardada no próprio navegador, com até 1 MB. No sistema oficial ela vai para o armazenamento de arquivos.' },
        ],
        related: ['ciclo-vida', 'qualidade'],
      },
      {
        id: 'permissoes-camada', title: 'Quem edita cada camada',
        summary: 'Permissão de edição no cadastro de produtos.',
        blocks: [
          {
            kind: 'table',
            head: ['Camada', 'Quem edita'],
            rows: [
              ['Núcleo, atributos e classificação', 'Engenharia, Gestor'],
              ['Estoque, unidades e embalagem', 'Almoxarifado, Compras, Engenharia, Gestor'],
              ['Estrutura, roteiro e mudanças de engenharia', 'Engenharia, PCP, Gestor'],
              ['Ferramental', 'Engenharia, PCP, Manutenção, Gestor'],
              ['Comercial (descrição, marca, códigos de barras, preços)', 'Comercial, Gestor'],
              ['Fiscal (inclusive reforma, benefícios e matriz fiscal)', 'Financeiro, Gestor'],
              ['Mídia', 'Engenharia, Comercial, Gestor'],
              ['Projetos', 'Engenharia, Gestor'],
              ['Grade (criar e gerar variantes)', 'Engenharia, Gestor'],
              ['Ciclo (abrir e descartar revisão, publicar, inativar, excluir; direcionar e concluir PAP)', 'Engenharia, Gestor'],
              ['Pedido de revisão (criar, tarefas) e parâmetros de inspeção', 'Engenharia, PCP, Gestor'],
              ['Restaurar produto excluído', 'Gestor'],
            ],
          },
          { kind: 'p', text: 'Quem não edita uma camada continua vendo os dados dela, com os campos travados e uma faixa indicando os editores.' },
        ],
      },
      {
        id: 'auditoria-item', title: 'Auditoria, onde é usado e exclusão',
        summary: 'Histórico campo a campo e remoção segura.',
        blocks: [
          { kind: 'p', text: 'Cada alteração salva sobe a **versão do registro** (v1, v2…) e grava uma linha por campo na aba **Auditoria**: quando, quem, versão, campo, valor anterior, valor novo e motivo. O cabeçalho do produto mostra a versão atual e quem alterou por último.' },
          { kind: 'p', text: 'A aba **Onde é usado** mostra as estruturas vigentes que usam o produto, versões antigas ou em rascunho que o citam, o histórico de uso (OPs, compras, demandas, movimentações, pedidos, propostas, chamados, projetos) e o que está em aberto agora.' },
          {
            kind: 'table', title: 'Excluir um produto',
            head: ['Situação do produto', 'Resultado'],
            rows: [
              ['Nunca publicado ou inativo, sem revisão aberta e nunca usado', 'Exclusão **física**: o produto sai do cadastro'],
              ['Nunca publicado ou inativo, já usado em algum documento', 'Exclusão **lógica**: some das listas e não entra em transação, mas o histórico fica'],
              ['Ativo, com revisão aberta ou com saldo', 'Exclusão recusada'],
            ],
          },
          { kind: 'p', text: 'O produto excluído logicamente sai da lista. O histórico permanece e só o Gestor restaura.' },
        ],
      },
      {
        id: 'acoes-lote', title: 'Ações em lote',
        summary: 'Trabalhar muitos produtos de uma vez.',
        screens: [{ label: 'Portfólio', to: '/produtos' }, { label: 'Ações', to: '/produtos/acoes' }],
        blocks: [
          {
            kind: 'steps', title: 'Ação em lote',
            items: [
              'Na lista, marque os produtos pela caixa de cada linha, ou a caixa do cabeçalho para a página inteira.',
              'Na barra escura que aparece, escolha: publicar, inativar (com justificativa) ou reclassificar numa classe.',
              'O resultado mostra quantos produtos mudaram e, para cada recusado, o motivo.',
            ],
          },
          { kind: 'note', tone: 'info', text: 'O lote não pula regras: cada produto passa pelas mesmas validações da tela individual.' },
        ],
      },
      {
        id: 'servicos', title: 'Serviços: o banco da Engenharia',
        summary: 'Um cadastro mestre em Estruturação › Serviços. Setor › subsetor › etapa › operação posicionam o serviço; venda, ordem de serviço e roteiro são usos.',
        roles: ['Engenharia', 'Manutenção', 'Assistência', 'Gestor'],
        screens: [{ label: 'Estruturação › Serviços', to: '/estruturacao/servicos' }],
        tour: '/estruturacao/servicos',
        blocks: [
          { kind: 'p', text: 'O banco de serviços mora em Engenharia › Estruturação › Serviços; o endereço antigo leva para lá. O mesmo serviço pode ser vendido, usado numa ordem de serviço e entrar num roteiro de produção. O local habitual não define quem executa. Manutenção e Assistência abrem a tela pela seção Serviços, mesmo sem acesso a Produtos.' },
          {
            kind: 'steps', title: 'Definições de produção',
            items: [
              'No topo, três colunas: **Setores**, **Subsetores** e **Etapas**. Clique em **Novo** ou num nome para editar.',
              'O subsetor pertence a um setor. Na edição do setor, marcar um subsetor de outro setor o traz para este, com os serviços dele.',
              'Remover um setor leva os subsetores e os serviços dele; remover subsetor ou etapa leva os serviços. A confirmação mostra o que sai junto.',
            ],
          },
          {
            kind: 'steps', title: 'Serviços cadastrados',
            items: [
              'A tabela mostra Setor, Subsetor, Etapa, Operação, Instrução técnica, Tempo padrão e Tempo real. **Colunas** acrescenta código, usos, executor, produtos e situação.',
              'As pendências vêm primeiro: sem instrução, sem tempo padrão e tempo real divergente. A busca entende "sem instrução" e "sem tempo".',
              '**Novo serviço** pede setor, subsetor, etapa e operação. O sistema avisa serviço muito parecido. O tempo padrão e os produtos entram depois.',
              'Clique num serviço para abrir a página: avisos, **Histórico**, **Editar serviço** e as abas Detalhe, Instrução técnica, Cadastro e Uso.',
              '**Editar serviço** muda a cadeia, a operação, o **Tempo padrão (segundos)** e os **Produtos em que o serviço é utilizado**. Ao salvar, o sistema pede **Confirmar alteração**. Se um produto foi desmarcado, pergunta: **Excluir do produto retirado** ou **Gerar novo serviço** (que pede outra operação, setor, subsetor ou etapa).',
              '**Excluir** pede duas confirmações: **Serviço em uso**, com os produtos, e **Confirmar exclusão**.',
              'Na aba **Instrução técnica**, escreva os passos numerados e anexe imagens. Cada gravação é uma versão nova.',
              '**Serviço de venda ou OS** abre o cadastro completo de um serviço fora da produção: usos, local, quem executa, preço e cenário fiscal.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'Nome de setor, subsetor ou etapa não se repete, sem diferença de acento ou maiúscula.',
              'Serviço em uso num produto, ou citado em revisão, proposta, demanda ou OP, bloqueia a remoção do setor, do subsetor ou da etapa.',
              'Serviço de roteiro exige setor, subsetor, etapa e operação, com o subsetor dentro do setor.',
              'Só serviço com tempo padrão entra num roteiro: o planejamento, a OP e o custo usam esse tempo (em minutos, convertido dos segundos).',
              'Toda mudança no banco chega aos produtos por uma **versão em rascunho**. A revisão liberada não é reescrita e a ordem já criada não muda.',
              'Serviço excluído que alguma revisão, proposta, demanda ou OP cita fica guardado como excluído, fora da lista.',
              'O histórico do serviço é escrito pelo sistema: criação, mudança de setor, subsetor, etapa, operação, tempo, produto vinculado ou desvinculado e instrução.',
            ],
          },
          {
            kind: 'table', title: 'Tempo real',
            head: ['Parte', 'Regra'],
            rows: [
              ['Base', 'OPs concluídas dos produtos que usam o serviço no roteiro vigente, com início e conclusão gravados'],
              ['Dias', 'Dias úteis entre o início e a conclusão, contando as duas pontas (mínimo 1), de 8 horas'],
              ['Por unidade', 'Dias × 8 h ÷ (quantidade × número de serviços do roteiro do produto), com peso pela quantidade'],
              ['Divergência', 'Diferença de mais de 10 segundos do tempo padrão'],
              ['Sem dado', 'Sem OP concluída, a tela mostra "—"'],
            ],
          },
          {
            kind: 'list', title: 'Cadastro',
            items: [
              '**Equipe própria**: setor responsável (de Pessoas) e nome da equipe. No serviço fora da produção, a instrução é um texto; mudar grava versão nova.',
              '**Terceirizado**: só grava com um datasheet informado. Nesta demonstração fica o nome do arquivo. O fornecedor é referência.',
              '**Preço e cenário fiscal**: aparecem quando o serviço é vendável ou usado em ordem de serviço. O valor é informado. Não há lista de preço, alíquota nem cálculo.',
              '**Uso**: roteiros, propostas e demandas. Alterar nos produtos abre um rascunho de versão, nos marcados ou num serviço novo só para eles.',
              '**Ordens já criadas**: quais situações contam como em andamento e quais como criadas sem início ainda não foi definido, então o cadastro não troca ordem já criada.',
            ],
          },
          { kind: 'note', tone: 'warning', text: 'Datasheet, preço, imagens da instrução e o tempo real desta tela ficam na demonstração, no navegador. Não há arquivo armazenado, apontamento real de horas nem classificação fiscal real.' },
        ],
        related: ['demandas', 'estrutura-versoes', 'parceiros'],
      },
      {
        id: 'parceiros', title: 'Parceiros: clientes e fornecedores',
        summary: 'Um cadastro mestre. Cliente, fornecedor e transportadora são papéis.',
        roles: ['Comercial', 'Compras', 'Gestor'],
        screens: [{ label: 'Parceiros', to: '/parceiros' }],
        tour: '/parceiros',
        blocks: [
          { kind: 'p', text: 'A mesma tela abre por dois atalhos: **Clientes**, no Comercial, e **Fornecedores**, em Suprimentos. No Omie, cliente e fornecedor são o mesmo registro de pessoa. O Thalamus segue essa lógica: os dados gerais existem uma vez, e cada papel tem situação, perfil e indicadores próprios. Cliente, fornecedor e transportadora se atribuem no mesmo cadastro. Inativar um papel não inativa os outros.' },
          {
            kind: 'steps', title: 'Usar a tela',
            items: [
              'A lista mostra todos os parceiros. Filtre por papel ou busque por nome, documento ou cidade.',
              'Clique em um parceiro para abrir a página dele. A seta no topo volta para a tela de onde você veio. O caminho **Parceiros** abre a lista.',
              'Na aba **Cadastro**, ajuste os dados gerais e os papéis Cliente, Fornecedor e Transportadora. **Inativar** pede o motivo, que fica no histórico. Transportadora inativa deixa de aparecer na expedição.',
              'Na aba **Cliente**, a vertical do cliente é escolhida. A oportunidade lê esse valor e não o edita. Logo abaixo ficam os **padrões de personalização** (Padrão 1, Padrão 2…): cada um guarda os arquivos da arte (pdf, imagens, ai, eps, cdr ou zip, até 10 MB). A proposta escolhe um padrão por produto. Padrão usado em proposta em andamento não é excluído.',
              'Na aba **Contatos e endereços**, inclua um contato ou endereço pelos botões **+**. O primeiro contato é o principal. O endereço tem os mesmos campos da ficha do cliente: logradouro, número, bairro, CEP, cidade e estado; número, bairro e CEP em branco não são gravados.',
              '**Novo parceiro** começa pela origem. No Brasil, o CNPJ é opcional e, quando completo, a consulta da Receita preenche razão social, nome fantasia, logradouro, número, bairro, CEP, estado e cidade. O estado é uma lista e a cidade, outra. Parceiro estrangeiro informa o país e não precisa de CNPJ. Se o documento já existir, a tela oferece abrir o cadastro existente.',
            ],
          },
          { kind: 'p', text: 'O perfil do cliente mostra os pedidos de Vendas, o período e a origem. A fórmula do ticket médio ainda não foi definida, então o valor não é publicado. A classe ABC vigente só muda com aprovação do Coordenador Comercial. Os limites A, B e C também não foram definidos: o alerta anual registra o faturamento e não sugere letra. A classe, sozinha, não libera crédito, desconto nem condição.' },
          { kind: 'p', text: 'O perfil do fornecedor mostra o volume recebido no Almoxarifado. A nota não é publicada enquanto a fórmula não existir. A homologação de matéria-prima aparece só como retrato. Na compra, matéria-prima C1 sem fornecedor homologado para aquele item é bloqueada com o motivo. C2 e C3 não exigem esse registro. Os critérios que classificam C1, C2 e C3 ainda não foram definidos; a criticidade é informada no item.' },
          { kind: 'rules', items: [
            'Documento repetido é avisado antes de criar outro registro.',
            'Papel inativo bloqueia solicitação nova. Pedido, oportunidade e compra já abertos seguem até o fim. Embarque já conferido guarda o nome da transportadora daquele momento.',
            'A política de quem aprova a inativação ainda não foi definida. Nesta demonstração, a solicitação já inativa o papel.',
          ] },
        ],
        related: ['pessoas', 'compras', 'crm', 'expedicao'],
      },
      {
        id: 'pessoas', title: 'Pessoas',
        summary: 'Pessoa, vínculo, cargo, posição e conta, por empresa.',
        roles: ['Gestor'],
        screens: [{ label: 'Pessoas', to: '/pessoas' }],
        tour: '/pessoas',
        blocks: [
          { kind: 'p', text: 'A faixa do topo tem cinco abas. Três cuidam das pessoas: **Colaboradores** lista quem trabalha na empresa ativa, **Admissão** cuida das vagas e candidaturas e **Desligamento** encerra o vínculo e bloqueia a conta sem apagar o histórico. Duas cuidam da estrutura: **Organograma** mostra os setores e as posições de cada um, e **Cargos** é o catálogo do trabalho.' },
          { kind: 'p', text: 'Em Colaboradores, os filtros mostram quem está **sem posição**, **em desligamento** ou com a **conta bloqueada**. A coluna Gestor direto vem da posição superior; sem ela, do líder do setor, subindo até achar alguém.' },
          { kind: 'p', text: 'A pessoa ocupa uma **posição**. O **cargo** é o dessa vaga, não um campo da ficha. O cargo é o catálogo do trabalho: nome, missão, nível, CBO, requisitos e salário. O CBO do contrato é o desse cargo. O nível não é texto livre e não pode ficar vazio: é uma lista da empresa, e o número 1 é o mais alto. A opção **Criar e editar níveis**, no próprio campo, abre essa lista. O turno da pessoa segue a mesma ideia, sem número: **Criar e editar turnos**. O ícone ao lado do campo cadastra, renomeia e reordena esses níveis. O cargo não tem chefe nem vaga. A posição fica num setor, usa um cargo, pode responder a outra posição e tem um número de vagas. Várias posições podem usar o mesmo cargo. Trocar quem ocupa não muda o cargo nem o perfil de acesso.' },
          { kind: 'p', text: 'No Organograma, os setores ficam à esquerda. Clique num deles para escolher onde ele fica, qual posição lidera, criar um setor abaixo ou uma posição nova. A tabela mostra a ocupação de cada posição e quem está nela. **Editar** muda o cargo da vaga, o setor, a quem ela responde e o número de lugares. A chefia é outra vaga e pode ficar em outro setor. **Remover** tira a vaga vazia. Com alguém nela, primeiro mude o vínculo da pessoa. Se a vaga já teve ocupante, ela sai do organograma e o nome continua no histórico.' },
          { kind: 'p', text: 'A página da pessoa tem as abas **Dados pessoais**, **Vínculo e trajetória**, **Saúde e benefícios**, **Avaliações**, **Acesso**, **Equipe** (só para quem lidera) e **Histórico**. Sexo, gênero, estado civil, escolaridade, categoria da CNH, estado, cor ou raça, PCD, camisa, calçado e parentesco são listas. O CEP preenche logradouro, bairro, cidade e estado, que ficam só leitura; número e complemento continuam editáveis. Se o CEP não trouxer o logradouro, o que ficou em branco continua aberto. A data de admissão do contrato ativo se altera em Vínculo e trajetória. Sair da aba ou da página com a ficha ou o contrato alterado e ainda não salvo pede confirmação. Nascimento, sexo, CPF, celular ou endereço em branco deixam um aviso no topo, no sino e em Minhas tarefas, com o link da própria ficha. Quem não gere a estrutura nem consulta dados sensíveis abre só Dados pessoais e Saúde do próprio cadastro, e pode gravar essas duas abas. Cada aba tem um botão de salvar. No topo fica a foto: sem arquivo aparecem as iniciais, e adicionar, trocar ou remover acontece nesse retrato. A mesma imagem aparece na lista e, para quem está logado, no lugar das iniciais do cabeçalho. Nesta demonstração o arquivo fica no navegador, até 439 KB. O RH vê tudo; o financeiro vê o salário do cargo e a conta para pagamento; o gestor e os demais veem a parte profissional; a pessoa vê os próprios dados. O salário não é um campo da pessoa: é o do cargo da posição que ela ocupa, e quem está no mesmo cargo recebe o mesmo valor. No mockup isso é só a tela. O navegador não protege o campo: a API fará isso.' },
          {
            kind: 'steps', title: 'Cadastrar uma pessoa',
            items: ['Em Colaboradores, clique em **Nova pessoa**. A página pede nome, e-mail de login, setor, posição livre, turno e o perfil da Gestão de acesso.', 'O e-mail do Google vem sugerido no domínio da empresa. A criação só acontece se a pessoa confirmar. A senha não volta para o Thalamus. O perfil define o que a conta vê. A posição não concede perfil. O PIN do tablet é gerado e não volta a ser exibido.', 'Complete a ficha em **Dados pessoais** e **Saúde e benefícios**. Em **Vínculo e trajetória** ficam o contrato e as mudanças de posição, com data.', 'A aba **Acesso** mostra os perfis da conta. Conceder o perfil não cria usuário nem vínculo. A aba também mostra o que a conta vê e a conta Google.', 'Para encerrar o vínculo, use **Iniciar desligamento** no topo da página. Na data efetiva o sistema suspende a conta Google e bloqueia o Thalamus. Se o Google recusar, a falha fica na lista e na atenção da home.'],
          },
          {
            kind: 'rules',
            items: [
              'A leitura da admissão compara o texto do currículo com os requisitos da vaga, um por linha: no texto ou não aparece. A pergunta fica na lacuna. Não rejeita, não ordena por nota e não contrata. A revisão humana fica registrada e não muda a etapa.',
              'Currículo, mercado e arquivo são simulação: guarda-se o texto informado e o nome do arquivo. Não há leitura de documento nem calendário externo.',
              'O desligamento registra sistemas, horário, resultado, responsável e falha. Senha, PIN e segredo não entram no registro. Conta técnica, se houver, fica só com a referência do cofre. A conta Google é simulação do Admin SDK: cada empresa tem o próprio domínio e a suspensão na data efetiva fica registrada, sem senha.',
              'Notas de escalas diferentes aparecem no histórico e não são comparadas. A escala oficial de avaliação ainda não foi definida.',
              'Papéis separados para admissão, colaboradores e desligamento, documentos obrigatórios, motivos de saída e o horário de bloqueio ainda não foram definidos.',
            ],
          },
        ],
        related: ['perfis', 'organizacao', 'tablet'],
      },
      {
        id: 'treinamentos', title: 'Treinamentos',
        summary: 'Registro, validade e alerta de reciclagem.',
        roles: ['Gestor'],
        screens: [{ label: 'Treinamentos', to: '/pessoas/treinamentos' }],
        blocks: [
          { kind: 'flow', items: ['Pendente', 'Válido', 'Vencido'] },
          { kind: 'p', text: 'Cada treinamento tem pessoa, nome, tipo (segurança, operação, qualidade, sistema), realização, validade, resultado e o nome do certificado. Sem realização, fica Pendente. A situação é calculada pela data: passou da validade, vira Vencido; faltam 30 dias, aparece como A vencer.' },
          { kind: 'note', tone: 'info', text: 'Por enquanto o treinamento não bloqueia a operação. Vencido e a vencer aparecem na aba e nas tarefas do gestor. Bloquear posto por treinamento obrigatório depende da regra por função, ainda não aprovada.' },
        ],
        related: ['pessoas'],
      },
      {
        id: 'organizacao', title: 'Gestão de acesso',
        summary: 'Perfis, funcionalidades e atribuições por empresa.',
        roles: ['Admin'],
        screens: [{ label: 'Gestão de acesso', to: '/organizacao' }],
        tour: '/organizacao',
        blocks: [
          { kind: 'p', text: 'O perfil se concede e se tira sem sair da tela. Conceder perfil usa a conta que já existe e não cria usuário, cadastro nem posição. A conta que ainda não tem perfil aparece num seletor abaixo da tabela, para receber o primeiro. Um emprego novo continua em Pessoas. Usuários e perfis são comuns a todas as empresas.' },
          { kind: 'p', text: 'Selecione um perfil e marque as funcionalidades que ele pode executar. Atribua quantos perfis forem necessários para cada pessoa da empresa. O acesso final é a soma dos perfis; não há exceção individual nesta fase.' },
          { kind: 'note', tone: 'info', text: 'Admin é um perfil de sistema: não pode ser apagado ou reduzido. A mesma funcionalidade será validada também na API, com o tenant da empresa ativo.' },
        ],
        related: ['perfis', 'pessoas', 'plataforma'],
      },
      {
        id: 'postos', title: 'Postos de trabalho',
        summary: 'A vaga da fábrica: capacidade, custo-hora e o que pode receber ordem nova.',
        roles: ['Engenharia', 'PCP', 'Manutenção', 'Gestor'],
        screens: [{ label: 'Postos', to: '/postos' }],
        tour: '/postos',
        blocks: [
          { kind: 'p', text: 'O posto é o lugar da programação e do tablet: injetora, célula, almoxarifado, qualidade ou expedição. Cada posto pertence a uma empresa e tem minutos por dia e, quando faz sentido, custo-hora. O custo da engenharia usa esse custo-hora. O ativo físico (máquina, molde, equipamento) fica em Ativos e aponta para o posto. A lista ocupa a tela; clicar num posto, ou em Novo posto, abre a ficha numa janela.' },
          {
            kind: 'rules',
            items: [
              'Posto novo nasce ativo e já pode ser escolhido no roteiro, no ferramental e na programação.',
              'Molde só é compatível com posto do tipo Injetora. Uma ordem já aberta só muda para outro posto do mesmo tipo.',
              'Inativar tira o posto das escolhas novas. Roteiro gravado e ordem em andamento continuam nele. O tablet ainda mostra o posto inativo enquanto houver ordem aberta.',
              'Excluir só é possível enquanto nenhum roteiro, ordem, ferramental ou ativo aponta para o posto.',
              'Cadastrar o posto não cria o ativo. O vínculo fica na ficha do ativo, no campo Recurso produtivo.',
            ],
          },
        ],
        related: ['estrutura-versoes', 'ferramental', 'ativos', 'planejar-pedido'],
      },
      {
        id: 'ativos', title: 'Ativos: máquinas, moldes e equipamentos',
        summary: 'Capacidade, ciclos e manutenção a partir do ativo.',
        roles: ['Engenharia', 'Manutenção', 'Gestor'],
        screens: [{ label: 'Ativos', to: '/ativos' }],
        tour: '/ativos',
        blocks: [
          { kind: 'p', text: 'Cada ativo tem criticidade, contador de ciclos e plano preventivo. Os moldes somam ciclos a cada OP de injeção concluída (peças boas divididas pelas cavidades). O campo Recurso produtivo liga o ativo a um posto de Administração do sistema. Sem esse vínculo, a máquina não entra na programação.' },
          { kind: 'p', text: 'O molde como dado de engenharia fica em Produtos, no produto de ferramental. Esta tela é o bem que a manutenção acompanha. O vínculo entre os dois é feito na ficha do ferramental, no campo Ativo na manutenção, e só aparece aqui depois que o ativo existe. O produto pode ser gravado antes. Esta tela de Ativos ainda é a da demonstração; a revisão do módulo não foi feita.' },
          {
            kind: 'list', title: 'Ações na ficha do ativo',
            items: ['**Corretiva**: abre uma OS e bloqueia a máquina para produção até a conclusão.', '**Preventiva**: entra no plano de manutenção.', '**Solicitar peça**: abre uma demanda de material ligada ao ativo.'],
          },
          { kind: 'rules', items: ['Quando um molde atinge o limite de ciclos, o sistema abre uma preventiva automaticamente (se ainda não houver uma aberta).'] },
        ],
        related: ['manutencao', 'postos', 'ferramental'],
      },
      {
        id: 'patrimonio', title: 'Patrimônio: instalações, movimentações e inventário',
        summary: 'Onde cada bem está, quem mudou e o que a contagem encontrou.',
        roles: ['Engenharia', 'Manutenção', 'Gestor'],
        screens: [{ label: 'Movimentações', to: '/patrimonio/movimentacoes' }, { label: 'Inventário', to: '/patrimonio/inventario' }, { label: 'Instalações e depreciação', to: '/patrimonio/instalacoes' }],
        blocks: [
          { kind: 'p', text: 'Cada bem tem código patrimonial, instalação, condição e centro de custo. A **instalação** é o lugar físico (injeção, montagem, ferramentaria, showroom). A localização do bem não é editada na ficha: ela só muda pela **movimentação concluída**.' },
          { kind: 'flow', title: 'Movimentação', items: ['Solicitada', 'Aprovada', 'Concluída ou Cancelada'] },
          {
            kind: 'rules',
            items: [
              'Quem solicita não aprova. A aprovação é de quem tem **Aprovar movimentação de patrimônio**.',
              'Um bem tem no máximo uma movimentação em aberto.',
              '**Baixa** e **Outro** exigem motivo. A baixa concluída tira o bem da instalação e o marca Baixado.',
              'Instalação com bens não é inativada.',
            ],
          },
          { kind: 'flow', title: 'Inventário', items: ['Em contagem', 'Pendente (com divergência)', 'Conciliado'] },
          { kind: 'p', text: 'O inventário é aberto por instalação com os bens que deveriam estar lá. Cada bem é contado como encontrado (com a condição) ou não encontrado. Sem divergência, o inventário concilia na hora; com divergência, fica Pendente até cada bem divergente receber um tratamento descrito.' },
          { kind: 'note', tone: 'info', text: '**Depreciação** é só cadastro: valor de aquisição, vida útil, residual e método linear. A cota mensal aparece como referência; o cálculo contábil fica fora do Thalamus.' },
        ],
        related: ['ativos', 'locacao'],
      },
      {
        id: 'cadastros-gerais', title: 'Cadastros gerais',
        summary: 'Empresas e listas compartilhadas: unidades, moedas, condições de pagamento, origens e motivos.',
        roles: ['Gestor'],
        screens: [{ label: 'Cadastros gerais', to: '/cadastros' }],
        blocks: [
          { kind: 'p', text: 'As listas que vários módulos usam ficam num lugar só: **Unidade**, **Moeda**, **Condição de pagamento**, **Origem de oportunidade**, **Motivo de perda** e **Motivo de recusa**. O CRM, a proposta e a locação leem daqui.' },
          { kind: 'p', text: 'A aba **Empresas** cadastra as empresas que operam dentro do mesmo tenant (por exemplo Roboflex e Zontec). Razão social, nome fantasia, CNPJ (com busca pelo CNPJ), cidade e UF. Uma empresa é a **padrão**: ela recebe o que não carrega empresa e não pode ser inativada; para trocar a padrão, marque outra antes. Inativar uma empresa bloqueia o envio dela ao Omie, sem apagar o histórico. Quem tem **Gerir empresas** edita.' },
          { kind: 'rules', items: ['Código e descrição não se repetem no mesmo tipo, sem diferenciar acento e maiúscula.', 'Inativar tira a opção da escolha sem apagar o histórico. Cada lista mantém ao menos uma opção ativa.'] },
        ],
        related: ['crm', 'propostas'],
      },
    ],
  },

  {
    id: 'comercial', title: 'Comercial', icon: IconComercial,
    intro: 'Do primeiro contato com o cliente até a carga faturada.',
    sections: [
      {
        id: 'crm', title: 'Painel e CRM',
        summary: 'Acompanhar negociações até o aceite, em duas trilhas.',
        roles: ['Comercial', 'Supervisão comercial', 'Gestor'],
        screens: [
          { label: 'Painel', to: '/crm' },
          { label: 'CRM (oportunidades)', to: '/crm/oportunidades' },
          { label: 'Faturamento', to: '/crm/faturamento' },
          { label: 'Canais', to: '/crm/canais' },
          { label: 'Equipe', to: '/crm/equipe' },
        ],
        tour: '/crm',
        blocks: [
          { kind: 'flow', title: 'Trilha Produtos Roboflex', items: ['Novo contato', 'Levantamento', 'Qualificação', 'Proposta', 'Ganho'] },
          { kind: 'flow', title: 'Trilha Soluções Zontec', items: ['Prospecção', 'Discovery', 'Cálculo de custo', 'Proposta', 'Demonstração', 'Conquistado', 'Implantação'] },
          { kind: 'p', text: 'A trilha é atributo da oportunidade. Só as fases em aberto entram no funil; **Conquistado** e **Implantação** já são ganho. Na trilha Zontec, o **Discovery** (escopo, dor, decisor, prazo e soluções de interesse) é condição para chegar a Cálculo de custo. O aceite da proposta Zontec leva a Conquistado, sem gerar pedido; **Iniciar implantação** abre a última fase. O aceite de Locação gera o contrato de locação, sem pedido. O de Produtos gera um pedido, com canal e dono da conta.' },
          { kind: 'p', text: '**Meta é faturamento por competência.** O realizado vem das notas fiscais do Omie (simulado aqui): só entram as autorizadas, conciliadas, sem duplicata (empresa e chave fiscal), sem intercompany, sem devolução e emitidas até a data de corte. Sem conciliação aparece como tal, nunca como zero. A meta só vale depois de aprovada por outra pessoa. As unidades são MRR, Implantação e Venda avulsa. Conquista contratada é outra medida.' },
          { kind: 'p', text: '**Uma meta por empresa.** Oportunidade, proposta, pedido e meta carregam a empresa (Roboflex, Zontec, Locações), herdada do cliente: cliente → oportunidade → proposta → pedido, que vai ao Omie da empresa. No Painel, o seletor Empresa começa na empresa padrão; **Todas as empresas** soma as ativas. **Definir metas** abre a meta do ano, mês a mês: a Soma do ano recalcula sozinha, **Ratear igualmente** divide a soma pelos meses abertos (o último absorve o resto, nunca fica negativo) e mês que já passou aparece Congelada. Gravar com Todas as empresas divide cada mês aberto igualmente entre as empresas ativas. A soma precisa ser maior que zero e quem gravou não aprova.' },
          { kind: 'p', text: '**Rotina por perfil.** Cada vendedor tem um vínculo comercial (carteira, abertura de contas ou canais) e uma régua de quatro indicadores, de segunda a domingo; a semana fica verde com três. A data da interação decide a semana. Evidência em conferência ou devolvida fica fora do placar até a supervisão validar, ou até o vendedor corrigir. A régua muda por vigência e as semanas passadas mantêm a que valia. Os valores de partida são sugestão a calibrar com a gestão.' },
          { kind: 'p', text: '**Concluir uma ação** pede o que aconteceu (ao menos 3 letras), com quem (opcional; reunião e visita sem participantes ficam em conferência) e, se houver, anexos (até 5 arquivos de 10 MB; pdf, imagens, txt, csv, docx, xlsx, pptx e áudio mp3, m4a ou wav). **Registrar pelo ChatGPT** é uma simulação do conector MCP: repetir a mesma chave não duplica, uma tarefa já existente é concluída em vez de criar outra e o autor aparece como ChatGPT via MCP. Agenda do Google e Meet também são simulados.' },
          { kind: 'p', text: '**Carteira e canais.** O cliente tem responsável por vigência (a anterior fica no histórico) e classe comercial A, B ou C (em branco enquanto não classificado), que define a cobertura de contato. Cliente sem responsável aparece na triagem da supervisão, em Painel › Equipe › Carteira. Na mesma aba, **Pendências da importação do CRM anterior** lista as oportunidades que entraram sem vendedor (o arquivo não trazia o vendedor ou ele não existe no diretório), com o motivo e **Atribuir vendedor**; a pendência some quando a oportunidade ganha vendedor. O pedido de canal (Mercado Livre, Integrador, Feira) mantém o dono da conta; quem atende o canal não vira dono do cliente, e o pedido só se liga a atendimento do mesmo cliente e canal.' },
          { kind: 'p', text: 'Origem (Site, Feira, Indicação, Prospecção), motivo de perda e motivo de recusa vêm de Cadastros gerais. Perder a oportunidade exige motivo e cancela as propostas em andamento. Oportunidade ganha não é perdida e perdida não reabre: a oportunidade encerrada fica travada. **Voltar de fase** também exige o motivo, que fica no histórico da oportunidade; avançar não pede nada.' },
          { kind: 'p', text: 'O menu do Comercial é Painel, CRM, Pedidos e Clientes. O Painel traz o resumo, o Faturamento, os Canais e, para a supervisão, a Equipe. O CRM abre direto nas oportunidades; Minhas tarefas fica no botão do topo. Não há mais telas separadas de funil e agenda: o funil fica no Painel e as ações, na ficha da oportunidade e em Minhas tarefas.' },
          {
            kind: 'table', title: 'Painel',
            head: ['Parte', 'O que mostra'],
            rows: [
              ['Controles', 'Empresa, Mês, Período e Definir metas.'],
              ['Meta, Faturado, Atingimento, Faltante', 'Meta aprovada do recorte, notas conciliadas do Omie, faturado sobre a meta selecionada e o que falta para a meta do período.'],
              ['Em aberto', 'Valor das oportunidades abertas, com a quantidade de oportunidades e de propostas (fora Faturada e Cancelada).'],
              ['Conversão', 'Ganhas sobre ganhas e perdidas; sem nenhuma encerrada, 0%.'],
              ['Funil', 'Novo contato até Ganho. O selo mostra Todas ou a temperatura escolhida.'],
              ['Temperatura', 'Quente, Morno, Frio e Ganho. Clicar filtra o funil e a lista; clicar de novo limpa.'],
              ['Soluções Zontec', 'MRR estimado em aberto, Implantação em aberto e MRR contratado. Aparece com Todas as empresas ou Zontec.'],
              ['Oportunidades', 'Só as abertas: Código, Oportunidade, Cliente, Vendedor, Fase, Previsão, Pendência e Empresa. A pendência segue a ordem Ação vencida, Sem próxima ação, Sem responsável, Em dia. A linha expande com Status, Tempo em aberto (da proposta ou da ação mais antiga), Valor, Próxima ação e Abrir oportunidade.'],
            ],
          },
          {
            kind: 'table', title: 'O que cada número significa',
            head: ['Campo', 'O que é'],
            rows: [
              ['Ticket', 'Valor do negócio. Estimado pelos produtos de interesse ou atualizado pela proposta.'],
              ['MRR', 'Receita mensal recorrente. É o valor que entra todo mês se o negócio fechar, e é o que conta para a meta.'],
              ['Ponderado', 'MRR das oportunidades em aberto multiplicado pela probabilidade da fase.'],
              ['Temperatura', 'Quente, Morno ou Frio. Julgamento do vendedor, independente da fase. A oportunidade nova nasce Morna.'],
              ['Probabilidade', 'Vem da fase: 10% em Novo contato, 20% em Levantamento, 35% em Qualificação, 55% em Proposta, 100% em Ganho e 0% em Perdido.'],
              ['Fechamento', 'Data prevista para o aceite. Em vermelho quando já passou e a oportunidade segue aberta.'],
              ['Win rate', 'Conquistadas dividido pelas oportunidades já encerradas, conquistadas e perdidas.'],
              ['CAC', 'Soma de quantidade × preço de venda das demandas pedidas na oportunidade, com a quantidade de demandas.'],
              ['Status', 'Frase livre do vendedor sobre a situação atual. Vazio, a coluna Avisos da lista marca Sem status.'],
            ],
          },
          {
            kind: 'table', title: 'Abas do CRM',
            head: ['Aba', 'Para que serve'],
            rows: [
              ['Painel', 'Faturamento do mês contra a meta aprovada da empresa escolhida, funil, temperatura e as oportunidades abertas com a pendência.'],
              ['Oportunidades', 'Uma pesquisa de texto único (Buscar) e colunas que se ligam e desligam, inclusive Empresa. O clique abre a ficha.'],
              ['Minhas tarefas (botão do topo)', 'Tudo o que é da pessoa ou do perfil, de qualquer área, em quatro abas: A fazer, Demandas, Concluídas e Ajustes de registro.'],
              ['Faturamento', 'Competências, unidades e as notas dentro e fora do cálculo, com o motivo.'],
              ['Canais', 'Atendimentos com prazo de resposta, pedidos de canal e parceiros.'],
              ['Equipe', 'Só para quem acompanha a equipe: semana de cada vendedor, conferência, carteira e régua.'],
            ],
          },
          {
            kind: 'steps', title: 'Trabalhar uma oportunidade',
            items: [
              'Clique em **Nova oportunidade**. Abre uma conversa com o assistente do CRM, no canto da tela. Conte o negócio, por texto ou pelo microfone: o assistente acha o cliente no cadastro de parceiros, herda a vertical e o contato, deduz o resto do relato e pergunta só o que faltar. A oportunidade nasce fria, na primeira fase da trilha, com você de vendedor.',
              'Quando a oportunidade é criada, o assistente avisa e mostra **Ver oportunidade**. O botão abre a ficha e minimiza a conversa. Pelo cabeçalho no canto inferior direito, você reabre a conversa para pedir ajustes ao assistente, ou fecha e edita a ficha por conta própria. Minimizar não perde a conversa; encerrar apaga.',
              'Nesta demonstração a conversa é de exemplo: o assistente não entende texto livre, o áudio é só um cronômetro e nenhuma oportunidade é criada. Nada disso usa serviço de voz nem de IA.',
              'Pela extensão do Chrome, o vendedor também pode começar no WhatsApp Web: a opção **Criar oportunidade** no menu de cada mensagem (acima de Responder) abre o chat com a conversa dali em diante, e o anexo do chat mostra o que foi enviado. O assistente acha o cliente pelo telefone do contato. Na demonstração a conversa é um exemplo fixo; a instalação está no README da pasta extensao-whatsapp.',
              'A ficha abre na apresentação: marca do cliente, linha do tempo, temperatura, ticket, MRR, CAC, previsão e status. Depois vêm só duas áreas, Dados e Histórico.',
              'Em **Dados**, salve cliente, contato, vendedor, tipo, origem, vertical e motivação. A vertical grava no cadastro do cliente.',
              'As propostas mostram número, valor e se estão aprovadas, em análise ou canceladas. O clique abre a proposta no vendas.',
              'O mesmo campo de ação cria tarefa, reunião, visita, demanda, e-mail, ligação, PAP ou projeto. A tarefa começa com a data de hoje. A reunião exige a pauta e entra na agenda Google simulada. A visita pede a ata com ao menos 3 letras. A ligação é registrada já concluída.',
              '**Demanda** escolhe um produto ou serviço do catálogo de venda (com o preço), a quantidade e a entrega, e vai para Suprimentos; soma no CAC. **PAP** pede título e prazo e vira um pedido de revisão Em avaliação em Revisões. **Projeto** abre um pedido de avaliação para a Gestão (PRJ-0001, Em análise); o projeto só nasce em Projetos se a Gestão aprovar. Essas ações aparecem na ficha com o código, o prazo e a situação do módulo dono.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'Toda oportunidade aberta precisa de um próximo passo.',
              '**Conquista não é um clique**: a oportunidade só é conquistada quando o cliente aceita uma proposta.',
              'Marcar como perdida pede o motivo e cancela as propostas que ainda estão abertas. **Perder oportunidade** não aparece na oportunidade ganha.',
              'Criar a primeira proposta leva a oportunidade para a etapa Proposta.',
              '**Avaliação de projeto**: a Gestão decide em Projetos, na seção Avaliações pedidas pelo Comercial. Aprovar escolhe o responsável e cria o projeto ligado à oportunidade; recusar exige motivo. Quem pediu não decide.',
            ],
          },
        ],
        related: ['propostas', 'projetos'],
      },
      {
        id: 'propostas', title: 'Propostas',
        summary: 'Preço, desconto, condições, transporte e aceite. A mesma ficha segue como pedido de venda.',
        roles: ['Comercial', 'Gestor'],
        screens: [{ label: 'Oportunidades', to: '/crm/oportunidades' }],
        tour: '/crm/oportunidade',
        blocks: [
          { kind: 'flow', items: ['Rascunho', 'Em aprovação (desconto acima do limite)', 'Enviada', 'Aprovada', 'Em planejamento', 'Em produção', 'Expedição', 'Faturada'] },
          { kind: 'p', text: '**Proposta e pedido de venda são o mesmo documento.** A ficha é uma só: a proposta enviada vira pedido quando o cliente aprova e segue, na mesma ficha e com o mesmo número, até a nota. Recusada, Vencida e Cancelada encerram o documento. A etapa depois de Aprovada acompanha o pedido: Em planejamento até as OPs nascerem, Em produção até a expedição e Faturada com a nota.' },
          { kind: 'p', text: 'A proposta nasce e é acompanhada na **ficha da oportunidade**, na seção Propostas, e também aparece em **Pedidos de venda**. A aprovação de desconto e a cobrança de retorno chegam como tarefa e abrem a proposta direto. A proposta nasce em rascunho com os produtos da oportunidade, o preço vigente da tabela padrão de cada item e uma data sugerida que considera o prazo de fabricação e o lead time de compra dos componentes. Produtos, kits e serviços podem estar na mesma proposta. Validade de 7 dias úteis a partir da criação, só leitura, e pagamento em 28 dias. Na nova proposta, a data de entrega e o cenário fiscal começam em branco e são obrigatórios. Mercadoria para Revenda (tipo 00) não é vendável: não é oferecida na proposta, porque não tem preço de venda próprio no cadastro. **Salvar rascunho** guarda a proposta sem enviar; **Criar e enviar ao cliente** cria e envia. O rascunho é enviado depois, pela própria proposta.' },
          {
            kind: 'rules',
            items: [
              'Em rascunho, quantidade, preço e condições são editáveis.',
              'Abaixo do preço de cada linha aparece o preço da tabela padrão e quanto a negociação se afastou dele, para porcentagem mais ou menos.',
              'Kit virtual entra como uma linha só e é explodido nos componentes (produtos e serviços) quando o cliente aceita. **O que o pedido vai receber** mostra as linhas antes do envio e do aceite, com o motivo quando o aceite seria recusado.',
              '**Personalização**: se o cliente tem padrões cadastrados (Parceiros, aba Cliente), cada linha de produto escolhe um deles ou fica sem personalização. O aceite leva o padrão ao pedido.',
              '**Transporte**: transportadora, tipo de frete (contratação, transporte próprio ou sem ocorrência), espécie, pesos e volumes. Embalagem e pesos nascem calculados pelo peso cadastrado dos produtos e podem ser trocados. Muda até o cancelamento, e o pedido recebe a mudança.',
              'Desconto até **15%** vai direto ao cliente. Acima disso, **Enviar** vira **Pedir aprovação do desconto**: a proposta fica Em aprovação e outra pessoa, com **Aprovar desconto**, aprova e envia ou devolve ao rascunho com o motivo. Quem pediu não aprova.',
              'Passada a validade sem resposta, a proposta enviada vira **Vencida** e não pode mais ser aceita.',
              '**Editar itens** e **Nova proposta** na mesma oportunidade geram a versão seguinte do mesmo número (PROP-número da oportunidade, versão N), de novo na etapa Enviada, e a anterior é cancelada como Substituída. Cada versão é uma linha em Pedidos. Os itens mudam em proposta enviada, aprovada, recusada ou vencida. Se a anterior já estava aprovada, o pedido dela é cancelado e a oportunidade volta para a fase Proposta. Depois de Em planejamento, volte a etapa ou cancele.',
              '**Cancelar proposta** vale em qualquer etapa e exige justificativa. Cancela também o pedido; se ele já foi planejado, o registro avisa que o PCP precisa encerrar as OPs. Perder a oportunidade cancela as propostas dela.',
              'Só produto **Ativo** entra numa proposta. Produto em criação, inativo ou imobilizado é recusado com o motivo.',
              '**Enviar** mantém a oportunidade em Proposta.',
              '**Cliente aceitou** confere de novo os itens e a validade, cria o **pedido de venda no Thalamus**, aguardando análise, com todas as linhas e a revisão de cada produto, e marca a oportunidade como Ganho.',
              'No desenvolvimento, **Criação de PAP** abre um pedido de revisão Em avaliação na Engenharia, com origem nesta oportunidade; a ação acompanha a situação do pedido. **Nova demanda** abre a demanda de material que já existe, com origem nesta oportunidade.',
              '**Recusar** pede o motivo da lista de Cadastros gerais (preço, prazo, solução, concorrente, outro) e devolve a oportunidade para a etapa Proposta.',
            ],
          },
        ],
        related: ['pedidos-venda'],
      },
      {
        id: 'pedidos-venda', title: 'Pedidos de venda',
        summary: 'Proposta e pedido na mesma lista, da proposta enviada até a nota.',
        roles: ['Comercial', 'PCP', 'Expedição', 'Gestor'],
        screens: [{ label: 'Propostas comerciais', to: '/pedidos' }],
        tour: '/pedidos',
        blocks: [
          { kind: 'flow', items: ['Enviada', 'Aprovada', 'Em planejamento', 'Em produção', 'Expedição', 'Faturada'] },
          { kind: 'p', text: 'A tela **Propostas comerciais** (menu Pedidos) lista cada versão enviada numa linha: proposta (com a versão), cliente, valor, entrega, canal, etapa, NF e empresa. A busca é um texto só, procurado em todas as colunas. Clicar abre a **página da proposta**, que é também a do pedido: o topo mostra número, versão e empresa, a oportunidade de origem (ou "Criada diretamente em Propostas comerciais") e o vendedor. **Nova proposta** escolhe o cliente e os itens e já nasce enviada, com uma oportunidade na fase Proposta para contar no funil.' },
          {
            kind: 'rules',
            items: [
              'A faixa de etapas é clicável. Avançar não pede nada; **voltar** pede a justificativa de ao menos 3 caracteres, que fica no histórico.',
              'Resumo e transporte mudam até o cancelamento. **Editar itens da proposta** avisa que salvar gera uma nova versão, que volta para a etapa Enviada. Cancelada mostra o motivo do cancelamento.',
              '**Aprovada** aceita a proposta e cria o pedido no Thalamus. **Em planejamento** confirma o pedido e o envia para Operações. Pular etapas faz os dois passos.',
              '**Faturada** gera o número da nota quando o pedido ainda não tem nota. A nota só aparece na etapa Faturada.',
              'Em produção e Expedição só registram a etapa, até a integração com Operações.',
              'Valor, previsão de faturamento, canal (Direto, Mercado Livre ou Representante), parcelas, cenário fiscal e nota ficam no topo; os quatro do meio mudam ali mesmo.',
              'Cada item de produto escolhe um padrão de personalização do cliente; a lixeira tira o padrão do item.',
            ],
          },
          { kind: 'p', text: 'O pedido digitado direto no Omie aparece com o próprio número e abre o **painel do pedido**, com as OPs de injeção (grupo azul) e de montagem (grupo verde), materiais, compras ligadas e a linha do tempo.' },
          { kind: 'note', tone: 'info', text: 'OP de injeção e OP de montagem são ordens diferentes, em postos diferentes. A injeção produz peças para o estoque; a montagem junta essas peças com componentes comprados.' },
        ],
        related: ['planejar-pedido', 'processo-ponta-a-ponta'],
      },
      {
        id: 'clientes', title: 'Clientes',
        summary: 'Carteira de parceiros clientes, com cadastro, personalização, relação e histórico.',
        roles: ['Comercial', 'Supervisão comercial', 'Gestor'],
        screens: [{ label: 'Parceiros', to: '/clientes' }],
        tour: '/clientes',
        blocks: [
          { kind: 'p', text: 'A lista **Parceiros** mostra Cliente, Cidade, Segmento, Classe, Vendedor, Contato principal e Empresa, com uma busca em todas as colunas. O selo **Cadastro incompleto** diz o que falta preencher ao passar o mouse. A classe é A, B ou C e fica em branco enquanto não for classificada. Os segmentos são Mineração, Siderurgia, Florestal, Papel e celulose, Saúde, Indústria, Logística e Agronegócio.' },
          { kind: 'p', text: '**Novo parceiro** pede pessoa física ou jurídica, documento, nome, contato principal e a Parceria, que é a empresa do cadastro interno (Roboflex, Zontec, Locações). O CNPJ é consultado sozinho ao completar 14 dígitos e preenche razão social, endereço e o segmento sugerido; sem retorno, aparece "CNPJ não localizado na base pública." e a razão social é digitada. **Salvar parceiro** grava; quem cadastra fica como vendedor da carteira.' },
          {
            kind: 'table', title: 'Abas do cliente',
            head: ['Aba', 'O que tem'],
            rows: [
              ['Cadastro', 'Endereço (logradouro, número, bairro, CEP, cidade e estado), nome, documento, Parceria e contatos. O aviso "Cadastro incompleto: N campos destacados" conta nome, documento, cidade, estado, contato e canal (e-mail ou telefone).'],
              ['Personalização', 'Os padrões do cliente, cada um com CNPJ, Nome da empresa, Responsável e arquivos. O padrão em proposta em andamento não é excluído.'],
              ['Relação', 'Propostas (Proposta, Data de criação, Valor, Etapa) e Pedidos, que são as propostas de Aprovada em diante (Pedido, Data, Valor, Etapa, Nota vinculada).'],
              ['Histórico', 'Linha do tempo "descrição • usuário" com a data.'],
            ],
          },
          { kind: 'p', text: '**Ticket médio** é a média das propostas aprovadas do cliente que já têm nota fiscal, com a quantidade de pedidos com nota. Sem nota, mostra "Nenhum pedido com nota fiscal".' },
        ],
        related: ['parceiros', 'crm'],
      },
      {
        id: 'expedicao', title: 'Expedição: embalagem, coleta e nota',
        summary: 'Quadro semanal de saídas, embarque parcial, peso, coleta e NF-e pelo Omie.',
        roles: ['Expedição', 'Gestor'],
        screens: [{ label: 'Expedição', to: '/expedicao' }],
        tour: '/expedicao',
        blocks: [
          { kind: 'flow', items: ['Para embalagem', 'Aguardando coleta', 'Coletada'] },
          { kind: 'p', text: 'A proposta chega à Expedição quando o **planejamento terminou**: toda linha tem OP ou estoque reservado. O topo traz três resumos, **Propostas coletadas**, **Aguardando coleta** e **Para embalagem**, com a quantidade e os números; o clique abre a lista com Proposta, Cliente, a data (coleta, previsão ou estimativa) e a Nota fiscal. A busca procura proposta, cliente, produto e transportadora.' },
          { kind: 'p', text: 'Abaixo fica o **quadro semanal** (SEG a SEX), com **Semana anterior**, **Hoje** e **Próxima semana**. Cada cartão mostra a proposta, o cliente, os produtos com **OK** (saldo disponível) ou **—** (aguardando saldo) e a transportadora. A cor diz a situação: verde embalada, amarelo pronta para embalar e vermelho com produto ainda sem saldo. A saída prevista que passou sem coleta aparece no dia de hoje, marcada **Atrasada**.' },
          {
            kind: 'steps',
            items: [
              'Clique no cartão: a ficha mostra Produto, Qtde, **Origem** (as OPs e o estoque) e **Lote**, as datas de embalagem, da nota e da coleta, a nota, o volume (m³) e o peso unitário do cadastro.',
              'Escolha a transportadora (parceiro com esse papel ativo, ou **Retirada pelo cliente**) e clique **Marcar como embalada**. Os produtos com saldo viram um embarque **EMB**; a proposta vai para a etapa **Expedição** e o vendedor recebe a tarefa de avisar o cliente.',
              'Depois de embalar, informe o **Peso total (kg)** e clique **Salvar peso**.',
              '**Registrar coleta** baixa o estoque de cada produto (respeitando lotes e saldo negativo) e pede a NF-e ao Omie da empresa da proposta.',
              'Quando o Omie autoriza a nota, o número aparece no cartão. Com tudo coletado e faturado, a proposta vai para **Faturada**. A conta a receber fica no Omie.',
              'Quando o cliente recebe, informe quem recebeu e clique **Confirmar entrega**: a garantia começa nesta data.',
            ],
          },
          {
            kind: 'rules',
            items: [
              '**Embarque parcial**: só os produtos com saldo são embalados. O restante continua em **Para embalagem** no mesmo cartão e sai num próximo embarque. O pedido fica **Parcialmente expedido** até a última coleta.',
              'O produto fica pronto quando o estoque reservado no planejamento, mais o que a qualidade aprovou das OPs da linha, chega à quantidade.',
              'Sem nenhum produto com saldo, a embalagem é recusada.',
              'A transportadora só muda antes da coleta.',
              'Serviço e kit virtual não embarcam; o kit já veio explodido em componentes, e cada componente de produto sai do estoque na coleta. A linha de serviço do kit não aparece na expedição.',
              'A empresa vem da proposta e aparece como selo na ficha; a nota vai para o Omie dela.',
            ],
          },
        ],
        related: ['integracao-omie', 'kits', 'parceiros', 'qualidade'],
      },
    ],
  },

  {
    id: 'operacoes', title: 'Planejamento e produção', icon: IconOperacoes,
    intro: 'Como um pedido vira peças, cases e lotes aprovados.',
    sections: [
      {
        id: 'processo-ponta-a-ponta', title: 'O processo de ponta a ponta',
        summary: 'As etapas do pedido e como o sistema as calcula.',
        screens: [{ label: 'Fluxo do pedido', to: '/fluxo' }, { label: 'Painel', to: '/painel' }],
        tour: '/fluxo',
        blocks: [
          { kind: 'p', text: 'O menu de **Operações** tem quatro telas: **Painel**, **Planejamento**, **Qualidade** e **Expedição**. Fluxo do pedido, Ordens de produção, Necessidades, Injeção, Montagem, Apontamento e Manutenção continuam no mapa da área (clique no nome da área, no topo). O Painel de capacidade abre pelo link da aba Fábrica do Planejamento.' },
          { kind: 'flow', items: ['Entrada', 'Materiais', 'Injeção', 'Montagem', 'Qualidade', 'Expedição', 'Faturado'] },
          { kind: 'p', text: 'A etapa do pedido **não é digitada**: o sistema calcula a partir do que as áreas registram. Por isso ela é sempre coerente com o chão de fábrica.' },
          {
            kind: 'table', title: 'Como a etapa é calculada',
            head: ['Etapa', 'Quando o pedido está nela'],
            rows: [
              ['Entrada', 'Pedido ainda não planejado'],
              ['Materiais', 'Há OP aguardando material ou planejada e ainda não separada'],
              ['Injeção', 'Alguma OP de injeção está liberada ou em produção'],
              ['Montagem', 'A OP de montagem está em produção'],
              ['Qualidade', 'A OP de montagem terminou e aguarda inspeção'],
              ['Expedição', 'Produtos prontos para embalar, embalados ou coletados (também em embarque parcial)'],
              ['Faturado', 'NF-e de todos os embarques emitida pelo Omie'],
            ],
          },
          {
            kind: 'list', title: 'Riscos sinalizados no pedido',
            items: ['Atrasado (passou do prazo prometido)', 'Prazo crítico (até 3 dias e ainda em entrada, materiais ou injeção)', 'Material em falta', 'Operação parada', 'Retrabalho em andamento', 'Aguardando planejamento (em entrada com prazo em até 10 dias)'],
          },
        ],
        related: ['painel'],
      },
      {
        id: 'planejar-pedido', title: 'Planejamento: gerar a OP',
        summary: 'As linhas das propostas em planejamento viram OP à mão, um produto por vez.',
        roles: ['PCP', 'Gestor'],
        screens: [{ label: 'Planejamento', to: '/planejamento' }],
        tour: '/planejamento',
        blocks: [
          { kind: 'p', text: 'A aba **Propostas** do Planejamento lista cada produto das propostas na etapa **Em planejamento**. O pedido já nasceu no aceite. O sistema **não gera OP sozinho**: o planejador decide quando e como, e pode juntar linhas e propostas do mesmo produto numa OP só.' },
          {
            kind: 'table', title: 'Colunas da tabela',
            head: ['Coluna', 'O que mostra'],
            rows: [
              ['Proposta', 'Número da proposta (ou do pedido sem proposta) e o cliente. A produção sem proposta mostra a motivação: Estoque, Lote piloto ou Produção assistida'],
              ['Código e Produto', 'O item vendido, com a estrutura e o roteiro vigentes do cadastro de Produtos'],
              ['Quantidade', 'A quantidade da linha. Na produção para estoque, editável até a OP'],
              ['Entrega', 'Data prometida. Vencida aparece em vermelho'],
              ['Disponível', 'Saldo do produto acabado livre para a linha. Clique para **reservar estoque em expedição**; abaixo aparece o reservado'],
              ['Produzir', 'Quantidade menos a reserva, com os chips **Falta material** e **Falta roteiro**'],
              ['Enviar', '**Gerar OP** do bloco, ou o número da OP já gerada, que abre a OP'],
            ],
          },
          {
            kind: 'steps',
            items: [
              'Clique na linha para ver a estrutura com o saldo de cada componente e o roteiro (setor, subsetor, etapa, operação, instrução técnica e tempo padrão, do banco de serviços).',
              'Componente comprado em falta: **Demandar compra** abre a demanda em Compras. Componente fabricado em falta: **Gerar OP** cria uma produção para estoque na tabela.',
              'Para juntar, use **Juntar** entre duas linhas do mesmo produto; **separar** desfaz.',
              'Clique em **Gerar OP**, escolha início e fim no calendário (os números são as OPs que o almoxarifado separa no dia) e confira o bloco de capacidade.',
              'A OP nasce em **Aguardando material** ou **Planejada**, com a empresa da proposta. Ela entra em Ordens de produção, no almoxarifado, na fábrica e no orçamento.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'A OP é de um produto só e junta só linhas da mesma empresa.',
              'Falta material ou falta roteiro bloqueia o envio até a resolução.',
              'O fim vai até a entrega mais próxima das linhas juntadas. Entrega já vencida não limita: a tela avisa o atraso.',
              'Só produto Ativo é produzido; estrutura e roteiro são os vigentes do produto.',
              'A reserva vai até a quantidade da linha e o saldo livre. Pedido cancelado ou linha já coletada solta a reserva.',
              'A OP pode ser **cancelada** antes da separação: some do sistema, o número não volta e as linhas voltam para a programação. O registro do cancelamento fica.',
              '**Avanço automático**: quando toda linha da proposta tem OP ou estoque reservado, a proposta passa sozinha de Em planejamento para **Em produção**, com registro no histórico, e entra na Expedição. Se uma OP é cancelada e a linha volta a pendente, a proposta volta para Em planejamento.',
              'A linha fica pronta para embalar quando a reserva, mais o que a qualidade aprovou das OPs dela, chega à quantidade. OP só de estoque não abre embarque.',
            ],
          },
          { kind: 'note', tone: 'info', text: '**Nova produção** cria uma linha sem proposta, para estoque, lote piloto ou produção assistida. O componente fabricado em falta também vira essa linha, com uma OP por item no máximo.' },
        ],
        related: ['programacao', 'capacidade', 'estrutura-versoes', 'ordens-producao'],
      },
      {
        id: 'programacao', title: 'Fábrica: áreas e calendário',
        summary: 'Áreas de produção com as pessoas de Pessoas e as OPs da semana por área.',
        roles: ['PCP', 'Líder de produção'],
        screens: [{ label: 'Fábrica', to: '/planejamento/fabrica' }],
        tour: '/planejamento/fabrica',
        blocks: [
          { kind: 'p', text: 'As **áreas de produção** substituem os recursos no Planejamento: Gráfica, Mecânica, Eletroeletrônica, Acabamento e Pintura. Cada área é um **subsetor de produção** da Estruturação, e as etapas do roteiro caem nela pelo subsetor do serviço.' },
          {
            kind: 'rules',
            items: [
              'As pessoas vêm de **Pessoas**. Só conta quem tem vínculo ativo; não há cadastro paralelo.',
              'Cada pessoa fica numa área só. Escolhê-la noutra área a tira da anterior.',
              'A capacidade do dia é pessoas × 8 h.',
              'O subsetor que é área não é removido da Estruturação até a área sair.',
            ],
          },
          { kind: 'p', text: 'O **calendário de produção** mostra a semana: cada etapa do roteiro ocupa de 1 a 2 dias úteis, em sequência, dentro da janela da OP. Verde é concluída, amarelo em produção e laranja programada. Clique no cartão para mudar início e fim; cada mudança entra no **histórico da OP**.' },
          { kind: 'note', tone: 'warning', text: 'Injeção, Montagem e Manutenção seguem com os recursos antigos (injetoras e células) até a próxima fase de Operações.' },
        ],
        related: ['planejar-pedido', 'capacidade'],
      },
      {
        id: 'capacidade', title: 'Painel de capacidade',
        summary: 'A ocupação de cada área nos cinco dias da semana.',
        roles: ['PCP', 'Líder de produção', 'Gestor'],
        screens: [{ label: 'Painel de capacidade', to: '/capacidade' }],
        tour: '/capacidade',
        blocks: [
          { kind: 'p', text: 'Indicadores da semana (OPs, ocupação média, áreas em sobrecarga e ociosas) e um cartão por área, com uma barra por dia. A carga é o tempo do roteiro das OPs (tempo por peça × quantidade × pessoas na operação, mais a preparação), repartida pelos dias de cada etapa.' },
          {
            kind: 'table', title: 'Cores',
            head: ['Cor', 'Uso do dia'],
            rows: [['Vermelho · distúrbio', 'Acima de 100%'], ['Amarelo · atenção', '80 a 100%'], ['Verde · bem planejado', '50 a 80%'], ['Salmão · ociosidade', 'Abaixo de 50%']],
          },
          { kind: 'rules', items: ['Área sem pessoas com carga aparece como **s/equipe** e conta como sobrecarga.', 'Clique na barra para ver as OPs do dia.'] },
        ],
        related: ['programacao', 'planejar-pedido'],
      },
      {
        id: 'ordens-producao', title: 'Ordens de produção',
        summary: 'Situações da OP e das operações.',
        screens: [{ label: 'Ordens de produção', to: '/ordens' }],
        tour: '/ordens',
        blocks: [
          { kind: 'flow', title: 'Situações da OP', items: ['Aguardando material', 'Planejada', 'Liberada', 'Em produção', 'Inspeção (só montagem)', 'Concluída'] },
          { kind: 'flow', title: 'Situações de cada operação', items: ['Aguardando', 'Disponível', 'Em execução', 'Pausada', 'Concluída'] },
          {
            kind: 'list',
            items: [
              '**OP de injeção**: ao concluir a última operação, as peças boas entram no estoque e o contador do molde é atualizado.',
              '**OP de montagem**: ao concluir a última operação, vai para inspeção. A aprovação dá entrada do produto no estoque.',
              'As operações seguem o roteiro: concluir uma libera a próxima.',
            ],
          },
        ],
        related: ['tablet', 'qualidade'],
      },
      {
        id: 'necessidades', title: 'Necessidades de material',
        summary: 'Saldo, reservas, compras em andamento e falta.',
        roles: ['PCP', 'Compras'],
        screens: [{ label: 'Necessidades', to: '/necessidades' }],
        tour: '/necessidades',
        blocks: [
          { kind: 'p', text: 'Para cada item comprado ou injetado, mostra saldo, reservado para OPs, compras a caminho e a falta. As requisições já nascem ligadas ao pedido e à OP que precisam do material.' },
          { kind: 'p', text: 'O botão de comprar mostra a quantidade que a requisição vai gravar, já arredondada pelo **lote mínimo** e pelo **múltiplo** do cadastro do produto. Item sem esses parâmetros cai na embalagem padrão da unidade. Quando o arredondamento aumenta o pedido, a linha mostra a falta real e a regra aplicada.' },
          { kind: 'note', tone: 'info', text: 'Só produtos ativos entram no planejamento de materiais. Inativo, em criação, serviço, kit virtual e imobilizado ficam de fora.' },
        ],
        related: ['demandas', 'compras', 'camada-estoque'],
      },
      {
        id: 'separacao', title: 'Separação de kits',
        summary: 'Do almoxarifado para o posto.',
        roles: ['Almoxarifado'],
        screens: [{ label: 'Almoxarifado', to: '/estoque' }],
        tour: '/estoque',
        blocks: [
          { kind: 'steps', items: ['OPs com todos os materiais reservados aparecem em Separação de kits.', 'Separe fisicamente e confirme.', 'Os materiais saem do estoque (com os lotes, quando controlados) e a OP fica **Liberada** no tablet do posto.'] },
          { kind: 'rules', items: ['Só OP planejada (com tudo reservado) pode ser separada.', 'A separação pode ser desfeita até a primeira operação começar; os materiais voltam ao estoque como estorno.'] },
        ],
        related: ['camada-estoque'],
      },
      {
        id: 'injecao-montagem', title: 'Injeção e montagem',
        summary: 'Os painéis de acompanhamento dos postos.',
        roles: ['Líder de produção', 'PCP'],
        screens: [{ label: 'Injeção', to: '/injecao' }, { label: 'Montagem', to: '/montagem' }],
        blocks: [
          { kind: 'p', text: 'O **painel das injetoras** mostra por máquina o estado (produzindo, parada, livre ou em manutenção), a OP em produção, o molde, a quantidade e o refugo. Tudo vem do tablet, sem apontamento em papel.' },
          { kind: 'p', text: 'A OP de injeção nasce do **roteiro da peça**: posto, molde, tempo por peça (ciclo ÷ cavidades ativas), preparação e operações seguintes, como a rebarbação. Peça sem roteiro com molde usa os dados antigos do cadastro.' },
          { kind: 'p', text: 'A **matriz de montagem** cruza OPs e etapas do roteiro. A cor de cada célula indica concluída, em execução, parada ou aguardando.' },
        ],
        related: ['tablet'],
      },
      {
        id: 'tablet', title: 'Tablet do operador',
        summary: 'Entrar, escolher o posto, iniciar, pausar, apontar e concluir.',
        roles: ['Operador', 'Líder de produção'],
        screens: [{ label: 'Tablet', to: '/tablet' }],
        tour: '/tablet',
        blocks: [
          {
            kind: 'steps',
            items: [
              'O operador toca no próprio nome e digita o **PIN** de 4 dígitos.',
              'Escolhe o posto: injetora, célula de montagem, almoxarifado, qualidade ou expedição.',
              'Vê somente a fila daquele posto, na ordem definida pelo PCP.',
              '**Iniciar** começa a contar o tempo da operação.',
              '**Apontar** registra peças boas e refugo. Refugo exige motivo.',
              '**Pausar** pede o motivo da parada.',
              '**Concluir** encerra a operação e libera a próxima etapa.',
              '**Chamar líder** abre um chamado que aparece no sino do líder.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'Não dá para iniciar uma operação em máquina com manutenção corretiva aberta.',
              'A quantidade apontada não pode passar do que a etapa anterior produziu (a primeira etapa aceita até 5% acima da OP).',
              'Só conclui quem já apontou peças boas.',
              'Operação marcada com **primeira peça** aceita só 1 peça boa até a qualidade liberar. Quem produziu não libera a própria peça; o botão **Chamar qualidade** avisa no sino.',
              'Desenhos, fichas e instruções marcados como **vai na OP** aparecem em Documentos da OP, na versão com que a OP nasceu.',
              'Na injeção, o tablet mostra o molde, o ciclo e as cavidades ativas cadastrados no ferramental.',
              'Pausa por **Quebra de máquina** abre uma OS corretiva automaticamente e bloqueia a máquina.',
            ],
          },
          { kind: 'table', title: 'Motivos', head: ['Tipo', 'Opções'], rows: [['Parada', 'Setup / troca de molde, Falta de material, Ajuste de processo, Quebra de máquina, Aguardando qualidade, Intervalo / refeição, Falta de operador'], ['Refugo', 'Rebarba excessiva, Bolha / chupagem, Peça incompleta, Risco / mancha, Montagem incorreta']] },
        ],
        related: ['manutencao', 'ordens-producao'],
      },
      {
        id: 'qualidade', title: 'Qualidade: inspeção inicial e final',
        summary: 'Cada OP de montagem com duas inspeções, checklist do produto e não conformidades.',
        roles: ['Qualidade'],
        screens: [{ label: 'Qualidade', to: '/qualidade' }],
        tour: '/qualidade',
        blocks: [
          { kind: 'p', text: 'A tabela traz todas as OPs de montagem: OP, Código, Produto, Qtde, **Inspeção inicial**, **Inspeção final** e Situação. As OPs vêm em três blocos, **Não iniciou**, **Em andamento** (fundo amarelo) e **Concluída** (apagada), e dentro do bloco pela data de início. A busca procura OP, produto, quantidade, inspeção ou situação.' },
          {
            kind: 'table', title: 'Situação de cada inspeção',
            head: ['Situação', 'Quando'],
            rows: [
              ['Pendente', 'Ainda não inspecionada'],
              ['OK', 'Todos os itens do checklist sem ressalva'],
              ['Extraordinária', 'Algum item com ressalva, liberado com motivo (aparece em vermelho)'],
              ['Reprovada', 'Lote recusado: na final abre não conformidade e retrabalho'],
            ],
          },
          {
            kind: 'steps',
            items: [
              'Clique na OP: a ficha mostra o produto, a situação, o período programado e os cartões **Inspeção inicial** e **Inspeção final**, com operador, data e hora, motivo, evidência fotográfica e o checklist.',
              'A **inspeção inicial** é feita com a OP liberada ou em produção. Clique **Registrar inspeção inicial**, marque cada item como **OK** ou **Ressalva** e anexe a foto.',
              'A **inspeção final** abre quando a montagem termina e a OP vai para Inspeção.',
              'Sem ressalva, **Liberar OK**. Com ressalva, **Liberação extraordinária** exige o motivo. **Reprovar** pede, na final, as unidades reprovadas e o defeito.',
              'A final liberada dá entrada do produto no estoque e reserva o lote para as linhas da proposta, que ficam prontas na Expedição.',
            ],
          },
          {
            kind: 'rules',
            items: [
              'O checklist são os **parâmetros de inspeção** do produto, na versão publicada. Produto sem parâmetros usa o checklist padrão: Laterais, Fundo, Acabamento e Etiqueta.',
              'Todos os itens precisam de resposta. Ressalva não libera como OK.',
              'Quem produziu não faz a inspeção final do próprio lote.',
              'A reprovação final abre uma **não conformidade**, cria a etapa **Retrabalho** e devolve a OP para a montagem. A inspeção seguinte substitui a reprovada.',
              'No tablet da qualidade, **Primeiras peças** libera a operação parada na primeira peça, e a inspeção final usa o mesmo checklist do produto.',
            ],
          },
          { kind: 'flow', title: 'Não conformidade', items: ['Aberta', 'Em análise', 'Encerrada'] },
          { kind: 'p', text: 'A não conformidade registra causa e ação corretiva e fica ligada à OP e ao pedido. Chamados de assistência em garantia também abrem não conformidade da OP que produziu o lote.' },
        ],
        related: ['assistencia'],
      },
      {
        id: 'painel', title: 'Painel',
        summary: 'A visão do dia para gestores e líderes.',
        screens: [{ label: 'Painel', to: '/painel' }],
        tour: '/painel',
        blocks: [
          { kind: 'list', items: ['**Indicadores do dia**: pedidos em carteira, riscos, eficiência e materiais críticos.', '**Pedidos por etapa**: clique numa etapa para abrir o fluxo.', '**Injetoras**: estado de cada máquina, atualizado pelo tablet.', '**Pontos de atenção**: atrasos, faltas, paradas, chamados do chão de fábrica e falhas de integração.'] },
        ],
      },
    ],
  },

  {
    id: 'suprimentos', title: 'Suprimentos', icon: IconSuprimentos,
    intro: 'Da necessidade ao recebimento e ao controle de estoque.',
    sections: [
      {
        id: 'demandas', title: 'Demandas',
        summary: 'Uma fila única de pedidos de material, serviço e ativo.',
        roles: ['Compras', 'Almoxarifado', 'Gestor'],
        screens: [{ label: 'Demandas', to: '/demandas' }],
        tour: '/demandas',
        blocks: [
          { kind: 'p', text: 'Toda necessidade da empresa vira uma **demanda**, com origem, responsável, prioridade e data necessária. Ela pode ser de material, serviço ou ativo.' },
          { kind: 'table', title: 'Origens', head: ['Origem', 'Exemplo'], rows: [['OP', 'Componente em falta para produzir'], ['Estoque mínimo', 'Item abaixo do mínimo'], ['Manutenção', 'Peça para uma OS'], ['Assistência', 'Peça sem saldo para um chamado'], ['Projeto', 'Material ou serviço já ligado ao projeto, à categoria e ao mês'], ['Manual', 'Pedido avulso']] },
          { kind: 'flow', items: ['Aberta', 'Em atendimento', 'Atendida ou Cancelada'] },
          {
            kind: 'list', title: 'Os três caminhos',
            items: [
              '**Atender pelo estoque**: se o saldo livre cobre a quantidade, dá baixa na hora, registra a saída e cancela a previsão orçamentária.',
              '**Gerar pedido de compra**: abre a cotação. A previsão já existe desde a demanda e não é duplicada na aprovação.',
              '**Contratar e concluir** (serviço): a contratação acompanha a previsão; a conclusão encerra a execução e o realizado aguarda o pagamento do Omie.',
            ],
          },
          { kind: 'rules', items: ['Item da demanda precisa estar Ativo: em criação, inativo e excluído são recusados.'] },
        ],
        related: ['compras', 'orcamentos'],
      },
      {
        id: 'compras', title: 'Compras',
        summary: 'Cotação, aprovação e recebimento.',
        roles: ['Compras', 'Gestor', 'Almoxarifado'],
        screens: [{ label: 'Compras', to: '/compras' }],
        tour: '/compras',
        blocks: [
          { kind: 'flow', title: 'Pedido de compra', items: ['Aguardando aprovação', 'Aprovado', 'Recebido parcial', 'Recebido', 'ou Cancelado'] },
          {
            kind: 'steps',
            items: [
              'O pedido nasce de uma demanda, com duas cotações (o fornecedor escolhido e uma alternativa).',
              'Antes da aprovação, escolha a cotação: preço e prazo do pedido passam a ser os dela.',
              '**Aprovar** envia ao fornecedor. A previsão orçamentária continua sendo a da demanda, sem segundo lançamento.',
              '**Receber** dá entrada no estoque (criando lote quando o item controla), e conclui a demanda. A conta a pagar fica no Omie; o orçamento continua em previsão até o pagamento.',
              '**Cancelar** devolve a demanda para Aberta.',
            ],
          },
          { kind: 'rules', items: ['Sem saldo na categoria e no mês, a previsão fica retida e o pedido de compra só é aprovado depois que o Gestor libera em Orçamentos.', 'Só item ativo é comprado. Serviço e kit virtual não são comprados como material.', 'Na requisição manual, a quantidade sobe para o lote mínimo e arredonda para o múltiplo do item; a tela avisa antes de criar.'] },
          { kind: 'p', text: 'As colunas de **requisições** guardam o caminho antigo, ainda usado pelo planejamento: Solicitada → Em cotação → Aprovada → Pedido emitido (no Omie) → Recebida.' },
        ],
        related: ['orcamentos'],
      },
      {
        id: 'recebimento', title: 'Recebimento e conferência',
        summary: 'O que chegou, o que entra no saldo e o que fica bloqueado.',
        roles: ['Almoxarifado', 'Compras', 'Gestor'],
        screens: [{ label: 'Recebimento', to: '/recebimento' }],
        tour: '/recebimento',
        blocks: [
          { kind: 'steps', items: ['Escolha o pedido de compra aprovado e clique **Conferir**. O sistema propõe a quantidade em aberto.', 'Informe quanto chegou e o resultado: **Conforme**, **Divergência**, **Avaria** ou **Incompleto**.', 'Fora de Conforme, informe quanto foi aceito e descreva o que encontrou.'] },
          {
            kind: 'rules',
            items: [
              'Só a quantidade **aceita** entra no saldo e atende as demandas do pedido.',
              'O restante fica **Bloqueado**, fora do saldo, até outra pessoa decidir **Aceitar** (entra no saldo) ou **Devolver** (volta a ficar em aberto no pedido), sempre com observação.',
              'Quem recebeu não decide o bloqueio. A decisão é de quem tem **Decidir bloqueio de recebimento**.',
              'Não se recebe mais do que o pedido tem em aberto.',
            ],
          },
          { kind: 'note', tone: 'info', text: 'A NF-e de entrada continua do Omie. A conferência física é do Thalamus.' },
        ],
        related: ['compras', 'almoxarifado'],
      },
      {
        id: 'almoxarifado', title: 'Almoxarifado: saldos e inventário',
        summary: 'Saldo físico, reservado, disponível e ajustes.',
        roles: ['Almoxarifado'],
        screens: [{ label: 'Almoxarifado', to: '/estoque' }],
        blocks: [
          { kind: 'p', text: 'A tabela de saldos mostra, por item, o saldo físico, o reservado para OPs e o disponível. A separação de kits fica na mesma tela.' },
          { kind: 'steps', title: 'Ajuste de inventário', items: ['Informe a quantidade contada e o motivo.', 'A diferença vira movimentação de ajuste (entrada ou saída, respeitando lotes).', 'O ajuste é enviado ao Omie com o motivo.'] },
          { kind: 'rules', items: ['A contagem não pode ser negativa nem menor que o volume reservado para OPs.', 'Contagem igual ao saldo não gera ajuste.'] },
        ],
        related: ['camada-estoque', 'separacao'],
      },
    ],
  },

  {
    id: 'servicos-campo', title: 'Serviços', icon: IconServicos,
    intro: 'Disponibilidade da fábrica e atendimento depois da entrega.',
    sections: [
      {
        id: 'manutencao', title: 'Manutenção',
        summary: 'Corretivas pelo tablet e preventivas do plano.',
        roles: ['Manutenção', 'Líder de produção'],
        screens: [{ label: 'Manutenção', to: '/manutencao' }],
        tour: '/manutencao',
        blocks: [
          { kind: 'flow', items: ['Aberta', 'Em execução', 'Concluída'] },
          { kind: 'list', items: ['**Corretiva**: aberta pela pausa "Quebra de máquina" no tablet ou pela ficha do ativo. A máquina fica bloqueada para produção até a OS ser concluída.', '**Preventiva**: do plano, ou aberta automaticamente quando o ativo do molde atinge o limite de ciclos ou passa de 85% da vida útil. O contador fica no ativo e soma os golpes de cada OP de injeção encerrada (peças boas e refugo ÷ cavidades ativas). Sem o vínculo na ficha do ferramental, essa conta não corre.', '**Orçamento**: toda OS informa custo estimado, categoria e mês. Esses dados criam a previsão; a peça pedida depois segue pela demanda.'] },
          { kind: 'steps', items: ['Abra a OS com custo, categoria e período e clique para iniciar a execução.', 'Se precisar de peça, solicite pela OS (abre uma demanda com a mesma classificação orçamentária).', 'Conclua a OS: o equipamento é liberado para a produção e o pagamento continua aguardando o Omie.'] },
        ],
        related: ['ativos', 'tablet'],
      },
      {
        id: 'assistencia', title: 'Assistência técnica',
        summary: 'Chamados de campo com garantia, peças e cobrança.',
        roles: ['Assistência'],
        screens: [{ label: 'Assistência técnica', to: '/assistencia' }],
        tour: '/assistencia',
        blocks: [
          { kind: 'flow', items: ['Aberta', 'Agendada', 'Em execução', 'Aguardando peça', 'Concluída ou Cancelada'] },
          {
            kind: 'steps',
            items: [
              'Clique em **Novo chamado** e escolha o pedido do cliente. A cobertura vem da garantia aberta na entrega; sem registro, é calculada pela data de expedição.',
              'Dentro da garantia, a Qualidade recebe uma não conformidade da OP que produziu o lote.',
              'Agende o técnico e inicie o atendimento.',
              'Use peças: com saldo, a peça sai do estoque; sem saldo, abre-se uma demanda para Compras e o chamado fica **Aguardando peça**.',
              'Conclua com o laudo. Se o chamado é cobrável, a conclusão envia a cobrança ao Omie para faturar. Em garantia, a cobrança fica zerada.',
            ],
          },
          { kind: 'p', text: 'O bloco de rastreio liga pedido, OP, versão da estrutura, número de série, não conformidade e demandas de peça.' },
        ],
        related: ['qualidade', 'demandas'],
      },
      {
        id: 'garantia', title: 'Garantia',
        summary: 'Nasce na entrega e responde se o chamado é coberto.',
        roles: ['Assistência', 'Comercial', 'Gestor'],
        screens: [{ label: 'Garantia', to: '/garantia' }],
        tour: '/garantia',
        blocks: [
          { kind: 'flow', items: ['Pendente (regra não aprovada)', 'Ativa', 'Vencida, Suspensa ou Encerrada'] },
          { kind: 'p', text: 'A empresa define a **regra de garantia**: prazo em meses e o que cobre. Enquanto a regra não for aprovada, a garantia nasce **Pendente** e a cobertura do chamado é só sugerida. Aprovar a regra ativa as garantias pendentes com o prazo dela.' },
          {
            kind: 'rules',
            items: [
              'A garantia nasce quando a entrega é confirmada na expedição e começa nessa data.',
              'Mudar a regra desfaz a aprovação. A aprovação é de quem tem **Aprovar regra de garantia**.',
              'Suspender e encerrar exigem motivo. Vencida é calculada pela data.',
              'Ao abrir um chamado, a assistência vê a cobertura proposta; a decisão final é do técnico.',
            ],
          },
        ],
        related: ['assistencia', 'expedicao'],
      },
      {
        id: 'locacao', title: 'Contratos de locação',
        summary: 'Da proposta ao retorno do bem, com a condição registrada.',
        roles: ['Comercial', 'Gestor'],
        screens: [{ label: 'Contratos de locação', to: '/locacao' }],
        tour: '/locacao',
        blocks: [
          { kind: 'flow', items: ['Proposta', 'Ativo', 'Atrasado (calculado)', 'Encerrado ou Cancelado'] },
          {
            kind: 'rules',
            items: [
              'A locação nasce como proposta, com cliente e período. Bem, valor, cobrança e condição de pagamento podem vir depois.',
              'Só fica ativa com bem **locável**, operando e fora de outro contrato ativo, com valor, cobrança e condição de pagamento.',
              'Quem propôs não aprova. A aprovação é de quem tem **Aprovar contrato de locação**. Ativar marca o bem como Locado.',
              'O retorno registra a condição. Com avaria, exige descrição e o bem fica Parado até a manutenção.',
              'Proposta cancelada exige motivo; contrato ativo encerra pelo retorno.',
            ],
          },
          { kind: 'note', tone: 'warning', text: 'A cobrança mensal ainda não gera título: o faturamento da locação depende de Finanças e do Omie.' },
        ],
        related: ['patrimonio', 'crm'],
      },
    ],
  },

  {
    id: 'gestao', title: 'Gestão', icon: IconGestao,
    intro: 'Projetos, indicadores e integração.',
    sections: [
      {
        id: 'projetos', title: 'Projetos',
        summary: 'Marcos, demandas, compras e orçamento num só lugar.',
        roles: ['Engenharia', 'Financeiro', 'Gestor'],
        screens: [{ label: 'Projetos', to: '/projetos' }],
        tour: '/projetos',
        blocks: [
          { kind: 'flow', items: ['Planejado', 'Em andamento', 'Concluído ou Cancelado'] },
          { kind: 'p', text: '**Avaliações pedidas pelo Comercial.** A ação Projeto de uma oportunidade não cria o projeto: abre uma solicitação (PRJ-0001, Em análise) que aparece no topo desta tela e em Minhas tarefas da Gestão. Aprovar escolhe o responsável e cria o projeto do tipo Cliente, ligado à oportunidade; recusar exige motivo. Quem pediu não decide. A oportunidade acompanha a situação na lista de ações.' },
          {
            kind: 'steps',
            items: [
              'Clique em **Novo projeto**: tipo (produto novo, molde, melhoria, cliente), responsável, datas e valor.',
              'O tipo cria os marcos padrão. O valor entra no orçamento anual de P&D e cria a previsão rastreável do projeto.',
              'Use **Pedir material** ou **Pedir serviço**: as demandas nascem ligadas ao projeto, com categoria, mês e custo estimado.',
              'Marque os marcos conforme forem concluídos. Quando todos estiverem concluídos, o projeto encerra.',
            ],
          },
          { kind: 'p', text: 'No Gantt, a barra é o prazo, o preenchimento é o avanço físico, a bandeira é o marco e a linha laranja é hoje. Item vinculado a um projeto (aba Projetos do item) exige aprovação técnica para ativar, e o vínculo mostra no item as compras e demandas do projeto.' },
          { kind: 'p', text: 'A ficha do projeto tem a seção **Itens do projeto**, com os itens que apontam para ele, a atividade da EAP de cada vínculo e a situação do cadastro. Clicar abre a página do item.' },
        ],
        related: ['orcamentos', 'demandas', 'midia-projetos'],
      },
      {
        id: 'indicadores', title: 'Indicadores',
        summary: 'Medidas de gestão calculadas dos registros.',
        screens: [{ label: 'Indicadores', to: '/indicadores' }],
        tour: '/indicadores',
        blocks: [
          { kind: 'p', text: 'Entrega no prazo, lead time, refugo, paradas por motivo e produção por recurso. Nada é digitado: tudo sai dos apontamentos, inspeções, expedições e paradas registradas. O indicador **Orçamento consumido** soma apenas o realizado pago confirmado pelo Omie.' },
          { kind: 'p', text: 'A **curva ABC do consumo** mostra quanto valor cada classe representa nos últimos 90 dias, e a tabela ao lado lista os itens que mais consomem valor, com a participação no total e o giro anualizado. A classe é calculada da saída de estoque multiplicada pelo custo, nunca digitada.' },
        ],
        related: ['custo-padrao'],
      },
      {
        id: 'plataforma', title: 'Plataforma e usuário mestre',
        summary: 'Quem abre o tenant e o primeiro administrador.',
        screens: [{ label: 'Plataforma', to: '/plataforma' }],
        tour: '/plataforma',
        blocks: [
          { kind: 'p', text: 'O usuário mestre não pertence a uma empresa e não opera pedidos, estoque ou orçamento. Ele abre o tenant (a organização que usa o ERP) e cadastra o primeiro administrador. As empresas e as chaves do Omie não são dele: são cadastradas dentro do tenant, em Cadastros gerais e em Integração Omie.' },
          { kind: 'p', text: 'Ao cadastrar o tenant, o sistema cria a empresa padrão (a do próprio CNPJ), o perfil Admin com todas as funcionalidades que o código publica e o primeiro usuário. Não copia Financeiro nem Gestor. Entrar no tenant abre a sessão desse administrador.' },
          { kind: 'note', tone: 'warning', text: 'Na prática o sistema tem um tenant só. As empresas não isolam dados: usuários, parceiros, produtos e pessoas são comuns, e cada registro que carrega a empresa segue para o Omie dela.' },
        ],
        related: ['organizacao', 'integracao-omie'],
      },
      {
        id: 'integracao-omie', title: 'Integração Omie',
        summary: 'Chaves do Omie por empresa, histórico de trocas, falhas e reprocessamento.',
        roles: ['Gestor'],
        screens: [{ label: 'Integração Omie', to: '/integracao' }],
        tour: '/integracao',
        blocks: [
          { kind: 'p', text: 'Em **Chaves por empresa**, quem tem **Gerir chaves do Omie** vincula uma chave e um segredo a cada empresa cadastrada. Cada empresa tem no máximo uma chave, e a mesma chave não serve a duas empresas. O registro que carrega a empresa (por exemplo a proposta da Zontec) vai para o Omie da Zontec; o que não carrega empresa usa a empresa padrão. Empresa sem chave, ou inativa, não sincroniza: a troca aparece como **Ignorado**. O segredo é informado e descartado: o sistema guarda só a marca de que existe. Nesta fase a chamada ao Omie é simulada.' },
          { kind: 'p', text: 'Cada troca com o Omie fica registrada com entidade, referência, direção (Omie → Thalamus ou Thalamus → Omie), situação e mensagem. O indicador na barra de módulos mostra quantas falhas estão abertas.' },
          { kind: 'table', head: ['Situação', 'Significado'], rows: [['Sincronizado', 'O outro sistema confirmou'], ['Pendente', 'Enviado, aguardando resposta (por exemplo, a NF-e)'], ['Erro', 'Recusado; a mensagem diz o motivo'], ['Ignorado', 'Não enviado: empresa sem Omie ou fonte oficial pendente']] },
          { kind: 'steps', title: 'Tratar uma falha', items: ['Leia a mensagem (por exemplo, "produto sem NCM").', 'Corrija a origem no Thalamus (no exemplo, a camada fiscal do item).', 'Clique em **Reprocessar**.'] },
          { kind: 'p', text: 'Em **Fonte oficial por entidade**, quem tem **Decidir fonte oficial** escolhe, para cliente, fornecedor, pedido de venda, pedido de compra, produto, categoria financeira, centro de custo e faturamento, se a fonte é o Thalamus ou o Omie e o sentido. Enquanto a fonte estiver **Pendente**, nada daquela entidade sincroniza: a troca aparece como **Ignorado**, com o motivo. Empresa sem Omie usa o Thalamus sozinho.' },
          { kind: 'p', text: 'A tabela **Quem é dono de cada dado** é a regra que evita cadastro em dobro. No fiscal ela é dividida: o **cadastro** do item nasce aqui e vai para o Omie na ativação e a cada vigência que entra; a **apuração** da nota é do Omie. Divergência entre as duas matrizes aparece como erro nesta tela.' },
          { kind: 'p', text: 'O cadastro fiscal do item sincroniza em **mão dupla**: o que o Financeiro muda no Omie volta para o Thalamus, e mudança dos dois lados ao mesmo tempo vira **conflito** a decidir na seção Fiscal da ficha do item. Cada envio e cada retorno ficam registrados aqui.' },
        ],
        related: ['visao-geral', 'matriz-fiscal', 'camada-fiscal'],
      },
    ],
  },

  {
    id: 'financas', title: 'Finanças', icon: IconFinancas,
    intro: 'DRE e orçamento por categoria e setor utilizador. Contas a pagar e a receber estão em estruturação; por enquanto o título, o banco e a contabilidade ficam no Omie.',
    sections: [
      {
        id: 'orcamentos', title: 'Orçamentos',
        summary: 'Orçamento anual por categoria, com responsável, setores utilizadores e executor, e o acompanhamento entre dois meses.',
        roles: ['Financeiro', 'Gestor', 'Compras'],
        screens: [{ label: 'Orçamentos', to: '/orcamentos' }],
        tour: '/orcamentos',
        blocks: [
          { kind: 'p', text: 'A chave do orçamento é **categoria + ano**. A árvore tem três níveis: **grupo** (01 Receita Operacional Bruta, 02 Deduções da Receita, 03 Custos, 04 Despesas Variáveis, 05 Despesas Fixas e 09 Investimentos, o CAPEX), **categoria** e **subcategoria**. O valor do ano é informado na subcategoria, no cadastro, na visão geral ou em Planejamento. A categoria macro só mostra a soma. Um total informado no grupo ou na macro é dividido em partes iguais e cada parte continua editável. Enquanto uma categoria não tem subcategoria, o valor fica nela; a primeira subcategoria herda esse valor. O código é gerado (03.10, 03.01.01) e cada nível segue para o Omie.' },
          { kind: 'p', text: 'O acompanhamento muda de lente sem mudar o valor gravado. Na Visão geral, o período vai **de um mês até outro** do mesmo ano, ao lado da escolha da empresa. A fatia de cada mês segue a distribuição mensal planejada; sem ela, cada mês vale 1/12. Previsão e realizado são os do intervalo. O bloqueio de um lançamento novo compara com o saldo do ano, não com a fatia do mês.' },
          { kind: 'p', text: 'O **Financeiro** informa o valor do ano na aba Categorias, sem motivo, mantém categorias, setores utilizadores e regras e trata o pagamento sem categoria. O **responsável da categoria** vê o saldo excedido. O **executor** vê a nota sem vínculo. O **Admin** vê todas as ações. Clicar na notificação de saldo, fora da justificativa e dos botões, abre a aba Ações. O aviso de limiar chega à pessoa responsável da conta e ao Financeiro, no sino e em Minhas tarefas. Ciente encerra, e o clique no texto abre a categoria. Na Visão geral, Financeiro e Admin veem todas as contas de custo, despesa e investimento, inclusive sem movimento no período. A depreciação entra com o valor dos ativos. Os demais veem só as categorias em que são o responsável. O Financeiro não autoriza a própria exceção de saldo. Inativar uma categoria envia conta_inativa ao Omie; nesta demonstração o envio é simulado.' },
          { kind: 'p', text: 'As categorias são conciliadas com o Omie nos dois sentidos. Criar ou alterar aqui envia na hora. O que o Omie criar ou renomear entra na sincronização, sem duplicar a mesma categoria. O valor do ano continua sendo informado aqui.' },
          { kind: 'p', text: 'A tela **Anual** lê como um DRE. As colunas são o realizado do ano anterior, a participação sobre a receita bruta, o crescimento, o orçamento do ano e a participação do ano. A Receita entra positiva e os demais grupos entram com sinal negativo, porque reduzem o resultado. A linha **Receita Operacional Líquida** é calculada na hora: receita bruta menos deduções. A coluna **Cresc. %** mostra o crescimento sobre o realizado do ano anterior; mudar o percentual recalcula o orçamento da conta. A participação é só leitura. A **meta de faturamento** é o único jeito de aplicar um percentual a todas as contas: ela calcula o crescimento sobre a receita do ano anterior e leva esse percentual a cada conta, cada uma sobre o próprio realizado. Conta sem realizado no ano anterior fica como está.' },
          { kind: 'p', text: 'Na tela **Mensal**, o botão **Repetir sazonalidade** reparte o ano de cada conta pelo peso que cada mês teve no realizado do ano anterior. Conta sem orçamento no ano ou sem realizado no ano anterior fica como está e continua editável mês a mês.' },
          { kind: 'list', title: 'As abas, na ordem', items: ['**Visão geral**: custo, despesa e investimento no período. Quatro números no topo (orçado, realizado, previsão e saldo) e, por conta, orçado, realizado, previsão, desvio e uso, com cor por situação: verde com folga, amarelo a partir de 80% e vermelho acima de 100%. Receita e lucro ficam no DRE. Clicar numa conta abre o gasto de cada **setor utilizador**, com valor e percentual do que foi destinado a ele, mais o cartão **Sem utilizador** para o que não libera demanda. Clicar num setor filtra as origens, listadas da maior para a menor. **Só o que estourou** deixa as contas acima de 100%.', '**Ações**: sem categoria para o Financeiro, sem vínculo para o executor e saldo excedido para o responsável da conta.', '**Categorias**: código, nome, valor, pessoa responsável, valores destinados, setor executor, limiar, ação de saldo negativo e situação. Clicar em valores destinados abre a destinação aos setores. O setor só entra com um valor. A soma não passa do valor da categoria e o restante fica sem utilizador. Subcategoria aparece recuada, com linha guia, sob a categoria-mãe, que só soma. **Nova categoria** abre o formulário. A categoria mãe usa código de dois dígitos, como 06. A conta de depreciação continua no plano para o Omie classificar; o valor vem dos ativos.', '**Planejamento**: monta o ano, inclusive a receita. **Anual** (realizado do ano anterior, participação, crescimento e orçamento), **Mensal** (doze meses) e **CAPEX** (investimentos, fora da receita líquida). A depreciação aparece no anual como valor dos ativos e não se edita. O **assistente de planejamento** lê o realizado do ano anterior e propõe três abordagens: conservadora, média e agressiva. Usar uma delas grava o crescimento de cada conta sobre o próprio realizado, com ritmos diferentes para receita, custo, despesa e investimento. Mercado, internet e atas dessa tela são um dossiê de demonstração: não há consulta externa nem ata gravada.'] },
          { kind: 'p', text: 'O custo realizado é a **nota que chega do Omie**. A ficha da categoria mostra o número da nota e, quando existe, o documento do Thalamus de onde ela veio: compra, projeto, ordem de serviço, demanda, chamado ou OP. Nota sem esse vínculo entra no custo do mesmo jeito e fica na aba Ações para o Financeiro ou o Admin ligarem na mão. Compras, projetos e as demais origens passarão a enviar esse vínculo sozinhas quando esses módulos forem refeitos.' },
          { kind: 'table', head: ['Valor', 'Quando muda'], rows: [['Orçamento informado', 'Valor do ano, no cadastro, na ficha da visão geral ou em Planejamento'], ['Previsão aberta', 'Necessidades de Demandas, OPs, OSs e Projetos no intervalo da lente; baixa ao cancelar ou conforme a nota'], ['Previsão retida', 'Necessidade que deixaria o saldo do ano negativo; fica fora do saldo até o Gestor liberar'], ['Realizado pago', 'Nota do Omie, inclusive parcial e estorno. O vínculo com o documento daqui é outro dado e não muda o valor'], ['Realizado recebido', 'Recebimento do Omie nas categorias de Receita'], ['Saldo', 'Na despesa: fatia do período menos previsão e realizado daquele intervalo. Na Receita: quanto falta vender para a meta. No bloqueio: saldo do ano'], ['Desvio', 'Previsão aberta mais a nota do intervalo, comparados à fatia. O valor aparece num chip verde, amarelo ou vermelho, sem sinal de menos. Na Receita a cor é invertida']] },
          { kind: 'rules', items: ['Ao cruzar o limiar, o sistema registra uma ocorrência e avisa a pessoa responsável da conta e o Financeiro, no sino e em Minhas tarefas. Ciente é dessa pessoa, do Financeiro ou do Admin, e encerra o aviso.', 'Os setores utilizadores se escolhem na aba Categorias, clicando em Valores destinados. O setor só entra com um valor destinado. A soma pode ficar abaixo do valor da categoria: o que falta fica sem utilizador e não libera demanda. A soma não pode passar do valor. Sem setores, a destinação é removida. Categoria com subcategoria não destina: o valor dela é a soma. Receita, dedução e depreciação não recebem utilizador. **Salvar simulação** guarda o plano do ano; **Aplicar simulação** copia esse retrato para o orçamento.', 'Com bloqueio ativo, a necessidade é registrada mas a previsão fica **retida**. Compra e contratação dessa necessidade só seguem depois que o Gestor libera.', 'Liberar aplica a previsão; recusar cancela a previsão retida. Cancelar a origem encerra a exceção.', 'Pagamento sem categoria, com várias categorias ou com erro fica fora do realizado e aparece para o Financeiro. Sem vínculo aparece para o executor da categoria. O Financeiro escolhe a categoria correta e o pagamento é lançado; ou rejeita com justificativa.', 'Lançamentos preservam origem, projeto, setor utilizador e eventos para auditoria e evitam dupla contagem por idempotência. O orçamento acompanha pelo setor utilizador.'] },
          { kind: 'note', tone: 'warning', text: 'O realizado pago e os dados fiscais pertencem ao Omie. Nesta demonstração, pagamentos, parciais e estornos são simulados em memória.' },
        ],
        related: ['dre', 'compras', 'projetos', 'demandas', 'manutencao'],
      },
      {
        id: 'dre', title: 'DRE',
        summary: 'Resultado entre dois meses, com depreciação dos ativos, premiação estimada e a leitura do período.',
        roles: ['Financeiro', 'Gestor'],
        screens: [{ label: 'DRE', to: '/dre' }],
        tour: '/dre',
        blocks: [
          { kind: 'p', text: 'O DRE não grava orçamento. Ele lê as seções já usadas na referência: receita, deduções, custos, despesas variáveis, despesas fixas, EBITDA, premiação, depreciação, não operacionais, lucro e CAPEX fora do resultado. O período vai de um mês até outro do mesmo ano.' },
          { kind: 'p', text: 'Nos cards de Receita, EBITDA e Lucro líquido, o **realizado** é o número em destaque, na cor da situação, e o orçado fica em cima como referência, com o percentual atingido. A tabela traz a mesma comparação por linha.' },
          { kind: 'p', text: 'A **Leitura do período** escreve em frases o que os números dizem: quanto da meta de receita foi recebido, quanto de custos e despesas foi consumido, onde está o EBITDA e o setor que mais recebeu pagamento. Ao lado, os cinco setores com mais realizado pago. Esta leitura substitui a antiga tela Leitura financeira, que repetia o DRE e a Visão geral e não era um indicador de gestão.' },
          { kind: 'p', text: 'A depreciação orçada é linear, pelo valor de aquisição e pela vida útil cadastrados em Ativos. Ela não entra na coluna de realizado, porque ainda não há lançamento de depreciação. A premiação SUPERA orçada é estimada: a nota sai dos mesmos fatos de Indicadores (entrega no prazo e refugo) e o valor é 1% do EBITDA vezes essa nota, quando a nota passa de 80. O salário fica no cargo, em Pessoas, e ainda não entra neste cálculo. IRPJ e o não operacional ficam zerados até a etapa deles. O CAPEX aparece separado e não altera o lucro.' },
          { kind: 'note', tone: 'warning', text: 'Depreciação e premiação desta tela são estimadas na demonstração. O vínculo real com a folha e com a nota oficial do SUPERA ainda não existe. A leitura do período é calculada; não há modelo de inteligência ligado.' },
        ],
        related: ['orcamentos', 'ativos', 'pessoas', 'indicadores'],
      },
      {
        id: 'contas-pagar-receber', title: 'Contas a pagar e a receber',
        summary: 'Abas em estruturação. Serão desenhadas junto com Gestão de contratos e a evolução de Ativos.',
        roles: ['Financeiro', 'Gestor'],
        screens: [{ label: 'Contas a pagar', to: '/contas-pagar' }, { label: 'Contas a receber', to: '/contas-receber' }],
        blocks: [
          { kind: 'p', text: 'As duas abas voltaram ao menu de Finanças para marcar o lugar. Cada uma explica de onde virão os títulos: compra aprovada, contrato e ativo no pagar; venda, contrato e assistência no receber. Cada título vai nascer ligado ao documento de origem e consumir a previsão da categoria.' },
          { kind: 'note', tone: 'info', text: 'Hoje o título, a baixa e o boleto continuam no Omie. O Thalamus lê o pagamento e o recebimento como realizado do orçamento.' },
        ],
        related: ['orcamentos', 'compras', 'ativos'],
      },
    ],
  },

  {
    id: 'referencia', title: 'Referência', icon: BookMarked,
    intro: 'Glossário, situações e solução de problemas.',
    sections: [
      {
        id: 'glossario', title: 'Glossário',
        summary: 'Termos usados no sistema.',
        blocks: [
          {
            kind: 'table',
            head: ['Termo', 'Significado'],
            rows: [
              ['OP', 'Ordem de produção. De injeção (peça) ou de montagem (case). A do Planejamento é gerada à mão, por produto, e pode juntar propostas.'],
              ['Linha em planejamento', 'Um produto de uma proposta em "Em planejamento", ou uma produção sem proposta (estoque, lote piloto, produção assistida).'],
              ['Juntar OP', 'Unir linhas do mesmo produto e da mesma empresa numa OP só.'],
              ['Área de produção', 'Subsetor de produção da Estruturação com as pessoas de Pessoas. A capacidade do dia é pessoas × 8 h.'],
              ['Impedimento', 'Falta material ou falta roteiro: bloqueia a geração da OP até a resolução.'],
              ['Trilha', 'Sequência de fases da oportunidade: Produtos Roboflex ou Soluções Zontec.'],
              ['Discovery', 'Levantamento da necessidade do cliente Zontec: escopo, dor, decisor, prazo e soluções de interesse.'],
              ['Semana verde', 'Semana em que o vendedor cumpriu três dos quatro indicadores da régua do seu perfil.'],
              ['Evidência de esforço', 'Registro da interação com o cliente. Só conta no placar quando está registrada ou validada.'],
              ['Competência', 'Mês de emissão da nota fiscal. É a base do faturamento contra a meta.'],
              ['Dono da conta', 'Vendedor responsável pelo cliente na vigência. O canal que atende o pedido não muda o dono.'],
              ['Estrutura (BOM)', 'Lista de componentes e quantidades de um produto fabricado.'],
              ['Roteiro', 'Sequência de operações de fabricação, com posto, tempo, preparação, equipe, ferramental e instruções. Faz parte da versão.'],
              ['Versão da estrutura', 'Cada alteração controlada da estrutura e do roteiro (A, B, C…), com vigência.'],
              ['ECO', 'Mudança de engenharia: motivo, produtos, impacto, destino do estoque e data de efetividade.'],
              ['Ferramental', 'Ativo imobilizado (tipo 08) com seção de ferramental: molde, gabarito ou dispositivo usado no roteiro. O ativo de manutenção é outro cadastro; o vínculo é opcional.'],
              ['Posto', 'Vaga da fábrica (injetora, célula, almoxarifado, qualidade ou expedição). Tem minutos por dia e custo-hora. O ativo físico aponta para ele.'],
              ['Ativo (patrimônio)', 'Bem físico acompanhado pela manutenção: máquina, molde ou equipamento, com ciclos e preventiva. Não substitui o produto de ferramental nem o posto.'],
              ['Cavidade ativa', 'Cavidade do molde em uso. Cavidade bloqueada não produz e aumenta o tempo por peça.'],
              ['Setup', 'Preparação da máquina ou posto antes do lote; rateada no custo pelo tamanho do lote.'],
              ['Atributo', 'Característica técnica definida na classe e herdada pelos produtos (cor, grau de proteção, peso).'],
              ['Nível de embalagem', 'Unidade, caixa, master ou palete, com quantidade, GTIN, peso e medidas.'],
              ['Versão do registro', 'Contador interno de alterações salvas, usado na auditoria campo a campo.'],
              ['Camada', 'Grupo de dados do produto que só existe para certos tipos (estoque, fiscal…).'],
              ['Versão publicada', 'Retrato do cadastro inteiro do produto (v1, v2…), criado a cada publicação.'],
              ['Revisão do produto', 'Cópia do cadastro ativo em edição. Vale só depois de publicada.'],
              ['PAP', 'Pedido de revisão: a porta de entrada de toda revisão de produto, com origem, escopo, tarefas e a mudança de engenharia ligada.'],
              ['FEFO', 'First expired, first out: consome primeiro o lote que vence antes.'],
              ['Reservado', 'Saldo separado para OPs e ainda não retirado.'],
              ['Disponível', 'Saldo menos reservado.'],
              ['Demanda', 'Necessidade de material, serviço ou ativo, de qualquer origem.'],
              ['Categoria orçamentária', 'Classificação com código, grupo, responsável e situação. A chave do controle é categoria + ano.'],
              ['Setor', 'Equipe na hierarquia da empresa, configurada em Pessoas → Estrutura. No orçamento, é o utilizador ou o executor da categoria.'],
              ['Cargo', 'Catálogo do trabalho: missão, nível, CBO e requisitos. Não forma hierarquia e não concede acesso. A pessoa não guarda o cargo: ele fica na posição que ela ocupa.'],
              ['Posição', 'Vaga que a pessoa ocupa: setor, cargo, posição superior, número de vagas e ocupante atual. A posição superior pode ficar em outro setor. A vaga pode estar livre e já tem cargo.'],
              ['Serviço', 'Cadastro mestre único. Venda, ordem de serviço e roteiro são usos independentes do local e de quem executa. Terceirizado exige datasheet. A média de tempo não é calculada enquanto a fórmula não existir.'],
              ['Previsão orçamentária', 'Custo ainda aberto originado por demanda, OP, OS ou projeto.'],
              ['Realizado pago', 'Nota vinda do Omie. Pode ser parcial ou estornada. O vínculo diz de qual compra, projeto ou ordem ela saiu.'],
              ['Realizado recebido', 'Recebimento vindo do Omie nas categorias de Receita. É o que já entrou rumo à meta de faturamento.'],
              ['Saldo orçamentário', 'Na despesa, orçamento informado menos previsão aberta menos realizado pago: o que ainda pode ser gasto. Na Receita, o quanto ainda falta vender para a meta.'],
              ['Desvio orçamentário', 'Previsão aberta mais realizado pago, comparado ao orçamento informado. Abaixo ainda cabe no planejado; acima passou. Não se lê como prejuízo.'],
              ['Exceção orçamentária', 'Saldo excedido, pagamento do Omie sem categoria, ou nota que entrou no custo ainda sem documento do Thalamus.'],
              ['Subcategoria', 'Terceiro nível da árvore. É aqui que o orçamento do ano é informado. A categoria macro mostra a soma.'],
              ['Ocorrência de alerta', 'Registro de quando uma categoria cruzou o limiar. Chega no sino do responsável e do Financeiro, e se encerra em Ciente.'],
              ['NC', 'Não conformidade: defeito registrado com causa e ação.'],
              ['Inspeção inicial e final', 'As duas inspeções de cada OP de montagem: a inicial quando a produção começa, a final antes da entrada no estoque. O checklist são os parâmetros de inspeção do produto.'],
              ['Liberação extraordinária', 'Inspeção com item em ressalva liberada mesmo assim, com motivo registrado.'],
              ['Embarque (EMB)', 'Conjunto de produtos de uma proposta embalados juntos e coletados pela transportadora. Cada embarque tem a sua nota.'],
              ['Embarque parcial', 'Embarque só com os produtos que já têm saldo. O restante continua em Para embalagem e sai depois.'],
              ['Avanço automático', 'A proposta passa de Em planejamento para Em produção sozinha quando toda linha tem OP ou estoque reservado.'],
              ['NCM / CEST', 'Classificação fiscal da mercadoria / código da substituição tributária.'],
              ['cClassTrib', 'Classe tributária da reforma (IBS/CBS), lançada com vigência.'],
              ['Curva ABC', 'Classificação dos produtos pelo valor consumido: A até 80%, B até 95%, C o restante.'],
              ['DUN-14', 'Código de barras da caixa de embarque.'],
              ['Ex-TIPI', 'Exceção da tabela do IPI dentro de um NCM.'],
              ['Grade', 'Conjunto de variações de um produto, cada uma um produto real.'],
              ['Estruturação', 'Área da Engenharia com os campos do produto (classes e atributos) e o banco de serviços.'],
              ['Banco de serviços', 'Cadastro único de serviços, posicionado por setor › subsetor › etapa › operação; o roteiro do produto escolhe a operação daqui.'],
              ['Tempo padrão / tempo real', 'Segundos por unidade definidos no serviço / média calculada pelas OPs concluídas. Diferença de mais de 10 s é divergência.'],
              ['Matriz fiscal', 'Regras de CFOP, CST e alíquotas por operação, UF e NCM.'],
              ['SPED 0200', 'Registro de produtos do Bloco 0 da EFD ICMS/IPI.'],
              ['EAN / GTIN', 'Código de barras do produto, único no cadastro.'],
              ['Kit virtual', 'Kit não estocado; explode em componentes (produtos e serviços) no pedido.'],
              ['Kit físico', 'Kit montado e estocado como produto próprio.'],
            ],
          },
        ],
      },
      {
        id: 'situacoes', title: 'Situações e cores',
        summary: 'Resumo das situações de cada registro.',
        blocks: [
          { kind: 'table', head: ['Cor', 'Significado geral'], rows: [['Azul claro', 'Concluído, aprovado, ativo ou em dia'], ['Laranja', 'Atenção: em criação, rascunho, pendente, aguardando'], ['Vermelho', 'Problema: bloqueado, atrasado, erro, falta'], ['Cinza', 'Fora de uso: obsoleto, inativo, substituído, excluído'], ['Azul', 'Informação: em andamento, programado']] },
          {
            kind: 'table', title: 'Situações por registro',
            head: ['Registro', 'Situações'],
            rows: [
              ['Produto', 'Em criação ou revisão, Ativo, Inativo (e Excluído)'],
              ['Pedido de revisão (PAP)', 'Em avaliação, Em andamento, Concluído, Recusado'],
              ['Mudança de engenharia', 'Solicitada, Em análise, Implementada, Recusada'],
              ['Versão da estrutura', 'Rascunho, Programada, Vigente, Substituída'],
              ['Pedido de venda (etapa)', 'Entrada, Materiais, Injeção, Montagem, Qualidade, Expedição, Faturado'],
              ['OP', 'Aguardando material, Planejada, Liberada, Em produção, Inspeção, Concluída'],
              ['Demanda', 'Aberta, Em atendimento, Atendida, Cancelada'],
              ['Pedido de compra', 'Aguardando aprovação, Aprovado, Recebido parcial, Recebido, Cancelado'],
              ['Oportunidade', 'Prospecção, Desenvolvimento, Elaboração, Proposta, Conquista, Perdida. Temperatura: Quente, Morno, Frio.'],
              ['Proposta', 'Rascunho, Enviada, Aceita, Recusada, Expirada'],
              ['Chamado de assistência', 'Aberta, Agendada, Em execução, Aguardando peça, Concluída, Cancelada'],
              ['OS de manutenção', 'Aberta, Em execução, Concluída'],
              ['Não conformidade', 'Aberta, Em análise, Encerrada'],
              ['Projeto', 'Planejado, Em andamento, Concluído, Cancelado'],
              ['Lançamento orçamentário', 'Ativo, Parcial, Retido, Liquidado, Cancelado, Estornado'],
              ['Alerta orçamentário', 'Aberto, Ciente, Encerrado'],
              ['Categoria orçamentária', 'Ativa ou Inativa. Inativar também inativa no Omie'],
              ['Exceção orçamentária', 'Pendente, Autorizada, Rejeitada, Resolvida'],
            ],
          },
        ],
      },
      {
        id: 'problemas', title: 'Solução de problemas',
        summary: 'Mensagens comuns e o que fazer.',
        blocks: [
          {
            kind: 'table',
            head: ['Mensagem ou situação', 'Causa', 'O que fazer'],
            rows: [
              ['"… está inativo e não entra em …"', 'O produto foi inativado', 'Veja a justificativa no histórico da aba Ciclo e versões; para voltar a usar, abra uma revisão e publique'],
              ['"… ainda está em criação"', 'O produto nunca foi publicado', 'Resolva o que a aba Ciclo e versões lista e clique em Publicar'],
              ['"… está ativo: abra uma revisão para alterar o cadastro"', 'Produto ativo não é editado direto', 'Clique em Editar na ficha para abrir a revisão'],
              ['"Nenhuma alteração identificada em relação à versão publicada."', 'A revisão é igual à versão publicada', 'Altere algum campo ou descarte a revisão'],
              ['"… não permite estoque negativo"', 'A baixa deixaria o saldo abaixo de zero', 'Confira o saldo, faça o recebimento ou o inventário antes'],
              ['"Produto sem estrutura ou roteiro oficial"', 'Falta versão publicada ou roteiro', 'Abra a revisão, monte a estrutura e o roteiro e publique'],
              ['"Máquina em manutenção corretiva"', 'Há OS corretiva aberta no recurso', 'Aguarde a Manutenção concluir a OS'],
              ['"Aponte as peças boas antes de concluir"', 'Operação sem apontamento', 'Use Apontar no tablet'],
              ['"Quantidade acima do disponível para esta etapa"', 'Apontamento maior que a etapa anterior', 'Confira o apontamento da etapa anterior'],
              ['Previsão retida por falta de saldo', 'O saldo do ano não cobre a necessidade e o bloqueio está ativo', 'O Gestor libera ou recusa em Ações, com justificativa; ou o Financeiro ajusta o orçamento do ano'],
              ['"Somente o Gestor ou o Admin libera lançamento acima do saldo"', 'O Financeiro tentou autorizar a exceção', 'Troque para o perfil Gestor ou Admin'],
              ['Valor na categoria macro', 'A macro tem subcategorias', 'O valor informado nela é dividido entre as subcategorias. O ano também pode ser informado direto na subcategoria'],
              ['"EAN já usado por …"', 'Código de barras repetido', 'Confira se não é o mesmo item cadastrado duas vezes'],
              ['"Desativação bloqueada: …"', 'Há saldo ou documento em aberto', 'Resolva cada pendência listada e tente de novo'],
              ['Botões e campos travados', 'O perfil atual não edita aquela parte', 'A faixa acima do formulário diz quem pode editar'],
              ['Falha no indicador do Omie', 'O Omie recusou uma troca', 'Abra Integração Omie, corrija a origem e reprocesse'],
            ],
          },
        ],
      },
    ],
  },
]

export interface IndexedSection extends ManualSection {
  number: string
  chapter: ManualChapter
  chapterNumber: number
}

export const MANUAL_SECTIONS: IndexedSection[] = MANUAL.flatMap((chapter, chapterIndex) =>
  chapter.sections.map((section, sectionIndex) => ({ ...section, number: `${chapterIndex + 1}.${sectionIndex + 1}`, chapter, chapterNumber: chapterIndex + 1 })))

export const sectionById = (id: string) => MANUAL_SECTIONS.find(section => section.id === id)

/** Texto corrido da seção, usado na busca do manual. */
export function sectionText(section: ManualSection) {
  const parts = [section.summary, ...(section.roles ?? [])]
  for (const block of section.blocks) {
    if (block.kind === 'p' || block.kind === 'note') parts.push(block.text)
    else if (block.kind === 'table') parts.push(...block.rows.map(row => row.join(': ')))
    else if (block.kind === 'flow') parts.push(block.items.join(' → '))
    else parts.push(...block.items)
    if ('title' in block && block.title) parts.push(block.title)
  }
  return [section.title, ...parts].join(' · ').replace(/\*\*/g, '')
}
