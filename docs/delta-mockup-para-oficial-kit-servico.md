# Delta mockup → oficial: kit com serviço, prévia da explosão, pendências da importação e endereço do parceiro

Revisado no mockup em dezembro de 2026 (`STORAGE_KEY` `thalamus-erp-v79`). Nada disto foi levado aos repositórios oficiais. Cada repositório recebe o seu pull request; a API vai antes da tela. Os contratos atualizados são `docs/contrato-backend-crm.md` (regras 27 a 31), `docs/contrato-backend-produtos.md` (regra 11 e `sellable-items`) e `docs/contrato-backend-parceiros.md` (regra 2).

## O que mudou no mockup

| Assunto | Mudança | Onde |
| --- | --- | --- |
| Kit virtual com serviço | A composição do kit virtual aceita serviços do banco de serviços (ativo, liberado para venda, quantidade > 0), em "Serviços do kit", ao lado da estrutura de produtos. Entra na revisão, no diff e no histórico e só vale depois da publicação | `src/domain/catalog.ts` (`setKitService`, `removeKitService`, `openBomVersion`), `src/domain/engine.ts` (`applyDueRevisions`), `src/domain/engineering.ts` (`revisionDiff.services`), `src/domain/productRecord.ts`, `src/views/products/tabs/StructureTab.vue` |
| Explosão no aceite | `kitExplosion` devolve as linhas (produto ou serviço) e os motivos de recusa sem gravar; `explodeKitLines` recusa pelo primeiro motivo. Componente de produto sem preço na tabela padrão recusa (saiu o peso por custo × 2,4) | `src/domain/catalogExtensions.ts` |
| Pedido | Linha de serviço com `serviceId` e `isService`, sem `itemId` e sem `revision`. O aceite e a confirmação conferem que o serviço segue ativo. A confirmação registra no Omie que as linhas de serviço vão como serviço (NFS-e do Omie) | `src/domain/enterprise.ts`, `src/types/domain.ts` (`SalesOrderLine`) |
| Planejamento e expedição | A linha de serviço é ignorada de forma explícita: não vira linha de planejamento, OP, reserva nem embarque | `src/domain/planning.ts`, `src/domain/shipping.ts`, `src/components/OrderDrawer.vue` |
| Prévia | "O que o pedido vai receber" na gaveta e na página da proposta, só na trilha Produtos e antes do aceite | `src/components/KitExplosionPreview.vue`, `src/components/records/ProposalRecord.vue`, `src/views/sales/ProposalPage.vue`, `proposalOrderPreview` |
| Pendências da importação | `legacyImportIssues` no estado; triagem em Painel › Equipe › Carteira, com motivo e "Atribuir vendedor" (`crm.carteira.gerir`); aviso no Painel | `src/domain/crmRoutine.ts`, `src/views/crm/TeamView.vue`, `src/views/crm/CrmDashboardView.vue`, `src/mocks/seedCrm.ts` |
| Endereço do parceiro | Nº, Bairro e CEP no novo parceiro e em "+ Endereço"; a consulta do CNPJ preenche os três; exibição em duas linhas | `src/views/PartnersView.vue`, `src/domain/partners.ts` (`normalizeAddress`, `addressLines`) |

Testes: `src/tests/kitService.test.ts` (novo) e o caso de kit em `src/tests/domain.test.ts`.

## `thalamus2-engenharia-api` (primeiro)

1. Migration `revision_kit_services` (`tenant_id`, `revision_id`, `service_id`, `quantity`), model com `BelongsToTenant`.
2. Rotas `PUT /api/revisions/{id}/kit-services/{service_id}` (corpo `quantity`) e `DELETE /api/revisions/{id}/kit-services/{service_id}`, com `produtos.manufatura.gerir`. Recusar quando o item não é kit virtual (`kit_service_requires_virtual_kit`), quando o serviço está inativo ou excluído, quando não é `sellable` e quando a quantidade é ≤ 0.
3. Abrir a revisão copia os serviços da versão vigente; publicar libera junto com a estrutura. A versão do kit continua exigindo ao menos um produto.
4. Diff da revisão e histórico do produto com o evento "Serviços do kit"; uma mudança só nos serviços conta como alteração para publicar.
5. `GET /api/sellable-items/{id}`: no kit virtual, `components` inclui cada serviço com `{id: <id do serviço>, code, description: nome, unit, quantity, price, active, is_service: true}`. `price` é o preço do banco de serviços; **preço ≤ 0 sai `null`** (no banco, 0 é "sem preço"), para o Comercial recusar o aceite. `active` = serviço Ativo e não excluído.
6. `GET /api/engineering/state` devolve `productRevisions[].kitServices` e `items[].kitServices` no formato do mockup.
7. Testes de feature para cada regra acima. `Audit::record` nas gravações.

`thalamus2-engenharia-web`: copiar a seção "Serviços do kit" da `StructureTab.vue`, as ações `setKitService` e `removeKitService` no adaptador `src/stores/produtos.ts` e o `services` em `RevisionDiff`.

## `thalamus2-comercial-api` (depois da Engenharia)

1. `Kits::explode`: componente com `is_service` verdadeiro devolve `service_id` (e não `product_id`), `product_code` com o código do serviço e `is_service: true`. Hoje o componente de serviço cairia em `product_id`, misturando ids de tabelas diferentes.
2. Migration em `sales_order_lines`: `service_id` (nulo) e `product_id` passa a aceitar nulo quando `is_service`. Payload do pedido (`SalesOrderController`, outbox `PropostaAceita`/`PedidoConfirmado`) leva `service_id`.
3. Aceite (`SalesOrders`): não aplicar a checagem de produto vendável à linha de serviço; o produto principal do pedido é escolhido entre as linhas de produto. Confirmação do pedido recusa quando um serviço do pedido ficou inativo (consultar a Engenharia ou guardar a situação no aceite: **a validar**).
4. `GET /api/proposals/{id}/explosion`: cada linha com `product_id` ou `service_id`, `is_service`, código, descrição, unidade, quantidade, preço rateado e kit de origem, e os motivos (`code`, `kit_id`, `message`) em vez de só recusar, para a tela mostrar todos.
5. Integração Omie (quando existir): linha `is_service` vai como item de serviço do pedido; a NFS-e e a tributação do serviço são do Omie.
6. Pendências da importação: a rota `GET /api/legacy-import/issues` já existe. Falta uma rota de atribuição ou o uso do `PATCH` da oportunidade com `owner_user_id` validado no diretório e no vínculo comercial; testes.
7. Endereço do parceiro: colunas `number`, `district`, `zip` no endereço; aceitas em `POST /api/partners` e `POST /api/partners/{id}/addresses`, devolvidas nas leituras; `GET /api/brazil/cnpj/{cnpj}` devolver logradouro, número, bairro e CEP. Testes.

`thalamus2-comercial-web`: copiar `KitExplosionPreview.vue` (com a leitura de `GET /api/proposals/{id}/explosion` no adaptador, em vez de `proposalOrderPreview` local), as linhas de serviço do `OrderDrawer.vue`, a seção "Pendências da importação do CRM anterior" da `TeamView.vue`, o aviso do `CrmDashboardView.vue` e os campos de endereço da `PartnersView.vue`. Hoje kit virtual e linha de serviço estão escondidos na tela oficial; sair do esconderijo depende da Engenharia expor a composição.

## `thalamus2-operacoes-api` (quando existir)

Ignorar a linha `is_service` do pedido em planejamento, OP, reserva de estoque, separação e expedição. A etapa do pedido (Em produção, Expedição, Faturada) considera só as linhas de produto. Pedido só com serviço não existe hoje (o kit exige ao menos um produto).

## Core

Nenhuma funcionalidade nova: a composição usa `produtos.manufatura.gerir` e as pendências usam `crm.carteira.gerir`, que já estão no `FunctionalityCatalog.php`.

## O que é simulação no mockup

- O envio ao Omie é um registro na tela de integração; a NFS-e não é emitida nem simulada.
- O preço do serviço é o campo do banco de serviços do mockup, sem tabela nem vigência.
- As duas pendências da importação e as oportunidades ligadas a elas são dado de demonstração do seed; no oficial nascem do `comercial:migrar-crm`.
- A consulta do CNPJ usa a BrasilAPI pública direto do navegador; no oficial passa pela rota da API.

## A validar com o negócio

- Componente de produto sem preço na tabela padrão recusa o aceite (componente comprado precisa de preço só para o rateio).
- Serviço sem preço não impede publicar o kit, só o aceite.
- O serviço não entra no prazo sugerido da proposta.
- Centavos do rateio não são redistribuídos.
- Serviço avulso posto direto na proposta segue fora do pedido de Produtos.
- Código de serviço municipal (LC 116), ISS e retenções ficam no Omie.
