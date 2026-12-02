# Contrato futuro do backend — Produtos

Este documento registra o schema `t2_engenharia` do `thalamus2-engenharia-api` (frontend `thalamus2-engenharia-web`). Login, empresa e permissão ficam no schema `t2_core`. O mockup continua sendo a referência funcional (`src/domain/catalog.ts`, `catalogExtensions.ts`, `engineering.ts`, `productRecord.ts` e `revisions.ts`). Todo registro tem `tenant_id`, conforme `docs/multitenancy.md`; o produto também carrega `company_id`, que decide para qual Omie ele vai.

O modelo do produto é o do Base44: três situações (**Em criação ou revisão**, **Ativo**, **Inativo**) e cada publicação versiona o **cadastro inteiro**. A seção "Entrega oficial" descreve o que está no ar hoje, ainda no modelo antigo; a seção "Migração do oficial" lista o que muda lá.

## Recursos

- `items`: núcleo do item (código sequencial imutável por tenant, descrição, tipo com os códigos do Omie `00|01|02|03|04|06|07|08`, unidade base, classe, `company_id`, situação `Em criação ou revisão|Ativo|Inativo`, `published_version`, versão do registro para concorrência otimista).
- `item-drafts`: a revisão aberta de um item ativo ou inativo. Guarda a cópia inteira do cadastro (núcleo, camadas, atributos, preços, códigos de barras, parâmetros de inspeção), a origem da revisão (`PAP` ou `ECO` com o código) e quem abriu. Um rascunho por item.
- `item-history`: uma linha por publicação ou inativação: versão, autor, data/hora e a lista de eventos `{label, before, after}` (o que mudou em relação à versão anterior, a origem da revisão e a justificativa da inativação).
- `item-layers`: uma linha por camada que o tipo usa (estoque, suprimentos, unidades, manufatura, ferramental, comercial, fiscal, mídia, projetos), com JSON validado por camada ou tabelas próprias, à escolha da implementação.
- Campos novos: peso líquido e peso bruto (kg), altura, largura e profundidade (cm); categoria de orçamento (9 opções) e patrimoniado (bloco Suprimentos); origem fiscal (9 opções, `0` a `8`); local de entrada (3 opções) e seriável (roteiro).
- `item-inspection-steps`: passos de inspeção com texto e imagens (metadados do arquivo em armazenamento de objetos), na ordem.
- `item-classes`: árvore livre de classificação, nome único por nível no tenant, com descrição opcional.
- `class-attributes`: definição do atributo no nó (`key` igual ao rótulo, tipo `Texto|Número|Lista|Booleano`, opções, unidade, obrigatório, eixo de variação). Herdado pelos nós filhos. A tela chama `Lista` de "Seleção". A mesma definição pode estar em várias classes.
- `item-attribute-values`: valor por item e chave. A chave precisa existir na classe do item ou acima.
- `product-revisions`: versão A, B, C… da estrutura e do roteiro, com situação (`Rascunho|Programada|Liberada|Substituída`), vigência, linhas (componente, quantidade, perda), **serviços do kit** (só no kit virtual: serviço do banco de serviços e quantidade) e o **roteiro da versão**. Pode apontar para uma mudança de engenharia. O rascunho é liberado junto com a publicação do produto.
- `revision-route-steps`: sequência, nome, posto, minutos por unidade, preparação, equipe, ferramental (`tool_item_id`), primeira peça, instruções, serviço do banco (`service_id`) e versão da instrução gravada.
- `item-tooling`: dados do item `08` (tipo, cavidades nominais e ativas, ciclo, peso do golpe, postos compatíveis, vida útil, valor, dono `Roboflex|Cliente`, nome do cliente, ativo de manutenção vinculado).
- `item-packaging-levels`: nível (`Unidade|Caixa|Master|Palete`), unidades, item de embalagem, GTIN, peso e medidas.
- `revision-requests` (PAP): código `PAP-0001` sequencial por tenant, título, origem (`Ordem de produção|Oportunidade comercial|Projeto de gestão|Criação direta da área`), documento de origem, oportunidade, produtos indicados, solicitante, criação, fim previsto, escopo, situação (`Em avaliação|Em andamento|Concluído|Recusado`), retorno da recusa, mudança ligada, decisão, conclusão e histórico.
- `revision-request-tasks`: descrição, responsável (conta do core, com o nome copiado), início, fim e situação (`Em andamento|Concluído`).
- `engineering-changes`: ECO com título, motivo, prioridade, etapa (`Solicitada|Em análise|Implementada|Recusada`), itens, destino do estoque, data de efetividade, PAP e oportunidade de origem, implementação e histórico.
- `item-fiscal-sync`: situação (`Sincronizado|Enviar ao Omie|Conflito`), data, autor e o retrato remoto (NCM, CEST, origem, Ex-TIPI, cClassTrib) quando há conflito.
- `item-media`: metadados do arquivo em armazenamento de objetos, tipo, ordem, principal, versão da estrutura a que pertence e marca "vai na OP".
- `item-audits`: campo, valor anterior, novo valor, motivo, autor, data/hora e tenant. Mudança vinda do Omie usa o ator `Omie`.

## Endpoints mínimos

- `GET /api/items` com busca, filtros, ordenação e paginação; `GET /api/items/summary` (contagem dos três blocos); `POST /api/items` (com `company_id`); `PATCH /api/items/{id}/layers/{layer}` com `version` para concorrência. Em item ativo ou inativo, a gravação vai para o rascunho e é recusada sem revisão aberta.
- `POST /api/items/{id}/revision` (abre a revisão copiando a versão publicada e, quando o tipo tem estrutura, o rascunho da estrutura), `DELETE /api/items/{id}/revision` (descarta), `POST /api/items/{id}/publish` (com `valid_from` para a estrutura), `POST /api/items/{id}/inactivate` (com `justification`), `GET /api/items/{id}/history`.
- `GET|POST|PATCH|DELETE /api/item-classes` e `PUT|DELETE /api/item-classes/{id}/attributes/{key}`; `GET /api/attributes`, `PUT /api/attributes/{key}`, `DELETE /api/attributes/{key}`; `PUT /api/items/{id}/attributes`.
- `PUT /api/items/{id}/supplies`, `PUT /api/items/{id}/routing-entry`, `PUT /api/items/{id}/inspection-steps` (multipart para as imagens) e `GET /api/items/{id}/inspection-parameters` (leitura para a Qualidade, só da versão publicada).
- `PATCH /api/revisions/{id}/lines`, `PUT|DELETE /api/revisions/{id}/kit-services/{service_id}` (quantidade; só kit virtual), `PUT|DELETE /api/revisions/{id}/steps/{step_id}`, `POST /api/revisions/{id}/steps/move`, `POST /api/revisions/{id}/steps/copy-from/{item_id}`, `GET /api/revisions/{id}/diff?base={revision_id}`.
- `PUT /api/items/{id}/tooling`, `PUT /api/items/{id}/packaging`, `GET /api/items/{id}/cost?lot=200`.
- `GET|POST /api/revision-requests`, `PATCH /api/revision-requests/{id}`, `POST /api/revision-requests/{id}/direct` (`decision: Aceitar|Recusar`, `feedback`), `POST /api/revision-requests/{id}/conclude`, `POST /api/revision-requests/{id}/compile-scope`, `PUT|DELETE /api/revision-requests/{id}/tasks/{task_id}`, `POST /api/revision-requests/{id}/tasks/{task_id}/status`.
- `GET /api/engineering-changes`, `PATCH /api/engineering-changes/{id}`, `POST /api/engineering-changes/{id}/items/{item_id}/revision`, `POST /api/engineering-changes/{id}/stage`. A ECO nasce pelo aceite do PAP.
- `POST /api/items/{id}/fiscal/push`, `POST /api/items/{id}/fiscal/resolve` (`keep: Thalamus|Omie`), `POST /api/integrations/omie/product-events`.
- `GET /api/sellable-items?q=` e `GET /api/sellable-items/{id}`: leitura para outros módulos, só com sessão. Devolve `id`, `code`, `description`, `unit`, `price`, `company_id`, `nature` e `components` da **versão publicada** dos produtos Ativos vendáveis; 404 para item fora dessa condição. `components` é `[]` fora do kit virtual; no kit, é a estrutura vigente, cada linha `{id, code, description, unit, quantity, price, active, is_service}`: produto com o preço vigente da tabela padrão e `is_service` falso; serviço do banco de serviços com o preço do banco, `active` = serviço Ativo e não excluído e `is_service` verdadeiro. Preço ausente sai `null`, nunca inventado.

Todo request mutável exige validação explícita e usa o tenant da sessão; `tenant_id` nunca vem do corpo. A empresa do produto é escolhida na criação entre as empresas ativas do tenant e validada no servidor.

## Regras transacionais

1. **Ciclo.** O item nasce Em criação ou revisão e vira Ativo na primeira publicação (`published_version = 1`). Em Ativo ou Inativo, editar exige abrir a revisão; a versão publicada continua valendo para venda, compra e produção até a publicação seguinte. Só produto Ativo entra em estrutura nova, proposta, pedido, compra, demanda e produção.
2. **Publicar** é de quem tem `produtos.ciclo.gerir`, sem segundo aprovador. Exige os obrigatórios do tipo e ao menos uma diferença em relação à versão publicada; sem diferença, recusa com "Nenhuma alteração identificada em relação à versão publicada.". Aplica o rascunho, incrementa `published_version`, grava o histórico com antes e depois, libera o rascunho da estrutura com a vigência informada e, na primeira publicação ou com mudança fiscal, marca `Enviar ao Omie`. Tudo na mesma transação.
3. **Obrigatórios por tipo** (blocos travados não são exigidos nem editados): descrição, unidade, classe e empresa sempre; NCM e origem, e CEST quando o NCM tem ST; peso líquido, peso bruto (≥ líquido) e medidas só em `04`; categoria de orçamento em `00`, `01`, `02`, `06`, `07` e `08`; preço vigente na tabela padrão só em `04`; estrutura em `03`, `04` e `06`, e roteiro em `04` estocado; atributos obrigatórios da classe. Travas: `03` (peso, suprimentos, comercial), `04` (suprimentos), `06` (peso, comercial), demais (peso, comercial, estrutura, roteiro).
4. **Tipo** não muda depois da primeira publicação.
5. **Inativar** é de quem tem `produtos.ciclo.gerir`, só de produto Ativo sem revisão aberta, com justificativa no histórico e sem versão nova. O que já está aberto (estoque, ordens, pedidos) segue. Publicar uma revisão de produto Inativo o devolve a Ativo.
6. **Exclusão:** física para item nunca publicado (ou inativo) sem uso; lógica quando já foi usado; recusada em Ativo ou com revisão aberta. Restaurar é do Gestor.
7. **PAP.** Nasce Em avaliação com título, fim previsto (não no passado) e documento de origem (`Direto do sistema` na criação direta). Aceitar abre a ECO com os produtos indicados mais os da oportunidade; recusar exige o retorno. Tarefas só depois do aceite, com responsável e fim depois do início. Concluir exige a ECO Implementada ou Recusada e todas as tarefas concluídas; não há volta. Criar e cuidar das tarefas exige `produtos.manufatura.gerir`; direcionar e concluir, `produtos.ciclo.gerir`. O PAP pedido no CRM entra aqui com a origem "Oportunidade comercial".
8. **ECO.** Solicitada → Em análise → Implementada, ou Recusada. A revisão de cada produto é aberta na ECO (só Em análise) e leva a origem. Implementar exige `produtos.ciclo.gerir` e uma revisão com alteração para cada produto, e publica todas na mesma transação. Recusar exige motivo e descarta as revisões ligadas. Revisão ligada a uma ECO não é publicada pela ficha.
9. Só existe um rascunho de estrutura por item. Operação com molde exige posto compatível; o tempo por peça é ciclo ÷ cavidades ativas ÷ 60. A mudança do molde é feita numa revisão do item `08` e, ao publicar, recalcula as operações que o usam nas versões vigentes e nos rascunhos. OPs abertas mantêm o tempo congelado.
10. Atributo com valor em algum item não pode ser removido, nem desvinculado da classe desse item. Eixo de variação é fixo na variante e só existe em `Lista`. `Lista` exige ao menos uma opção; `Booleano` aceita `Sim` ou `Não`.
11. Operação de roteiro com serviço do banco exige serviço de produção ativo com tempo padrão. **Kit virtual com serviço:** só o kit virtual recebe serviço na composição (produto fabricado leva o serviço no roteiro); o serviço precisa estar Ativo, não excluído e liberado para venda (`sellable`), com quantidade maior que zero. Os serviços do kit entram no diff da revisão e no histórico ("Serviços do kit") e só valem depois da publicação. A versão continua exigindo ao menos um produto na estrutura. O Comercial explode o kit no aceite (ver `docs/contrato-backend-crm.md`, regras 27 a 30); serviço sem preço não impede a publicação do kit, mas recusa o aceite (a validar com o negócio). Mudança no banco de serviços chega ao item pela versão em rascunho. Regras do banco em `docs/contrato-backend-servicos.md`.
12. Embalagem: Unidade contém 1; níveis crescentes e múltiplos do anterior; GTIN único no tenant, inclusive nos rascunhos; material do tipo `02`.
13. Fiscal em mão dupla: a publicação com mudança fiscal marca `Enviar ao Omie`; evento do Omie em item sincronizado aplica e audita; evento com envio pendente vira `Conflito` e não sobrescreve nada. O evento tem id externo com índice único por tenant (idempotente).
14. Parâmetros de inspeção: etapa sem texto é recusada; imagem só de tipo imagem e até o limite do armazenamento. A Qualidade lê só a versão publicada.
15. Custo da engenharia é consulta derivada: material, máquina, mão de obra, preparação rateada no lote e desgaste do ferramental próprio.
16. Item, rascunho, histórico, auditoria e evento de integração são persistidos na mesma transação.

## Dependências com outros schemas

- **Produção** congela a revisão e o roteiro na OP, inclusive ferramental e primeira peça.
- **Manutenção** é dona do ativo e do contador de golpes; o item `08` aponta para o ativo.
- **Qualidade** lê os parâmetros de inspeção da versão publicada.
- **Comercial (CRM)** cria o PAP com origem "Oportunidade comercial" e lê a situação dele para a ação da oportunidade.
- **Omie** recebe o produto na primeira publicação, no Omie da empresa do produto (`company_id`), e conversa sobre o fiscal em mão dupla, conforme `docs/integracao-omie.md`.

## Entrega oficial (`thalamus2-engenharia`)

As telas do oficial são as do mockup (`/produtos`, `/produtos/item/:id`, `/produtos/classificacao`, `/produtos/acoes`, `/produtos/ferramental`), copiadas com o mesmo domínio e os mesmos tipos. Um adaptador (`web/src/stores/produtos.ts`) troca o `localStorage` pela API. **O oficial ainda está no modelo antigo** (homologação por área, exceção de campo-chave, segundo aprovador da estrutura); a seção seguinte lista a migração.

> **Pendente de portar (mockup v75):** a classificação saiu de `/produtos/classificacao` e foi para Engenharia › Estruturação › Campos (`/estruturacao/campos`), com descrição da classe, chips de atributos, tabela de atributos com as classes de cada um, tipo `Booleano`, rótulo "Seleção" para `Lista` e "Vincular atributo existente". O roteiro passou a escolher a operação do banco de serviços. O menu da Engenharia tem Estruturação, Produtos e Revisões; Projetos de P&D sai da barra.

- **Estado:** `GET /api/engineering/state` devolve o catálogo da empresa da sessão no formato do mockup (`itemClasses`, `items` com `catalog`, `productRevisions`, `engineeringChanges`, `priceTables`, `fiscalRules`, `itemModels`). A tela recarrega o estado depois de cada ação. A auditoria vem à parte: `GET /api/items/{id}/audit`.
- **Tipos:** códigos do Omie (`00` a `08`, sem `05`). Exigem estrutura `03`, `04` e `06`; são vendáveis `00` e `04`; GTIN obrigatório em `04`.
- **Permissões por camada:** `produtos.nucleo.gerir`, `produtos.estoque.gerir`, `produtos.manufatura.gerir`, `produtos.ferramental.gerir`, `produtos.comercial.gerir`, `produtos.fiscal.gerir`, `produtos.midia.gerir`, `produtos.ciclo.gerir` (submit, activate, block, reactivate, obsolete, inativação, exclusão e restauração).
- **Homologação por área:** `POST /api/items/{id}/approve` com `area` e `produtos.homologar.<área>` (`fiscal`, `pcp`, `comercial`).
- **Exceção de campo-chave:** `POST /api/items/{id}/key-changes` e `POST /api/key-changes/{id}/decide` (`produtos.excecao_campo_chave.decidir`).
- **Estrutura:** `POST /api/items/{id}/revisions`, `PUT|DELETE /api/revisions/{id}/lines/{component}`, `POST /check`, `DELETE /api/revisions/{id}`; `POST /release` exige `produtos.revisao.liberar` e recusa quem elaborou.
- **Mudança de engenharia:** `POST /api/engineering-changes`, `PUT /{code}`, `POST /{code}/move` e `POST /{code}/items/{item}/revision`; aprovar exige `produtos.homologar.tecnica` e implementar `produtos.revisao.liberar`.
- **Exclusão:** `DELETE /api/items/{id}` com motivo; `POST /restore`.
- **Mídia:** upload multipart até 10 MB, disco local por empresa, servido só com sessão por `GET /api/item-media/{id}/file`.
- **Omie:** ativação e mudança fiscal depois de ativo gravam `ProdutoAtivado` ou `ProdutoFiscalAlterado` no `kernel_outbox`.

Escondido no oficial até o módulo dono existir: saldo, reservado, lotes, movimentações, curva ABC, filiais e a tela de estoque (Almoxarifado); roteiro, postos, OPs e custo de máquina e mão de obra (Produção); aba Projetos (Projetos); retrato de homologação de fornecedor (Compras); pendências de pedido, compra e OP na inativação. Também ficaram fora os botões de demonstração "Simular alteração no Omie", "Enviar ao Omie" e "Gerar próximo EAN", e o aviso do CCG.

**Kit virtual com serviço (mockup de dezembro de 2026; entregue nas branches `engenharia-api-kit-com-servico` e `engenharia-web-kit-com-servico`, aguardando merge).** Antes desta entrega, o `thalamus2-engenharia-api` aceitava `nature: "Kit virtual"` e devolvia `components` com `is_service` sempre falso. A entrega cobre o que segue: tabela `revision_kit_services` (revisão, serviço, quantidade) e as rotas `PUT|DELETE /api/revisions/{id}/kit-services/{service_id}` com `produtos.manufatura.gerir`; cópia ao abrir a revisão e na publicação; diff e histórico "Serviços do kit"; `components` incluindo os serviços com `is_service` verdadeiro, preço do banco e `active`. A tela copia a seção "Serviços do kit" da `StructureTab.vue`. Lista em `docs/delta-mockup-para-oficial-kit-servico.md`.

**Rotas internas para Operações (02/12/2026, branch `engenharia-api-rotas-internas-operacoes` do `thalamus2-engenharia-api`).** A API de Operações (`thalamus2-operacoes-api`, ver `docs/contrato-backend-planejamento.md`) lê produto e produção por rotas do grupo `core.session` + `thalamus.internal` (sessão do usuário e `X-Internal-Key`), no padrão de `/api/internal/revision-requests`. **Não conferem funcionalidade** (nem `modulo.produtos.consultar`): quem só tem permissão de Operações lê. Entregam só a versão **publicada vigente** (nunca rascunho em `item_drafts`, revisão em `Rascunho` ou versão programada; item nunca publicado não existe para a rota), sempre no tenant da sessão (outro tenant: 404 por id e vazio em lista), e **sem custo, preço, fiscal, mídia, fornecedor nem anexo**. Erros: sem sessão 401; sem `X-Internal-Key` válida 403; item inexistente, de outro tenant ou nunca publicado 404 `not_found`; `ids` inválido 422 `invalid_ids`. As rotas públicas e as permissões delas não mudam.

- `GET /api/internal/production-items`: sem `ids`, os **produzíveis** (itens `Ativo`, não excluídos, com estrutura ou roteiro vigente, por código). Com `?ids=1,2,3` (de 1 a 200 ids), devolve os pedidos já publicados, de qualquer tipo, inclusive `Inativo` e excluído (`lifecycle` e `deleted_at` dizem a situação). `GET /api/internal/production-items/{id}` devolve um item pelo mesmo critério ou 404. Sem paginação.
- Cada item: `{id, code, name, unit, type, nature, lifecycle, deleted_at, company_id, lead_time_days, revision_id, revision_code, weight_kg, gross_weight_kg, length_cm, width_cm, height_cm, bom, kit_services, routing}`. `bom` é `[{item_id, quantity, loss}]` (perda em %); `kit_services` é `[{service_id, quantity}]` (só kit virtual); `routing` traz, em ordem de execução, cada etapa com `minutes_per_unit` (já com o tempo do serviço ou do molde na publicação), `setup_minutes`, `crew`, `tool_id` (item de ferramental `08`), instruções em texto, `service_id` e setor, subsetor e etapa de produção do serviço (`null` em etapa sem serviço). Peso e dimensão `0` quer dizer "não informado".
- `GET /api/internal/production-definitions`: setores, subsetores e etapas de produção do tenant e os serviços (`active` é Ativo e não excluído; o excluído continua na lista, porque roteiro publicado ainda pode citá-lo), com a instrução técnica mais recente em passos de texto, sem imagem, custo, preço, fornecedor nem anexo.
- **O custo-padrão não sai, de propósito:** Operações mostra o custo estimado da OP como "Indisponível" (`estimated_cost: null`), nunca zero. Quem precisar de custo estimado pede outra rota, com decisão própria.
- Operações também lê `GET /api/items/{item}/inspection-parameters` (só a versão publicada) para a Qualidade, e ignora em OP, reserva e expedição o produto `Kit virtual`, o `Serviço` e os `kit_services`.

Simplificações conscientes: NCM e CEST validados só pelo formato no servidor; não há consulta ao CCG; o catálogo inteiro é carregado no navegador.

## Migração do oficial

O que o `thalamus2-engenharia-api` e o `thalamus2-engenharia-web` precisam mudar para seguir o mockup v76. Dois pull requests, a API primeiro.

**Ciclo de três situações e versão do cadastro inteiro (API)**

- Migration: `items.lifecycle` passa a aceitar só `Em criação ou revisão|Ativo|Inativo`. Conversão dos dados: `Em criação` e `Em homologação` → `Em criação ou revisão`; `Ativo`, `Alteração pendente`, `Inativação pendente`, `Bloqueado` e `Obsoleto` → `Ativo` (as solicitações pendentes são encerradas e registradas no histórico); `Inativo` fica. Colunas novas `published_version` e `company_id` (preencher com a empresa padrão).
- Tabelas novas `item_drafts` (cópia inteira do cadastro, origem e autor) e `item_history` (versão, autor, eventos `{label, before, after}`).
- Rotas novas: abrir e descartar revisão, publicar, inativar com justificativa, histórico. Toda gravação de camada em item Ativo ou Inativo passa a ir ao rascunho e é recusada sem revisão aberta.
- Regra "Nenhuma alteração identificada em relação à versão publicada." e obrigatórios por tipo com blocos travados (regra 3). O tipo trava depois da primeira publicação.
- `GET /api/sellable-items` passa a ler a versão publicada e a devolver `company_id`.
- Outbox: `ProdutoAtivado` na primeira publicação e `ProdutoFiscalAlterado` na publicação com mudança fiscal, com a empresa do produto.
- Campos novos: peso bruto, profundidade, categoria de orçamento, patrimoniado, origem (9 opções), local de entrada, seriável e parâmetros de inspeção (com armazenamento das imagens).

**Fim da homologação por área e da exceção de campo-chave (API e web)**

- Remover `POST /api/items/{id}/approve`, `send-back`, as colunas de aprovação por área, `POST /api/items/{id}/key-changes`, `POST /api/key-changes/{id}/decide` e a tabela de exceções (manter os registros antigos só para consulta, se a Roboflex quiser).
- Remover `POST /api/revisions/{id}/check`, `release` e `reject` como ações próprias: o rascunho da estrutura é liberado pela publicação do produto, sem checklist e sem segundo aprovador.
- ECO sem a etapa `Aprovada`; implementar publica as revisões ligadas; recusar descarta.
- Web: copiar do mockup `ProductBlocksView`, `ProductListView`, `ProductItemView`, `LifecycleTab`, `ProductHistory`, `InspectionTab`, `CoreTab`, `FiscalTab`, `StockTab`, `StructureTab`, `ChangeDetail`, `ChangesTab`, `ProductActionsView`, `actions.ts`, `RevisionsView`, `RevisionRequestPage` e o domínio (`catalog.ts`, `productRecord.ts`, `revisions.ts`, `engineering.ts`); apagar `ProductQueuesView`, `ProductChangesView`, `ProductStructuresView` e `KeyChangeModal`.

**PAP (API e web)**

- Tabelas `revision_requests` e `revision_request_tasks` e as rotas da seção de endpoints. O aceite cria a ECO na mesma transação. As tarefas aparecem em Minhas tarefas pela casca (fonte `PAP-xxxx`).
- O CRM (`thalamus2-comercial-api`) passa a criar o PAP pela rota interna da Engenharia em vez de abrir a ECO, e a ler a situação dele para a ação da oportunidade. Ver `docs/contrato-backend-crm.md`.
- "Compilar com IA" é simulado no mockup; no oficial precisa de decisão (serviço de IA real ou só montagem de texto).

**Permissões que saem do `FunctionalityCatalog.php` do core**

- Sair: `produtos.homologar.fiscal`, `produtos.homologar.pcp`, `produtos.homologar.comercial`, `produtos.homologar.tecnica`, `produtos.excecao_campo_chave.decidir` e `produtos.revisao.liberar`. Os perfis que as tinham perdem a atribuição; quem precisar publicar recebe `produtos.ciclo.gerir`.
- Mudar a descrição: `produtos.ciclo.gerir` passa a ser "abrir e descartar revisão, publicar, inativar, excluir; direcionar e concluir pedido de revisão e implementar mudança de engenharia"; `produtos.manufatura.gerir` passa a incluir "pedido de revisão (criar, tarefas) e parâmetros de inspeção".
- Nenhuma funcionalidade nova foi criada.

## Pré-requisitos da implementação

Antes de publicar as rotas: módulo Core pronto, taxa de mão de obra e custo-hora dos postos definidos pela Roboflex, payload real do webhook de produto do Omie, consulta real ao cadastro de GTIN (CCG) e armazenamento de objetos para a mídia e as imagens de inspeção.
