# Contrato do backend — CRM

Repositório `thalamus2-comercial`: API em `api/` (schema `t2_comercial`) e tela em `web/`. O CRM divide o schema com Parceiros (`docs/contrato-backend-parceiros.md`): o cliente da oportunidade é o parceiro com papel Cliente ativo, no mesmo schema. Produtos vêm da API de Engenharia. A referência funcional é o mockup: `src/domain/enterprise.ts` (seção CRM e Propostas), `src/domain/crmBrief.ts` e `src/views/crm`.

## Recursos

| Recurso | Campos principais |
| --- | --- |
| `opportunities` | cliente (parceiro), título, responsável (conta do core), etapa, probabilidade, valor, MRR, temperatura, tipo (`Venda`, `Locação`), previsão de fechamento, origem, contato, telefone, e-mail, próxima ação, observação, motivo da perda |
| `activities` | oportunidade, tipo (`Ligação`, `E-mail`, `Reunião`, `Tarefa`), data e hora, texto, pauta, setor, concluída |
| `proposals` | oportunidade, cliente, desconto (%), validade, data sugerida, condição de pagamento, situação (`Rascunho`, `Enviada`, `Aceita`, `Recusada`), motivo da recusa |
| `proposal-lines` | proposta, produto (id na Engenharia), descrição, quantidade, preço unitário |
| `sales-goals` | empresa (`company_id`), ano, valor, doze meses |

## Endpoints

- `GET|POST /api/opportunities` (`?group=1` lê o grupo autorizado; `?status=` filtra), `GET|PATCH /api/opportunities/{id}` (`PATCH` aceita `partner_id` para trocar o cliente e `vertical`, que grava no cadastro do cliente)
- `POST /api/opportunities/{id}/stage`, `POST /api/opportunities/{id}/advance`, `POST /api/opportunities/{id}/lose`
- `POST /api/opportunities/{id}/activities` (`update_status` copia o texto para o status), `POST /api/activities/{id}/toggle`, `GET /api/agenda`
- `POST /api/opportunities/{id}/proposals`, `GET /api/proposals` (`?group=1`), `GET|PATCH /api/proposals/{id}`
- `POST /api/proposals/{id}/lines`, `PATCH|DELETE /api/proposals/{id}/lines/{line}`
- `POST /api/proposals/{id}/advance`, `POST /api/proposals/{id}/reject`
- `GET /api/crm/dashboard?year=YYYY` (funil por etapa, ganho, perdido, meta)
- `GET /api/crm/scope` (se a sessão pode ler o grupo e quais empresas), `GET /api/sales-goals?year=&group=1`, `PUT /api/sales-goals/{year}`

## Permissões

| Funcionalidade | O que libera |
| --- | --- |
| `modulo.crm.consultar` | Ler oportunidades, agenda, propostas, metas e painel |
| `modulo.crm.gerir` | Criar e alterar oportunidades, atividades e propostas, e gravar a meta comercial do ano |
| `crm.desconto.aprovar` | Aprovar ou devolver proposta Em aprovação (desconto acima do limite). Quem pediu não aprova |

## Regras

1. Etapas: Novo contato (10%), Levantamento (20%), Qualificação (35%), Proposta (55%), Ganho (100%), Perdido (0%). Mudar a etapa atualiza a probabilidade. Voltar para uma fase anterior exige motivo, gravado no histórico da oportunidade; avançar não exige. Origem, motivo de perda e motivo de recusa vêm das listas de Cadastros gerais (Site, Feira, Indicação, Prospecção; Preço, Prazo, Solução, Concorrente, Cancelamento, Outro; Preço, Prazo, Solução, Concorrente, Outro).
2. Oportunidade nova exige título e cliente com papel Cliente ativo. Nasce na primeira fase da trilha (Novo contato em Produtos, Prospecção em Soluções) e Morna.
3. Oportunidade encerrada (Ganho ou Perdido) não é editada: ganha não é perdida e perdida não reabre.
4. Ganho só vem da proposta aceita. Perdido só com motivo; as propostas em andamento são canceladas com o mesmo motivo.
5. Atividade exige texto. A próxima ação da oportunidade é a primeira atividade pendente em ordem de data.
6. Proposta só em oportunidade aberta. Criar proposta leva a oportunidade para Proposta, se estiver antes.
7. Só rascunho é editado. Situações: Rascunho, Em aprovação, Enviada, Aceita, Recusada, Vencida, Cancelada, com número de versão. Desconto acima de 15% leva a proposta para Em aprovação; outra pessoa com `crm.desconto.aprovar` aprova (envia) ou devolve ao rascunho com motivo. Enviada passa a Vencida quando a validade termina. A validade nasce com 7 dias úteis (segunda a sexta, sem feriados) a partir da criação ou da nova versão. A proposta traz o cenário fiscal (`1 - Venda direta` ou `2 - Venda indireta`; nasce pelo canal da oportunidade, indireta para Integrador e Revenda), o transporte (transportadora da lista de Parceiros, tipo de frete `1 - Contratação`, `3 - Transporte próprio` ou `9 - Sem ocorrência`, espécie, peso bruto, peso líquido e volumes inteiros; embalagem e pesos sugeridos pelo peso cadastrado dos produtos) e, por linha de produto, um padrão de personalização do cliente. Transporte, condições e personalização mudam até o cancelamento e são espelhados no pedido. Editar os itens gera nova versão: sai de enviada, aprovada, recusada ou vencida e cancela a anterior; editar uma aprovada cancela o pedido ainda não planejado e reabre a oportunidade em Proposta; de Em planejamento em diante, os itens só mudam voltando a etapa ou cancelando. O canal é Direto, Mercado Livre ou Representante. Cancelar vale em qualquer etapa e exige motivo; pedido já planejado é cancelado com registro para o PCP encerrar as OPs. Quantidade maior que zero e preço não negativo. A linha de produto usa o produto liberado para venda na Engenharia; o preço padrão é o da Engenharia.
8. O valor da oportunidade acompanha o total da proposta em edição: soma de quantidade × preço, menos o desconto.
9. Enviar exige ao menos uma linha. Aceitar exige ao menos um produto, proposta dentro da validade, e leva a oportunidade para Ganho. **Proposta e pedido de venda são um documento só para o usuário:** uma ficha, um número (o da proposta) e uma etapa (Rascunho, Em aprovação, Enviada, Aprovada, Em planejamento, Em produção, Expedição, Faturada; ou Recusada, Vencida, Cancelada). A etapa é escolhida na faixa da proposta (`sales_stage`), como no base44: qualquer etapa pode ser escolhida, e voltar exige justificativa registrada no histórico. Aprovada aceita a proposta e cria o pedido; Em planejamento confirma o pedido para Operações; Faturada registra a nota (no mockup, um número `NF-SIM-` quando o pedido não tem nota); Em produção e Expedição só registram a etapa. Sem etapa escolhida, a etapa sai do pedido (Aprovada até a análise, Em planejamento até as OPs, Em produção até a expedição, Faturada com a nota). A nota só aparece na etapa Faturada. Por baixo continuam dois registros porque Produção, Expedição e Omie leem o pedido. A lista Pedidos de venda mostra uma linha por documento; rascunho e versão substituída ficam só na ficha da oportunidade; pedido sem proposta (importado do Omie) aparece com o próprio número. O aceite cria o **pedido de venda no Thalamus**, aguardando análise, com as linhas e a revisão liberada de cada produto, a personalização escolhida (nome do padrão no momento do aceite), o cenário fiscal e o transporte. A confirmação do pedido o envia ao Omie quando a empresa usa o Omie e a fonte de Pedido de venda está decidida; sem Omie, o pedido fica só no Thalamus.
10. Recusar exige motivo e vale para proposta enviada (vira Recusada) ou em aprovação (volta a Rascunho).
11. Meta: doze valores não negativos; sem meses, o ano é dividido por igual e o último mês absorve o resto.

## Integrações da primeira entrega

- **Vendedor:** conta do core, escolhida em `GET /api/directory` do core (contas ativas da empresa, sem e-mail). A oportunidade guarda `owner_user_id` e o nome no momento da escolha. Sem escolha, o vendedor é quem cria.
- **Cliente:** `GET /api/partners?role=Cliente&active=1` abre com `modulo.crm.consultar`, sem exigir o cadastro de parceiros. Criar cliente na mesma tela exige `modulo.parceiros.gerir`.
- **Produto:** a Engenharia expõe `GET /api/sellable-items?q=` e `GET /api/sellable-items/{id}` só com sessão (`id`, `code`, `description`, `unit`, `price`; 404 quando o item não está liberado para venda). O CRM lê pelo `InternalClient` com o token do usuário. Fora do ar, a linha de produto é recusada com `dependency_unavailable`. A linha guarda `list_price`, o preço da Engenharia no momento, para a tela mostrar quanto a negociação se afastou da tabela.
- **Pedido:** o aceite grava `PropostaAceita` no `kernel_outbox` na mesma transação, com parceiro (documento e razão social), condição de pagamento, data sugerida, total e linhas (`product_id`, `product_code`, quantidade e preço). A publicação para o Omie é da integração, ainda não implementada.
- **Status:** a oportunidade tem `status_note` (situação atual, texto livre). Sem status, sem ação pendente ou com previsão vencida, a tela mostra o sinal de atenção.

- **Sem grupo:** não há consulta consolidada; `?group=1`, `own` e `GET /api/crm/scope` deixaram de existir. A empresa (Roboflex, Zontec) é cadastro do módulo Administração e o CRM ainda não carrega `company_id`; o pedido segue para o Omie da empresa padrão enquanto isso.

## Revisão da rotina comercial (pacote CRM, novembro de 2026)

Referência no mockup: `src/domain/enterprise.ts` (trilhas, Discovery, aceite por trilha, implantação), `src/domain/crmEffort.ts` (esforço), `src/domain/crmRoutine.ts` (faturamento, carteira, canais, MCP), `src/domain/crmMigration.ts` (migração) e `src/tests/crm.test.ts`.

| Recurso novo | Campos principais |
| --- | --- |
| `opportunities` (acréscimos) | trilha (`Produtos`, `Soluções`, derivada da etapa), soluções de interesse, Discovery (escopo, dor, decisor, prazo), `implementation_started_at`, tipo `Recorrente` |
| `activities` (acréscimos) | tipo `Visita` e `Recompra`, resumo, participantes, `completed_at` (a data da interação), `registered_at`, referências, anexos (até 5 de 10 MB), `origin` (`mcp`), `idempotency_key`, próxima ação |
| `seller-links` | conta do core, empresa, perfil (`carteira`, `abertura`, `canais`), equipe, início |
| `effort-rules` | empresa, perfil, vigência, quatro indicadores, `green_at`, dias de cobertura por classe |
| `effort-records` | empresa, vendedor, tipo, dia, nota, situação (`recorded`, `pending`, `approved`, `returned`), motivo, histórico, `source` único |
| `partner-owners` | cliente, responsável, de, até (vigências) e `commercial_class` no cliente |
| `sale-invoices` | empresa, pedido, número, chave fiscal, emissão, valor, unidade (MRR, Implantação, Venda avulsa), situação, conciliação, intercompany, devolução |
| `sales-goals` (acréscimo) | versão, quem salvou, quem aprovou, dia de corte |
| `channel-cases` | empresa, canal, parceiro, identificador externo, responsável, prazo, resposta, pedido |

Funcionalidades novas (todas a registrar no `FunctionalityCatalog.php` do core, com o perfil `Supervisão comercial`): `crm.equipe.consultar`, `crm.evidencia.revisar`, `crm.regua.gerir`, `crm.meta.aprovar`, `crm.carteira.gerir`.

Regras novas:

12. Trilha Produtos: Novo contato, Levantamento, Qualificação, Proposta, Ganho. Trilha Soluções: Prospecção, Discovery, Cálculo de custo, Proposta, Demonstração, Conquistado, Implantação. Só as fases em aberto entram no funil; Conquistado e Implantação contam como ganho.
13. Sem Discovery completo (escopo, dor, decisor, prazo e ao menos uma solução), a oportunidade de Soluções não passa de Discovery. Conquistado só vem do aceite; Implantação só por `startImplementation`.
14. Aceite: Soluções → Conquistado, sem pedido. Locação → contrato de locação, sem pedido. Produtos → um pedido, com canal e dono da conta. Aceite repetido é idempotente.
15. Meta de faturamento só vale depois de aprovada; quem salvou não aprova. Realizado por competência: nota autorizada, conciliada, sem duplicata (empresa + chave fiscal), sem intercompany, sem devolução e emitida até o dia de corte. Sem conciliação é "sem conciliação", nunca zero.
16. Esforço: a data da interação define a semana (segunda a domingo); pendente e devolvida ficam fora do placar; ninguém revisa o próprio registro; devolver exige motivo; o evento de origem é idempotente por `source`. Semana verde com 3 de 4 indicadores. A régua muda por vigência e a semana usa a vigente nela.
17. Carteira: cliente sem responsável vigente vai para a triagem; trocar o responsável fecha a vigência anterior na véspera. Classes A, B e C; sem classe fica em branco.
18. Pedido de canal mantém o dono da conta e só se liga a atendimento do mesmo cliente e canal; dedupe por empresa + canal + identificador externo.
19. Registro via MCP é idempotente por chave, ou por vendedor + provedor + identificador externo; conclui a tarefa existente preservando prazo e anexos; o autor é "ChatGPT via MCP · usuário".
20. Anexos: até 5 arquivos de 10 MB (pdf, png, jpg, jpeg, webp, txt, csv, docx, xlsx, pptx, mp3, m4a, wav).

Simulação no mockup (vira integração real): notas fiscais e conciliação (Omie), Agenda do Google e Meet, ChatGPT/MCP, armazenamento de anexos e os valores de partida da régua. Sem regra aprovada ainda: meta de parceiros ativos do perfil de canais ("A calibrar") e a régua de cobertura por classe.

## Revisão de telas (protótipo paralelo, novembro de 2026)

Referência no mockup: `src/domain/commercial.ts` (painel, metas, Minhas tarefas, ações externas, clientes), `src/domain/enterprise.ts` (`setSalesGoal`, `approveSalesGoal`, `addActivity`, `completeActivity`, `tasksForRole`), `src/views/crm/CrmDashboardView.vue`, `src/views/crm/OpportunityPage.vue`, `src/views/TasksView.vue` e `src/tests/comercialRegras.test.ts`.

| Recurso | Mudança |
| --- | --- |
| `opportunities`, `proposals`, `sales-orders` | `company_id` (empresa do cadastro interno). Herança: cliente → oportunidade → proposta → pedido. O pedido vai ao Omie da empresa dele |
| `sales-goals` | chave passa a ser empresa + ano; uma meta por empresa, cada uma com a própria aprovação |
| `project-requests` (novo) | código `PRJ-0001`, oportunidade, título, prazo, situação (`Em análise`, `Aprovada`, `Recusada`), quem pediu, quem decidiu, observação, projeto criado |
| `demands` (acréscimo) | `unit_price` (preço do catálogo de venda no momento do pedido), origem `Oportunidade` |

Endpoints a definir: `PUT /api/sales-goals/{year}?company_id=` (vazio = todas as empresas ativas, cada mês aberto dividido por igual), `POST /api/sales-goals/{year}/approve` com a lista de empresas, `POST /api/opportunities/{id}/demands`, `POST /api/opportunities/{id}/pap` (chama a rota interna `POST /api/revision-requests` da Engenharia e guarda o código do PAP), `POST /api/opportunities/{id}/project-requests`, `POST /api/project-requests/{id}/decide` e `GET /api/my-tasks` (consolidado de todas as áreas).

Regras novas:

21. Meta por empresa. Gravar com "Todas as empresas" divide cada mês aberto igualmente entre as empresas ativas (a última absorve o resto). Mês que já passou fica congelado; ano encerrado não muda; a soma precisa ser maior que zero. Ratear igualmente nunca recusa nem fica negativo: o último mês aberto absorve o resto. Quem gravou não aprova.
22. Painel: o recorte é uma empresa ou a soma das ativas. Conversão sem encerradas é 0%. Em aberto conta oportunidades abertas e propostas fora de Faturada e Cancelada. Pendência na ordem Ação vencida > Sem próxima ação > Sem responsável > Em dia. Tempo em aberto conta da primeira proposta ou, sem proposta, da ação mais antiga.
23. Ações: Tarefa nasce com a data de hoje; Reunião exige pauta; Visita exige ata com 3 letras; Ligação é registrada concluída. Evidência com ao menos 3 letras; participantes opcionais (reunião e visita sem participantes ficam em conferência).
24. Demanda da oportunidade: item do catálogo de venda (produto vendável com preço ou serviço vendável), quantidade e entrega; vai a Compras com o preço. CAC = Σ quantidade × preço das demandas não canceladas. PAP: título e prazo (a partir de hoje), só em oportunidade aberta; vira um pedido de revisão Em avaliação na Engenharia (Revisões), com origem "Oportunidade comercial" e documento de origem igual ao número da oportunidade. Aceito, a Engenharia abre a mudança de engenharia com os produtos da oportunidade. A ação na oportunidade mostra a situação do pedido (Em avaliação; Em andamento com a mudança e a etapa dela; Concluído, como entregue; Recusado com o retorno). Contrato do PAP em `docs/contrato-backend-produtos.md`. Projeto: pedido de avaliação para a Gestão; aprovar cria o projeto do tipo Cliente ligado à oportunidade, recusar exige motivo, quem pediu não decide.
25. Proposta: nova proposta na mesma oportunidade e edição de itens criam a versão seguinte do mesmo número (`PROP-<número da oportunidade>-vN`); a anterior é cancelada como "Substituída pela versão N". Na criação, entrega e cenário fiscal são obrigatórios e começam vazios; a validade é só leitura. Voltar etapa exige justificativa de 3 caracteres.
26. Minhas tarefas: tudo o que é da pessoa ou do perfil, de qualquer área; Admin e Gestor veem todas. Situações Vencida, Hoje, A vencer, Concluída, Entregue (pedido atendido pelo módulo dono) e Devolvida (evidência devolvida). Abas A fazer, Demandas, Concluídas e Ajustes de registro.

## Kit com serviço, prévia da explosão e pendências da importação (dezembro de 2026)

Referência no mockup: `src/domain/catalogExtensions.ts` (`kitExplosion`, `explodeKitLines`), `src/domain/enterprise.ts` (`acceptProposal`, `confirmSalesOrder`, `proposalOrderPreview`), `src/domain/crmRoutine.ts` (`openLegacyImportIssues`, `assignLegacyIssueOwner`), `src/components/KitExplosionPreview.vue`, `src/views/crm/TeamView.vue` e `src/tests/kitService.test.ts`. Delta para os repositórios oficiais em `docs/delta-mockup-para-oficial-kit-servico.md`.

| Recurso | Mudança |
| --- | --- |
| `sales-order-lines` | `product_id` passa a ser opcional; `service_id` e `is_service` (já existe no oficial) para a linha de serviço vinda do kit. `revision` só na linha de produto |
| `GET /api/proposals/{id}/explosion` (já existe no oficial) | cada linha traz `product_id` ou `service_id`, `is_service`, código, descrição, unidade, quantidade, preço rateado e o kit de origem; `issues` com `code`, `kit_id` e `message` |
| `legacy-import-issues` (já existe no oficial) | `{id, company_id, legacy_id, opportunity_id, opportunity, kind, given_owner_id, given_owner_name, detail, created_at}`; `kind` = `owner_missing` ou `owner_unknown`. A tela usa `POST`/`PUT` da oportunidade para gravar o vendedor |

Regras novas:

27. Explosão do kit virtual no aceite (trilha Produtos): cada componente da estrutura vigente vira uma linha, produto ou serviço, com quantidade = quantidade do componente × quantidade do kit (3 casas) e preço = preço do kit × preço do componente ÷ Σ(quantidade × preço) (2 casas). Um nível só. O preço do produto é o vigente na tabela padrão; o do serviço é o do banco de serviços.
28. O aceite recusa, sem gravar nada, com o primeiro motivo: `kit_without_components` (sem composição), `kit_component_inactive` (produto não Ativo ou serviço não Ativo/excluído), `kit_component_quantity` (quantidade ≤ 0) e `kit_component_without_price` (sem preço de tabela no produto, preço ≤ 0 no serviço, ou soma dos preços zero). A confirmação do pedido confere de novo que o serviço segue ativo.
29. Linha de serviço (`is_service`): não gera OP, reserva, separação nem embarque; não entra no planejamento nem na expedição. No Omie vai como item de serviço do pedido; a NFS-e e a tributação do serviço são do Omie.
30. Prévia (`O que o pedido vai receber`): mesma conta do aceite, sem gravar, na gaveta e na página da proposta, só na trilha Produtos e só antes do aceite (Rascunho, Em aprovação, Enviada). Mostra código, descrição, unidade, quantidade, preço rateado, Produto ou Serviço e os motivos de recusa em texto claro.
31. Pendências da importação do CRM anterior: aparecem na triagem da carteira (Painel › Equipe › Carteira) para quem tem `crm.carteira.gerir`, com o motivo e **Atribuir vendedor**. Atribuir exige vínculo comercial, grava o vendedor na oportunidade e encerra a pendência; a pendência também some quando a oportunidade ganha vendedor por outro caminho.

A validar com o negócio (o mockup escolheu o caminho que menos inventa):

- Componente de produto sem preço na tabela padrão recusa o aceite. Antes, o mockup usava o custo × 2,4 como peso; saiu para não inventar número e para ficar igual ao oficial. Componente comprado (tipo 01 ou 02) precisa de preço na tabela padrão só para o rateio.
- O preço do serviço é o campo do banco de serviços, sem tabela nem vigência.
- O serviço não entra no prazo sugerido da proposta.
- Diferença de centavos do rateio não é ajustada em nenhuma linha (igual ao oficial).
- Serviço avulso posto direto na proposta continua fora do pedido de Produtos (comportamento anterior, sem mudança).
- Código de serviço municipal (LC 116), ISS e retenções ficam no Omie; o Thalamus não os guarda.

## Pendente para o oficial

Revisado no mockup em novembro de 2026 e ainda não levado ao `thalamus2-comercial`: novas etapas e listas, aprovação de desconto, vencimento, versão e cancelamento da proposta, pedido nascido no Thalamus (hoje o oficial grava `PropostaAceita` no outbox), e `crm.desconto.aprovar` no `FunctionalityCatalog.php` do core. Revisão de novembro de 2026, vinda do protótipo paralelo: etapas Levantamento antes de Qualificação e sem Negociação, motivo ao voltar de fase, validade de 7 dias úteis, cenário fiscal, transporte e personalização por linha na proposta, e proposta e pedido como um documento só na lista (`salesDocuments`). Do pacote da rotina comercial, tudo acima. A lista de alterações por repositório está em `docs/pendencias-oficial-crm.md`.

## Entrega oficial

As telas de `thalamus2-comercial-web` são cópias das de `src/views/crm` e da gaveta `src/components/records/ProposalRecord.vue`, com as mesmas rotas (`/crm`, `/crm/oportunidades`, `/crm/oportunidade/:id`; `/crm/funil` e `/crm/agenda` saíram do mockup) e o mesmo `meta`. Hoje o oficial ainda tem a lista de propostas em `/crm/propostas` e no menu. No mockup ela saiu: as propostas ficam na ficha da oportunidade, as tarefas de aprovar desconto e cobrar retorno abrem a proposta pelo registro e `/crm/propostas` redireciona para `/crm/oportunidades`. A lista sai do oficial quando a evolução do CRM for copiada. Só a origem dos dados muda, por um adaptador (`web/src/stores/comercial.ts`) com os nomes da store do mockup.

- **Painel:** no oficial a meta ainda grava no tenant. O mockup passou a ter uma meta por empresa e o seletor Empresa (ver "Revisão de telas"); não há seletor de grupo.
- **Oportunidades:** igual, sem o CAC no cartão de prévia.
- **Nova oportunidade:** conversa com um assistente (`OpportunityChatDock`, estado em `stores/opportunityChat.ts`), minimizável e fixa no canto inferior direito, que substituiu o formulário. O assistente acha o cliente no cadastro, herda vertical e contato, deduz o restante do relato, cria a oportunidade (empresa ativa, vendedor logado, fria, primeira fase da trilha) e entrega o botão **Ver oportunidade**, que abre a ficha e minimiza a conversa para pedir ajustes. No mockup nada disso é real: as respostas são de exemplo, o áudio é um cronômetro e nenhuma oportunidade é criada. Contrato a definir para o oficial: endpoint do assistente (relato em texto ou transcrição, cliente por telefone ou nome, devolve a oportunidade criada e o que ficou em dúvida), idempotente por chave da conversa, com auditoria do que foi deduzido e do que foi confirmado.
- **Entrada pelo WhatsApp Web:** extensão do Chrome (`extensao-whatsapp/`) que acrescenta a opção **Criar oportunidade** ao menu de cada mensagem e abre o chat com o contexto da mensagem escolhida até a última da conversa, por `postMessage` (protocolo em `src/domain/whatsappContext.ts`). O cliente é achado pelo telefone do contato (8 últimos dígitos; telefone repetido em dois clientes não é escolhido). No mockup a conversa é um exemplo fixo. Para o oficial: ler a conversa real depende de ler a página do WhatsApp Web, sem API pública e sujeita aos termos do WhatsApp; a alternativa estável é a API do WhatsApp Business. Falta escolher quais mensagens enviar (LGPD) e autenticar a extensão.
- **Ficha da oportunidade:** igual, sem CAC, sem áudio e com as ações Tarefa, Reunião, E-mail e Ligação. O setor da tarefa vem dos setores do diretório do core. Oportunidade de outra empresa do grupo abre só para consulta.
- **Proposta e pedido (documento único):** a gaveta da proposta ganhou a faixa de etapas até Faturada, o cenário fiscal, a personalização por linha, o transporte e o bloco do pedido; a lista Pedidos de venda é uma linha por documento (`salesDocuments`) e o painel do pedido leva de volta à proposta. No oficial, a etapa depois de Aprovada só pode ser lida do pedido quando Vendas, PCP e Expedição forem oficiais; até lá, a faixa termina em Aprovada. A etapa escolhida à mão e a nota `NF-SIM-` são do mockup: no oficial, Em produção, Expedição e Faturada precisam vir de Operações e do Omie, ou a escolha manual precisa de regra aprovada de conciliação com o pedido.
- **Proposta (gaveta):** igual para produto, desconto, condições, envio, aceite e recusa. Mostra total, validade e entrega sugerida; o aceite mostra que o pedido aguarda o Omie.

**Estado da API (etapa 3a, 01/12/2026, branch `mockup-v78-etapa3-api` do `thalamus2-comercial-api`, sem pull request).** A API já entrega o que o mockup revisado tem para CRM, Propostas e Pedidos, e o contrato das rotas está em `docs/contrato-rotas.md` daquele repositório. A tela (`-web`, etapa 3b) ainda não usa nada disto.

- **Empresa:** `company_id` em Cliente (Parceria), Oportunidade, Proposta, Pedido e Meta, herdado do cliente e validado em Administração; Omie por `OmieClient::forSession`; eventos do outbox levam `company_id`. Produto não é filtrado por empresa. "Todas as empresas" é a soma das ativas. Vínculo comercial, canais e esforço não levam `company_id`.
- **Funil e Discovery:** trilhas Produtos e Soluções com fases e probabilidades; voltar de fase exige motivo; Discovery completo para Cálculo de custo e Proposta; implantação depois do aceite. Origem, solução e motivo de perda vêm das listas de Administração; lista vazia não inventa opção.
- **Proposta:** versão `PROP-<oportunidade>-vN`, validade de 7 dias úteis (vence sozinha), desconto acima de 15 % com aprovação de outra pessoa, cenário fiscal, transporte, padrões, edição de itens com nova versão. **Aceite por trilha:** Produtos gera o pedido e `PropostaAceita`; Soluções vai a Conquistado e grava `ImplantacaoHabilitada`, sem pedido; Locação vai a Ganho e grava `ContratoLocacaoAceito`, sem pedido.
- **Pedido:** nasce no aceite, confirma no Comercial (`PedidoConfirmado`), altera com motivo (`PedidoAlterado`) e cancela (`PedidoCancelado`, com aviso ao PCP se já planejado). Não há nota nem faturado: `invoice` é nulo e `NF-SIM-` não existe. **Em produção, Expedição e Faturada não são escolhidas pelo Comercial:** vêm de Operações por `POST /api/internal/sales-orders/{id}/stage` (`X-Internal-Key`), uma etapa por vez, com histórico e justificativa ao voltar; o Comercial só leva Aprovada e Em planejamento.
- **Meta e faturamento:** meta por empresa, 12 meses, aprovada por outra pessoa, meses passados congelados, último mês aberto absorve o resto; faturamento por competência com o realizado nulo sem conciliação.
- **PAP:** real. `POST /api/opportunities/{id}/pap` cria o pedido de revisão na Engenharia (`POST /api/internal/revision-requests`) e guarda o código; a situação é lida sob demanda com cache de 60 s. Demanda, avaliação de projeto e projeto continuam escondidos.
- **Outros:** esforço sem régua de partida (`rule_missing`), carteira e classe comercial, canais, registro por MCP idempotente ("ChatGPT via MCP"), anexos no disco `local` por empresa (5 de 10 MB), `GET /api/my-tasks` no formato `ModuleTask`, painel por trilha e comando de migração do CRM anterior (`comercial:migrar-crm`). Criar oportunidade por assistente, chat ou WhatsApp não foi levado; Google Agenda e Meet não são simulados.

**Estado da tela (etapa 3b, 01/12/2026, branch `comercial-web-empresa-pedidos-e-crm` do `thalamus2-comercial-web`, sem pull request).** A tela oficial é cópia das do mockup revisado, com adaptador sobre a API acima: Painel (seletor Empresa com "Todas as empresas", meta do ano, funil com selo, temperatura, lista com Empresa), Oportunidades e ficha (trilhas, Discovery, ações com evidência, registro por MCP, PAP real), Faturamento, Canais, Equipe (só com `crm.equipe.consultar`), Pedidos (`/pedidos`), página da proposta (`/pedidos/proposta/:id`), nova proposta e as rotas de Clientes. `/crm/funil` e `/crm/agenda` saíram; `/crm/propostas` redireciona para `/crm/oportunidades`. Em produção, Expedição e Faturada são só leitura; realizado e ticket sem conciliação aparecem como "sem conciliação"; esforço sem régua mostra "Régua não cadastrada"; Minhas tarefas declarado no manifesto (`tasks`). Não levados: assistente de nova oportunidade (formulário mantido, com empresa herdada do cliente), Google Agenda e Meet, demanda, projeto, CAC, kit, serviço, margem e prazo de produto, nota fiscal. Lacunas da API que a tela contorna: não há listagem de evidências a conferir (a fila da Equipe é montada com o retrato de 8 semanas), contato e endereço salvos do cliente não se editam e número, bairro e CEP não existem.

**Kit com serviço, prévia e pendências (mockup de dezembro de 2026; entregue nas branches `comercial-api-kit-servico-e-pendencias` e `comercial-web-kit-servico-e-pendencias`, aguardando merge).** Antes desta entrega, a API já tinha a explosão (`App\Domain\Kits`), `GET /api/proposals/{id}/explosion`, `is_service` no pedido e `GET /api/legacy-import/issues`. A entrega cobre o que segue: a Engenharia expor `nature` e `components` em `sellable-items`, com `is_service` verdadeiro para serviço do banco de serviços (hoje sempre falso); a explosão aceitar componente de serviço sem `assertUsable` de produto e gravar `service_id` na linha; a tela copiar `KitExplosionPreview.vue`, as linhas de serviço do `OrderDrawer` e a seção de pendências da `TeamView`. Operações (ainda não oficial) precisa ignorar `is_service` em OP, reserva e expedição. Lista por repositório em `docs/delta-mockup-para-oficial-kit-servico.md`.

**Rotas internas para Operações (02/12/2026, `thalamus2-comercial-api`).** Operações (`thalamus2-operacoes-api`, ver `docs/contrato-backend-planejamento.md`) lê e movimenta o pedido por rotas do grupo `core.session` + `thalamus.internal` (sessão do usuário e `X-Internal-Key`), sem tocar as rotas públicas:

- `GET /api/internal/sales-orders` (`?stage=&company_id=&confirmed=`; a lista não traz `stages` nem `history`) e `GET /api/internal/sales-orders/{id}` (com `stages` e `history`). O pedido tem o formato da rota pública (`SalesOrderPresenter`) mais `client`, `partner_name`, `partner_document` e `proposal_number`.
- `POST /api/internal/sales-orders/{id}/stage`: Expedição e Faturada chegam por aqui, com transição válida e histórico; voltar de etapa é de Operações, com justificativa. O Comercial não as escolhe.
- `POST /api/internal/sales-orders/{id}/packed` com `{ dispatch_code }`: aviso de embarque, idempotente por `dispatch_code` (`200` com `recorded: false` quando repetido), grava histórico e auditoria sem mudar a etapa. Recusas `422` (`order_not_confirmed`, `order_cancelled`, `order_not_packable`) e `404`.
- `GET /api/internal/partners` e `GET /api/internal/partners/{id}`: ver `docs/contrato-backend-parceiros.md`.

Nenhuma dessas rotas confere `modulo.crm.consultar` nem `modulo.parceiros.consultar` e nenhuma aplica o escopo de vendedor (Operações funciona para quem só tem permissão de Operações), mas todas ficam no tenant da sessão e **nunca vazam para outro** (vazio ou 404). Linha de pedido de serviço (`is_service: true`, vinda do kit com serviço) é ignorada por Operações em OP, reserva e expedição. Formato e erros em `docs/contrato-rotas.md` do `thalamus2-comercial-api`.

**Rascunho de proposta (dezembro de 2026, mockup e oficial).** A nova proposta tem dois botões: **Salvar rascunho** e **Criar e enviar ao cliente**. `POST /api/opportunities/{id}/proposals/with-items` e `POST /api/proposals/direct` aceitam `send` (padrão `true`); com `false` a proposta fica em Rascunho, sem validade nem aprovação de desconto, e o envio vem depois por `POST /api/proposals/{id}/advance`, que também decide a aprovação quando o desconto passa de 15 %. A API tem teste (`test_proposta_pode_ser_salva_como_rascunho_e_enviada_depois`) e o adaptador `stores/comercial.ts` manda `send`. Revenda (tipo 00) não é vendável e a tela explica o motivo.

Escondido até o módulo dono ser oficial: CAC, demanda e projeto a partir da oportunidade (o PAP é real na API); margem, custo e prazo de fabricação dos produtos; kit virtual (até a Engenharia expor a composição); estoque disponível; linha de serviço; link do pedido de venda. Simulação do mockup que não foi levada: agenda Google e gravação do Meet, gravação de áudio, anexos, o chat com o assistente e a extensão do WhatsApp (a tela do oficial mantém o formulário até o assistente existir).
