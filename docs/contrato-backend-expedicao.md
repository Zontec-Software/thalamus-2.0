# Contrato do backend — Expedição

Expedição do módulo Operações: prepara e registra a saída. Quadro semanal de saídas, embalagem das linhas prontas (embarque parcial quando falta saldo), peso, transportadora, coleta e o pedido da nota ao Omie. Regra de referência no mockup: `src/domain/shipping.ts`. Tela: `src/views/ShippingView.vue`; tablet: posto Expedição de `src/views/TabletView.vue`.

## Fronteiras

- **Comercial** é dono da proposta e do pedido. A Expedição avança a etapa da proposta para **Expedição** na primeira embalagem e para **Faturada** quando todo o pedido foi coletado e faturado. Cria a tarefa do vendedor na oportunidade ("Avisar {cliente} que a proposta {número} está embalada e pronta para coleta"), uma por embarque.
- **Planejamento** entrega o pedido: ele entra na Expedição quando toda linha tem OP ou reserva (`planningComplete`). A reserva do planejamento, mais o que a Qualidade aprovou das OPs da linha, diz se a linha está pronta.
- **Qualidade** libera a produção da OP (reserva para as linhas).
- **Almoxarifado** baixa o estoque na coleta (movimento Saída, com lotes FEFO e regra de saldo negativo).
- **Parceiros** é dono das transportadoras (papel ativo); "Retirada pelo cliente" não é cadastro.
- **Omie** é dono da nota fiscal e do título a receber. A Expedição só pede a emissão na coleta e grava o número que volta. Empresa sem Omie fica com a nota emitida fora do Thalamus.
- **Garantia** começa na confirmação de entrega.

## Dados

- **Embarque** (`Dispatch`, `EMB-n`): tenant, `companyId` herdado da proposta ou do pedido, pedido, proposta, cliente, linhas (linha do pedido, item, quantidade, OPs de origem, se veio de estoque, lote), parcial, transportadora, embalado em e por, previsão de coleta (1 dia útil depois da embalagem), peso total (kg), coletado em e por, nota e data da nota.
- **Resumo no pedido** (`SalesOrder.shipment`), mantido pelo backend para Comercial, fluxo e garantia: Aguardando conferência (há linha por embalar), Conferido (tudo embalado, falta coleta), Expedido (tudo coletado), Faturado (todas as notas emitidas), Entregue (confirmado; não volta).

## Regras

1. Só entra pedido não cancelado com planejamento completo ou com embarque já feito.
2. Linha física: fora serviço e kit virtual (o kit já veio explodido em componentes).
3. Linha pronta: reserva da linha ≥ quantidade.
4. Embalar junta as linhas prontas ainda sem embarque. Sem nenhuma pronta, recusa. Exige transportadora válida e saldo físico (salvo saldo negativo permitido). Com linha não pronta, o embarque é **parcial** e o restante continua em Para embalagem no mesmo cartão.
5. O peso só é gravado em embarque existente e precisa ser positivo. A transportadora só muda antes da coleta.
6. Coletar baixa o estoque linha a linha, solta a reserva da linha e cria o pedido de faturamento ao Omie da empresa (registro de sincronização Faturamento, pendente).
7. A nota que volta do Omie fica no embarque. O pedido com todas as linhas coletadas e faturadas vira Faturado e a proposta vai para Faturada.
8. O pedido com alguma linha coletada e o embarque ainda não Expedido nem Faturado aparece como **Parcialmente expedido**.
9. Quadro: um cartão por embarque (Aguardando coleta ou Coletada, verde) e um por pedido com linhas por embalar (Para embalagem; amarelo quando todas prontas, vermelho quando alguma sem saldo). O dia do cartão é a coleta feita, a previsão de coleta ou a entrega prometida menos fim de semana (dia útil anterior). Saída prevista vencida sem coleta aparece no dia de hoje, marcada como atrasada.
10. Toda ação grava evento no histórico do pedido (módulo Expedição).

## Permissões

- Leitura: `modulo.expedicao.consultar` (também do Comercial).
- Embalar, pesar, trocar transportadora, coletar e confirmar entrega: `modulo.expedicao.gerir` (no mockup, liberada ao perfil Expedição e ao Admin).
- O tablet do posto Expedição embala e coleta com PIN do operador; no oficial, decidir se o PIN basta.

## Simulação no mockup

- A emissão da NF-e é simulada pelo gateway Omie de demonstração (`requestInvoice`); o número da nota é inventado.
- Peso unitário e volume vêm do cadastro do produto (peso bruto e medidas), sem pesagem real.

## Entrega oficial

Situação em 02/12/2026. A Expedição está em `thalamus2-operacoes-api` (schema `t2_operacoes`, porta 8006) e `thalamus2-operacoes-web` (porta 5176), junto de Planejamento e Qualidade; o panorama do módulo, as rotas internas consumidas e o que fica indisponível estão em `docs/contrato-backend-planejamento.md`, e o contrato das rotas em `docs/contrato-rotas.md` da API. A tela `/expedicao` é cópia do mockup, com adaptador sobre a API.

- **Regra na API, com teste:** embarque parcial ou total (`EMB-N`), só de linha física pronta (a reserva chegou à quantidade; serviço e kit virtual são ignorados); transportadora ativa vinda do Comercial (`GET /api/internal/partners?role=Transportadora&active=1`), mais a opção de retirada pelo cliente (ou "A definir"); previsão de coleta no próximo dia útil; peso positivo; coleta e confirmação de entrega (só pedido `Expedido` ou `Faturado`). A empresa (`company_id`) é herdada do pedido.
- **Etapa da proposta é do Comercial:** ao embalar, Operações pede `POST /api/internal/sales-orders/{id}/stage` (Expedição) e avisa `POST /api/internal/sales-orders/{id}/packed` com `{ dispatch_code }`, idempotente (`recorded: false` não é erro). Recusa do Comercial (`order_not_confirmed`, `order_cancelled`, `order_not_packable`, 404) grava auditoria e log e **não derruba o embarque**.
- **Faturamento e nota fiscal:** a coleta publica `FaturamentoSolicitado` no `kernel_outbox` (payload com `company_id`, `dispatch_id`, `dispatch_code`, `sales_order_id`, número e proposta, parceiro, transportadora, peso e linhas). **Operações não fala com o Omie** e o envio desse evento pela fila de saída ainda não está ligado (ver "Fila de saída oficial" em `docs/integracao-omie.md`). `invoice` e `invoice_at` são sempre `null` e a coluna de nota só aparece quando houver nota; `NF-SIM-` não existe, e nota ausente nunca vale zero. Faturada chega ao pedido por Operações quando a integração existir.
- **Peso e volume:** `unit_weight_kg` e `volume_m3` vêm do cadastro do produto na Engenharia; `0` ou ausente é `null` ("não informado"). Roteiro e dimensões vêm de `production-items`.
- **Permissões:** `modulo.expedicao.consultar` e `modulo.expedicao.gerir`. **O tablet do posto e o PIN do operador não existem no oficial** (Postos não é oficial). Operações não depende de permissão de outros módulos.
- **Fora, sem simulação:** NF-e e número da nota, lote e saldo (Almoxarifado), tablet e PIN.
