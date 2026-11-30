# Contrato futuro do backend — Core

O schema `t2_core`, no `thalamus2-core-api` (antigo `thalamus-2-core`), existe antes de qualquer publicação e é a fonte de verdade para identidade, sessão, organização (o tenant), perfis e funcionalidades. Empresas (Roboflex, Zontec), chaves do Omie e o domínio Google são do módulo Administração (`contrato-backend-administracao.md`). As APIs dos módulos não leem esse schema: resolvem a sessão em `GET /api/internal/session`, com o token do usuário e o cabeçalho `X-Internal-Key`, e recebem usuário, tenant, funcionalidades e versão de permissão. Não há grupo econômico nem troca de empresa: o tenant é um só (`docs/multitenancy.md`).

Endpoints acrescentados para o sistema oficial: `GET /api/internal/session` (interno), `GET /api/users` e `POST /api/users` (contas da empresa ativa, com perfil), e o objeto `tenant` no contexto da sessão. Funcionalidades novas: `pessoas.gerir`, `pessoas.salario.ver`, `parceiros.gerir`, `crm.gerir`, `crm.meta.gerir` e o módulo `Parceiros`.

## Recursos

- `users`: identidade, e-mail, senha com hash, situação e último acesso.
- `tenants`: a organização, com cadastro legal e situação, cadastrada só pelo mestre. O nome fantasia (`trade_name`) é o nome exibido no topo e nas listas. `PATCH /api/tenants/{id}` altera razão social, nome fantasia, estado, cidade e situação (`Ativa` ou `Inativa`). Nome fantasia em branco volta a razão social. `Inativa` é só marca de cadastro: ainda não bloqueia o acesso.
- `functionalities`: catálogo versionado de ações estáveis (`<módulo>.<ação>`).
- `access-profiles`: perfis reutilizáveis por empresa, com funcionalidades.
- `user-profile-assignments`: vários perfis por usuário; permissões se somam.
- `sessions` e `refresh-tokens`: sessões revogáveis.
- `access-audits`: criação, alteração, atribuição, revogação, login e visualização administrativa.

## Regras

1. `Admin` é perfil de sistema do tenant: código reservado, não apagável, sem remoção de funcionalidades e com todas as funcionalidades presentes e futuras. O catálogo nasce no código de cada módulo. Ao criar a organização, o Core copia o catálogo atual para esse perfil. Perfis como Financeiro e Gestor não vêm prontos: o administrador os cria.
2. O usuário mestre é identidade da plataforma, sem tenant. Ele cadastra a organização e o administrador inicial. Não recebe funcionalidade operacional do ERP.
3. Perfil é atribuído ao usuário do tenant. Usuário sem perfil não acessa dados. Cargo e setor descrevem a pessoa; não autorizam a ação.
4. Ações usam funcionalidades, não o nome do perfil. Exemplos: `orcamentos.consultar`, `orcamentos.gerir`, `orcamentos.liberar_saldo`, `organizacao.acessos.gerir`.
5. Não há concessão ou negação individual de funcionalidade na primeira versão. Para uma exceção, criar e atribuir outro perfil.
6. Não existe permissão de grupo nem consulta consolidada entre tenants.
7. Token contém `user_id`, `active_tenant_id`, perfil(is), funcionalidades efetivas e `permission_version`. O mestre omite o tenant. Cada serviço valida assinatura, tenant e versão.
8. Alterar um perfil ou uma atribuição incrementa `permission_version`, revoga cache de autorização e cria auditoria.
9. Impersonação é exclusiva do Admin da empresa, exige justificativa e auditoria na API real. O seletor do mockup é somente visualização de teste.

## Endpoints mínimos

```text
POST /api/auth/login
POST /api/auth/refresh
POST /api/auth/logout
GET  /api/me

GET  /api/tenants
POST /api/tenants
PATCH /api/tenants/{id}

GET  /api/functionalities
GET  /api/access-profiles
POST /api/access-profiles
PATCH /api/access-profiles/{id}
POST /api/users/{id}/profiles
DELETE /api/users/{id}/profiles/{profileId}
GET  /api/access-audits

GET  /api/directory
```

`GET /api/directory` vale para qualquer conta com sessão no tenant: devolve `id`, `name` e `sector` das contas ativas, sem e-mail nem perfil. Os módulos usam para escolher responsável (por exemplo, dono da oportunidade no CRM).

Todo endpoint mutável exige `organizacao.acessos.gerir`, exceto o fluxo do próprio usuário para login e logout.

## Integração com os módulos

Os módulos não leem o schema `t2_core`. Eles recebem o token validado e usam o contexto assinado. Quando precisarem consultar identidade ou empresa, chamam o código do módulo Core no mesmo Laravel. Cada request, job, evento, log e auditoria carrega `user_id` e `tenant_id`.
