# Repositórios do Thalamus 2.0 oficial

Decisão de 04/11/2026. Substitui o "um Laravel só" e o "uma SPA só" que constavam em `docs/infraestrutura-deploy.md`.

O Thalamus 2.0 passa a existir em duas formas:

| Forma | Onde | Dados | Para quê |
| --- | --- | --- | --- |
| Mockup (protótipo) | `thalamus-2.0` (este repositório) | `localStorage` e seed | Desenhar e revisar todos os módulos. Continua completo e navegável |
| Sistema oficial | Repositórios `thalamus2-*` | Banco real, cadastrado pela tela | Testar na homologação e operar na produção. Recebe só o módulo que já foi revisado no mockup |

Um módulo só vai para o oficial depois de revisado aqui. O mockup continua sendo o lugar onde a regra nasce.

## Padrão de nomes

Decisão de 27/11/2026, por causa do deploy: backend e frontend **não dividem mais o mesmo repositório**. Cada módulo tem dois, `thalamus2-<modulo>-api` e `thalamus2-<modulo>-web`, em kebab-case, sem ponto e sem acento. O código fica na raiz de cada um:

```text
thalamus2-comercial-api/   Laravel do módulo (schema t2_comercial)
  app/  routes/  tests/  composer.json  AGENTS.md  README.md
thalamus2-comercial-web/   frontend remoto Vue do módulo
  src/  package.json  vite.config.ts  AGENTS.md  README.md
```

- Produto: `thalamus2`. `thalamus-*` sem número são os legados, só para consulta.
- Fora do padrão `thalamus2-<modulo>-<camada>`, três repositórios de apoio, que não são módulos: `thalamus2-kernel` (pacote composer, usado só pelas APIs), `thalamus2-ui` (pacote npm, usado só pelas webs) e `thalamus2-infra` (ambiente local, manifestos e runbooks). O antigo `thalamus2-shared` foi dividido em `thalamus2-kernel` e `thalamus2-ui`.
- Módulo: o id do módulo da home (`navigation.ts`): `pessoas`, `engenharia`, `comercial`, `financas`, e assim por diante.
- Cada repositório `-api` ou `-web` gera a própria imagem Docker e o próprio deployment: `devroboflex/thalamus2-comercial-api` e `devroboflex/thalamus2-comercial-web`.
- Uma mudança do módulo que atravessa regra e tela vira **dois pull requests**, um em cada repositório, ligados pelo link um do outro. A API entra primeiro; a web só depende de contrato já publicado.
- Nos contratos (`docs/contrato-backend-<modulo>.md`) e nas seções "Entrega oficial", `api/...` quer dizer a raiz do repositório `-api` e `web/...` a raiz do `-web` (por exemplo, `web/src/module.ts` é `src/module.ts` em `thalamus2-<modulo>-web`).
- No desenvolvimento, todos os repositórios ficam lado a lado na mesma pasta. O composer das APIs aponta `../thalamus2-kernel` e o npm das webs aponta `file:../thalamus2-ui`. Decidido em 27/11/2026: o pipeline obtém esses dois pacotes pelo registro de pacotes do GitLab (composer e npm), publicados por versão. O caminho relativo fica só para o desenvolvimento local. A troca nos `composer.json` e `package.json` ainda não foi feita.
- Os repositórios antigos `thalamus2-<modulo>` (com `api/` e `web/`) e `thalamus2-shared` ficam arquivados. Os novos nasceram com histórico novo, do estado de 27/11/2026.

O ponto (`thalamus2.0-...`) foi descartado porque atrapalha imagem Docker, pacote npm, namespace Kubernetes e DNS.

## Repositórios

| Repositórios | Papel | Schema | Porta local (api / web) |
| --- | --- | --- | --- |
| `thalamus2-core-api` e `thalamus2-core-web` | `-api`: login, usuário mestre, organização (o tenant), perfis e permissões; valida a sessão para os outros backends. `-web`: casca com login, home, menu, usuários e perfis e Plataforma do mestre; carrega os módulos | `t2_core` | 8000 / 5170 |
| `thalamus2-administracao-api` e `thalamus2-administracao-web` | Empresas (Roboflex, Zontec), chaves do Omie (uma por empresa), domínio Google e Cadastros gerais | `t2_administracao` | 8005 / 5175 |
| `thalamus2-pessoas-api` e `thalamus2-pessoas-web` | Setores, cargos, posições, colaboradores, vagas, candidatos, admissão, desligamento | `t2_pessoas` | 8001 / 5171 |
| `thalamus2-comercial-api` e `thalamus2-comercial-web` | Parceiros (clientes, fornecedores, transportadoras) e CRM (oportunidades, funil, agenda, propostas) | `t2_comercial` | 8002 / 5172 |
| `thalamus2-engenharia-api` e `thalamus2-engenharia-web` | Produtos, classes, estruturas, ciclo e versões do produto, pedidos de revisão (PAP) e dados fiscais do item. O mockup v76 mudou o ciclo; a migração está em `contrato-backend-produtos.md` | `t2_engenharia` | 8003 / 5173 |
| `thalamus2-financas-api` e `thalamus2-financas-web` | Orçamento anual por setor e categoria | `t2_orcamentos` | 8004 / 5174 |
| `thalamus2-operacoes-api` e `thalamus2-operacoes-web` | Painel, Fluxo do pedido, Planejamento (OP manual por produto, áreas e capacidade), Ordens de produção, Qualidade (inspeção inicial e final, não conformidades) e Expedição (embalagem parcial, coleta e entrega). Lê Comercial, Engenharia e Pessoas por rotas internas; estoque, compras, postos e nota fiscal ficam indisponíveis, sem simulação (ver `contrato-backend-planejamento.md`). Grupo `operacoes` no GitLab: `https://gitlab.thalamus.ind.br/thalamus2/operacoes/thalamus2-operacoes-api.git` e `.../thalamus2-operacoes-web.git` | `t2_operacoes` | 8006 / 5176 |
| `thalamus2-ui` | Pacote npm das webs: design system, componentes base, cliente HTTP com sessão, ícones e formatadores | — | — |
| `thalamus2-kernel` | Pacote composer das APIs: sessão do core, tenant, funcionalidade, auditoria, outbox e chamada entre módulos | — | — |
| `thalamus2-infra` | `docker compose` local, manifestos Kubernetes e runbooks | — | — |

O `thalamus-2-core` virou o `thalamus2-core-api`.

### Ficam só no mockup, por enquanto

Compras, Requisições, Almoxarifado, Serviços e Contratos (assistência), Patrimônio, Gestão, títulos a pagar e a receber, e Postos. Operações já é oficial no que o contrato de Planejamento, Qualidade e Expedição descreve; Injeção, Montagem e Manutenção (postos e tablet) continuam só no mockup. O banco de Serviços fica na Engenharia, em Estruturação › Serviços (`/estruturacao/servicos` no mockup; o oficial ainda está em `/servicos`) e o DRE fica em Finanças (`/dre`). Postos tem contrato e continua no mockup: o roteiro do produto depende dele.

## Frontend: casca e módulos remotos

```mermaid
flowchart LR
  browser[Navegador] --> shell["thalamus2-core-web (casca)"]
  shell -->|remoteEntry| pessoas["thalamus2-pessoas-web"]
  shell -->|remoteEntry| comercial["thalamus2-comercial-web"]
  shell -->|remoteEntry| engenharia["thalamus2-engenharia-web"]
  shell -->|remoteEntry| financas["thalamus2-financas-web"]
  shell -->|remoteEntry| operacoes["thalamus2-operacoes-web"]
```

- A casca usa Module Federation (`@module-federation/vite`). Cada módulo publica um `remoteEntry.js` e expõe `./module`: rotas, itens de menu e o manual do módulo.
- `vue`, `vue-router`, `pinia` e `thalamus2-ui` são compartilhados como singleton. O módulo não traz o próprio Vue.
- O endereço de cada remoto vem de `/config.js` na subida do contêiner, para a mesma imagem servir homologação e produção.
- Se um remoto não responde, a casca mostra o módulo como indisponível e o resto do sistema continua.
- A sessão (token, refresh e empresa ativa) é da casca. O módulo lê pelo cliente HTTP do `thalamus2-ui`.

## Backend: um Laravel por módulo

```mermaid
flowchart LR
  web["web do módulo"] -->|Bearer| api["api do módulo"]
  api -->|"GET /api/internal/session"| core["thalamus2-core-api"]
  api --> schema[(schema do módulo)]
  api -->|leitura HTTP| other["api de outro módulo"]
  api --> outbox[(outbox no próprio schema)]
```

- O navegador fala com a API do módulo levando o token emitido pelo core.
- A API do módulo resolve a sessão no core (`GET /api/internal/session`, protegido por chave interna) com cache curto. Recebe usuário, empresa ativa e funcionalidades. Nunca aceita `tenant_id` vindo do navegador.
- Cada API usa só o próprio schema, com usuário MySQL que só tem permissão nele.
- Dado de outro módulo chega por leitura HTTP (o `InternalClient` do kernel repassa o token do usuário, então a permissão continua valendo) ou por evento de outbox.
- Toda tabela de negócio tem `tenant_id`. Índice único inclui `tenant_id`.
- Erro sempre como `{ message, error }`.

### Dependências entre módulos

| Quem lê | De quem | O quê |
| --- | --- | --- |
| Finanças | Pessoas | Setores (o orçamento é por setor) |
| Comercial (propostas) | Engenharia | Produtos vendáveis e preço de referência |
| Comercial (CRM) | Comercial (parceiros) | Clientes, no mesmo schema |
| Operações | Comercial | Pedidos confirmados, mudança de etapa e aviso de embarque, transportadoras e padrões de personalização (`/api/internal/sales-orders*` e `/api/internal/partners*`) |
| Operações | Engenharia | Produzíveis, estrutura, roteiro e definições de produção (`/api/internal/production-items*` e `production-definitions`) e parâmetros de inspeção |
| Operações | Pessoas | Pessoas e contagem por setor e subsetor (`/api/internal/people-by-sector`) |
| Todos | Core | Sessão, empresa, permissões |

As leituras de Operações usam rotas internas (`core.session` e `X-Internal-Key`) que **não conferem a permissão do módulo dono**: quem só tem permissão de Operações funciona, e o módulo dono devolve só o mínimo, sempre no tenant da sessão.

Quando Suprimentos for oficializado, ele lê Fornecedores pela API do Comercial e não terá cadastro próprio.

## Dados reais

- O oficial sobe com banco vazio. `php artisan core:install-master` cria o mestre; o mestre cadastra a empresa e o Admin. O restante entra pela tela.
- Não há seed de demonstração no oficial nem `localStorage` como fonte de dado.
- Toda tela tem estado vazio com o botão para cadastrar o primeiro item.
- A API do Omie é chamada pela API do módulo dono do dado, com a chave da empresa, lida no módulo Administração (`thalamus2-administracao-api`). Enquanto a chamada real não existe, a tela diz que a sincronização está pendente; não finge sucesso.

## Mockup, homologação e produção

O mockup é o protótipo: a regra e a tela nascem e são revisadas aqui, com dados de demonstração. O oficial roda em dois ambientes com o mesmo código: a **homologação**, onde o usuário testa com banco real, e a **produção**, a publicação para uso da empresa. O oficial tem as **mesmas telas** do mockup. A diferença entre os dois se limita ao que um sistema real exige:

- login e sessão (core);
- permissões vindas do perfil, validadas na API, nunca só na tela;
- persistência na API do módulo, no lugar de `localStorage`;
- campos que só existem no real (por exemplo, senha inicial da conta).

Fica escondido no oficial, e listado no contrato do módulo, o que depende de módulo que ainda não é oficial ou de integração que ainda não existe. A casca mostra "Em breve" para os itens de navegação sem módulo oficial.

O catálogo de funcionalidades do core (`FunctionalityCatalog.php`) é o mesmo de `src/domain/access.ts`. Mudou um, muda o outro.

### Como uma mudança sai do mockup

1. Contrato `docs/contrato-backend-<modulo>.md` revisado, com a seção "Entrega oficial" dizendo o que está no oficial, o que ficou escondido e o que é simulação.
2. Regras de `src/domain` viram serviços no `thalamus2-<modulo>-api`, com teste PHPUnit para cada teste de `src/tests` que cobre a regra.
3. As views do mockup são **copiadas** para o `thalamus2-<modulo>-web`, o mais literal possível. Cada `-web` tem um adaptador (`src/stores/<modulo>.ts`) que carrega da API e expõe a forma da store do mockup, para a cópia mudar pouco. Rotas e `meta.title` iguais às do mockup.
4. O CSS não é copiado por módulo: `thalamus2-ui/scripts/sync-mockup.ps1` copia o `style.css` e os tokens do mockup para `thalamus2-ui/src/mockup/`. Classe nova no mockup chega ao oficial rodando o script. `official.css` só tem as classes que o mockup não tem (login, módulo fora do ar).
5. Manual do módulo vai no manifesto do `-web` (`defineModule`).
5a. Guias por tela (`src/tour/steps.ts` do mockup) seguem o mesmo caminho, e estão **desligados por enquanto** (código comentado; reativar depois que o sistema estiver fechado): o motor e o gatilho ficam em `thalamus2-ui` (`tour.ts`, `TourGuide.vue`) e na casca (`src/tours.ts` do `thalamus2-core-web`); cada módulo entrega os passos no campo `tours` do manifesto, pela chave de `tourKey`. Passo cujo alvo `data-tour` não existe no oficial, ou que depende de gaveta de registro ou de módulo ainda não oficial, sai do guia oficial e a saída fica registrada no relatório da entrega.
6. Pronto quando testes e build passam nos dois repositórios do módulo e o fluxo é feito de ponta a ponta no navegador, comparado com o mockup.

### Um tenant só no oficial

Não há grupo econômico: a sessão do core (`/api/internal/session` e `/api/me`) devolve o `tenant` e nada mais. O kernel não tem `groupPeers` nem `readableTenantIds`, e as funcionalidades `*.consultar_consolidado` saíram do catálogo.

A **empresa** (Roboflex, Zontec) é cadastro do módulo Administração. Cada empresa tem no máximo uma chave do Omie; `OmieClient::forSession(?int $companyId)` pede a chave a `GET /api/internal/omie?company_id=` do `thalamus2-administracao-api`. O registro que carrega a empresa vai para o Omie dela; o que não carrega usa a empresa padrão. Quais entidades levam `company_id` é decidido módulo a módulo; até lá todas usam a padrão.

Com a mudança, o banco de homologação deve ser descartado e recriado (`php artisan migrate:fresh` em cada API, depois `core:install-master`): não há migração dos dados de grupo.

## Verificação por repositório

Nos repositórios `-web` e em `thalamus2-ui`:

```bash
npx vue-tsc --noEmit
npx vitest run
npm run build
```

Nos repositórios `-api` e em `thalamus2-kernel`:

```bash
composer validate
php artisan test
```

## Subir tudo na máquina

Com Docker: `docker compose up` em `thalamus2-infra/local`. Sobe o MySQL com os cinco schemas e um usuário por schema, as cinco APIs e os cinco frontends, cada um a partir do seu repositório.

Sem Docker: `thalamus2-infra/local/dev.ps1` sobe cada `-api` com SQLite próprio (um arquivo por schema) e cada `-web` com `npm run dev`.
