# Arquitetura do ERP integrado v3

## Princípios

- Uma necessidade nasce como demanda; requisição, cotação e pedido de compra são documentos distintos.
- Produtos têm identidade estável e três situações: Em criação ou revisão, Ativo e Inativo. Cada publicação versiona o cadastro inteiro; a versão publicada vale até a seguinte. A versão de estrutura leva estrutura e roteiro juntos, entra em vigor com a publicação do produto, e a OP congela a versão usada no planejamento.
- Toda revisão de produto ativo começa num pedido de revisão (PAP). O aceite abre a mudança de engenharia (ECO); a revisão de cada produto nasce ligada a ela e só é publicada na implementação.
- Ferramental (molde, gabarito, dispositivo) é item do catálogo (tipo 08). O roteiro aponta para ele; o tempo de injeção é derivado do ciclo e das cavidades ativas, e o contador de golpes vem do ativo da manutenção.
- Atributos técnicos são definidos na classificação e herdados pelos itens; os marcados como eixo de variação alimentam a grade.
- O item tem um núcleo comum e camadas que só existem para os tipos que precisam delas. Módulo novo entra como camada nova, sem mexer no núcleo.
- Tudo o que muda de valor ao longo do tempo é lançado com vigência e histórico, nunca sobrescrito: estrutura, custo-padrão, preço de venda e classe da reforma.
- O cadastro fiscal do item nasce no Thalamus e sincroniza em mão dupla com o Omie; mudança dos dois lados vira conflito decidido por pessoa. A apuração e a nota são do Omie. A matriz fiscal daqui apenas sugere CFOP, CST e alíquotas.
- Marca, linha, categoria e curva ABC são dimensões de análise, separadas da classificação e sem significado no código do item.
- Curva ABC e custo calculado pela estrutura são derivados do movimento, nunca digitados.
- Pessoas internas e parceiros de negócio são cadastros separados. O parceiro é um registro só, como no Omie: Cliente e Fornecedor são papéis, e inativar um não inativa o outro.
- Pessoa, vínculo, cargo, posição e conta são registros diferentes. A pessoa e o vínculo pertencem ao tenant. O cargo descreve o trabalho e não forma hierarquia. A posição é a vaga do setor, com headcount e ocupante. A conta autentica, recebe perfis e usa o PIN. Dado sensível só sai para quem tem a permissão. No mockup a restrição é de tela; a API é que autoriza o campo.
- O catálogo de serviços é um cadastro mestre por empresa. Venda, ordem de serviço e roteiro são usos do mesmo registro, independentes do local e de quem executa. Serviço terceirizado exige datasheet. A mudança no roteiro abre versão nova no produto; a média de tempo não é calculada enquanto a fórmula não existir.
- Projetos agregam marcos, demandas, compras e orçamento; não substituem o PCP.
- Finanças controla o DRE de leitura e o orçamento por setor utilizador. Contas a pagar e a receber estão em estruturação; por enquanto o título, o fiscal, o banco e a contabilidade ficam no Omie.
- Um tenant só na prática. Empresas (Roboflex, Zontec) são cadastro interno em Cadastros gerais, e cada uma tem a sua chave do Omie em Integração Omie; o registro que carrega a empresa segue para o Omie dela. Não há grupo econômico. Veja `docs/multitenancy.md`.
- Orçamento usa categoria + ano como chave. Mês, trimestre e semestre são lentes de acompanhamento, em fatia proporcional. O ledger separa orçamento informado, previsão operacional e realizado pago, cuja fonte é o Omie.
- Tarefas, eventos, permissões e indicadores são derivados da mesma fonte de estado. Permissão é uma funcionalidade de negócio atribuída por perfil; o usuário pode ter vários perfis na empresa e o Admin é imutável.

## Fluxos principais

### Comercial até recebimento

Oportunidade → proposta multilinha, com o preço vigente da tabela padrão → aceite, que explode os kits virtuais em componentes (produtos e serviços; o serviço não gera OP, reserva nem embarque) e cria o pedido de venda no Thalamus, aguardando análise → confirmação, que envia o pedido ao Omie simulado quando a empresa usa o Omie → planejamento → produção → qualidade → expedição → faturamento no Omie → entrega confirmada, que abre a garantia → conta a receber.

A proposta com desconto acima de 15% passa por aprovação de outra pessoa. A enviada vence pela validade, de 7 dias úteis. Proposta e pedido de venda são um documento só na tela (uma ficha, um número, uma etapa que vai de Enviada a Faturada, derivada do pedido); por baixo são dois registros, e `salesDocuments` em `src/domain/enterprise.ts` monta a lista. O cliente guarda padrões de personalização que a linha da proposta escolhe, e a proposta leva cenário fiscal e transporte ao pedido. Nova versão cancela a anterior. O pedido muda linha só com motivo e antes do planejamento; depois disso, o cancelamento passa pelo PCP.

O CRM tem duas trilhas. **Produtos Roboflex** segue Novo contato, Levantamento, Qualificação, Proposta e Ganho (voltar de fase pede motivo), e o aceite gera um pedido com canal e dono da conta. **Soluções Zontec** segue Prospecção, Discovery, Cálculo de custo, Proposta, Demonstração, Conquistado e Implantação; o Discovery é condição para o cálculo de custo, e o aceite leva a Conquistado sem pedido. O aceite de Locação gera o contrato de locação, também sem pedido. A meta é faturamento por competência, lido das notas do Omie (simuladas), e só vale com versão aprovada por outra pessoa. A rotina de esforço (`src/domain/crmEffort.ts`) mede quatro indicadores por perfil (carteira, abertura de contas, canais), de segunda a domingo; evidência em conferência ou devolvida fica fora do placar. Faturamento, carteira, canais e registro via MCP moram em `src/domain/crmRoutine.ts`; a regra de migração do CRM antigo, em `src/domain/crmMigration.ts`. A nova oportunidade nasce numa conversa com um assistente (`src/components/OpportunityChatDock.vue`, montado em `App.vue`, estado em `src/stores/opportunityChat.ts`), simulada no mockup. A entrada pelo WhatsApp Web chega por `postMessage` da extensão do Chrome (`extensao-whatsapp/`); o protocolo, a busca do cliente pelo telefone e a montagem da conversa estão em `src/domain/whatsappContext.ts`.

### Planejamento da produção

A proposta em **Em planejamento** já tem pedido (nasceu no aceite) e entra no Planejamento linha a linha (`src/domain/planning.ts`, telas em `src/views/planning`). O sistema não gera OP sozinho: o planejador reserva o produto acabado da expedição, junta linhas e propostas do mesmo produto e da mesma empresa e gera a OP com início e fim, até a entrega mais próxima. A OP nasce com a estrutura e o roteiro vigentes do produto Ativo, herda o `companyId` da proposta ou do pedido, guarda as linhas que juntou (`planLines`, `salesOrderIds`) e o histórico das datas. Falta material ou falta roteiro bloqueia a geração; o componente comprado em falta vira demanda de compra e o fabricado vira produção para estoque. Cancelar só vale antes da separação e devolve as linhas. A reserva do planejamento entra no saldo reservado do motor (`reservedQty`). Quando toda linha tem OP ou reserva que basta, a proposta avança sozinha de Em planejamento para Em produção, com evento no histórico, e volta se uma OP é cancelada (`syncPlanningStage`).

A **Qualidade** (`src/domain/quality.ts`) faz a inspeção inicial e a final de cada OP de montagem com o checklist dos parâmetros de inspeção do produto (versão publicada; sem parâmetros, o checklist padrão). Ressalva só libera como extraordinária, com motivo; quem produziu não faz a final. A final aprovada dá entrada no estoque e reserva a produção para as linhas da proposta; a reprovada abre NC e retrabalho.

A **Expedição** (`src/domain/shipping.ts`) recebe o pedido com o planejamento completo. A linha fica pronta quando a reserva chega à quantidade. Embalar junta as linhas prontas num embarque (`Dispatch`, EMB), em parcial quando alguma linha ainda não tem saldo; o restante continua em Para embalagem. A primeira embalagem leva a proposta para Expedição e cria a tarefa do vendedor. A coleta baixa o estoque e pede a NF-e ao Omie da empresa; com tudo coletado e faturado, a proposta vai para Faturada. O resumo `SalesOrder.shipment` continua existindo para Comercial, fluxo e garantia. OP só de estoque não abre embarque.

O menu de Operações é Painel, Planejamento, Qualidade e Expedição. Ordens, Necessidades, Fluxo, Injeção, Montagem, Apontamento e Manutenção ficam fora da barra (`bar: false`) e seguem no mapa da área.

A capacidade é por **área de produção**: um subsetor de produção da Estruturação com as pessoas de Pessoas (só vínculo ativo, uma área por pessoa), a 8 h por pessoa e dia. As etapas do roteiro caem na área pelo subsetor do serviço e ocupam de 1 a 2 dias úteis cada, em sequência, na janela da OP. Os recursos antigos (injetoras e células) deixam de alimentar o Planejamento e continuam em Injeção, Montagem e Manutenção. O contrato futuro está em `docs/contrato-backend-planejamento.md`.

### Necessidade até pagamento

Demanda/OP/OS/Projeto → previsão por categoria e mês → compra/execução sem duplicar a previsão → recebimento com conferência (só o aceito entra no saldo; o restante fica bloqueado até outra pessoa decidir) e conta a pagar → nota do Omie entra no realizado. A nota mostra o documento de origem quando ele já veio; sem esse vínculo, o Financeiro liga na mão. Compras, projetos e as outras origens passarão a enviar o vínculo quando forem refeitos. Cancelamento baixa a previsão; estorno reabre o saldo previsto. Eventos externos são idempotentes.

Se o lançamento ultrapassar o saldo e o bloqueio estiver ativo, a previsão entra no ledger como **retida**, fora do saldo, e abre uma exceção. O Gestor ou o Admin libera ou recusa; o Financeiro, que define o orçamento, não autoriza a própria exceção. O Admin também informa orçamento e reclassifica pagamento retido. Compra e contratação da origem esperam a liberação. Pagamentos sem categoria, com múltiplas categorias ou com falha de sincronização ficam na fila até o Financeiro reclassificar, e só então entram no realizado.

A taxonomia tem grupo, categoria e subcategoria. O orçamento do ano é informado na subcategoria, no cadastro ou na visão geral. A categoria macro mostra a soma. Um total informado no grupo ou na macro é dividido em partes iguais e cada parte continua editável. Enquanto a macro não tem filha, o valor fica nela. O bloqueio usa o saldo do ano. Ao cruzar o limiar da fatia em acompanhamento, uma ocorrência de alerta é registrada e chega no sino da pessoa responsável da conta e do Financeiro.

### Pós-venda

Entrega confirmada → garantia (pendente até a regra da empresa ser aprovada) → chamado de assistência com a cobertura proposta → vínculo com cliente, pedido, lote ou serial → agenda → execução → laudo → conta a receber quando cobrável. Peças indisponíveis geram demanda.

Locação: proposta → aprovação de outra pessoa com bem locável disponível, valor, cobrança e condição de pagamento → bem Locado → retorno com a condição registrada (com avaria, o bem fica parado).

### Engenharia, pessoas e patrimônio

- Revisão de estrutura e roteiro: quem elabora não libera nem rejeita; rejeitar exige motivo. Projetos de P&D ficam na Engenharia, com item de código provisório bloqueado para venda.
- Treinamentos: registro e validade, com alerta de vencido e a vencer. Não bloqueiam a operação.
- Patrimônio: a localização do bem só muda por movimentação aprovada por outra pessoa e concluída. Inventário por instalação concilia ou fica pendente até cada divergência ser tratada. Depreciação é só cadastro.
- Cadastros gerais: unidades, moedas, condições de pagamento, origens e motivos usados pelos módulos.
- Fonte oficial por entidade na Integração Omie; pendente bloqueia a sincronização.

### Produção

Pedido confirmado → OP com revisão congelada → reserva → separação → execução no tablet → inspeção → expedição. A separação pode ser desfeita antes do primeiro apontamento. O posto é cadastro da empresa (tipo, minutos por dia e custo-hora). O ativo físico aponta para o posto; o ferramental continua no item.

## Persistência do protótipo

O estado fica no `localStorage`, na chave `thalamus-erp-v66`. Não há banco de dados nem API nesta fase. Restaurar a demonstração recria o seed completo.

Campo novo no estado exige subir a chave. Não há migração: a chave nova nasce do seed, e a antiga é descartada.

## Fronteiras para implementação real

- Um Laravel e um schema por módulo (`thalamus2-<modulo>-api`), um frontend remoto por módulo (`thalamus2-<modulo>-web`) carregado pela casca `thalamus2-core-web`, e o `thalamus2-core-api` com o schema `t2_core` como fonte única de sessão, empresa e permissão. Só os módulos revisados vão para o oficial: Pessoas, Engenharia (Produtos), Comercial (CRM e Parceiros) e Finanças (Orçamento). Este repositório continua como mockup geral. Detalhes em `docs/repositorios-oficiais.md`. Finanças, quando for a vez, é o orçamento em `t2_orcamentos`. O mockup ainda não tem título a pagar nem a receber: as abas existem em estruturação e serão desenhadas com Gestão de contratos e Ativos. Até lá o registro é do Omie, e o Thalamus só lê o pagamento e o recebimento como realizado. Indicadores permanecem leitura sobre os outros.
- Banco relacional com migrações e controle de concorrência.
- Arquivos em armazenamento de objetos, vinculados por metadados. No protótipo, a mídia do item fica no navegador, com limite por arquivo.
- Consulta ao cadastro nacional de GTIN (CCG) para o cruzamento GTIN × NCM. No protótipo é uma tabela fixa.
- Integração Omie assíncrona, idempotente e observável.
- Conta Google por empresa, no mesmo desenho: o domínio fica na conexão, o segredo no cofre e a senha da pessoa nunca volta. No protótipo o Admin SDK é simulado. A criação pede confirmação do e-mail; a suspensão corre na data efetiva do desligamento e a falha fica visível.
- Persistência transacional do ledger orçamentário, com chave única para eventos Omie, trilha imutável e controle de concorrência na categoria/período.
- Autenticação corporativa; PIN do tablet limitado ao contexto do posto.
- Eventos de domínio para tarefas, alertas, integrações e indicadores.
- Isolamento multitenant: toda entidade de negócio terá `tenant_id`; autorização, filas, eventos, auditoria e integrações carregarão o contexto do tenant. Empresas são cadastro interno do tenant, conforme `docs/multitenancy.md`.

A infraestrutura de publicação (ambientes, esteira, banco por schema de módulo e plano de implantação) está em `docs/infraestrutura-deploy.md`.
