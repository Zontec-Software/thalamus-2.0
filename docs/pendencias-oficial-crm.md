# Pendências do oficial: pacote CRM (novembro de 2026)

O mockup recebeu a revisão do pacote "CRM Thalamus 2.0". Esta lista diz o que editar em cada repositório oficial quando a revisão for levada. A regra está em `docs/contrato-backend-crm.md` (seção "Revisão da rotina comercial") e nos testes `src/tests/crm.test.ts` do mockup.

## Situação da etapa 1 (30/11/2026)

A etapa 1 (core, administração, pessoas, finanças e ui) foi levada na branch `mockup-v78-etapa1` de cada repositório, sem pull request. Comercial (etapa 2) e Engenharia (etapa 3) **não foram alterados**. Marcado abaixo com **[etapa 1]** o que já foi entregue.

- Formato único de Minhas tarefas (`ModuleTask` do `thalamus2-ui`): `{ id, source, source_code, entity?, title, type, owner, due_at, status, link, action? }`, com `status` em `Aberta`, `Concluída`, `Entregue` ou `Devolvida` e `action` = `{ label, endpoint }` (a casca faz `POST` sem corpo e recarrega). O módulo declara `tasks: { endpoint: '/api/my-tasks' }` no manifesto. A casca deriva Vencida, Hoje ou A vencer pelo `due_at`, as abas e o contador. Pessoas e Finanças já respondem; Comercial e Engenharia entram nas etapas 2 e 3.

## Situação da etapa 3a (01/12/2026)

A etapa 3a (só a API do Comercial) foi levada na branch `mockup-v78-etapa3-api` do `thalamus2-comercial-api`, sem pull request. O contrato das rotas está em `docs/contrato-rotas.md` daquele repositório; 114 testes de feature e o Pint passam. Marcado abaixo com **[etapa 3a]** o que já foi entregue na API. A tela (`thalamus2-comercial-web`, etapa 3b) **não** foi alterada. Ficaram de fora, por decisão: criar oportunidade por assistente, chat ou WhatsApp; demanda, avaliação de projeto e projeto (escondidos); Google Agenda e Meet (não simulados).

## Situação da etapa 3b (01/12/2026)

A etapa 3b (tela do Comercial) foi levada na branch `comercial-web-empresa-pedidos-e-crm` do `thalamus2-comercial-web`, sem pull request: `vue-tsc`, `npm run build` e 9 testes de domínio passam. Marcado abaixo com **[etapa 3b]** o que já foi entregue na tela. A verificação foi só de compilação e do manifesto; falta conferir no navegador com a casca, o core e a API no ar. Dependem da casca (`thalamus2-core-web`): registrar o remoto (`OFFICIAL_MODULES`) com as rotas novas (`/pedidos`, `/clientes`) para saírem de "Em breve", e juntar `GET /api/my-tasks`. Dependem do `thalamus2-ui` da etapa 1 (branch `ui-estilos-tons-e-tarefas-de-modulo`, `file:../thalamus2-ui`): tons de status, `EmpresaBadge`, `ModuleTask`.

## `thalamus2-core`

- **[etapa 1]** `FunctionalityCatalog.php`: `crm.equipe.consultar`, `crm.evidencia.revisar`, `crm.regua.gerir`, `crm.meta.aprovar` e `crm.carteira.gerir` já estavam no catálogo. Saíram `produtos.homologar.{fiscal,pcp,comercial,tecnica}`, `produtos.excecao_campo_chave.decidir` e `produtos.revisao.liberar`, com migração que as tira dos perfis existentes e incrementa `permission_version`; `produtos.ciclo.gerir` e `produtos.manufatura.gerir` ganharam as descrições do mockup. As funcionalidades de Operações (Painel, Planejamento, Qualidade, Expedição, Ordens de produção) já existem no catálogo.
- **[etapa 1]** Perfil **Supervisão comercial**: no oficial é um perfil do core (o administrador cria; o `DemoProfiles` de desenvolvimento já o traz com `produtos.comercial.gerir` e as cinco do CRM, sem `produtos.homologar.comercial`, que saiu do catálogo). O Gestor recebe as cinco.
- **[etapa 1]** `GET /api/directory?functionality=a,b`: filtra as contas cujos perfis têm alguma das funcionalidades (o Comercial usa `modulo.crm.gerir` para listar vendedores). Funcionalidade desconhecida volta 422 `unknown_functionality`. No oficial não há lista de papéis: o papel do mockup é perfil do core.
- `web/src/navigation.ts`: **[etapa 1]** copiado do mockup (sem `/crm/funil` e `/crm/agenda`; Comercial = Painel, CRM, Pedidos, Clientes; Engenharia = Estruturação, Produtos, Revisões; Operações "Em breve"). O item só abre quando o remoto registra a rota: Pedidos, Clientes, Estruturação e Revisões ficam "Em breve" até as etapas 2 e 3 publicarem as telas. As abas Faturamento, Canais e Equipe já estão no item Painel (`also`).

## `thalamus2-comercial-api`

- **[etapa 3a]** Migrações: `seller_links`, `effort_rules`, `effort_records`, `partner_owners` (vigências), `sale_invoices`, `channel_cases`; colunas novas em `opportunities` (trilha derivada da etapa, soluções, Discovery, início da implantação), `activities` (resumo, participantes, data da interação, registro, referências, anexos, origem, chave de idempotência, próxima ação), `partners` (`commercial_class`), `sales_goals` (versão, quem salvou, quem aprovou, dia de corte), `sales_orders` ou equivalente (canal e dono da conta). Todas com `tenant_id` e `BelongsToTenant`.
- **[etapa 3a]** Etapas e probabilidades das duas trilhas; Discovery como bloqueio de Cálculo de custo; `startImplementation`; aceite por trilha (Soluções → Conquistado sem pedido, Locação → contrato sem pedido, Produtos → um pedido com canal e dono da conta; repetido é idempotente). Hoje o oficial só grava `PropostaAceita` no outbox.
- **[etapa 3a]** Faturamento por competência (`billingForMonth`): classificação e dedupe, "sem conciliação" distinto de zero, meta só da versão aprovada (quem salva não aprova), unidades MRR, Implantação e Venda avulsa. A nota vem do Omie pela integração, que ainda não existe; até lá, a tela fica sem realizado.
- **[etapa 3a]** Esforço: semana segunda a domingo, estados registrada/pendente/validada/devolvida, idempotência por origem, régua com vigência, supervisão que não revisa o próprio registro, visibilidade por escopo (vendedor, equipe, grupo).
- **[etapa 3a]** Carteira: histórico de responsável, triagem, classe comercial. Canais: atendimento, vínculo com pedido (mesmo cliente e canal), dedupe por canal + identificador externo.
- **[etapa 3a]** Registro por MCP (`registerActivityViaMcp`): endpoint idempotente, ator "ChatGPT via MCP". O conector real é externo.
- **[etapa 3a]** Anexos: disco `local` em pasta por empresa, 5 arquivos de 10 MB, formatos da lista do contrato, servidos só com sessão.
- **[etapa 3a]** Listas de Cadastros gerais lidas de Administração (`RegistryLists`, sem opção inventada): origens de oportunidade (Site, Feira, Indicação, Prospecção) e as soluções Zontec. Integrador e Mercado Livre são canais do Comercial, não origem. **[etapa 1]** As listas (Origem de oportunidade, Solução Zontec, motivos...) já existem no `thalamus2-administracao-api` (`GET /api/registry?kind=`, só sessão) e começam vazias; o Comercial passa a ler de lá. As opções em si são cadastradas pela tela.
- **[etapa 3a]** Migração do CRM antigo (`src/domain/crmMigration.ts`; comando `php artisan comercial:migrar-crm arquivo.json --tenant= --empresa=`; a demanda de Levantamento não é criada, vira nota na observação): Desenvolvimento → Levantamento com demanda; Elaboração → proposta em rascunho; o uso Ganho, Perda, Suspensão ou Cancelamento decide o desfecho. Fica como comando de importação, rodado uma vez por empresa.
- **[etapa 3a]** Testes em `tests/Feature` para cada regra acima.

- **[etapa 3a]** **Revisão de novembro de 2026 (protótipo paralelo):** `PRODUCT_STAGES` e `STAGE_PROBABILITY` (Novo contato 10, Levantamento 20, Qualificação 35, Proposta 55, Ganho 100); `moveOpportunity` com motivo obrigatório ao voltar de fase, gravado no histórico; validade da proposta em 7 dias úteis (`addBusinessDays`); colunas `fiscal_scenario` e `transport` (JSON) em `proposals`, `pattern_id` em `proposal_lines`, e `fiscal_scenario`, `transport` e `customizations` no pedido; tabela de padrões de personalização do cliente (`partner_patterns` e `partner_pattern_files`, com `tenant_id`, formatos e limite de 10 MB); `setProposalPattern`, `setProposalTransport` e a regra de não excluir padrão usado em proposta em andamento. A lista de documentos (`salesDocuments`) é leitura derivada: proposta aceita não repete o pedido.
- **[etapa 3a]** **Pedido como no base44, com a decisão do oficial:** o Comercial só leva Enviada para Aprovada (aceite, cria o pedido) e Em planejamento (confirma, `PedidoConfirmado` no outbox); Em produção, Expedição e Faturada vêm de Operações pela rota interna `POST /api/internal/sales-orders/{id}/stage` (`X-Internal-Key`), uma etapa por vez e com justificativa ao voltar; não há nota fiscal nem `invoice_number` (`NF-SIM-` não existe) e o faturado fica nulo sem conciliação. O mockup tem: colunas `sales_stage` e `invoice_number` em `proposals`; canal `Representante`; `moveSalesStage` (qualquer etapa, justificativa ao voltar, Aprovada cria o pedido, Em planejamento confirma, Faturada registra a nota), `cancelSalesDocument` em qualquer etapa (pedido planejado com registro para o PCP), `editProposalItems` (nova versão; aprovada cancela o pedido não planejado e reabre a oportunidade) e transporte, condições e padrão editáveis até o cancelamento. A nota `NF-SIM-` é do mockup: no oficial a nota vem do Omie, e Em produção e Expedição precisam conciliar com Operações antes de serem escolhidas à mão.

## `thalamus2-comercial-web`

- **[etapa 3b]** Tudo desta seção e da "Revisão de telas" abaixo foi levado para a tela, com estas exceções por decisão: o assistente de nova oportunidade (`OpportunityChatDock`, `stores/opportunityChat.ts`, `domain/whatsappContext.ts`), Google Agenda e Meet, demanda, avaliação de projeto, CAC, kit, serviço, margem e prazo de produto, nota fiscal e ticket sem nota. Tours portados mas comentados.
- Copiar de `src/views/crm`: `CrmLayout`, `CrmDashboardView`, `OpportunityListView`, `OpportunityPage`, `ActivityEvidenceModal`, `McpRecordModal`, `EffortWeekCard`, `BillingView`, `ChannelsView`, `TeamView`, `shared.ts`; e `PartnersView.vue` (classe comercial e responsável da carteira).
- **Nova oportunidade (assistente):** o mockup trocou o formulário `NewOpportunityModal` (removido) por um chat com IA (`components/OpportunityChatDock.vue`, `stores/opportunityChat.ts`, `domain/whatsappContext.ts`). Fica de fora do oficial até o assistente existir: manter o formulário atual do `thalamus2-comercial-web` (a cópia do formulário sai do mockup, buscar no histórico do git). Quando o assistente for real, copiar o dock e a store, trocar a conversa de exemplo por chamadas à API e levar a extensão `extensao-whatsapp/` para um repositório próprio.
- **Proposta e pedido como um documento:** copiar `OrdersView.vue`, `OrderDrawer.vue`, `sales/ProposalPage.vue` (rota `/pedidos/proposta/:id`), `clients/ClientListView.vue` e `clients/ClientPage.vue` (rota `/clientes/:id`) e as leituras `SalesStage`, `salesDocuments` e `transportSuggestion` de `src/domain/enterprise.ts`; aba Cliente de `PartnersView.vue` com os padrões de personalização; tons `Em planejamento`, `Expedição` e `Faturada` em `utils/format.ts`.
- Rotas novas: `/crm/faturamento`, `/crm/canais`, `/crm/equipe`.
- Adaptador `web/src/stores/comercial.ts`: ações e estado novos com os nomes da store do mockup (`completeActivity`, `saveDiscovery`, `startImplementation`, `reviewEffort`, `correctEffort`, `saveSellerLink`, `saveEffortRule`, `assignPartnerOwner`, `setCommercialClass`, `createChannelCase`, `answerChannelCase`, `linkChannelOrder`, `registerActivityViaMcp`, `approveSalesGoal`, `crmSellers`).
- Domínio local: `crmEffort.ts`, `crmRoutine.ts` (só leituras que a tela precisa) e `opportunityIsOpen`/`opportunityIsWon` em lugar de comparar com `'Ganho'`.
- Tons de status (`utils/format.ts`): Discovery, Cálculo de custo, Demonstração, Conquistado, Implantação, Conciliada, Parcial, Sem conciliação, Validada, Em conferência, Devolvida, Registrada, Respondido.
- Escondido até haver dono: o que depende de Vendas, Compras, Almoxarifado, Expedição, Projetos e Demandas, como no contrato atual. Agenda do Google, Meet e ChatGPT continuam simulados.
- Manual e guias: copiar as seções do CRM de `src/help/manual.ts` e os passos `/crm/*` de `src/tour/steps.ts`.

## Revisão de telas do protótipo paralelo (novembro de 2026)

A API (`thalamus2-comercial-api`) recebeu o que está marcado **[etapa 3a]** abaixo; o `thalamus2-comercial-web` recebeu a tela na **[etapa 3b]** (ver "Situação da etapa 3b"). Regra em `docs/contrato-backend-crm.md` (seção "Revisão de telas", regras 21 a 26) e `docs/contrato-backend-parceiros.md`; testes em `src/tests/comercialRegras.test.ts`.

### `thalamus2-comercial-api`

- **[etapa 3a]** Coluna `company_id` em `opportunities`, `proposals`, `sales_orders`, `sales_goals` (chave única passa a tenant + empresa + ano) e `partners`; herança cliente → oportunidade → proposta → pedido; o envio ao Omie usa `OmieClient::forSession($companyId)`. A empresa é validada contra o cadastro do módulo Administração (**[etapa 1]** `GET /api/internal/companies/{id}`, resposta `{ valid, reason, company }`).
- **[etapa 3a]** Meta por empresa: `saveSalesGoal` com "todas as empresas" (divisão por mês aberto), meses congelados, `approveSalesGoals` para a lista de empresas.
- Ações externas da oportunidade: demanda com `unit_price` do catálogo de venda (depende de Demandas/Compras oficiais), PAP com título e prazo (**[etapa 3a]** feito: `POST /api/opportunities/{id}/pap` chama `POST /api/internal/revision-requests` da Engenharia e guarda o código; a situação é lida sob demanda com cache de 60 s), `project_requests` com decisão da Gestão (depende de Projetos oficial). Demanda e projeto seguem escondidos até os donos serem oficiais.
- **[etapa 3a]** Regras de ação: pauta obrigatória na reunião, ata com 3 letras na visita, evidência com 3 letras, participantes opcionais, temperatura padrão Morno, origem Site, Feira, Indicação, Prospecção.
- **[etapa 3a]** Proposta: nova proposta na mesma oportunidade vira a versão seguinte (`PROP-<oportunidade>-vN`); entrega e cenário fiscal obrigatórios na criação; justificativa de 3 caracteres ao voltar etapa.
- **[etapa 3a]** Clientes: `createClient` sem consulta obrigatória (PJ salva com a razão social digitada), Parceria = `company_id`, padrões com `cnpj`, `company_name` e `responsible`, classes A, B e C, segmentos novos, `clientRelation` e ticket médio pelas propostas aprovadas com nota.
- `GET /api/my-tasks` consolidado (hoje cada módulo tem as suas tarefas; o consolidado precisa ler as filas de todos os módulos oficiais). **[etapa 1]** Decidido: cada API responde o próprio `GET /api/my-tasks` no formato único e a casca junta. **[etapa 3a]** O do Comercial está na API (ações abertas e recentes, registro devolvido como "Corrigir registro", sem próxima ação, retorno de canal e PAP); demanda e projeto ficam de fora até serem oficiais. A ação "Corrigir" ainda abre a oportunidade pelo link (`action` é nulo).

### `thalamus2-comercial-web`

- Copiar `CrmDashboardView` (seletor Empresa, cartões, funil com selo, temperatura com Ganho, lista com Empresa e linha expandida, diálogo "Meta de <ano>"), `OpportunityPage` (ações novas e linhas externas), `OpportunityListView`, `ActivityEvidenceModal`, `OrdersView`, `sales/ProposalPage.vue`, `components/sales/NewProposalModal.vue`, `clients/ClientListView.vue`, `clients/ClientPage.vue` e `useCompanies` de `views/crm/shared.ts`.
- `CrmPipelineView` e `CrmAgendaView` saíram do mockup: tirar `/crm/funil` e `/crm/agenda` das rotas e do menu.
- Minhas tarefas (`TasksView.vue`) mora na casca (`thalamus2-core-web`): a estrutura nova (cartões, abas, filtro de tipo, tabela) depende do `GET /api/my-tasks`. **[etapa 1]** A tela está na casca; o `thalamus2-comercial-web` só declara `tasks` no manifesto.

### Outros repositórios

- `thalamus2-core-web`: Minhas tarefas e o contador do botão do topo. **[etapa 1]** Entregue. Concluir com evidência e Corrigir registro devolvido (modais do CRM) ainda não existem na casca: a ação genérica é `POST` sem corpo; essas duas abrem a oportunidade pelo link até a etapa 2 decidir o formato.
- `thalamus2-core-api`: nenhuma funcionalidade nova. A decisão da avaliação de projeto usa o acesso de Gestor; quando Projetos for oficial, avaliar uma funcionalidade própria (`projetos.avaliacao.decidir`).

## Outros módulos que leem o CRM

- `thalamus2-pessoas`: papel `Supervisão comercial` na ficha e na criação de conta (`CoreAccounts`). **[etapa 1]** Sem mudança de código: a ficha lista os perfis do core e o `CoreAccounts` passa o perfil escolhido.
- `thalamus2-engenharia`: nada além de `GET /api/sellable-items` já usado.
- `thalamus2-financas`: nada. Faturamento do CRM não é orçamento.
- `thalamus2-ui`: tons de status novos, se o pacote compartilhado tiver o mapa. **[etapa 1]** Entregue (tons do mockup, `style.css` sincronizado, `EmpresaBadge`, `useCompanies` e o tipo `ModuleTask`).

## Decisões em aberto (sem número aprovado, a API não inventa)

- Meta de parceiros ativos tratados do perfil de canais ("A calibrar") e a régua de cobertura por classe comercial.
- Valores de partida da régua de cada perfil: sugestão do pacote, a confirmar com a gestão.
- Perfil Paraguai do pacote: fora desta entrega; a Zontec usa a trilha Soluções dentro da própria empresa.
