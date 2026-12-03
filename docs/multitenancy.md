# Multitenancy e empresas

## Decisão

O Thalamus 2.0 é multitenant na estrutura, mas **na prática o tenant é um só**: a organização que usa o ERP. Não existe grupo econômico, consulta consolidada entre tenants nem troca de empresa ativa.

- **Tenant** é a organização. Toda tabela de negócio carrega `tenant_id`, e a API nunca aceita o tenant do navegador sem validar a associação do usuário. O usuário mestre da Plataforma abre o tenant e o primeiro administrador.
- **Empresa** é um **cadastro interno** do tenant (por exemplo Roboflex e Zontec), em **Cadastros gerais → Empresas**. Ela não isola dados: usuários, parceiros, produtos e pessoas são comuns a todas as empresas.
- Algumas entidades carregam a chave `company_id`, para que o registro siga para o Omie da empresa certa. **Quais entidades** é decidido aos poucos, conforme cada módulo evolui (tabela abaixo).
- Empresa **padrão**: exatamente uma ativa. Recebe o que não carrega empresa. Não pode ser inativada; para trocar, marque outra antes.

## Modelo conceitual

```mermaid
erDiagram
  TENANT ||--o{ COMPANY : cadastra
  COMPANY ||--o| OMIE_CONNECTION : usa
  TENANT ||--o{ USER : possui
  COMPANY ||--o{ ENTIDADE_COM_EMPRESA : "company_id (a decidir por módulo)"
```

| Entidade | Responsabilidade |
| --- | --- |
| `tenants` | A organização. Aberta pelo usuário mestre |
| `companies` | Razão social, nome fantasia, CNPJ, cidade, UF, situação (Ativa/Inativa) e marca de padrão |
| `omie_connections` | Uma chave do Omie por empresa. Guarda a chave de aplicativo e só a **marca** de que o segredo existe; o segredo em si fica no cofre do backend |
| `users` | Identidade e perfis, comuns a todo o tenant |

Regras do vínculo Omie:

- Cada empresa tem no máximo uma chave; a mesma chave de aplicativo não serve a duas empresas.
- Trocar a chave sem informar o novo segredo apaga a marca de segredo definido, e a conexão volta para "Não configurada".
- O roteamento fica em `omieConnectionFor` e `omieBlock` (`src/domain/engine.ts`): registro com empresa vai para o Omie dela; sem empresa, para o da empresa padrão. Empresa inexistente, inativa ou sem chave bloqueia o envio, e a troca fica como **Ignorado**, com o motivo.

## Isolamento de dados

### Regras obrigatórias

1. Toda tabela de negócio inclui `tenant_id NOT NULL`.
2. Todo índice único de negócio começa por `tenant_id`.
3. Todo registro criado recebe o tenant do contexto autenticado no servidor; o corpo HTTP não escolhe o tenant.
4. Toda busca filtra o tenant autorizado antes de receber filtros funcionais.
5. O identificador do tenant aparece em eventos, jobs, logs, arquivos, auditorias, cache e mensagens de fila.
6. Worker e scheduler falham de forma segura se um job não trouxer `tenant_id`.
7. Credenciais de integração são guardadas no backend, por empresa. Webhook identifica e valida o tenant e a empresa antes de processar.
8. Arquivo é armazenado em prefixo por ambiente e tenant, e URL assinada verifica o mesmo escopo.

O banco é MySQL, sem política de linha nativa. O isolamento é responsabilidade do domínio e da persistência (`TenantContext`, repositórios com `TenantId`, testes com dois tenants).

## Autorização

O schema `t2_core` mantém usuários, perfis, funcionalidades e vínculos (contrato em `docs/contrato-backend-core.md`). Escopo único: o tenant da sessão. A permissão é por funcionalidade, e não há escopo de grupo.

Funcionalidades ligadas a empresas e chaves: `modulo.empresas.consultar`, `modulo.empresas.gerir` e `integracao.chave.gerir`.

## Infraestrutura

| Camada | Regra |
| --- | --- |
| Banco | Um MySQL por ambiente; schemas por módulo; tabelas com `tenant_id`, índices compostos e backups testados |
| Redis, fila e cache | Prefixo por ambiente, módulo e tenant; payload contém `tenant_id` |
| Arquivos | Prefixo por tenant e URL assinada autorizada |
| Logs e métricas | `tenant_id`, `request_id` e versão da release |

## Entidades com `company_id`

Decidido no mockup em novembro de 2026, na revisão das telas do Comercial e da Engenharia (produto). Ainda não levado aos repositórios oficiais.

| Entidade | Como a empresa chega |
| --- | --- |
| Cliente (parceiro com papel Cliente) | Escolhida no cadastro, no campo **Parceria**. Sem empresa, vale a padrão |
| Oportunidade | Herdada do cliente ao criar; pode ser informada |
| Proposta | Herdada da oportunidade; todas as versões mantêm a mesma |
| Pedido de venda | Herdado da proposta no aceite. É ele que vai ao Omie da empresa (`omieConnectionFor`) |
| Meta comercial | Uma por empresa e ano, cada uma com a própria aprovação. "Todas as empresas" é a soma das ativas, não um registro |
| Produto | Escolhida no Novo produto, entre as empresas ativas; aparece na coluna Empresa da lista e no cabeçalho da ficha. Decide para qual Omie o produto vai. Os demais módulos (propostas, compras, estrutura) enxergam todos os produtos, de qualquer empresa |

Pedido de revisão (PAP), mudança de engenharia e estrutura **não** levam empresa: seguem o produto. Telas com seletor de empresa (o Painel do Comercial) começam na empresa padrão e oferecem **Todas as empresas**, que soma as ativas; isso não é visão de grupo nem consolidado entre tenants. A leitura fica em `companyIdOf` e `activeCompanies` (`src/domain/engine.ts`).

## Testes obrigatórios por módulo

- o mesmo código de negócio em dois tenants não conflita;
- um usuário de um tenant não lê, altera, exporta nem recebe evento de outro;
- registro com empresa roteia para o Omie da empresa; empresa sem chave ou inativa bloqueia;
- job, evento, cache, arquivo e webhook preservam ou validam o tenant;
- auditoria registra tenant, usuário, origem e horário.

## Decisões adiadas

- quais outras entidades levam `company_id`, além das do Comercial (decidido módulo a módulo);
- conta Google por empresa (hoje a conexão Google é por tenant);
- banco dedicado por cliente.
