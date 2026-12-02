# Contrato do backend — Planejamento

Planejamento da produção do módulo Operações: as linhas das propostas em planejamento viram OP à mão, um produto por vez, e a capacidade é medida por área de produção com pessoas. Regra de referência no mockup: `src/domain/planning.ts`. Telas: `src/views/planning` e `src/components/planning`.

## Fronteiras

- **Comercial** é dono da proposta e do pedido. O pedido nasce no aceite; o Planejamento lê as linhas da proposta (ou do pedido sem proposta) na etapa **Em planejamento**, com cliente, entrega, empresa e padrão de personalização. A única mudança de etapa que o Planejamento faz é o avanço automático (regra 12): Em planejamento → Em produção quando toda linha está coberta, e a volta quando uma linha deixa de estar.
- **Produtos** é dono do item, da estrutura e do roteiro. Só produto Ativo é produzido; a OP copia a estrutura e o roteiro vigentes. O serviço de cada etapa do roteiro vem do banco de serviços (Estruturação), com setor, subsetor, etapa, operação, instrução técnica e tempo padrão.
- **Estruturação** é dona dos subsetores de produção. Uma área de produção é um subsetor.
- **Pessoas** é dona das pessoas e dos vínculos. A área só guarda a referência da pessoa; quem não tem vínculo ativo não conta na capacidade.
- **Almoxarifado** é dono do saldo. A reserva do planejamento entra no saldo reservado do item.
- **Compras/Demandas** recebe a demanda do componente comprado em falta (origem `OP`, observação `Planejamento`).
- **Orçamentos** recebe a previsão da OP (`sourceModule` Produção, idempotente pelo id da OP) e a baixa no cancelamento.

## Dados

- **OP do planejamento** (`ProductionOrder` com `origin = 'Planejamento'`): produto, quantidade, `startDate`, `endDate`, `companyId` herdado da proposta ou do pedido, `salesOrderIds` (um ou mais pedidos, vazio na produção para estoque), `planLines` (linha, documento, pedido, proposta, cliente, quantidade, a produzir, padrão, motivação) e `history` (campo Início ou Fim, de, para, quem, quando). Número sequencial que não volta depois do cancelamento.
- **OP cancelada**: número, produto, quantidade, linhas, empresa, datas, quando e quem cancelou. A OP sai da lista de ordens.
- **Reserva do planejamento**: linha, item, quantidade, pedido, quando e quem.
- **Produção para estoque**: empresa (tenant), item, quantidade, motivação (`Estoque`, `Lote piloto`, `Produção assistida`), linha de origem quando nasce do componente em falta, datas sugeridas.
- **Área de produção**: tenant, subsetor de produção e as pessoas.

## Regras

1. A linha do pedido entra quando a etapa é Em planejamento e o pedido não está cancelado nem com embarque; continua na tabela enquanto a OP dela estiver aberta. Serviço e kit virtual não entram.
2. A OP é de um produto só e junta só linhas da mesma empresa. Linha com falta de material (estrutura ausente ou componente sem saldo livre para a quantidade a produzir) ou falta de roteiro bloqueia a geração.
3. Início e fim são obrigatórios e o fim não fica antes do início. O fim vai até a entrega mais próxima das linhas juntadas; entrega já vencida não limita.
4. A soma das linhas precisa caber no saldo livre dos componentes. Todo componente precisa estar Ativo.
5. Gerar a OP marca os pedidos como planejados, reserva o material disponível e grava a previsão orçamentária.
6. Cancelar só vale para OP do planejamento ainda em Aguardando material ou Planejada. O pedido que ficou sem OP volta a não planejado e a previsão é baixada.
7. Reprogramar grava o histórico; o fim nunca fica antes do início. OP concluída não é reprogramada.
8. A reserva vai de zero até o menor entre a quantidade da linha e o saldo livre. Zero desfaz. Linha enviada ou de estoque não reserva. Pedido cancelado ou linha já coletada solta a reserva. A inspeção final aprovada também reserva a produção da OP para as linhas dela (até a quantidade de cada linha).
9. Produção para estoque exige produto fabricado (estrutura, roteiro ou molde) e quantidade a partir de 1; a quantidade muda até a OP. O componente em falta só gera uma produção aberta por item.
10. A área é um subsetor sem outra área no mesmo tenant. Cada pessoa fica numa área só. O subsetor que é área não é removido da Estruturação.
11. Capacidade do dia = pessoas ativas da área × 480 minutos. A carga de cada etapa é quantidade × tempo por peça × pessoas na operação + preparação, repartida pelos dias da etapa (1 a 2 dias úteis, em sequência, dentro da janela da OP).
12. **Avanço automático**: quando toda linha física do pedido (fora serviço e kit virtual) tem OP ou reserva que basta, a proposta passa de Em planejamento para Em produção, com evento no histórico da proposta (ator `Sistema`). Se uma OP é cancelada e uma linha volta a pendente, a proposta que estava em Em produção volta para Em planejamento. O avanço nunca pula nem recua outras etapas. A proposta que avançou só com reservas sai da aba Propostas; a que tem OP aberta continua até a OP terminar.
13. Com o planejamento completo, o pedido entra na Expedição (`docs/contrato-backend-expedicao.md`). A linha fica pronta para embalar quando a reserva chega à quantidade; OP só de estoque não abre embarque.

## Permissões

- Leitura: `modulo.planejamento.consultar`.
- Gerar, juntar, cancelar e reprogramar OP, reservar, criar produção para estoque, tratar componente e cuidar das áreas: `modulo.planejamento.gerir` (no mockup, liberada ao PCP).

## Fora deste contrato

Qualidade (`docs/contrato-backend-qualidade.md`) e Expedição (`docs/contrato-backend-expedicao.md`) têm contrato próprio. O menu de Operações é Painel, Planejamento, Qualidade e Expedição; o Painel de capacidade abre pelo link da aba Fábrica. Os recursos antigos (injetoras e células) seguem em Injeção, Montagem e Manutenção, fora do menu e no mapa da área. Não há filtro por empresa nas telas; a empresa aparece nos diálogos de detalhe.

## Entrega oficial

Situação em 02/12/2026. Operações já tem repositórios oficiais, `thalamus2-operacoes-api` (Laravel, schema `t2_operacoes`, porta local 8006, branch `operacoes-api-planejamento-qualidade-e-expedicao`) e `thalamus2-operacoes-web` (remoto Vue `thalamus2_operacoes`, porta 5176, branch `operacoes-web-planejamento-qualidade-e-expedicao`). Um repositório serve a Planejamento, Qualidade e Expedição (contratos `contrato-backend-qualidade.md` e `contrato-backend-expedicao.md`), ao Painel, ao Fluxo do pedido e às Ordens de produção. O contrato de rotas da API, com payloads e erros, está em `docs/contrato-rotas.md` de `thalamus2-operacoes-api`.

**O que é oficial.** As telas são cópias do mockup (`/painel`, `/fluxo`, `/planejamento`, `/planejamento/fabrica`, `/capacidade`, `/ordens`, `/qualidade`, `/expedicao`), com um adaptador (`src/stores/operacoes.ts`) com os nomes da store do mockup. Regra de planejamento na API, com teste: linhas das propostas em planejamento, estimativa de janela, geração da OP à mão por produto (`OP-N`, código nunca reaproveitado, só linhas da mesma empresa), reprogramação com histórico, cancelamento da OP planejada, produção para estoque (`PE-N`), áreas de produção ligadas aos subsetores da Engenharia com as pessoas alocadas, capacidade (pessoas ativas × 480 minutos por dia útil) e Fábrica da semana. A OP copia estrutura e roteiro vigentes da Engenharia; a empresa (`company_id`) é herdada do pedido e só `production_orders`, `cancelled_production_orders`, `inspections`, `dispatches` e `order_shipments` a levam. O avanço automático da proposta (Em planejamento ↔ Em produção) é pedido ao Comercial por `POST /api/internal/sales-orders/{id}/stage`.

**O que fica indisponível (nunca simulado, nunca zero):**

- **Estoque (Almoxarifado não é oficial):** saldo, estoque livre, falta de componente, lote e contagem de faltas saem `null`, e a tela esconde a coluna Disponível. Reservar quantidade maior que zero recusa com `422 stock_unavailable` (zero desfaz). Sem baixa de material, a OP nasce `Planejada`; a reserva para a Expedição nasce na aprovação da inspeção final da Qualidade.
- **Compras e Demandas:** a ação Demandar compra de componente comprado devolve `503 dependency_unavailable`; compras abertas e demanda saem `null`. Gerar produção para estoque do componente fabricado funciona.
- **Postos, tablet, Injeção, Montagem e Manutenção:** injetoras produzindo, Fábrica agora, recurso da OP e produção da semana saem `null` (`machines_unavailable`). **Provisório até Postos existir:** a gaveta da OP tem um botão manual de próximo passo (`PATCH /api/production-orders/{id}/status`, com `modulo.ordens_de_producao.gerir`): Liberar OP, Iniciar produção e Enviar para inspeção, sem voltar de situação; Concluída só vem da inspeção final da Qualidade. Sai quando os postos apontarem a OP.
- **Custo estimado da OP:** `Indisponível` (`estimated_cost: null` e `estimated_cost_unavailable: true`), porque a Engenharia não expõe custo-padrão na rota interna; a tela soma só os custos que existirem.
- **Pessoas fora do ar:** contagem e ocupação nulas (`people_unavailable`); a barra mostra horas, sem porcentagem. Peso e dimensão `0` na Engenharia valem "não informado".
- **Nota fiscal:** `invoice` e `invoice_at` são sempre `null` (ver Expedição). Previsão orçamentária da OP (Orçamentos) não foi ligada.
- **Serviço e kit virtual:** linha com `is_service`, produto `Kit virtual` ou `Serviço` e `kit_services` não geram OP, reserva, separação nem expedição.

**Rotas internas consumidas** (sempre `Authorization: Bearer` da sessão e `X-Internal-Key`, pelo `InternalClient` do kernel; nunca lê o schema de outro módulo):

| Módulo | Rotas |
| --- | --- |
| Comercial | `GET /api/internal/sales-orders?confirmed=1` (também `stage=` e `company_id=`), `GET /api/internal/sales-orders/{id}`, `POST /api/internal/sales-orders/{id}/stage`, `POST /api/internal/sales-orders/{id}/packed`, `GET /api/internal/partners?role=Transportadora&active=1` e `GET /api/internal/partners/{id}` |
| Engenharia | `GET /api/internal/production-items` (com `?ids=` em blocos de até 200), `GET /api/internal/production-items/{id}`, `GET /api/internal/production-definitions` e `GET /api/items/{item}/inspection-parameters` |
| Pessoas | `GET /api/internal/people-by-sector` |
| Administração | `GET /api/companies` (rótulo da empresa) |

Operações **não depende das permissões de outros módulos**: essas rotas não conferem `modulo.crm.consultar`, `modulo.parceiros.consultar`, `modulo.produtos.consultar` nem `modulo.pessoas.consultar`, e quem só tem permissão de Operações funciona. Em contrapartida devolvem o mínimo necessário (sem custo, preço, documento, contato, dado fiscal nem dado de ficha). A API expõe uma rota interna, `GET /api/internal/planning/subsectors/{subsectorId}/in-use` (sessão e `X-Internal-Key`), que a Engenharia poderá consultar antes de excluir um subsetor de produção usado como área (a Engenharia ainda não a consulta).

Permissões: `modulo.painel.consultar`, `modulo.fluxo_do_pedido.consultar`, `modulo.planejamento.consultar` e `.gerir`, `modulo.ordens_de_producao.consultar` e `.gerir`, as mesmas chaves de `src/domain/access.ts`. Há um tenant só; a empresa decide só o destino no Omie. Sem seed: o banco começa vazio.

Mudança de regra neste contrato se leva em dois pull requests, a API primeiro, e atualiza esta seção.
