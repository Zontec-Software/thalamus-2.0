/** Painel que o passo precisa aberto. `close` volta para a tela. */
export type TourPanel = 'proposal' | 'demand' | 'purchase' | 'technical' | 'project' | 'budget' | 'person' | 'asset' | 'close'

export interface TourStep {
  target?: string
  title: string
  body: string
  panel?: TourPanel
}

const t = (target: string | undefined, title: string, body: string, panel?: TourPanel): TourStep => ({ target: target ? `[data-tour="${target}"]` : undefined, title, body, panel })

export const WELCOME_KEY = 'welcome-areas'

export const WELCOME_TOUR: TourStep[] = [
    t(undefined, 'Bem-vindo ao Thalamus 2.0', 'O sistema se organiza em dez módulos. Cinco formam a cadeia de valor, do primeiro contato ao atendimento depois da entrega. Cinco sustentam essa cadeia: pessoas, patrimônio, finanças, gestão e a administração do sistema.'),
  t('home-blocks', 'A tela inicial é o mapa', 'Cada bloco é um módulo. O clique destaca o bloco e mostra o que cada atalho faz. O atalho abre a tela. O nome apagado é um processo previsto, ainda sem tela.'),
  t('home-producao', 'Operações', 'Aqui ficam o painel, o planejamento, a qualidade e a expedição. Ordens, apontamento, injeção, montagem e manutenção ficam no mapa da área, depois de entrar.'),
  t('home-engenharia', 'Engenharia', 'Estruturação, produtos e revisões ficam neste bloco. Pessoas e patrimônio estão na faixa de apoio, cada um no seu módulo.'),
  t('search', 'Busca', 'De qualquer área, encontre pedidos, OPs, produtos, oportunidades, demandas, projetos, chamados ou pessoas. Produto e pessoa abrem a página do cadastro; o restante abre o detalhe à direita.'),
  t('role', 'Visualizar perfis', 'Só o Admin vê este seletor. Ele mostra como outro perfil enxerga a interface sem trocar a identidade real. Perfis recebem funcionalidades, não apenas módulos.'),
  t('help', 'Guia de cada tela', 'Depois de entrar numa área, cada tela explica a si mesma na primeira visita. Este botão reabre o guia.'),
]

/** Guia do painel que abre à direita ao clicar num pedido. */
export const ORDER_DRAWER_TOUR: TourStep[] = [
  t('drawer-stages', 'Onde o pedido está', 'Esta faixa é a etapa do pedido inteiro, da entrada no Omie até a nota fiscal. Ela anda sozinha. "Injeção" aqui significa que o pedido está nessa fase, não é a lista de ordens.'),
  t('drawer-injection', 'OP de injeção · a peça', 'Cada cartão azul é uma ordem de injeção: a peça plástica (moldura, tampa, bumper) feita na injetora. Quando ela termina, a peça entra no estoque. O selo "OP de injeção" identifica.'),
  t('drawer-assembly', 'OP de montagem · o case', 'O cartão verde é a ordem de montagem: o case que o cliente comprou. Ela junta as peças das OPs de injeção com os componentes comprados. É outra OP, de outro posto.'),
]

/** Chave do guia para a rota: telas com id na URL compartilham um guia. */
export function tourKey(path: string): string {
  if (path.startsWith('/produtos/item/')) return '/produtos/item'
  if (path.startsWith('/produtos/situacao/')) return '/produtos/situacao'
  if (path.startsWith('/revisoes/')) return '/revisoes/pedido'
  if (path.startsWith('/crm/oportunidade/')) return '/crm/oportunidade'
  if (path.startsWith('/pedidos/proposta/')) return '/pedidos/proposta'
  if (path.startsWith('/clientes/') && path.length > '/clientes/'.length) return '/clientes/ficha'
  if (path.startsWith('/postos')) return '/postos'
  if (path.startsWith('/estruturacao/servicos')) return '/estruturacao/servicos'
  if (path.startsWith('/parceiros')) return '/parceiros'
  if (path.startsWith('/pessoas')) return '/pessoas'
  if (path.startsWith('/area/')) return '/area'
  return path
}

export const PAGE_TOURS: Record<string, TourStep[]> = {
  '/area': [
    t('area-modules', 'Módulos da área', 'Cada cartão é um módulo que o seu perfil pode abrir. O nome da área, no topo, traz de volta para este mapa. A seta ao lado troca de área.'),
  ],
  '/': [
    t('home-blocks', 'As duas faixas', 'A cadeia de valor segue o pedido. O apoio sustenta todas as etapas. O clique no bloco mostra o detalhe de cada atalho. O nome apagado ainda não tem tela.'),
    t('home-producao', 'Operações', 'Painel, planejamento, qualidade e expedição. Ordens, apontamento, injeção, montagem e manutenção ficam no mapa da área.'),
    t('home-engenharia', 'Engenharia', 'Estruturação (campos do produto e banco de serviços), Produtos e Revisões. Projetos de P&D abre por aqui.'),
  ],
  '/painel': [
    t('kpis', 'Indicadores do dia', 'Visão rápida de pedidos em carteira, riscos, eficiência e materiais críticos. Os números são calculados a partir das operações reais registradas.'),
    t('stage-strip', 'Pedidos por etapa', 'Quantos pedidos estão em cada fase do processo. Clique em uma etapa para abrir o fluxo completo.'),
    t('machines', 'Situação das injetoras', 'Estado de cada máquina, atualizado pelos apontamentos feitos no tablet: produzindo, parada ou em manutenção.'),
    t('attention', 'Pontos de atenção', 'Exceções que exigem decisão: atrasos, faltas, paradas, chamados do chão de fábrica e falhas de integração.'),
  ],
  '/fluxo': [
    t('flow-board', 'O processo de ponta a ponta', 'Cada coluna é uma etapa, da entrada do pedido ao faturamento. Os cartões avançam sozinhos conforme as áreas registram seu trabalho, sem ninguém precisar mudar o status manualmente.'),
    t('flow-card', 'Detalhe e linha do tempo', 'Clique em um pedido para ver OPs, materiais, compras e a linha do tempo com cada evento: quem fez, quando e em qual módulo.'),
    t('flow-filter', 'Filtros e riscos', 'Filtre por cliente ou mostre apenas pedidos com risco: atraso, falta de material, parada ou retrabalho.'),
  ],
  '/tarefas': [
    t('task-summary', 'O dia em quatro números', 'Para hoje, ações vencidas, demandas abertas e registros devolvidos. A vencida pede retorno primeiro.'),
    t('task-list', 'Fila de trabalho', 'Tudo o que é seu ou do seu perfil, de qualquer área. As abas separam A fazer, Demandas, Concluídas e Ajustes de registro; o filtro de tipo mostra só os tipos presentes. Clique na linha para abrir a origem; Concluir pede a evidência.'),
    t('role', 'Visualização de perfil', 'O Admin pode conferir a interface de outro perfil sem alterar os acessos da pessoa.'),
  ],
  '/pedidos': [
    t('orders-table', 'Um documento por linha', 'Proposta e pedido são a mesma coisa: cada versão enviada é uma linha, com a empresa, que segue de Enviada até Faturada. A busca procura em todas as colunas. Clique para abrir a página da proposta.'),
    t('new-proposal', 'Nova proposta', 'Escolha o cliente e os itens, a data de entrega e o cenário fiscal. A validade é de 7 dias úteis. A proposta já nasce enviada e ganha uma oportunidade na fase Proposta, para contar no funil.'),
  ],
  '/pedidos/proposta': [
    t('prop-header', 'A proposta e o pedido', 'Número, versão e empresa no topo, com o cliente, o vendedor e a oportunidade de origem. Cancelar vale em qualquer etapa e pede o motivo.'),
    t('prop-stages', 'Etapas', 'Clique numa etapa para mudar. Aprovada cria o pedido, Em planejamento manda para Operações e Faturada gera a nota. Voltar pede justificativa de ao menos 3 caracteres.'),
    t('prop-summary', 'Resumo', 'Total, desconto, nota fiscal e entrega prevista. A nota aparece quando a proposta chega em Faturada.'),
    t('prop-items', 'Itens', 'Editar itens gera a versão seguinte, que volta para Enviada; a anterior fica Substituída. Depois de Aprovada, editar cancela o pedido e reabre a oportunidade; depois do planejamento, volte a etapa ou cancele. Com kit virtual, O que o pedido vai receber mostra os componentes e serviços antes do aceite.'),
    t('prop-transport', 'Transporte', 'Espécie e pesos vêm dos itens até alguém mudar. Transportadora e frete ficam editáveis até o cancelamento.'),
  ],
  '/clientes': [
    t('record-list', 'Parceiros', 'A busca procura em todas as colunas, inclusive a empresa. Cadastro incompleto aparece na linha, com o que falta ao passar o mouse.'),
    t('new-record', 'Novo parceiro', 'O CNPJ é consultado sozinho ao completar 14 dígitos e preenche razão social, endereço e segmento. Sem retorno, digite a razão social. A Parceria é a empresa que atende o cliente.'),
  ],
  '/clientes/ficha': [
    t('client-header', 'Ficha do cliente', 'Classe (A, B ou C), segmento e vendedor mudam aqui. O ticket médio é a média das propostas aprovadas com nota fiscal.'),
    t('client-tabs', 'Abas', 'Cadastro com os campos que faltam destacados, padrões de personalização com CNPJ, empresa e responsável, propostas e pedidos na Relação, e o histórico.'),
  ],
  '/produtos': [
    t('product-side', 'As abas do módulo', 'Portfólio, Ações, Estoque e Ferramental ficam na faixa do topo; a classificação e os atributos estão em Estruturação › Campos. Ações reúne o que o seu perfil pode fazer agora: completar e publicar cadastro, estrutura, fiscal, pedido de revisão ou mudança. O número é a quantidade dessas pendências.'),
    t('product-blocks', 'Três situações', 'Em criação ou revisão reúne o produto novo e o ativo com revisão aberta. Ativos são os liberados para uso. Inativos são os fora de linha ou substituídos. Clique num bloco para abrir a lista.'),
  ],
  '/produtos/situacao': [
    t('product-list', 'Lista do bloco', 'Código, descrição, classe, tipo, empresa e, no bloco em revisão, o status. A busca procura em todas as colunas; filtros, colunas, ações em lote e paginação continuam valendo.'),
    t('new-record', 'Um código por produto', 'Novo produto fica no bloco em criação ou revisão. Escolha a empresa e o tipo; o sistema avisa se já existe descrição parecida. O produto só entra em pedido, compra e produção depois de publicado.'),
  ],
  '/produtos/item': [
    t('product-header', 'A ficha do produto', 'Foto, código, tipo, classe, empresa, situação e versão publicada. Com revisão aberta, a ficha mostra a revisão e avisa de onde ela veio.'),
    t('product-cycle', 'Editar, publicar e inativar', 'Editar abre a revisão do produto ativo. Publicar cria a versão seguinte do cadastro inteiro. Inativar pede justificativa. O histórico mostra o antes e o depois de cada publicação.'),
    t('product-kpis', 'Indicadores clicáveis', 'Custo, saldo, lead time, roteiro, onde é usado e mudanças abertas. Cada indicador leva à seção que explica o número. No ferramental, mostram cavidades, ciclo e vida útil.'),
    t('product-layers', 'Seções na faixa do topo', 'Geral, engenharia, logística, comercial, documentos e governança ficam na mesma faixa horizontal do orçamento. Só aparecem as seções que o tipo do produto usa. O número marca o que pede ação.'),
    t('product-attributes', 'Atributos herdados', 'Os atributos vêm da classificação. Os marcados com asterisco são obrigatórios para publicar.'),
  ],
  '/estruturacao/campos': [
    t('structuring-tabs', 'Estruturação', 'Campos organiza o que o produto preenche. Serviços é o banco de operações que os roteiros usam.'),
    t('class-tree', 'Classes em árvore', 'Cada linha mostra a descrição e os atributos da classe. Selecione para ver os produtos, criar filhos e descrever. O que é definido numa classe vale para todas as de baixo.'),
    t('class-attributes', 'Atributos da classe', 'Texto, Número, Seleção ou Booleano. Seleção pede ao menos uma opção. Vincular atributo existente traz para esta classe um atributo de outra.'),
    t('attribute-catalog', 'Todos os atributos', 'A tabela mostra cada atributo com as opções e as classes em que vale. Editar marca e desmarca classes; classe com produto já preenchido não é desmarcada.'),
  ],
  '/produtos/acoes': [
    t('product-actions', 'O que é seu agora', 'Cada linha é uma pendência que o perfil atual pode resolver: publicar, completar um campo, concluir estrutura, tratar fiscal, direcionar pedido de revisão ou conduzir mudança. Quem não tem a funcionalidade não vê a linha. Abra para ir direto ao produto ou ao pedido.'),
  ],
  '/produtos/ferramental': [
    t('tooling-list', 'Moldes e gabaritos', 'Cavidades ativas, ciclo, postos compatíveis, vida útil e dono. O ativo de manutenção é opcional: sem ele, o contador de golpes fica em zero. A barra fica vermelha acima de 85% da vida quando o ativo está vinculado.'),
  ],
  '/ajuda/manual': [
    t('manual-index', 'Manual do sistema', 'Cada capítulo cobre uma área e cada seção explica um processo: passo a passo, regras, quem participa e o atalho para a tela.'),
    t('manual-toc', 'Índice numerado', 'Abra e feche os capítulos e vá direto a uma seção. A seção aberta fica destacada.'),
    t('manual-search', 'Busca', 'Procure qualquer palavra, como “lote”, “garantia” ou “orçamento”. Acentos não importam.'),
  ],
  '/parceiros': [
    t('partner-idea', 'Um cadastro, dois papéis', 'Cliente e fornecedor não são fichas separadas. O parceiro guarda os dados gerais uma vez. Cada papel tem o próprio perfil e a própria situação.'),
    t('new-partner', 'Novo parceiro', 'Escolha Cliente, Fornecedor, Transportadora ou mais de um. O documento repetido é avisado antes de criar outro registro. Sem papel, o cadastro fica em cadastro.', 'close'),
    t('partner-list', 'Perfis depois de abrir', 'Clique em um parceiro para abrir a página dele, com as abas Cadastro, Contatos e endereços, Cliente, Fornecedor e Histórico. A aba Cliente mostra a base de vendas, a classe ABC e os padrões de personalização que a proposta usa. O do fornecedor mostra os recebimentos e o retrato da homologação. Ticket médio e nota não têm fórmula definida, então o número não é publicado.'),
  ],
  '/pessoas': [
    t('people-areas', 'Cinco abas', 'Colaboradores, Admissão e Desligamento cuidam das pessoas. Organograma e Cargos cuidam da estrutura. A pessoa ocupa uma posição. O cargo é o dessa vaga.'),
    t('record-list', 'Quem trabalha aqui', 'Os filtros mostram quem está sem posição, em desligamento ou com a conta bloqueada.', 'close'),
    t('new-record', 'Nova pessoa', 'Nome, setor, uma vaga que já existe, turno e o perfil da Gestão de acesso. O cargo é o dessa vaga. O resto da ficha vem depois. O PIN do tablet é gerado e não fica à mostra.', 'close'),
    t('org-chart', 'Organograma', 'À esquerda, os setores. Cada vaga já tem um cargo, mesmo vazia. A pessoa ocupa a vaga. A chefia é outra vaga e pode ficar em outro setor. Editar muda o cargo, o setor, a chefia e os lugares. Remover tira a vaga livre.', 'close'),
    t('person-file', 'Dados pessoais', 'A foto fica no topo. Sem arquivo, aparecem as iniciais. O resto é uma página só, por seções, com um botão de salvar. Documento, endereço, família e saúde aparecem só para o RH e para a própria pessoa.'),
    t('person-role', 'Vínculo e trajetória', 'A ficha mostra a posição que a pessoa ocupa. O cargo é o dessa vaga e se troca no organograma. O salário é o do cargo. Mudar de posição tem data e não mexe no acesso.'),
    t('person-access', 'A conta, não o catálogo', 'Os perfis são os da Gestão de acesso, por empresa. Eles definem o que a pessoa vê. A conta Google é criada aqui, com o e-mail confirmado, e suspensa na data do desligamento. A senha não aparece.'),
  ],
  '/estruturacao/servicos': [
    t('production-definitions', 'Definições de produção', 'Setores, subsetores e etapas posicionam cada serviço. Nome repetido é recusado sem olhar acento. Remover leva junto o que está abaixo, e serviço em uso bloqueia.'),
    t('service-idea', 'Banco de serviços', 'Um cadastro serve à venda, à ordem de serviço e ao roteiro. O tempo real sai das OPs concluídas.'),
    t('new-record', 'Novo serviço', 'Setor, subsetor, etapa e operação. O sistema avisa serviço parecido. O tempo padrão e os produtos entram depois, na edição.'),
    t('service-table', 'Pendências primeiro', 'Sem instrução, sem tempo padrão e tempo real divergente (mais de 10 s) vêm no topo. A busca entende "sem instrução" e "sem tempo". Colunas acrescenta código, usos, executor, produtos e situação.'),
    t('record-list', 'A lista abre o serviço', 'Clique num serviço para ver avisos, histórico e a instrução. Editar serviço muda a cadeia, o tempo e os produtos; produto retirado pede escolha: excluir dele ou gerar serviço novo.'),
    t('service-instruction', 'Instrução técnica', 'Passos numerados, com imagens. Cada gravação é uma versão nova e chega aos produtos pela versão em rascunho.'),
    t('service-form', 'Cadastro', 'Usos, local, quem executa, preço e cenário fiscal. Terceirizado só grava com o datasheet.'),
    t('service-usage', 'Uso', 'Propostas, demandas e as revisões de roteiro. Alterar abre um rascunho no produto e não troca ordem já criada.'),
  ],
  '/postos': [
    t('post-idea', 'A vaga da fábrica', 'O posto é onde a ordem entra e o que o operador escolhe no tablet. A máquina física continua em Ativos e aponta para este posto.'),
    t('new-post', 'Novo posto', 'Nome, tipo, minutos por dia e custo-hora. Ele já nasce ativo e pode entrar no roteiro, no ferramental e na programação.'),
    t('post-list', 'A lista fica inteira', 'Clique num posto para abrir a ficha por cima da lista. Inativar tira das escolhas novas. Excluir só existe enquanto nada aponta para o posto.'),
    t('post-form', 'A ficha do posto', 'Nome, tipo, minutos e custo-hora ficam nesta janela. Abaixo aparecem os ativos ligados. O vínculo é feito na ficha do ativo. Molde só aceita posto do tipo Injetora.'),
  ],
  '/ativos': [
    t('record-list', 'Ativos e capacidade', 'Cada cartão mostra ciclos, preventiva e OS abertas. Clique abre a ficha, e o guia entra nela agora.', 'close'),
    t('new-record', 'Novo ativo', 'Máquina, molde ou equipamento, com criticidade, limite de ciclos e plano preventivo.', 'close'),
    t('asset-actions', 'Manutenção a partir do ativo', 'Corretiva abre uma OS e bloqueia a máquina para a produção. Preventiva entra no plano. Solicitar peça abre uma demanda de material ligada a este ativo.', 'asset'),
    t('asset-history', 'O que este ativo produz e para', 'Ordens de manutenção, peças do molde, OPs programadas no recurso e as paradas registradas pelo tablet.', 'asset'),
  ],
  '/demandas': [
    t('record-list', 'Uma fila para a empresa inteira', 'A demanda pode nascer de uma OP, do estoque mínimo, da manutenção, da assistência ou de um projeto. Clique na linha para decidir como atender.', 'close'),
    t('new-record', 'Nova demanda', 'Escolha material, serviço ou ativo. A origem define o responsável e já deixa o vínculo preenchido: uma demanda aberta dentro de um projeto nasce ligada a ele.', 'close'),
    t('demand-stock', 'Dá para atender agora?', 'Estoque, reservado para OPs e saldo livre. Se o livre cobre a quantidade, o almoxarifado entrega. Se não cobre, o lead time estima quando a compra chega.', 'demand'),
    t('demand-actions', 'Três caminhos', 'Atender pelo estoque dá baixa e cancela a previsão. Gerar pedido usa a previsão já criada pela demanda, sem duplicá-la. Em serviço, Concluir encerra a execução; o pagamento fica no Omie e o realizado espera a confirmação dele.', 'demand'),
    t('demand-links', 'Origem, categoria e período', 'A origem abre a OP, o chamado ou o projeto. O pedido e o orçamento mostram a categoria, o mês e o saldo que esta demanda consome.', 'demand'),
  ],
  '/crm': [
    t('crm-company', 'Empresa', 'O Painel começa na empresa padrão. Todas as empresas soma as ativas. Funil, temperatura e lista seguem a empresa escolhida.'),
    t('crm-goal', 'Meta é faturamento', 'O realizado vem das notas fiscais do Omie por competência: só nota autorizada, conciliada, sem duplicata nem intercompany e até a data de corte. Cada empresa tem a sua meta, que só vale depois de aprovada por outra pessoa. Definir metas abre os doze meses; mês que já passou fica congelado.'),
    t('crm-solutions', 'Soluções Zontec', 'MRR estimado em aberto, implantação em aberto e MRR contratado. Aparece com Todas as empresas ou Zontec.'),
    t('crm-attention', 'Oportunidades', 'Só as abertas, com a pendência: ação vencida, sem próxima ação, sem responsável ou em dia. Clique na linha para ver status, tempo em aberto, valor e próxima ação.'),
  ],
  '/crm/oportunidades': [
    t('record-list', 'Todas as oportunidades', 'Uma pesquisa só, em qualquer coluna ou situação. Cada linha mostra a descrição do negócio, o ticket, o cliente, a fase e a temperatura. Clique abre um cartão com flag, ticket, CAC e a última atualização. Abrir oportunidade entra na ficha.'),
    t('new-record', 'Nova oportunidade', 'Abre uma conversa com o assistente: conte o negócio por texto ou áudio, e ele acha o cliente, preenche a oportunidade e pergunta só o que faltar. Dá para minimizar a conversa sem perdê-la. Nesta demonstração as respostas são de exemplo.'),
  ],
  '/crm/faturamento': [
    t('crm-billing', 'Faturamento do mês', 'Meta aprovada, realizado, diferença e unidades (MRR, Implantação e Venda avulsa). Conquista contratada é outra conta e não entra aqui.'),
    t('crm-billing-months', 'Competências', 'Cada mês mostra o que foi conciliado. As notas fora do cálculo aparecem com o motivo: cancelada, devolvida, duplicata, intercompany, sem conciliação ou após a data de corte.'),
  ],
  '/crm/canais': [
    t('crm-channels', 'Canais', 'Atendimentos com prazo de resposta, pedidos de marketplace e parceiros. O pedido de canal só se liga a atendimento do mesmo cliente e canal, e o dono da conta não muda.'),
  ],
  '/crm/equipe': [
    t('crm-team', 'Equipe', 'Semana de cada vendedor, evidências para validar ou devolver (com motivo), triagem da carteira (com as pendências da importação do CRM anterior) e a régua por perfil com vigência. Ninguém valida o próprio registro.'),
  ],
  '/crm/oportunidade': [
    t('opp-header', 'Ficha da oportunidade', 'Cliente, vendedor e empresa no topo, com os alertas abertos. Nova proposta monta a proposta com os produtos de interesse; uma segunda proposta vira a versão seguinte. Perder oportunidade pede o motivo e cancela as propostas abertas; ganha ou perdida, a oportunidade fica travada.'),
    t('opp-stages', 'A fase anda com o trabalho', 'Clique numa fase para avançar ou voltar. Conquista não é um clique: a oportunidade só é conquistada quando o cliente aceita a proposta. Na trilha Zontec, depois de Conquistado, Iniciar implantação abre a última fase.'),
    t('opp-discovery', 'Discovery', 'Escopo, dor, decisor e prazo ficam aqui, com as soluções de interesse. Sem o Discovery completo a oportunidade Zontec não passa para Cálculo de custo.'),
    t('opp-mcp', 'Registrar pelo ChatGPT', 'Simulação: o registro vem do ChatGPT por MCP. Repetir a mesma chave não duplica, e uma tarefa existente é concluída em vez de criar outra. O autor aparece como ChatGPT via MCP.'),
    t('opp-kpis', 'Apresentação', 'Temperatura, ticket, MRR, CAC e previsão ficam na apresentação e podem ser editados. O status aceita texto ou o áudio simulado.'),
    t('opp-activities', 'Ações', 'Tarefa, reunião (com pauta), visita, ligação, e-mail, demanda, PAP e projeto no mesmo campo. Demanda vai a Suprimentos com o preço do catálogo e soma no CAC; PAP vai à Engenharia; projeto vira pedido de avaliação para a Gestão. Cada uma aparece com código, prazo e situação.'),
    t('opp-proposals', 'Propostas', 'As propostas da oportunidade ficam aqui, em andamento, aceitas e recusadas. A validade vencida aparece em vermelho para cobrar retorno. A proposta aceita leva ao pedido de venda que ela gerou.', 'close'),
    t('prop-actions', 'Enviar, aceitar ou recusar', 'Enviar mantém a oportunidade em Proposta. Cliente aceitou cria o pedido de venda no Thalamus, com todas as linhas de produto, e a oportunidade fica ganha. Recusar registra o motivo.', 'proposal'),
    t('prop-items', 'Itens, desconto e condições', 'Produtos e serviços na mesma proposta. Em rascunho, quantidade e preço são editáveis e o desconto vai até 15%. Com kit virtual, O que o pedido vai receber mostra os componentes, os serviços e o preço rateado, e o motivo se o aceite for recusado. Pagamento, cenário fiscal, validade e entrega sugerida ficam nas condições, e o transporte vem logo abaixo. A mesma ficha segue como pedido até a nota.', 'proposal'),
  ],
  '/assistencia': [
    t('record-list', 'Chamados de campo', 'Cada linha é um chamado ligado a um pedido. Clique para abrir a ficha com garantia, técnico, peças e cobrança.', 'close'),
    t('new-record', 'Novo chamado', 'Escolha o pedido do cliente. A garantia é calculada pela data de expedição. Dentro da garantia, a Qualidade recebe uma não conformidade da OP que produziu o lote.', 'close'),
    t('tech-actions', 'Do agendamento ao laudo', 'Agende o técnico, inicie o atendimento e conclua com o laudo. Se o chamado é cobrável, a conclusão gera a conta a receber. Em garantia, a cobrança fica zerada.', 'technical'),
    t('tech-parts', 'Peça com ou sem saldo', 'Usar peça com saldo dá baixa no estoque. Sem saldo, o sistema abre uma demanda para Compras e o chamado fica Aguardando peça até a demanda ser atendida.', 'technical'),
    t('tech-trace', 'Rastreio até a OP', 'Pedido, ordem de produção, revisão, número de série, não conformidade e demandas de peça. Cada linha abre o registro de origem.', 'technical'),
  ],
  '/projetos': [
    t('project-requests', 'Avaliações do Comercial', 'Projeto pedido numa oportunidade chega aqui Em análise. Aprovar escolhe o responsável e cria o projeto; recusar pede o motivo. Quem pediu não decide.', 'close'),
    t('project-gantt', 'Portfólio no tempo', 'A barra é o prazo, o preenchimento é o avanço físico, a bandeira é o marco e a linha laranja é hoje. Clique numa linha para abrir o projeto.', 'close'),
    t('record-list', 'O projeto junta tudo', 'Marcos, demandas, compras e orçamento ficam na mesma ficha. O guia entra nela agora.', 'close'),
    t('new-record', 'Novo projeto', 'O tipo escolhido cria os marcos padrão. O valor informado entra no orçamento anual de P&D e cria uma previsão rastreável do projeto.', 'close'),
    t('project-actions', 'Pedir material ou serviço', 'Os dois botões abrem uma demanda já vinculada ao projeto, com categoria, período e custo estimado para o orçamento.', 'project'),
    t('project-milestones', 'Marcos com responsável', 'Marque o marco para concluí-lo. O atraso aparece em vermelho. Quando todos estão concluídos, o projeto encerra. Dá para incluir um marco novo aqui embaixo.', 'project'),
    t('project-costs', 'Orçamento do projeto', 'A previsão mostra custos ainda abertos. O realizado só aparece quando o Omie confirma o pagamento.', 'project'),
  ],
  '/orcamentos': [
    t('budget-tabs', 'Quatro abas, na ordem do trabalho', 'Visão geral acompanha. Ações decide. Categorias define o valor, o responsável e os setores. Planejamento monta o ano. O guia passa por uma de cada vez.', 'close'),
    t('period-scope', 'Período e empresa', 'Escolha o ano e o intervalo de meses.', 'close'),
    t('record-list', 'Visão geral', 'Custo, despesa e investimento no período: orçado, realizado, previsão, desvio e uso, com a cor da situação. Financeiro e Admin veem todas as contas, inclusive sem movimento. Os demais veem só as categorias em que são o responsável. Clique numa conta para ver o valor e o percentual de cada setor utilizador. Clique num setor para filtrar as origens, da maior para a menor.', 'close'),
    t('budget-detail', 'A ficha da conta', 'O realizado é a nota do Omie. A linha diz a compra, o projeto ou a ordem. Sem esse vínculo, a ação aparece para o setor executor.', 'budget'),
    t('budget-actions', 'Ações', 'Sem categoria fica com o Financeiro. Sem vínculo fica com o executor da categoria. Saldo excedido fica com o responsável da conta.', 'close'),
    t('budget-categories', 'Categorias', 'O valor do ano, a pessoa responsável, os setores que usam o valor e o setor que recebe a demanda. Nova categoria abre o formulário. A categoria mãe usa um código de dois dígitos.', 'close'),
    t('budget-split', 'Setores da conta', 'Clique nos valores destinados para abrir a destinação desta conta. Informe o valor ou o percentual de cada setor. A soma não passa do valor da categoria. O que ficar sem utilizador não libera demanda.', 'close'),
    t('budget-plan-modes', 'Planejamento', 'Anual monta o ano sobre o realizado anterior, Mensal reparte pelos meses e CAPEX trata o investimento à parte.', 'close'),
    t('budget-assistant', 'Assistente de planejamento', 'Três abordagens a partir do realizado do ano anterior. Mercado, internet e atas são um dossiê de demonstração: a tela não acessa a web nem arquivo de reunião. Usar uma delas grava o crescimento de cada conta sobre o próprio realizado.', 'close'),
    t('budget-summary', 'Meta de faturamento', 'O realizado do ano anterior e o percentual necessário para a meta. Definir meta aplica esse percentual a todas as contas. A coluna Cresc. % ajusta conta por conta.', 'close'),
    t('budget-seasonality', 'Sazonalidade em um clique', 'No Mensal, este botão reparte o ano de cada conta pelo peso de cada mês no realizado do ano anterior. Conta sem base fica como está.', 'close'),
  ],
  '/dre': [
    t('period-scope', 'Período e empresa', 'Ano, mês inicial e mês final.', 'close'),
    t('dre-cards', 'Realizado em destaque', 'O número grande é o realizado, na cor da situação. O orçado fica em cima, como referência, com o percentual atingido.', 'close'),
    t('dre-statement', 'O demonstrativo', 'Receita, custos, EBITDA e lucro do período, orçado e realizado. O investimento fica separado e não entra no lucro.', 'close'),
    t('dre-reading', 'Leitura do período', 'As frases saem dos mesmos números da tabela: meta de receita, consumo de custos, EBITDA e o setor que mais gastou.', 'close'),
  ],
  '/planejamento': [
    t('planning-tabs', 'Propostas e Fábrica', 'Propostas lista o que precisa virar OP. Fábrica mostra as áreas de produção com as pessoas e o calendário das OPs.'),
    t('planning-table', 'Linhas em planejamento', 'Cada linha é um produto de uma proposta em "Em planejamento", já com pedido e reserva. O planejador gera a OP à mão, um produto por vez. Juntar une a linha à de baixo do mesmo produto e da mesma empresa; separar desfaz. Falta material e Falta roteiro bloqueiam o envio. Clique na linha para ver a estrutura, o tratamento do componente em falta e o roteiro.'),
    t('planning-new', 'Nova produção', 'Produção para estoque, lote piloto ou produção assistida, sem proposta. A quantidade fica editável na tabela até a OP.'),
  ],
  '/planejamento/fabrica': [
    t('factory-areas', 'Áreas de produção', 'Cada área é um subsetor de produção da Estruturação, com as pessoas de Pessoas. A capacidade do dia é pessoas × 8 h. Cada pessoa fica numa área só.'),
    t('factory-calendar', 'Calendário de produção', 'As OPs aparecem na área e nos dias em que cada etapa do roteiro cai. Clique no cartão para ver a OP e mudar início e fim; a mudança entra no histórico.'),
  ],
  '/capacidade': [
    t('capacity-panel', 'Painel de capacidade', 'Um cartão por área com a ocupação dos cinco dias da semana. Vermelho é distúrbio (acima de 100%), amarelo atenção, verde bem planejado e salmão ociosidade. Clique na barra para ver as OPs do dia.'),
  ],
  '/ordens': [
    t('op-filters', 'Filtros por situação', 'Separe as OPs aguardando material, prontas para separação, em produção ou em inspeção.'),
    t('op-table', 'Ordens de produção', 'OPs de injeção produzem peças para o estoque; OPs de montagem produzem o case do pedido. Clique para ver materiais, operações e apontamentos.'),
  ],
  '/necessidades': [
    t('mrp-table', 'Necessidades de materiais', 'Saldo, reservas, compras em andamento e falta de cada item. As requisições já nascem vinculadas ao pedido e à OP que precisam do material.'),
  ],
  '/compras': [
    t('purchase-orders', 'Pedidos de compra', 'Clique num pedido para abrir a ficha: cotação, aprovação e recebimento. O guia entra num pedido agora.', 'close'),
    t('po-flow', 'Aprovar formaliza, receber conclui', 'Aprovar envia o pedido ao fornecedor sem criar outra previsão. Receber o saldo dá entrada no estoque e conclui a demanda. O contas a pagar fica no Omie; o realizado pago só nasce quando ele confirma o pagamento.', 'purchase'),
    t('po-quotes', 'Escolher a cotação', 'Antes da aprovação, escolha o fornecedor. Preço e prazo do pedido passam a ser os da cotação escolhida.', 'purchase'),
    t('po-links', 'Demanda, projeto e categoria', 'A demanda de origem, o projeto e a categoria do mês. Cada linha abre o registro correspondente.', 'purchase'),
    t('purchase-pipeline', 'Requisições do cenário atual', 'O fluxo novo passa por Demandas. Estas colunas guardam as requisições que já estavam no caminho: cotação, aprovação, pedido no Omie e recebimento.', 'close'),
  ],
  '/estoque': [
    t('picking', 'Separação de kits', 'OPs com todos os materiais reservados aparecem aqui para separação. Ao confirmar, a OP é liberada no tablet do posto.'),
    t('stock-table', 'Saldos e inventário', 'Saldo físico, reservado e disponível de cada item. Ajustes de inventário são enviados ao Omie com o motivo registrado.'),
  ],
  '/injecao': [
    t('machine-cards', 'Painel das injetoras', 'Estado, OP em produção, molde, quantidade e refugo por máquina. Tudo é alimentado pelo tablet do operador, sem apontamento em papel.'),
  ],
  '/montagem': [
    t('assembly-matrix', 'Matriz OP × etapa', 'Mostra em que etapa do roteiro cada OP de montagem está. A cor indica se a etapa está concluída, em execução, parada ou aguardando.'),
  ],
  '/qualidade': [
    t('inspections', 'Inspeção inicial e final', 'Toda OP de montagem, em três blocos: não iniciou, em andamento e concluída. Clique na OP para registrar a inspeção com o checklist do produto. Ressalva só libera como extraordinária, com motivo; a final aprovada reserva o lote para a expedição.'),
    t('nc-table', 'Não conformidades', 'A reprovação final abre a não conformidade e o retrabalho. Aqui ficam a causa e a ação corretiva, ligadas à OP e ao pedido.'),
  ],
  '/expedicao': [
    t('shipping-summary', 'Resumo das propostas', 'Coletadas, aguardando coleta e para embalagem. O clique abre a lista com a data e a nota fiscal.'),
    t('shipping-board', 'Saídas da semana', 'Um cartão por proposta no dia da saída. Verde está embalada, amarelo pronta para embalar e vermelho ainda tem produto sem saldo. Abra o cartão para embalar, pesar e registrar a coleta; sem saldo em todos os produtos, o embarque sai parcial e o restante fica para depois.'),
  ],
  '/manutencao': [
    t('maintenance-list', 'Ordens e previsão', 'Corretivas e preventivas mostram custo estimado, categoria e mês. Esses dados criam a previsão orçamentária. A máquina fica bloqueada para produção até a liberação.'),
    t('assets', 'Máquinas e moldes', 'Ativos com contador de ciclos e próxima preventiva.'),
  ],
  '/indicadores': [
    t('kpi-grid', 'Indicadores de gestão', 'Entrega no prazo, lead time, refugo e compras atrasadas saem dos registros operacionais. O orçamento consumido soma somente pagamentos confirmados pelo Omie.'),
  ],
  '/plataforma': [
    t('platform-intro', 'Usuário mestre', 'Esta tela fica fora das empresas. Abra o tenant e o primeiro administrador. O tenant nasce com a empresa padrão e o perfil Admin; as demais empresas e as chaves do Omie são cadastradas dentro dele.'),
  ],
  '/organizacao': [
    t('permissions', 'Perfis por funcionalidade', 'Crie perfis reutilizáveis e marque ações de negócio, como gerir orçamento ou liberar saldo. Atribua vários perfis a uma pessoa; as permissões se somam.'),
  ],
  '/revisoes': [
    t('pap-requests', 'Pedidos de revisão', 'Toda revisão de produto começa aqui. Novo pedido pede origem, título e fim previsto. O pedido fica em avaliação até ser direcionado.'),
    t('pap-records', 'Registros de revisão', 'Pedidos aceitos ficam em andamento até a conclusão; os recusados vão para o fim, com o retorno da recusa.'),
    t('pap-products', 'Produtos em revisão', 'Produtos em criação ou com revisão aberta, com a origem de cada revisão.'),
  ],
  '/revisoes/pedido': [
    t('pap-header', 'O pedido', 'Nome e fim previsto mudam enquanto o pedido está aberto. A origem leva ao documento que pediu a revisão.'),
    t('pap-scope', 'Escopo', 'Escreva o que será revisado ou use Compilar com IA para montar o texto a partir da oportunidade.'),
    t('pap-direct', 'Direcionar', 'Aceitar abre a mudança de engenharia com os produtos do pedido. Recusar exige o retorno da recusa.'),
    t('pap-tasks', 'Tarefas', 'Cada tarefa tem responsável e prazo e aparece em Minhas tarefas dele. Concluir o registro exige a mudança encerrada e as tarefas concluídas.'),
    t('pap-change', 'Mudança ligada', 'Conduza a mudança aqui: abra a revisão de cada produto e implemente para publicar todos juntos.'),
  ],
  '/pd': [
    t('new-record', 'Novo projeto de P&D', 'O projeto nasce com escopo P&D, prioridade e marcos. O item novo ganha código provisório e só entra em venda depois de publicado.'),
    t('record-list', 'Projetos em andamento', 'Clique no projeto para ver marcos, orçamento, resultado e entregáveis.'),
  ],
  '/recebimento': [
    t('record-list', 'O que chega', 'Pedidos de compra aprovados com quantidade em aberto. Conferir propõe a quantidade; informe o que chegou e o resultado da conferência.'),
    t('receiving-blocked', 'Bloqueados', 'O que não foi aceito fica fora do saldo. Outra pessoa decide aceitar ou devolver, sempre com observação.'),
  ],
  '/garantia': [
    t('warranty-policy', 'A regra da empresa', 'Prazo e condições. Sem aprovação, a garantia nasce pendente e a cobertura é só sugerida. Aprovar ativa as pendentes.'),
    t('record-list', 'Garantias abertas na entrega', 'Cada entrega confirmada abre uma garantia. Vencida é calculada pela data; suspender e encerrar exigem motivo.'),
  ],
  '/locacao': [
    t('new-record', 'Nova locação', 'Nasce como proposta, com cliente e período. Bem e condições podem vir depois.'),
    t('record-list', 'Da proposta ao retorno', 'A linha diz o que falta para ativar. Quem propôs não aprova. No retorno, a condição do bem fica registrada; com avaria, o bem fica parado.'),
  ],
  '/pessoas/treinamentos': [
    t('new-record', 'Registrar treinamento', 'Pessoa, treinamento, tipo, realização e validade. Sem realização, fica pendente.'),
    t('record-list', 'Validade à vista', 'Vencido e a vencer em 30 dias aparecem destacados. Por enquanto o treinamento não bloqueia a operação.'),
  ],
  '/patrimonio/movimentacoes': [
    t('record-list', 'Onde o bem está', 'A localização só muda pela movimentação concluída. Quem solicita não aprova; baixa exige motivo.'),
  ],
  '/cadastros': [
    t('record-list', 'Listas compartilhadas', 'Origens, motivos, unidades, moedas e condições de pagamento usados pelos módulos. Inativar tira da escolha sem apagar o histórico.'),
    t('new-record', 'Nova opção', 'Código e descrição não se repetem no mesmo tipo. Na aba Empresas, cadastre Roboflex, Zontec e as demais: uma é a padrão e recebe o que não tem empresa.'),
  ],
  '/integracao': [
    t('sync-table', 'Histórico de integração', 'Cada troca com o Omie fica registrada com direção, resultado e mensagem. Falhas podem ser reprocessadas após a correção. Ignorado é o que não foi enviado porque a empresa não usa o Omie ou a fonte está pendente.'),
    t('integration-keys', 'Uma chave por empresa', 'Cada empresa tem a sua conta Omie. Vincule a chave e o segredo à empresa: a proposta, o pedido e os demais registros dela seguem para o Omie dessa empresa. O segredo é informado e descartado. Empresa sem chave fica só no Thalamus.'),
    t('integration-sources', 'Fonte oficial por entidade', 'Para cada entidade, decida se a fonte é o Thalamus ou o Omie e o sentido da troca. Pendente desliga a sincronização daquela entidade até alguém decidir.'),
    t('integration-rules', 'Quem é dono de cada dado', 'O Thalamus planeja categorias e previsões. O Omie é a fonte do pagamento, do estorno, da nota e dos dados fiscais.'),
  ],
  '/tablet': [
    t('tablet-device', 'O tablet do posto', 'É isso que o operador vê. Telas simples, botões grandes e poucas decisões: entrar, escolher o posto, pegar a tarefa e apontar.'),
    t('tablet-guide', 'Roteiro de demonstração', 'Siga estes passos para experimentar: entre como operador, escolha um posto e inicie, pause ou aponte uma operação.'),
    t('tablet-live', 'Efeito ao vivo na gestão', 'Cada toque no tablet aparece aqui na hora, exatamente como os gestores veem nos painéis.'),
  ],
}
