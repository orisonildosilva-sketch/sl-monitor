# Desenvolvimento

## Fluxo Git
- Trabalhar na branch `develop`.
- Validar alterações por Pull Request.
- Promover `develop` para `main` somente após revisão e testes.
- `main` representa produção; não fazer testes destrutivos nela.

## Requisitos locais (planejados)
- Python 3.12+
- Node.js LTS
- PostgreSQL 16

## Segredos
Copie `.env.example` para `.env` local e substitua os valores localmente. Nunca versione `.env`.

## Primeira integração Zabbix
A API deve executar consultas JSON-RPC de leitura. Não habilitar métodos de escrita. O Zabbix 4.4 autentica via `user.login`; não implementar fluxo de API token sem verificar compatibilidade.

## Separação de ambientes
DEV e PROD terão URLs, bancos, chaves de aplicação e credenciais de integração independentes. A configuração de deploy depende da escolha do provedor de hospedagem; GitHub é o repositório e a automação de CI, não hospeda por si só uma API Python persistente e PostgreSQL.
