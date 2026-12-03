# Contrato futuro do backend — Orçamentos

Este documento registra o schema `t2_orcamentos` do `thalamus2-financas-api` (frontend `thalamus2-financas-web`). Os setores vêm da API de Pessoas (`GET /api/sectors`), nunca do schema dela. A primeira entrega oficial cobre grupos, categorias, orçamento anual com distribuição mensal e destinação por setor, previsão, retenção por saldo com decisão e alerta (detalhe na seção "Primeira entrega"); planejamento assistido continua no mockup; o realizado do Omie tem reconciliação agendada na branch em revisão (seção "Estado da API (02/12/2026, branch ..., sem merge)"). O DRE desta entrega é a leitura descrita na seção Primeira entrega. Não define a ordem do produto: cadastros, operação, compras e vendas seguem funcionando no frontend até a vez de cada um. Login, empresa e permissão ficam no schema `t2_core`. O mockup de Finanças tem o DRE e Orçamentos. O orçamento destina o valor da categoria a setores utilizadores. Não há centro de custo no módulo. Contas a pagar e contas a receber aparecem no menu como abas em estruturação, sem dado: o título continua no Omie até elas serem desenhadas junto com Gestão de contratos e Ativos. O mockup continua sendo a referência funcional. Há um tenant só; a empresa (Roboflex, Zontec) é cadastro do módulo Administração e nenhuma entidade de Orçamentos leva `company_id` ainda (decidido módulo a módulo). Não há grupo econômico nem visão consolidada, conforme `docs/multitenancy.md`.

## Recursos

- `budget-groups`: grupos confirmados da taxonomia (01 Receita, 02 Deduções, 03 Custos, 04 Despesas variáveis, 05 Despesas fixas e 09 CAPEX) mais os grupos criados pela tela, com código de dois dígitos e nome livre (por exemplo `06. Despesas com pessoal`). Pertencem ao tenant.
- `budget-categories`: código gerado pelo servidor na sequência do grupo ou da categoria pai, nome único por nível dentro do tenant, grupo, categoria pai opcional (no máximo dois níveis), natureza (`Receita` ou `Despesa`, derivada do grupo), marcação de CAPEX, pessoa responsável, setor executor e situação.
- `budgets`: chave única `tenant_id + category_id + period` (`YYYY`), somente para categoria sem pai, valor informado, destinação por setor (`sector_id + amount`; a soma pode ficar abaixo do valor e não pode passar), distribuição mensal opcional (12 valores cuja soma é o valor do ano; sem ela, a lente divide em partes iguais), limiar de alerta e regra de bloqueio.
- `budget-entries`: ledger imutável de previsão e realizado pago, com valor original, saldo aberto, valor retido, origem, número da nota, vínculo opcional com o documento do Thalamus, projeto, setor utilizador e eventos. Pode apontar para subcategoria; os totais somam na categoria pai. Pertence ao tenant.
- `budget-exceptions`: fila do tenant para estouro de saldo, ausência/multiplicidade de categoria e falhas de sincronização.
- `budget-alerts`: ocorrência de alerta ou bloqueio do tenant, com limiar, uso, papéis avisados, situação e quem ficou ciente.
- `omie-payment-events`: evento externo idempotente por tenant de pagamento ou estorno.
- `budget-audits`: valor anterior, novo valor, usuário, data/hora, tenant e motivo (lista fechada, com texto livre só em "Outro").
- `group-budget-categories` e `tenant-category-mappings`: dimensão corporativa e mapeamento explícito para consolidar categorias de empresas do grupo.

## Endpoints mínimos

- `GET /api/budget-categories` e `POST /api/budget-categories` no tenant ativo
- `PATCH /api/budget-categories/{id}`
- `GET /api/budgets?year=YYYY&from_month=MM&to_month=MM&group=...&category_id=...` (intervalo de meses do mesmo ano; a fatia segue a distribuição mensal)
- `GET /api/dre?year=YYYY&from_month=MM&to_month=MM` (leitura)
- `GET /api/budgets/{category_id}/{period}/cost-center-suggestion` e `PUT /api/budgets/{category_id}/{period}/cost-centers`
- `PUT /api/budgets/{category_id}/{period}`
- `PATCH /api/budgets/{id}/configuration`
- `GET /api/budget-entries` com filtros por período, grupo, categoria, tipo, origem e projeto
- `POST /api/budget-forecasts` e `POST /api/budget-forecasts/{source_module}/{source_id}/cancel`
- `GET /api/budget-alerts` e `POST /api/budget-alerts/{id}/acknowledge`
- `GET /api/budget-exceptions` e `POST /api/budget-exceptions/{id}/decision` (com `category_id` quando for reclassificação)
- `POST /api/integrations/omie/payment-events`
- `POST /api/budgets/planning/growth` aplica um percentual sobre o realizado do ano anterior a um conjunto de categorias do tenant ativo
- `POST /api/budgets/planning/revenue-target` calcula o percentual da meta de faturamento e aplica a todas as categorias ativas do tenant
- `PUT /api/budgets/{category_id}/{period}/monthly` grava a distribuição mensal, rejeitando soma diferente do valor do ano
- `POST /api/budgets/planning/seasonality` reparte o ano de cada categoria pelo peso mensal do realizado do ano anterior; categoria sem orçamento ou sem base fica como está

Todo request mutável exige validação explícita. Erros usam `message`/`error`, conforme o padrão do backend.

## Regras transacionais

1. O Financeiro mantém categorias, orçamento e configuração e trata pagamentos retidos. O Gestor libera ou recusa lançamento acima do saldo. O Admin faz as duas coisas. O Financeiro não autoriza a exceção de saldo. Categorias conciliam com o Omie nos dois sentidos pela chave externa. O valor é anual e fica na subcategoria; a macro guarda a soma. Um total no grupo ou na macro é dividido em partes iguais. Mês, trimestre e semestre são consultas proporcionais. O bloqueio usa o saldo do ano. O orçamento permanece no Thalamus.
2. Uma previsão acima do saldo, com bloqueio ativo, é gravada como retida (fora do saldo) e abre exceção. Compra e contratação da origem ficam bloqueadas até a liberação.
3. Liberar aplica o valor retido; recusar cancela a previsão retida. Cancelar a origem encerra a exceção.
4. Reclassificar um pagamento retido reprocessa o evento Omie com a categoria escolhida e cria o realizado na mesma transação.
5. Pagamento reduz o saldo aberto da previsão e cria realizado pago. Estorno cria realizado negativo e reabre a previsão até o valor original.
6. O id externo do evento Omie deve ter índice único por tenant. Repetição retorna o resultado existente sem novo efeito.
7. Evento Omie, ledger, alerta e auditoria são persistidos na mesma transação.
8. Cruzar o limiar cria uma ocorrência por categoria, mês e limiar. Ela avisa a pessoa responsável da categoria e o Financeiro. O ciente é aceito dessa pessoa, do Financeiro ou do Admin; outro usuário recebe erro. Voltar abaixo do limiar encerra a ocorrência.
9. A categoria que recebe valor destina o ano a setores, em valor. Cada linha exige setor e valor maior que zero. A soma pode ficar abaixo do valor da categoria; o restante não libera demanda. A soma não pode passar. Sem linhas, a destinação some. Categoria com subcategoria não destina: o valor dela é a soma. Receita, dedução e depreciação não recebem utilizador. A pessoa responsável e o setor executor ficam na categoria. Sem categoria aparece para o Financeiro. Sem vínculo aparece para quem está no setor executor. Saldo excedido aparece para a pessoa responsável. O lançamento guarda o setor utilizador; não há código de centro de custo.
10. O DRE é uma leitura entre dois meses do mesmo ano, da empresa ou da soma autorizada do grupo: seções no formato da referência (receita, deduções, custos, variáveis, fixas, EBITDA, premiação, depreciação, não operacionais, lucro e CAPEX fora do resultado). Depreciação sai dos ativos, proporcional aos meses. A premiação estimada usa a nota calculada com os mesmos fatos dos indicadores. Contas ainda sem módulo ficam zeradas. A leitura em frases do período sai dos mesmos números e substitui a antiga tela Leitura financeira.
10. Recebimento físico e conclusão de serviço não criam realizado. A nota do Omie é a fonte do custo. Sem o documento de origem, o Financeiro vincula na mão. Compras, projetos e as outras origens passarão a enviar esse vínculo.
11. A visão geral acompanha custo, despesa e investimento (grupos que não são receita nem dedução) e não armazena totais derivados. Financeiro e Admin veem todas as categorias; os demais veem só as contas em que são o responsável. Receita e dedução são planejadas à parte e lidas no DRE. Depreciação orçada sai dos ativos; a categoria correspondente classifica o lançamento e não recebe um segundo valor. Conta sem orçado, realizado e previsão no intervalo não entra nessa visão. A origem do desvio de uma conta agrupa previsão aberta e realizado do intervalo pelo setor do lançamento e compara com o valor destinado ao setor; o que não tem utilizador não libera demanda. O DRE mostra o pago por setor.
12. Toda mutação usa o tenant resolvido no servidor a partir da sessão; `tenant_id` nunca é aceito livremente no corpo do request.
13. Não há visão de grupo econômico: as categorias são do tenant. Se um dia houver mais de uma empresa com orçamento próprio, o mapeamento corporativo será desenhado então.

## Primeira entrega (`thalamus2-financas`)

A tela `/orcamentos` do mockup foi copiada para `thalamus2-financas-web` (`BudgetsView`, `BudgetRecord`, `PeriodScopeBar`, `usePeriodScope`, `domain/budget.ts`), trocando só a origem dos dados por um adaptador (`stores/orcamentos.ts`). O sino da casca (`thalamus2-core-web`) mostra as previsões retidas e os avisos de limiar lendo esta API. A tela `/dre` também foi copiada (`DreView`, `domain/dre.ts`), lendo `GET /api/dre`.

Rotas sob `core.session` e `feature:modulo.orcamentos.consultar`. Quem só consulta vê as contas em que é responsável (com pais e filhas); quem gere planejamento ou categorias vê todas.

| Rota | Permissão extra | Faz |
| --- | --- | --- |
| `GET /api/budget-workspace?year` | — | Tudo o que a tela precisa do ano: grupos, categorias, orçamentos (com mensal e setores), lançamentos do ano e do anterior, exceções, alertas, abordagens do assistente e simulação salva. |
| `GET /api/budget-groups` | — | Grupos fixos e criados, mais a lista de motivos de alteração |
| `POST /api/budget-groups` | `categorias.gerir` | Grupo novo com código livre de dois dígitos |
| `GET /api/budgets?year&from_month&to_month` | — | Visão por grupo: orçado da fatia, previsto, realizado, saldo, uso, sinais, retenções e alertas pendentes |
| `GET /api/budget-categories` | — | Opções de categoria (folha, natureza, situação) |
| `GET /api/budget-categories/{id}?year` | — | Conta com orçamento do ano, distribuição, setores, subcategorias, previsões, exceções, alertas e histórico |
| `POST /api/budget-categories` | `categorias.gerir` | Categoria ou subcategoria; a primeira subcategoria herda orçamentos, setores, responsável e executor |
| `PATCH /api/budget-categories/{id}` | `categorias.gerir` | Renomear, inativar ou reativar com motivo; inativar leva as subcategorias |
| `PUT /api/budget-categories/{id}/assignment` | `categorias.gerir` | Responsável (diretório do core) e setor executor (Pessoas) |
| `PUT /api/budget-categories/{id}/budgets/{year}` | `planejamento.gerir` | Valor do ano com motivo; na categoria pai divide em partes iguais entre as subcategorias ativas |
| `PUT /api/budget-categories/{id}/budgets/{year}/monthly` | `planejamento.gerir` | Doze valores; a soma vira o valor do ano |
| `PATCH /api/budget-categories/{id}/budgets/{year}/configuration` | `planejamento.gerir` | Limiar de alerta e bloqueio acima do saldo |
| `PUT /api/budget-categories/{id}/budgets/{year}/allocations` | `planejamento.gerir` | Setores utilizadores; soma até o valor da conta |
| `POST /api/budget-forecasts` | `planejamento.gerir` | Previsão idempotente por `source_module` + `source_id`; acima do saldo com bloqueio fica retida |
| `POST /api/budget-forecasts/cancel` | `planejamento.gerir` | Cancela pela origem, com motivo; encerra exceção e bloqueio |
| `POST /api/budget-planning/growth` | `planejamento.gerir` | Percentual sobre o realizado do ano anterior, por conta |
| `POST /api/budget-planning/revenue-target` | `planejamento.gerir` | Meta de faturamento: calcula o crescimento sobre a receita do ano anterior e aplica a cada conta |
| `POST /api/budget-planning/approach` | `planejamento.gerir` | Abordagem conservadora, média ou agressiva do assistente |
| `POST /api/budget-planning/seasonality` | `planejamento.gerir` | Reparte o ano pelo peso de cada mês no realizado do ano anterior |
| `POST /api/budget-simulations/{year}` | `planejamento.gerir` | Salva o retrato do plano do ano (uma simulação por empresa e ano) |
| `POST /api/budget-simulations/{year}/apply` | `planejamento.gerir` | Copia a simulação salva para o orçamento |
| `GET /api/budget-exceptions?status` | — | Fila de "Saldo excedido" |
| `POST /api/budget-exceptions/{id}/decision` | `liberar_saldo` | Liberar aplica o retido; recusar cancela a previsão. Justificativa obrigatória |
| `GET /api/budget-alerts?status` | — | Alertas e bloqueios (com `exception_id` do bloqueio) |
| `POST /api/budget-alerts/{id}/acknowledge` | responsável ou quem gere | Ciente no alerta de limiar; bloqueio só se encerra com a decisão |
| `GET /api/my-tasks` | só sessão (sem `orcamentos.consultar`, lista vazia) | Minhas tarefas da casca no formato único: alertas abertos que a pessoa vê ("Orçamento em alerta · ano", com a ação Ciente quando pode dar ciente; "Lançamento retido por saldo" no bloqueio) e exceções pendentes que ela pode decidir ("Liberar X acima do saldo"), como `tasksForRole` do mockup. Etapa 1 do mockup v78, 30/11/2026 |

Tabela nova: `budget_simulations` (`tenant_id`, `year`, `lines` json, `saved_by`, `saved_at`; única por empresa e ano).

Diferenças em relação ao contrato acima e ao mockup:

- O valor mora na folha (categoria sem subcategoria ou subcategoria), e a categoria pai mostra a soma.
- `orcamentos.gerir` foi dividida em `orcamentos.planejamento.gerir` (valores, regra, setores, simulação, previsões) e `orcamentos.categorias.gerir` (cadastro, responsável e executor). No mockup, regra e destinação ainda pedem `categorias.gerir`; no oficial pedem `planejamento.gerir`.
- O cancelamento é `POST /api/budget-forecasts/cancel` com `source_module`, `source_id` e motivo no corpo.
- Hoje a previsão é registrada e cancelada à mão na ficha, com `source_module` = `Manual` (só no oficial). Compras e contratos usarão a mesma rota quando forem oficiais.
- Mudar o valor de uma conta mantém a participação dos setores sobre o valor; reduzir abaixo do destinado reduz os setores na mesma proporção. Mudar o valor do ano refaz a distribuição mensal em doze partes.
- O ciente fica com quem gere ou com quem foi avisado (`notified_user_ids`). O aviso aparece na tela e no sino; ainda não há e-mail.

### DRE

`GET /api/dre?year&from_month&to_month` fica em `routes/dre.php`, exigido dentro do grupo autenticado (`core.session`) e com a permissão `modulo.dre.consultar`. Não herda `modulo.orcamentos.consultar`. A rota não lê tenant enviado pelo navegador.

O cálculo segue a regra 10 e `dre.ts`: receita, deduções, custos, variáveis, fixas, EBITDA, premiação, depreciação, não operacionais, lucro e CAPEX fora do resultado. Orçado é a fatia das categorias no intervalo; realizado é o lançamento `Realizado pago` ou `Realizado recebido` ainda não cancelado. Previsão não entra. A leitura em frases sai desses mesmos números. Depreciação e premiação ficam zeradas e a resposta diz o motivo: Ativos e Indicadores ainda não são oficiais. Receitas e despesas não operacionais e os impostos sobre o lucro também ficam zerados, porque não há conta. Contas a pagar e a receber não entram.

Ainda não foi entregue:

- O realizado pago e recebido: no `main` da API, o evento de pagamento do Omie não existe e nada cria `Realizado pago` e `Realizado recebido`, que a API já soma no saldo e no planejamento; as colunas ficam zeradas. A origem passa a existir na branch em revisão descrita abaixo.
- A depreciação orçada, que vem de Ativos. No DRE a linha fica zerada até lá. A premiação também fica zerada até Indicadores ser oficial.
- As contas a pagar e a receber.
- A sincronização de categorias com o Omie, o vínculo com nota fiscal e as exceções "Sem categoria" e "Sem vínculo" (a "Sem categoria" do pagamento está na branch em revisão).
- O dossiê do assistente (mercado, internet, atas) continua texto de demonstração, como no mockup.

Tudo isso continua no mockup.

### Estado da API (02/12/2026, branch `financas-api-omie-pagamentos-realizado`, sem merge)

A origem do realizado é uma reconciliação agendada, não um evento: o Omie não empurra pagamento.

- `financas:omie-reconciliar` roda a cada 15 min (`FINANCAS_OMIE_RECONCILE_MINUTES`). Lê `ListarMovimentos` pela data de pagamento, com a empresa padrão (`OmieClient::forTenant`), paginado (teto de `FINANCAS_OMIE_MAX_PAGES` páginas por rodada, com retomada) e janela de sobreposição de 3 dias.
- Idempotência por `OmieBudget` e `omie_payment_events` (id da baixa, único por tenant). Categoria sem mapa vira exceção "Sem categoria" e é reavaliada quando a categoria passa a existir.
- Omie fora do ar, sem chave ou acima do limite não grava nada, e o realizado fica indisponível, nunca zero.
- Adoção por tenant: `financas:omie-adotar {tenant} {aaaa-mm-dd}` ou `PUT /api/integrations/omie/payments/adoption` (`planejamento.gerir`). Sem data de adoção, nada é lido.
- `POST /api/integrations/omie/payments/reconcile` (`planejamento.gerir`) roda uma rodada na hora. `GET /api/integrations/omie/payments/status` (`modulo.orcamentos.consultar`) devolve `available`, `stale`, `status` e `last_error`. O workspace e o DRE trazem o bloco `realized_source` com a mesma situação.
- Pendências: estorno e pagamento parcial não tratados; formato de `ListarMovimentos` não conferido com conta real do Omie; sem filtro por data de alteração; mais de um Omie por tenant não resolvido; a tela ainda não mostra `realized_source` (decisão do mockup).

## Pré-requisitos da implementação

A API do 2.0 deve criar antes o módulo Core (empresas, grupos econômicos, usuários, associações e permissões). A implementação exige migrations, policies, form requests, serviços transacionais e consumidor/webhook Omie idempotente, todos com contexto de tenant.

Antes de publicar as rotas, confirmar a taxonomia completa de categorias e subcategorias, o mapeamento das categorias corporativas e o payload real de pagamentos/estornos fornecido pela conta Omie da Roboflex.
