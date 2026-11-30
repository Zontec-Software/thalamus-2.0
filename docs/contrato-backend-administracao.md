# Contrato futuro do backend — Administração

O módulo Administração fica em `thalamus2-administracao-api` (schema `t2_administracao`, porta 8005) e `thalamus2-administracao-web` (porta 5175). Reúne o que o produto precisa para funcionar com **um tenant só**: as **empresas** (Roboflex, Zontec…), as **chaves do Omie** (uma por empresa), a conexão **Google** e os **Cadastros gerais**. Usuários, perfis e permissões continuam no core. O modelo está em `docs/multitenancy.md`; a regra de cada integração, em `docs/integracao-omie.md`.

## Recursos

| Recurso | Papel |
| --- | --- |
| `companies` | Razão social, nome fantasia, CNPJ (14 dígitos, único no tenant), estado, cidade, situação (`Ativa`/`Inativa`) e marca de padrão |
| `omie_connections` | No máximo uma por empresa. `app_key`, segredo cifrado (nunca volta; a resposta traz `secret_defined`) e situação (`Configurada`/`Não configurada`) |
| `google_connections` | Uma por tenant: domínio, administrador a personificar e a conta de serviço (chave privada cifrada, nunca volta) |

Toda tabela tem `tenant_id` e todo model usa `BelongsToTenant`. O tenant vem da sessão validada no core, nunca do navegador.

## Regras

1. A primeira empresa cadastrada vira a padrão. Existe exatamente uma empresa ativa e padrão. A padrão não é inativada nem perde a marca sem que outra seja marcada; empresa inativa não é padrão.
2. CNPJ é único no tenant. A consulta de CNPJ (BrasilAPI) e de estados e cidades (IBGE) passa pela API.
3. Cada empresa tem no máximo uma chave do Omie, e a mesma `app_key` não serve a duas empresas. Trocar a chave sem informar o segredo apaga o segredo antigo.
4. O registro que carrega a empresa vai para o Omie dela; o que não carrega usa a empresa padrão. Empresa inexistente, inativa ou sem chave não envia: o módulo de origem recusa com 409 `omie_unconfigured` e a mensagem "{motivo}. Cadastre a chave e o segredo em Administração, Integração Omie."
5. Quais entidades dos outros módulos levam `company_id` é decidido módulo a módulo. Enquanto não levam, vão para a empresa padrão.
6. Toda mudança grava auditoria no schema do módulo.

## Permissões

| Funcionalidade | Efeito |
| --- | --- |
| `modulo.cadastros_gerais.consultar` | Ver Cadastros gerais |
| `modulo.empresas.gerir` | Cadastrar e alterar empresas; consultas de CNPJ, estados e cidades |
| `modulo.integracao_omie.consultar` | Ver Integração Omie e as trocas |
| `integracao.chave.gerir` | Cadastrar, trocar e remover chave do Omie e a conexão Google |
| `integracao.fonte.decidir` | Decidir a fonte oficial de cada entidade. Já está no catálogo do core; a tela e a rota ainda não existem no oficial (ver "Entrega oficial") |

A lista de empresas (`GET /api/companies`) só exige sessão: os outros módulos escolhem a empresa.

## Endpoints

```text
GET    /api/companies
POST   /api/companies
PATCH  /api/companies/{id}

GET    /api/omie-connections
GET    /api/omie-status                    (modulo.integracao_omie.consultar; selo do cabeçalho: { configured_companies, companies } com nomes, sem chave)
PUT    /api/companies/{id}/omie-connection
DELETE /api/companies/{id}/omie-connection

GET    /api/google-connection
PUT    /api/google-connection

GET    /api/brazil/states
GET    /api/brazil/states/{uf}/cities
GET    /api/brazil/cnpj/{cnpj}

GET    /api/internal/omie?company_id=      (X-Internal-Key; sem company_id, a empresa padrão)
GET    /api/internal/google                (X-Internal-Key)
```

`/api/internal/omie` devolve `{ configured, company_id, company, reason, app_key, app_secret }`. O navegador não alcança as rotas internas. O kernel as usa por `OmieClient::forSession(?int $companyId)` e `GoogleDirectory`.

## Entrega oficial

Situação em 27/11/2026. No ar: empresas (cadastro, padrão, inativar), chave do Omie por empresa, conexão Google, consulta de CNPJ e de estados e cidades, e as duas rotas internas. O selo "Omie" do cabeçalho aparece só quando há empresa ativa com chave e segredo. Telas: Cadastros gerais (aba Empresas) e Integração Omie.

- **Simulação:** nenhuma chamada ao Omie ou ao Google é simulada no oficial; sem chave, recusa com mensagem.
- **Fora, por enquanto:** a decisão de fonte oficial por entidade e os guias por tela. As trocas com o Omie que `/integracao` mostra vêm de cada módulo (Engenharia, Comercial e Finanças); um módulo fora do ar vira aviso.
- **Empresa inativa** é só marca de cadastro: bloqueia o envio ao Omie dela, mas não o acesso de ninguém.
- `BrazilRegistry` está duplicado no core (tela de Organizações) e aqui. Mudança numa exige a outra.
- O banco de homologação precisa ser recriado: o modelo de grupo econômico foi removido e não há migração.
