# Contrato do backend — Qualidade

Qualidade do módulo Operações: toda OP de montagem passa por uma inspeção inicial e uma inspeção final, com o checklist dos parâmetros de inspeção do produto. A reprovação final abre não conformidade e retrabalho. Regra de referência no mockup: `src/domain/quality.ts` (com `approveInspection` e `rejectInspection` de `src/domain/engine.ts`). Tela: `src/views/QualityView.vue`; tablet: posto Qualidade de `src/views/TabletView.vue`.

## Fronteiras

- **Produtos** é dono dos parâmetros de inspeção (`inspectionParameters` da versão publicada do item). A Qualidade só lê; produto sem parâmetros usa o checklist padrão (Laterais, Fundo, Acabamento, Etiqueta).
- **Planejamento/Ordens de produção** é dono da OP. A Qualidade lê a situação e as operações (quem produziu) e muda a OP só pela inspeção final: aprovada vai a Concluída, reprovada volta a Em produção com a etapa Retrabalho.
- **Almoxarifado** recebe a entrada do produto na final aprovada (movimento Produção, com lote).
- **Expedição** passa a enxergar a linha como pronta: a final aprovada reserva a produção da OP para as linhas da proposta (reserva do planejamento, até a quantidade da linha).
- **Assistência técnica** também abre não conformidade (reclamação de campo na garantia); a tabela de NCs é a mesma.

## Dados

- **Inspeção** (`InspectionRecord`): tenant, `companyId` herdado da OP, OP, item, etapa (`Inicial` ou `Final`), decisão (`OK`, `Extraordinária`, `Reprovada`), checklist respondido (item e OK/ressalva), versão do produto de onde saiu o checklist (ausente no padrão), motivo, unidades reprovadas e defeito (final reprovada), NC aberta, evidência (nome do arquivo), operador e data e hora. Registro imutável; a inspeção seguinte substitui a anterior na leitura.
- **Não conformidade**: como hoje (OP, item, quantidade, motivo, ação, situação Aberta → Em análise → Encerrada).

## Regras

1. Só OP de montagem passa pela inspeção da Qualidade.
2. Inicial: com a OP Liberada, Em produção ou em Inspeção, e uma vez só (a reprovada pode ser refeita).
3. Final: só com a OP em Inspeção. Quem apontou alguma operação da OP não faz a final.
4. Todos os itens do checklist precisam de resposta. OK exige nenhum item com ressalva; com ressalva, só Extraordinária (motivo com pelo menos 5 caracteres) ou Reprovada.
5. Final reprovada: quantidade e defeito obrigatórios; abre NC, cria a etapa Retrabalho e devolve a OP para Em produção.
6. Final OK ou extraordinária: entrada no estoque, OP Concluída, reserva para as linhas da proposta e atualização do embarque do pedido.
7. Situação da OP na tela: Concluída (OP concluída), Em andamento (em produção, em inspeção, ou liberada com inicial feita), Não iniciou (o resto). Ordem: Não iniciou, Em andamento, Concluída; dentro do bloco, início e número.
8. Toda inspeção grava evento no histórico da OP (módulo Qualidade).

## Permissões

- Leitura: `modulo.qualidade.consultar`.
- Registrar inspeção e tratar NC: `modulo.qualidade.gerir` (no mockup, liberada ao perfil Qualidade e ao Admin).
- O tablet do posto Qualidade registra a final com PIN do operador; no oficial, decidir se o PIN basta ou se exige a funcionalidade.

## Simulação no mockup

- A evidência fotográfica guarda só o nome do arquivo escolhido; o arquivo não é armazenado.
- O PIN do tablet é demonstração.

## Entrega oficial

Situação em 02/12/2026. A Qualidade está em `thalamus2-operacoes-api` (schema `t2_operacoes`, porta 8006) e `thalamus2-operacoes-web` (porta 5176), junto de Planejamento e Expedição; o panorama do módulo, as rotas internas consumidas e o que fica indisponível estão em `docs/contrato-backend-planejamento.md`, e o contrato das rotas em `docs/contrato-rotas.md` da API. A tela `/qualidade` é cópia do mockup, com adaptador sobre a API.

- **Regra na API, com teste:** só OP de Montagem passa pela inspeção. A inicial exige OP `Liberada`, `Em produção` ou `Inspeção` e só ocorre uma vez (se não reprovada); a final exige OP em `Inspeção` e **bloqueia a autoinspeção** pelo `operator` registrado nas operações (`self_inspection_forbidden`). `Extraordinária` exige ao menos uma ressalva e motivo de 5 caracteres ou mais. Reprovada final abre a não conformidade (`NC-N`), cria a operação `Retrabalho` e devolve a OP para `Em produção`; aprovada final **conclui a OP** (a conclusão é exclusiva da Qualidade) e reserva as quantidades das linhas do planejamento (`quality_op`), liberando o pedido para a Expedição.
- **Parâmetros de inspeção:** lidos de `GET /api/items/{item}/inspection-parameters` da Engenharia (só a versão publicada), nunca do schema dela. Sem parâmetros publicados, vale o checklist padrão (Laterais, Fundo, Acabamento, Etiqueta).
- **Evidência fotográfica:** real, ao contrário do mockup. Imagem de até 10 MB, enviada em multipart junto com a inspeção (`evidence_file`), gravada no disco `local` em `operacoes/tenant-<id>/empresa-<id|padrao>/inspecoes/<OP>/` e servida só por `GET /api/quality/inspections/{id}/evidence`, com sessão (a tela baixa como blob com Bearer).
- **Permissões:** `modulo.qualidade.consultar` e `modulo.qualidade.gerir`. A inspeção é registrada pela tela com a sessão do usuário; **o tablet do posto e o PIN do operador não existem no oficial** (Postos não é oficial), então a decisão de PIN versus funcionalidade segue em aberto. Operações não depende de permissão de outros módulos.
- **Fora, sem simulação:** tablet e PIN, operador vindo do posto (o `operator` é gravado na transição provisória da OP para `Inspeção`), lote e saldo (Almoxarifado).
