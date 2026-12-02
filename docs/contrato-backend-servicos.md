# Contrato do backend — Serviços

Cadastro mestre de serviço, de uma empresa: o **banco de serviços** da Engenharia, em Engenharia › Estruturação › Serviços (`/estruturacao/servicos/:id?`; `/servicos/:id?` redireciona). O mesmo registro pode ser vendido, usado em ordem de serviço e compor roteiro de produção. Não se duplica o cadastro por módulo. Referência funcional no mockup: `src/domain/services.ts` e `src/domain/productionDefinitions.ts`.

## Dados

- Identidade: empresa, código sequencial da demonstração, nome, descrição, unidade informada (`hora`, `un` ou `visita`) e situação (`Ativo` ou `Inativo`). Exclusão lógica (`deleted_at`) para o serviço excluído que alguém ainda cita.
- **Definições de produção** (por empresa): setores, subsetores (cada um de um setor, ou sem setor enquanto não tiver serviço) e etapas (globais, sem setor). Não são os setores de Pessoas nem os postos de trabalho.
- **Cadeia do serviço de produção:** setor › subsetor › etapa › operação. A operação é o nome que a lista e o roteiro mostram.
- Usos independentes: vendável, utilizável em ordem de serviço, utilizável em roteiro.
- Local habitual: instalações da Roboflex, instalações do cliente ou outro local. Não define o executor.
- Executor: equipe própria ou fornecedor terceirizado.
- Equipe própria: setor responsável (de Pessoas) e nome da equipe.
- **Instrução técnica versionada em passos numerados**, cada passo com texto e imagens. A versão anterior não é sobrescrita. Instrução antiga só de texto vira um passo por linha.
- Terceirizado: nome do datasheet. Sem esse anexo o cadastro não grava. Fornecedor é referência, não pedido de compra.
- Preço, custo e cenário fiscal são textos ou valores informados quando o serviço é vendável ou usado em ordem de serviço. Não há lista, alíquota nem cálculo.
- **Tempo padrão** em segundos inteiros por unidade (vazio ou zero = sem tempo). O roteiro, a OP e o custo usam minutos (segundos ÷ 60).
- **Histórico** do serviço: data, autor e texto, escrito pelo sistema.

## Regras

1. Um serviço aceita vários usos ao mesmo tempo. Local e executor são escolhas separadas. Terceirizado sem datasheet é recusado.
2. Nome de setor, subsetor ou etapa não se repete na empresa, sem diferença de acento nem de maiúscula. Subsetor exige setor.
3. Na edição do setor, o subsetor marcado passa para este setor e os serviços dele acompanham (histórico "Setor alterado de X para Y (o subsetor Z mudou de setor)"). Desmarcar subsetor que tem serviço é recusado. Mudar o setor do subsetor pela edição do subsetor faz o mesmo.
4. Remoção em cascata: setor leva os subsetores e os serviços; subsetor e etapa levam os serviços. Serviço em uso num produto (roteiro vigente ou rascunho) ou citado em revisão, proposta, demanda ou OP bloqueia a remoção, com a lista.
5. Serviço de roteiro exige setor, subsetor, etapa e operação, com o subsetor dentro do setor. Serviço sem roteiro pode ter a cadeia vazia; preenchida, vem completa.
6. Serviço novo pelo banco nasce de produção, sem tempo padrão e sem produtos. Ao criar, o sistema aponta até 3 serviços da mesma cadeia com operação igual ou contida.
7. **Edição pelo banco** (cadeia, operação, tempo padrão, produtos). Toda mudança chega aos produtos pela **versão em rascunho** (a aberta, ou uma nova a partir da vigente). A revisão liberada não é reescrita e a ordem já criada não muda.
   - Produto marcado recebe a operação no fim do roteiro, no posto de montagem padrão (injetora no item injetado). Exige tempo padrão.
   - Mudar operação ou tempo atualiza a operação nos rascunhos dos produtos que continuam (molde continua mandando no tempo da injeção).
   - Produto desmarcado exige escolha: **excluir do produto retirado** (sai do rascunho dele) ou **gerar novo serviço**. Gerar novo exige mudar operação, setor, subsetor ou etapa; cria o serviço novo sem tempo e sem instrução, aponta para ele os rascunhos dos produtos que continuam e deixa o atual nos retirados. Produto novo não entra nessa mesma gravação.
8. **Exclusão:** sai do roteiro em trabalho dos produtos (pelo rascunho). Se nada cita o serviço, ele é apagado; senão fica com `deleted_at`, inativo e fora da lista.
9. **Instrução:** passo sem texto é recusado; imagem precisa ser imagem (até 1 MB na demonstração). Gravar igual é recusado. Cada gravação é uma versão nova e chega aos rascunhos dos produtos que usam o serviço.
10. Operação de roteiro só aponta serviço marcado para roteiro, ativo e não excluído. A operação guarda o número da instrução vigente naquele momento. Manter o serviço que a operação já usa continua válido, mesmo inativo.
11. Mudança pela aba Uso continua: abre rascunho de versão nos produtos escolhidos, ou cria outro serviço e aponta só esses rascunhos.
12. **Tempo real** (leitura, não gravado): OPs concluídas dos produtos que usam o serviço no roteiro vigente, com início e conclusão gravados, concluídas até a data de referência e com quantidade. Dias úteis entre início e conclusão, contando as duas pontas (mínimo 1), × 28.800 s ÷ (quantidade × serviços distintos do roteiro vigente do produto), média ponderada pela quantidade. Diferença de mais de 10 s do tempo padrão é divergência. Sem OP, não há tempo real.
13. **Pendência e ordem da lista:** sem instrução técnica, sem tempo padrão, tempo real divergente, completo; serviço fora da produção vem por último.
14. **Histórico automático:** "Serviço criado"; "Serviço criado a partir da edição de "X""; Setor, Subsetor ou Etapa "alterado de X para Y"; Operação alterada ou definida; Nome alterado; Tempo padrão alterado ou removido; "Produto vinculado: Nome (código)" e "Produto desvinculado: …"; Instrução técnica incluída, atualizada ou removida; inativado, reativado e excluído.
15. A OP grava o início (primeira operação iniciada) e a conclusão (última operação, ou inspeção aprovada na injeção). É a base do tempo real.

## Fora deste contrato

Taxonomia e código oficial, papéis de criar e aprovar, lista de preço, classificação e cálculo fiscal, apontamento real de horas por operação (o tempo real usa dias úteis da OP), tratamento de apontamento cancelado, calendário de feriados, validação do arquivo do datasheet, armazenamento das imagens da instrução e o mapa de quais situações de ordem contam como em andamento ou criadas sem início. O arquivo do datasheet, nesta demonstração, não é armazenado: fica o nome. As imagens da instrução ficam no navegador.

## Permissões

O mockup não criou funcionalidade nova. Ler e editar o banco segue o módulo Serviços (`modulo.servicos.consultar` e `modulo.servicos.gerir` no oficial); mexer no roteiro do produto exige quem altera a manufatura (`produtos.manufatura.gerir`); setores, subsetores e etapas exigem `produtos.manufatura.gerir`. Manutenção e Assistência, que têm Serviços sem Produtos, abrem Estruturação › Serviços.

## Entrega oficial (`thalamus2-engenharia`)

A tela do oficial é a do mockup antigo (`/servicos/:id?`), com o mesmo desenho. O adaptador `web/src/stores/servicos.ts` troca o `localStorage` pela API. O que está no ar difere do contrato acima nestes pontos:

- **Rotas:** `GET /api/services` e `GET /api/services/{id}` exigem `modulo.servicos.consultar`. `POST /api/services`, `PATCH` ou `POST /api/services/{id}` e `POST /api/services/{id}/status` exigem também `modulo.servicos.gerir`. `GET /api/services/lookups` devolve setores e fornecedores para o formulário. `GET /api/services/{id}/datasheet` devolve o arquivo, só com sessão.
- **Tabelas:** `services` (empresa, código `SV-001` sequencial por empresa, nome, descrição, unidade, local, executor, três usos, setor, equipe, tempo, datasheet, fornecedor, custo, preço, cenário fiscal, situação) e `service_instructions` (versão, texto, autor, origem, data). A versão anterior da instrução não é apagada. Preço e custo não negativos.
- **Datasheet:** no oficial o arquivo é gravado no disco local do Laravel, por empresa e serviço, até 10 MB. Sem arquivo, terceirizado é recusado. Trocar para equipe própria apaga o arquivo. O mockup só guardava o nome.
- **Setor e fornecedor:** setor vem de `GET /api/sectors` do módulo Pessoas; fornecedor, de `GET /api/partners?role=Fornecedor&active=1` do Comercial, pelos nomes `pessoas` e `comercial` em `config/thalamus.php`. Não há chave estrangeira. Se o outro módulo não responder, a lista volta vazia com a mensagem e o cadastro que não usa esse dado segue.
- **Uso em roteiro:** vazio. O oficial não grava roteiro (`ProductState` devolve `routing: []`). A aba Uso mostra o texto do mockup e zero linhas. Proposta, demanda e ordem não são desta API.

`/servicos` está em `OFFICIAL_MODULES` da Engenharia, em `thalamus2-core-web`: o atalho da área abre a tela registrada pelo remoto.

**Pendente de portar (mockup v75), ainda não está no oficial:**

- Rota `/estruturacao/servicos` dentro de Estruturação, com redirecionamento de `/servicos`; menu da Engenharia com Estruturação, Produtos e Revisões, e `sections` no manifesto para Manutenção e Assistência abrirem.
- Tabelas `production_sectors`, `production_subsectors` (com `sector_id`) e `production_stages`, e as rotas de criar, renomear, mover e remover em cascata, com bloqueio por uso.
- Colunas novas em `services`: `production_sector_id`, `production_subsector_id`, `production_stage_id`, `operation`, `standard_seconds` (no lugar do tempo em minutos), `deleted_at`; tabela `service_history`; `service_instructions.steps` (passos com imagens, que precisam de armazenamento real).
- Rotas da edição pelo banco (com a escolha do produto retirado), da exclusão e da instrução em passos, que dependem do roteiro gravado no oficial.
- Tempo real: depende de OP com início e conclusão, que é da Produção (ainda não oficial). Até lá, o oficial esconde a coluna, sem simular.

**Leitura por Operações (02/12/2026).** O banco de serviços, com setor, subsetor e etapa de produção e a instrução técnica mais recente, chega à API de Operações por `GET /api/internal/production-definitions` (sessão e `X-Internal-Key`, sem conferir `modulo.servicos.consultar`, só no tenant da sessão e sem custo, preço, fornecedor nem anexo). Serviço excluído logicamente continua na lista com `active: false`, porque roteiro publicado ainda pode citá-lo. Operações usa o subsetor como área de produção e o tempo padrão no cálculo de capacidade; Operações oferece à Engenharia a rota interna `GET /api/internal/planning/subsectors/{subsectorId}/in-use` para saber se um subsetor é área de produção antes de excluí-lo; a Engenharia ainda não a consulta. Formato completo em `docs/contrato-backend-produtos.md` (rotas internas para Operações).
