# Contrato do backend — Suprimentos

**Situação:** rascunho revisado com o usuário (04/12/2026). Nenhum código escrito. Este documento vira contrato quando as perguntas da última seção forem decididas.

Suprimentos é o módulo de demandas de compra, compras (requisição, cotação, aprovação, pedido e recebimento), almoxarifado (saldo, reservas e inventário) e a visão de fornecedores. A referência de tela e regra é o Base44 (`base44-v2/src`), validado pelos usuários, mas **todo o dado do Base44 é simulado** (`localStorage`, `*_EXEMPLO`, `ESTOQUE_COMPONENTES_DEMO`). O oficial precisa de persistência real, por tenant, com a permissão validada na API.

Repositórios previstos (ainda não criados): `thalamus2-suprimentos-api` (Laravel, schema `t2_suprimentos`) e `thalamus2-suprimentos-web` (remoto Vue `thalamus2_suprimentos`), no grupo `thalamus2/suprimentos` do GitLab, criado pelo usuário. A API vai primeiro.

## Escopo

Entra agora:
- Demandas (`DEM-`), com origens **Proposta comercial** e **Ordem de produção**.
- Requisições de compra (`REQ-`) e pedidos de compra (`PC-`), com o pedido enviado ao Omie.
- Almoxarifado: saldo, reserva por demanda em liberação e inventário.
- Visão de fornecedores (papel Fornecedor do parceiro).

Fica escondido até o módulo de origem ser oficial:
- Origens Ordem de serviço (Serviços), Projeto (Projetos) e PAP (Engenharia).
- Nota fiscal de entrada e títulos: são do Omie.
- Postos e OPs reais da Produção.

Adiado por decisão:
- Homologação de matéria-prima (C1). Enquanto não existir, a compra de C1 **não é travada**, e a tela avisa que a homologação não foi verificada.

## Fronteiras

- **Comercial** é dono do **parceiro**: um cadastro só, com os papéis Cliente e Fornecedor (`docs/contrato-backend-parceiros.md`). O Suprimentos edita só o papel Fornecedor; os dados gerais do parceiro são editados no Comercial.
- **Engenharia** é dona do item (código, descrição, unidade, tipo). Criticidade (C1, C2, C3) e estoque mínimo vêm do cadastro do item na Engenharia (ver Integrações).
- **Operações** é dona da OP e da reserva de produto acabado (`planning_reservations`). O Suprimentos é dono do saldo e da reserva de insumo e componente. Operações lê o saldo pelo gateway de estoque (`docs/contrato-backend-planejamento.md`).
- **Core** é dono de usuário, empresa e permissão. Demandante e responsável são contas do core (`GET /api/directory`).
- **Omie** é dono da nota fiscal de entrada e dos títulos. Recebe o **pedido de compra** na aprovação da requisição, como já previsto em `docs/integracao-omie.md`. A integração de estoque com o Omie fica para depois.

## Dados

### Demanda (`DEM-NNNN`)
Tenant, código sequencial por tenant (nunca reaproveitado), tipo (`Produto` ou `Serviço`), origem (Proposta comercial ou Ordem de produção) com `origem_codigo`, descrição, demandante (conta do core), criada em, status, itens e linha do tempo.
- Itens: código, descrição, quantidade, categoria (do cadastro do item), motivação (Consumo de produção, Reposição de estoque, Manutenção, Novo produto, Substituição de fornecedor, Uso e consumo, Ativo imobilizado).
- Status: Em avaliação, Correção, Reprovada, Compra existente, Liberação, Compra, Concluída.
- Etapas (uma por evento): criação, deliberação (com encaminhamento e retorno), ajuste do solicitante, requisição (criada ou vinculada), cotação, recebimento, entrega e encerramento (reprovação).

### Requisição de compra (`REQ-NNNN`)
Código sequencial por tenant, tipo, demandas de origem, categoria de orçamento, responsável, **empresa (`company_id`)**, criada em, status, data prevista de recebimento, pedido (`PC-NNNN`), evidência da compra (texto e arquivo), motivo da recusa, instrução de correção, itens e etapas.
- Status: Em cotação, Correção, Aguardando aprovação, Em compra, Recusada, Aguardando recebimento, Concluída.
- Item: código, descrição, quantidade, observações, até **3 cotações** e a cotação aprovada.
- Cotação: fornecedor (parceiro com papel Fornecedor), valor unitário, IPI, frete, forma de pagamento, adiantamento (Sim/Não), observações, quem cotou e data. **Valor total** = valor unitário × quantidade + IPI + frete.

### Pedido de compra (`PC-NNNN`)
Entidade própria, criada na aprovação da requisição. Vai ao Omie pela fila de eventos, com `company_id` da requisição. Fonte oficial do recebimento segue o pedido, como em `integracao-omie.md`.

### Fornecedor (visão do parceiro)
Não há cadastro próprio. Os dados gerais (documento, nome, contatos, endereço) vêm do parceiro e são editados no Comercial. O Suprimentos guarda e edita, no papel Fornecedor: condição de pagamento, situação, **classe (A, B, C)** e **nota (1 a 5)**.

### Item de estoque (almoxarifado)
Não tem tabela própria: é o item da Engenharia, com código, descrição, tipo, família e criticidade. Saldo, reservado e disponível são do Suprimentos.

### Saldo e movimentos
**Decidido:** livro de movimentos por item e tenant. Tipos: inventário inicial, inventário (ajuste contado), entrada por recebimento de compra, saída por consumo da OP e devolução. Cada movimento tem quantidade, sinal, origem (código do documento: `REQ`, `PC`, `OP`), data, autor e observação. **O saldo é a soma dos movimentos.** Cada item precisa de inventário inicial antes de liberar reserva; nenhum saldo é inventado. A integração de estoque com o Omie fica para depois.

## Regras

### Demanda
1. Demanda nasce em "Em avaliação"; a criação exige ao menos um item.
2. Deliberação escolhe um encaminhamento: Correção (volta ao solicitante), Reprovada (encerra com motivo), Compra existente (vincula requisição já aberta), Liberação (almoxarifado libera do estoque) ou Compra (abre requisição).
3. Correção: o solicitante ajusta e reenvia; a demanda volta para Em avaliação com a etapa de ajuste.
4. Compra: ao encaminhar, abre a requisição automaticamente (uma por demanda). Em Compra, a demanda avança por cotação, recebimento e entrega, nessa ordem.
5. Liberação: a demanda reserva os itens no almoxarifado até a entrega.
6. Código DEM-NNNN é sequencial por tenant e nunca reaproveitado.

### Requisição
7. Até 3 cotações por item. Cotação exige fornecedor e valor unitário.
8. Enviar para aprovação exige ao menos uma cotação aprovada por item.
9. **Quem cotou pode aprovar, desde que tenha a funcionalidade `suprimentos.compras.aprovar`.** Não há regra de separação de funções além da permissão.
10. Aprovar: status Em compra, gera PC-NNNN, grava a cotação aprovada por item e a etapa com fornecedor e valor total. Envia o pedido ao Omie.
11. Recusar: status Recusada, justificativa obrigatória.
12. Correção: devolve ao cotador com instrução, status Correção.
13. Registrar compra: exige data prevista de recebimento; grava evidência (texto ou arquivo) e vai a Aguardando recebimento.
14. Recebimento: a lista de recebimentos programados sai ordenada por data prevista e código. **O recebimento lança entrada no livro de movimentos** (divergência com o Base44, que não lança). Lançamento é idempotente por recebimento: o mesmo recebimento não entra duas vezes.

### Almoxarifado
15. Disponível = saldo − reservado, nunca negativo.
16. A reserva vem de duas fontes, por código do item e quantidade: demandas em Liberação e **OPs enviadas para separação**. Enviar a OP para separação reserva o material. A **saída** (movimento de consumo da OP) acontece conforme o almoxarifado separa, item a item. Separação parcial lança a saída parcial e mantém o restante reservado.
17. Abaixo do mínimo: disponível menor que o estoque mínimo do cadastro do item.
18. Lista ordenada: itens em alerta primeiro, depois pela folga (disponível − mínimo), depois pelo código.
19. Inventário: grava saldo contado, observação e data. Saldo nunca negativo. Auditado.
20. **Item sem inventário inicial não reserva.** A reserva para esse item recusa com motivo, e a tela mostra o traço no saldo.
21. Sem saldo conhecido, o valor sai `null` (traço na tela), nunca zero.

### Fornecedores
22. O papel Fornecedor do parceiro inativo não recebe nova cotação nem nova requisição. A situação do papel é própria (regra do Comercial).
23. A nota do fornecedor é a **média das notas de recebimento** das compras dele, como no Base44. Sem nenhuma nota, sai `null`.
24. Condição de pagamento vem da lista fechada: À vista, 28 dias, 45 dias, 30/60/90 dias.
25. Compra de matéria-prima C1 não é travada por falta de homologação, por decisão. A tela mostra o aviso de homologação não verificada.

### Geral
26. Toda mudança grava `Audit::record`. Toda regra nova tem teste.
27. Sem seed de demonstração na homologação. Os exemplos do Base44 não são migrados.
28. Nota fiscal de entrada e títulos são do Omie; o Suprimentos mostra o que o Omie devolver.

## Permissões (proposta)

- Leitura: `modulo.suprimentos.consultar`.
- Demandas: `suprimentos.demandas.gerir` (criar, ajustar, reenviar).
- Deliberação de demanda: `suprimentos.demandas.deliberar`.
- Compras (cotação, registro de compra, recebimento): `suprimentos.compras.gerir`.
- Aprovação, recusa e correção de requisição: `suprimentos.compras.aprovar`.
- Almoxarifado (inventário e liberação): `suprimentos.almoxarifado.gerir`.
- Papel Fornecedor (condição de pagamento, situação, classe e nota): `suprimentos.fornecedores.gerir`.

Toda funcionalidade nova entra em `FunctionalityCatalog.php` do `thalamus2-core-api` e em `src/domain/access.ts` do mockup, antes do uso.

## Integrações

| Quem | O que | Como |
| --- | --- | --- |
| Engenharia → Suprimentos | Itens (código, descrição, tipo, **criticidade** e **estoque mínimo**) | Rota interna nova. **Muda o contrato de Engenharia antes.** `production-items` hoje só traz itens publicados e não traz criticidade nem estoque mínimo. |
| Comercial → Suprimentos | Parceiros com papel Fornecedor (busca para cotação e visão) | Rota interna do Comercial, com a situação do papel preservada. |
| Operações → Suprimentos | Saldo e disponível de insumo (gateway de estoque) e "Demandar compra" a partir do Planejamento | Rotas internas (`core.session` e `X-Internal-Key`), sem conferir a permissão do dono. |
| Suprimentos → Omie | Pedido de compra na aprovação | Fila de eventos com `company_id` da requisição. |

## Simulação no Base44 (fora do oficial)

- Saldo de componente e de insumo (`ESTOQUE_COMPONENTES_DEMO`, `INSUMOS.saldo`).
- Histórico de compras (`COMPRAS_EXEMPLO`).
- Demandas, requisições e fornecedores de exemplo (`DEMANDAS_EXEMPLO`, `REQUISICOES_EXEMPLO`, `FORNECEDORES_EXEMPLO`, `SEMENTES`).
- Número de PC e de REQ gerado no navegador.

## Mudanças em outros contratos (só após aprovação deste)

- `docs/contrato-backend-parceiros.md`: a nota do fornecedor passa a ter fórmula (média das notas de recebimento). Hoje o texto diz "sem fórmula, a API não publica nota". Também a classe e a nota ficam no papel Fornecedor, editadas pelo Suprimentos.
- Contrato de Engenharia (produtos): incluir criticidade e estoque mínimo nas rotas internas de item.
- `docs/repositorios-oficiais.md`: Suprimentos sai de "Ficam só no mockup" quando o módulo for oficial.

## Perguntas em aberto

Nenhuma pergunta bloqueia o contrato agora. Propagações pendentes, depois da aprovação deste documento:
- `docs/contrato-backend-planejamento.md`: hoje diz "sem baixa de material, a OP nasce Planejada". Passa a ter reserva ao enviar para separação e saída pela separação, com a rota de separação consumindo o Suprimentos.

## Decisões já tomadas (04/12/2026)

- Fornecedor: visão do parceiro com papel Fornecedor, sem cadastro próprio. Suprimentos edita só o papel (condição de pagamento, situação, classe e nota). Dados gerais no Comercial.
- Empresa (`company_id`) na requisição e no fornecedor.
- Almoxarifado: livro de movimentos (inventário inicial, inventário, entrada por recebimento, saída por consumo da OP, devolução). O saldo é a soma. Cada item precisa de inventário inicial antes de liberar reserva. Integração de estoque com o Omie fica para depois.
- Reserva de insumo vem de demanda em Liberação e de OP enviada para separação. A saída da OP acontece conforme o almoxarifado separa (não ao concluir a OP nem ao iniciar a produção).
- Pedido de compra: entidade própria, enviada ao Omie na aprovação.
- Nota do fornecedor: média das notas de recebimento.
- Classe (A, B, C) e nota (1 a 5): do Suprimentos, no papel Fornecedor.
- Quem cotou pode aprovar, se tiver a funcionalidade.
- Homologação de matéria-prima (C1): adiada, sem trava de compra por enquanto.
- Origens agora: Proposta comercial e Ordem de produção.
- Ordem de implementação: Almoxarifado primeiro.

## Proposta para a Engenharia (aprovada em 04/12/2026; mesclada no `main`)

Mesclada no `main` de `thalamus2-engenharia-api` (commit `ef262bf`, branch `api-insumos-almoxarifado`, 91 testes passando). A API do Suprimentos já consome a rota (commit `213ceed`, na `main`).

Motivo: a tela do almoxarifado precisa escolher o insumo para iniciar o inventário. Hoje a Engenharia só entrega item pedido por id (`production-items`) ou produto vendável (`sellable-items`). A criticidade (C1 a C3, só matéria-prima) e o estoque mínimo já existem no cadastro da Engenharia; falta só uma rota que os entregue.

**Rota proposta (Engenharia):** `GET /api/internal/stock-items`, com `thalamus.internal` (sessão do usuário e `X-Internal-Key`), sem conferir funcionalidade, como `production-items`.

| Parâmetro | Regra |
| --- | --- |
| `q` | Opcional, até 80 caracteres. Busca em código e nome. |
| `ids` | Opcional, até 200 ids numéricos. Traz só esses itens. |
| `limit` | Opcional, padrão 50, máximo 200. |

Filtro fixo: item com o indicador de uso **Estoque** ligado, não excluído, situação Ativo, do tenant da sessão. Valores da versão publicada (alteração em revisão só vale depois de publicar).

Resposta: `{ items: [{ id, code, name, unit, type, lifecycle, company_id, criticality, minimum }] }`.
- `criticality`: `C1`, `C2`, `C3` ou `null`. Só matéria-prima tem valor; os demais saem `null`.
- `minimum`: número; `0` é "não informado" (mesma convenção dos pesos). O Suprimentos não alerta quando é zero.
- `type`: código do Omie (`00` a `08`). `company_id`: empresa do cadastro; o nome sai do módulo Administração.

Erros: sem sessão `401`; sem chave válida `403`; `ids` ou `limit` inválidos `422` com `invalid_parameters`.

**Efeito no Suprimentos:** a busca do inventário inicial usa esta rota com `q`; a lista de estoque usa `ids` para trazer código, nome, unidade, criticidade e mínimo em lote (hoje é uma consulta por item). `GET /api/internal/production-items/{id}` continua como está.

**Fora desta proposta:** a tela de Produtos da Engenharia não muda; a criticidade e o mínimo já são editados lá.

## Entrega oficial

**Core (`thalamus2-core-api`, branch `api-suprimentos-catalogo`, commit `bd354c7`, mesclada no `main`):** funcionalidades do módulo no catálogo.

**Engenharia (`thalamus2-engenharia-api`, branch `api-insumos-almoxarifado`, commit `ef262bf`, mesclada no `main`):** rota `GET /api/internal/stock-items` (ver "Proposta para a Engenharia").

**API (`thalamus2-suprimentos-api`, branch `main`, commits `0476381` e `213ceed`; correção da chave interna na consulta à Engenharia em `67642a4`, mesclada em `d28ba5e`):** Almoxarifado entregue com saldo por livro de movimentos, inventário inicial e contagem, reserva por OP (substitui a linha, idempotente), separação com chave (repetir não baixa de novo), liberação e as rotas internas para Operações. Rotas, permissões e códigos de erro em `thalamus2-suprimentos-api/docs/contrato-rotas.md`. 25 testes passando.

**Web (`thalamus2-suprimentos-web`, branch `main`, commits `4cdf6d0` e `2d99a29`):** scaffold do remoto e tela do Almoxarifado, com saldo, reserva, contagem e inventário inicial pela busca do cadastro da Engenharia. Testada com a casca local; o tenant de teste não tem insumo estocável, então a busca do inventário inicial volta vazia.

**API (`thalamus2-suprimentos-api`, branch `main`, commits `f14bddd`, `bffc412` e `e798527`, mais `8d3d90b` para a busca de insumo de Compras):** Demandas entregues (`DEM-NNNN`, origens Proposta comercial e Ordem de produção, deliberação, liberação com reserva e entrega) e Compras entregues (`REQ-NNNN`, cotações de até três por item, aprovação que gera `PC-NNNN`, registro da compra e recebimento com entrada no livro de movimentos, idempotente). Origem de compra direta (Criação direta da área, OS, Projeto e PAP) e Amostra não estão disponíveis e ficam escondidas na tela. Rotas em `thalamus2-suprimentos-api/docs/contrato-rotas.md`.

**Web (`thalamus2-suprimentos-web`, branch `main`, commits `7fe521f` (Demandas) e `89ca33a` (Compras e Recebimento)):** telas de Demandas, Compras (lista em três áreas e ficha da requisição com cotações, deliberação, compra e recebimento) e o painel Recebimentos no Almoxarifado, copiadas do Base44. Recebimento não tem rota própria: a entrada acontece na requisição e o painel só lista o que está programado.

**Core-web (`thalamus2-core-web`, commit `ab4f2b6`):** caminho `/compras` no módulo, para o fallback quando o remoto está fora do ar.

**Ainda não entregue:** pedido de compra no Omie (o `PC-NNNN` é gerado e o evento `PedidoCompraEmitido` fica pendente, sem manipulador até a conta de teste validar o mapeamento), as propagações para Operações, Engenharia e Comercial (listadas acima; dependem de aprovação) e a rota de Recebimento como tela própria (o menu "Recebimento" segue "Em breve" até haver decisão).

**Pendências da API:** mínimo e criticidade do item só saem quando a Engenharia publicar esses campos; a concorrência por item precisa ser validada em MySQL ou PostgreSQL (o SQLite de teste não trava linhas).

**Chave do item:** o `item_id` do cadastro da Engenharia. O código (`code`, ex.: `RF-10001`) é o que aparece na tela.
