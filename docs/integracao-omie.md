# Integração com o Omie

O domínio de produção conversa com o Omie apenas pelo contrato `OmieGateway` (`src/services/omie/gateway.ts`). Nesta demonstração, `MockOmieGateway` simula latência e respostas sem chamadas externas. Na versão real, o mesmo contrato será implementado por um adaptador no backend.

## Quem é dono de cada dado

A tabela `OWNERSHIP` (exibida na tela **Integração Omie**) define o dono de cada informação. Ela evita que o mesmo dado seja digitado nos dois sistemas e acabe divergindo.

| Dado | Dono | Direção | Gatilho |
| --- | --- | --- | --- |
| Parceiro (cliente e fornecedor) | Thalamus | Thalamus → Omie | Inclusão ou alteração do cadastro mestre |
| Pedido de venda e condições comerciais | Thalamus | Thalamus → Omie | Nasce da proposta aceita e vai ao Omie da empresa da proposta (herdada do cliente) na confirmação. Sem Omie, fica só no Thalamus. Pedido digitado direto no Omie ainda é recebido enquanto a fonte for bidirecional |
| Cadastro fiscal do item (NCM, Ex-TIPI, CEST, origem, benefício por UF, reforma) | Thalamus | Bidirecional | Primeira publicação e cada publicação com mudança fiscal, no Omie da empresa do produto; cada vigência da reforma; webhook de alteração no Omie, com conflito decidido na ficha do item |
| Apuração fiscal e NF-e (CST e alíquota aplicados na nota) | Omie | Omie → Thalamus | Emissão da nota |
| Códigos de barras do item (EAN, DUN, UPC) | Thalamus | Thalamus → Omie | Publicação do item (a primeira e a que troca o código principal) |
| Tabelas de preço de venda | Thalamus | Thalamus → Omie | Preço publicado que entra em vigência |
| Mídia do item (fotos, desenhos, fichas) | Thalamus | Thalamus → Omie | Publicação do item |
| Estrutura, roteiro e versão do produto | Thalamus | Thalamus → Omie | Publicação do produto (cada versão do cadastro inteiro), no Omie da empresa do produto |
| Reservas, OPs e apontamentos | Thalamus | Thalamus → Omie | Encerramento da OP (consolidado) |
| Pedido de compra | Thalamus | Thalamus → Omie | Aprovação da requisição |
| Recebimento / NF-e de entrada | Omie | Omie → Thalamus | A nota é do Omie; a conferência física é do Thalamus e só o aceito entra no saldo |
| Saldo contábil de estoque | Omie | Bidirecional | Ajustes com motivo + conciliação |
| Faturamento e NF-e de saída | Omie | Omie → Thalamus | Solicitado na coleta de cada embarque da Expedição. O CRM lê as notas autorizadas e conciliadas, por competência, para medir a meta comercial; duplicata (empresa + chave fiscal), cancelada, devolvida, intercompany, sem conciliação e posterior à data de corte ficam fora. No mockup as notas são simuladas |
| Contas a pagar e a receber | Omie | Omie → Thalamus | O título nasce e é baixado no Omie. O Thalamus lê o pagamento e o recebimento como realizado do orçamento. A cobrança de assistência vai ao Omie para faturar |
| Categoria financeira | Thalamus | Bidirecional | Criação ou alteração no Thalamus. Inativar envia conta_inativa. O Omie devolve o que mudou lá |
| Orçamento anual | Thalamus | Interno | Definido no cadastro; acompanhamento mensal, trimestral, semestral ou anual |
| Nota de custo | Omie | Omie → Thalamus | Entra no realizado. Sem documento de origem, o vínculo é manual em Ações |
| Pagamento, parcial e estorno da NF | Omie | Omie → Thalamus | Webhook + conciliação incremental |

## Uma chave do Omie por empresa

O tenant é um só; as empresas (Roboflex, Zontec...) são cadastradas em **Cadastros gerais → Empresas**. Em **Integração Omie → Chaves por empresa**, quem tem `integracao.chave.gerir` vincula uma chave e um segredo a cada empresa.

- Cada empresa tem no máximo uma chave; a mesma chave não serve a duas empresas.
- O registro que carrega a empresa (por exemplo, a proposta da Zontec) vai para o Omie da Zontec. O que não carrega empresa usa a empresa padrão. Quais entidades carregam a empresa é decidido ao evoluir cada módulo; no Comercial são cliente, oportunidade, proposta, pedido de venda e meta, e na Engenharia é o produto (`docs/multitenancy.md`). O pedido herda a empresa da proposta, que herda da oportunidade, que herda do cliente; o cadastro do cliente no Omie é feito na conta da empresa do pedido.
- Empresa inexistente, inativa ou sem chave não sincroniza: a troca fica como **ignorado**, com o motivo (`omieBlock` e `omieConnectionFor`, em `src/domain/engine.ts`).
- O segredo é informado e descartado: o mockup guarda só a marca de que existe. No oficial, o segredo vai para o cofre do backend.

## Fonte oficial por entidade

O Thalamus funciona sem o Omie. Quando a empresa usa o Omie, a tela **Integração Omie** registra, para cada entidade (cliente, fornecedor, pedido de venda, pedido de compra, produto, categoria financeira, centro de custo e faturamento), a **fonte oficial** (Thalamus, Omie ou Pendente) e o **sentido** (enviar, receber ou bidirecional). A decisão é de quem tem `integracao.fonte.decidir`.

- Fonte Thalamus não aceita sentido Receber; fonte Omie não aceita Enviar.
- Enquanto a fonte estiver **Pendente**, ou a empresa não tiver conta Omie, nada daquela entidade sincroniza: o registro da troca fica como **ignorado**, com o motivo (`omieBlock` em `src/domain/engine.ts`).
- O recebimento de compra segue a fonte de Pedido de compra.

### A divisão do fiscal

O fiscal é dividido em duas responsabilidades, para não haver dois cadastros divergentes:

- **Cadastro fiscal do item** nasce no Thalamus. O item é homologado aqui, com NCM validado, Ex-TIPI, CEST, origem, benefícios por UF e a classe da reforma com vigência. É daqui que sai o registro 0200 do SPED. A sincronização é de **mão dupla**:
  - alteração no Thalamus marca o item como "Enviar ao Omie" e é publicada pelo botão da ficha (no real, pela fila);
  - alteração no Omie (webhook de produto) em item sincronizado é aplicada aqui e auditada com o ator "Omie";
  - alteração no Omie com envio pendente vira **Conflito**: a ficha mostra campo a campo (NCM, CEST, origem, Ex-TIPI, cClassTrib) e alguém com permissão fiscal escolhe "Manter o Thalamus" (reenvia) ou "Aceitar o Omie" (aplica e audita);
  - em criação não sincroniza.
- **Apuração e emissão** são do Omie. A matriz fiscal do Thalamus (`Produtos → Fiscal → Matriz fiscal`) apenas **sugere** CFOP, CST e alíquotas por operação, UF e NCM, para quem cadastra conferir. O valor que vai na nota é o que o Omie aplicar.

Quando a matriz do Thalamus e a do Omie divergirem, vale a do Omie, e a diferença precisa aparecer como erro na tela de integração.

## Pontos de contato no fluxo

1. **Pedido de venda**: nasce no Thalamus no aceite da proposta, aguardando análise. A confirmação envia ao Omie e grava o id do Omie no pedido. A linha de serviço que veio da explosão de um kit virtual (`is_service`) vai como item de serviço do pedido; a NFS-e, o ISS e o código de serviço municipal são do Omie (no mockup, só o registro na tela de integração). Pedido digitado no Omie ainda chega pela fila, sem duplicar (chave: id do pedido no Omie), já confirmado.
2. **Compras**: a demanda atendida por compra origina cotação e pedido. Ao aprovar, o pedido é incluído no Omie.
3. **Recebimento**: a conferência registra o recebido e o aceito. Só o aceito dá entrada no estoque e libera reservas; o restante fica bloqueado até outra pessoa aceitar ou devolver. O saldo final conclui a demanda. O título a pagar é do Omie e o orçamento só realiza com o pagamento confirmado por ele.
4. **Inventário**: cada ajuste vai ao Omie com motivo. Não é possível ajustar abaixo do que já está reservado.
5. **Produto**: a primeira publicação envia ao Omie da empresa do produto o cadastro do item, com o fiscal, os códigos de barras e o preço vigente. Depois disso, cada nova versão publicada (inclusive a que muda estrutura ou roteiro), um preço publicado que entra em vigência ou uma nova classe da reforma republicam o item. O produto em revisão continua no Omie com a versão publicada.
6. **Expedição**: a coleta de cada embarque (inclusive o parcial) solicita o faturamento ao Omie da empresa da proposta; a NF-e volta para o embarque e para o pedido, e a conta a receber fica no Omie. Com todos os embarques faturados, a proposta vai para Faturada.
7. **Pagamento**: pagamento parcial ou total confirmado pelo Omie reduz a previsão aberta e cria realizado pago; estorno cria valor negativo e reabre a previsão. O id externo impede processamento duplicado.

Eventos sem categoria, com múltiplas categorias ou com erro ficam na fila de exceções de Orçamento. O Financeiro escolhe a categoria correta e o evento é reprocessado; repetições posteriores do mesmo id não geram novo efeito. Todas as trocas também ficam na tela **Integração Omie**, com situação (sincronizado, pendente, erro ou ignorado) e botão de reprocessar.

## Regras para a integração real

1. Guardar as credenciais somente no backend, nunca no navegador.
2. Ter uma única camada de integração, com fila assíncrona, retentativa exponencial e fila de mensagens com falha. Nada de rotinas agendadas espalhadas.
3. Garantir idempotência com `entidade + id externo + versão do evento`.
4. Registrar payload, resposta, duração e correlação, sem guardar dados sensíveis desnecessários.
5. Paginar consultas, respeitar os limites da API e buscar de forma incremental pela data da última alteração.
6. Conciliar diariamente pedidos, estoque, compras, faturamento e pagamentos/estornos. Divergências aparecem como erro na tela de integração.
7. Persistir o evento de pagamento e a atualização do ledger na mesma transação, com unicidade do id externo e bloqueio concorrente da categoria/período.

## No sistema oficial

O adaptador real está no `thalamus2-kernel` (`Integrations\OmieClient`), com a chave por empresa. (Na homologação a chave ainda é registrada pelo mestre na Plataforma do core; passa para o módulo Administração nas próximas fases.) O oficial chama hoje: `UpsertProduto` (Engenharia, botão Enviar ao Omie do item), `UpsertCliente` (Comercial, parceiro), `IncluirCategoria`/`AlterarCategoria` e `ListarMovimentos` (Finanças: categorias e pagamentos baixados como realizado). Pedidos, NF-e, estoque, compras, expedição e webhooks seguem só aqui no mockup.

## Fila de saída oficial (kernel)

O `thalamus2-kernel` (branch `kernel-outbox-omie-e-google-agenda`) entrega a camada única de integração das regras acima. O evento é gravado em `kernel_outbox` na mesma transação de quem o emite e o comando `kernel:outbox-processar` o entrega depois; o kernel não conhece regra de módulo, quem sabe o que fazer com `PedidoConfirmado` é a API que registra o manipulador.

- **Processador:** `kernel:outbox-processar` é agendado pelo próprio kernel a cada minuto, sem sobreposição (`OUTBOX_SCHEDULE=false` desliga); cada API só precisa de `php artisan schedule:work` (ou do cron `schedule:run`) no ar. Cada evento é tomado por um `UPDATE` condicional, então dois processos nunca entregam o mesmo, e o evento preso em `Processando` além de `OUTBOX_LOCK_SECONDS` volta à fila.
- **Retentativa e falha definitiva:** a espera da tentativa *n* é `OUTBOX_BACKOFF_SECONDS × 2^(n−1)` (30 s no começo, teto de 6 h). Esgotadas `OUTBOX_MAX_ATTEMPTS` tentativas (8), ou se o manipulador declara falha permanente, o evento vai para **Falha definitiva** (fila de mensagens com falha) e só volta por Reprocessar (`Outbox::reprocess`, com auditoria). Fica **Ignorado**, com o motivo, o que tentar de novo não resolve: empresa sem chave do Omie, conta Google não configurada ou fonte oficial pendente.
- **Idempotência:** `entidade + id externo + versão` (`entidade:id:versão`, única por tenant e módulo). Publicar de novo a mesma chave devolve o evento existente, e a chave segue ao destino quando ele a aceita (`codigo_cliente_integracao` no Omie). Evento de uma mesma entidade espera o anterior que ainda pode ser entregue, e o manipulador confere a versão antes de sobrescrever.
- **Registro:** cada tentativa vai a `integration_logs` com payload e resposta mascarados (chaves, segredos e tokens saem como `***`), duração, tentativa e o evento de origem; é o que a tela **Integração Omie** lista.
- **Adoção por tipo:** a API registra o manipulador com `OutboxDispatcher->on('<Evento>', Manipulador::class, ...)`. Tipo sem manipulador continua `Pendente`. Para o que foi publicado **antes** da integração não ir ao Omie (pedidos confirmados antes dele, por exemplo), o registro leva a data de adoção, fixa no código (`since:`), ou uma migration chama `Outbox::ignorePending($tipo, $antesDe)`: o que ficou `Pendente` ou em retentativa antes da data vira Ignorado, com o motivo "Anterior à integração".
- **Chaves:** a fila roda sem pessoa. As credenciais saem das rotas de máquina da Administração, `GET /api/internal/service/omie?company_id=` e `/google` (só `X-Internal-Key` e `X-Tenant-Id`; ver `docs/contrato-backend-administracao.md`), pelo `OmieClient::forTenant` e pelos clientes Google equivalentes. O que depende de pessoa recusa com 409 `person_session_required`. A chave nunca vai a log nem a auditoria.

**O que ainda não está ligado.** O kernel e a rota de máquina existem, mas as APIs de módulo ainda não registraram manipulador para pedido de venda, retorno da NF-e, títulos, clientes, produtos nem pagamento: os eventos que elas já gravam (`PropostaAceita`, `PedidoConfirmado`, `ProdutoAtivado`, `ProdutoFiscalAlterado`, `FaturamentoSolicitado`) ficam `Pendente` no `kernel_outbox` do módulo, e as chamadas reais de hoje (`UpsertProduto`, `UpsertCliente`, categorias e `ListarMovimentos`) seguem como acima. Ligar cada entidade é a próxima etapa, uma por vez: manipulador, data de adoção, decisão da fonte oficial (Pendente bloqueia) e teste.

## Próxima etapa

Implementar `OmieGateway` em um serviço de backend. Antes disso, validar com a conta Omie:

- os aplicativos e endpoints habilitados;
- as regras fiscais, confrontando a matriz do Omie com a matriz sugerida pelo Thalamus;
- quais campos do cadastro do item o Omie aceita receber (códigos de barras múltiplos, tabela de preço, classe da reforma);
- a frequência necessária para cada fluxo.
