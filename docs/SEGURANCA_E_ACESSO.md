# Segurança e acesso — SL Monitor

## Ambiente e implantação

Este módulo foi implementado primeiro na branch `develop`. A API aplica a migração idempotente de usuários no PostgreSQL durante a inicialização. Não copiar variáveis ou credenciais para o repositório.

Variáveis obrigatórias no serviço da API do ambiente DEV:
- `SLM_AUTH_SECRET`: chave aleatória com pelo menos 32 bytes, usada para assinar os tokens.
- `SLM_ADMIN_USERNAME`: login inicial do administrador (3–40 caracteres: letras, números, ponto, hífen ou sublinhado).
- `SLM_ADMIN_PASSWORD`: senha inicial com pelo menos 12 caracteres.
- `DATABASE_URL`: conexão PostgreSQL já usada pelo SL Monitor.

O administrador inicial é criado somente se o login ainda não existir. Reiniciar a API não redefine a senha nem recria usuários existentes. Se a conta já existir, a troca de senha deve ser feita pela tela Minha conta ou pelo gerenciamento administrativo.

## Perfis

| Perfil | Consulta | Cadastro/edição | Usuários e backup |
|---|---:|---:|---:|
| Administrador | Sim | Sim | Sim |
| Operador | Sim | Sim | Não |
| Consulta | Sim | Não | Não |

O perfil Consulta pode alterar somente a própria senha.

## Controles implementados

- Login com token Bearer assinado por HMAC-SHA256, validade de 8 horas.
- Senhas armazenadas com PBKDF2-HMAC-SHA256, salt aleatório individual e 310.000 iterações.
- Bloqueio temporário de 15 minutos após cinco tentativas inválidas.
- Verificação do usuário ativo e da versão do token em cada requisição protegida.
- Desativação, troca de perfil ou redefinição de senha invalida as sessões anteriores.
- Pelo menos um administrador ativo deve ser mantido.
- Auditoria de login, falhas de login, criação de usuário, mudanças de perfil e troca de senha.
- Todas as rotas de backup exigem sessão de administrador; a restauração também exige confirmação explícita na tela e validação de integridade/compatibilidade do arquivo.
- O conector Zabbix continua com autenticação própria `X-Connector-Key`; não precisa de sessão de usuário.
- A rota `/health` e os endpoints de login/status permanecem acessíveis sem sessão.
- Todas as demais rotas `/api/v1` exigem sessão válida.

## Primeiro acesso na Railway DEV

No serviço `sl-monitor` (API), ambiente `development`, cadastrar as três variáveis `SLM_AUTH_SECRET`, `SLM_ADMIN_USERNAME` e `SLM_ADMIN_PASSWORD`. A Railway reinicia a API; a migração cria as tabelas e o bootstrap cria o primeiro administrador. O frontend `sl-monitor-frontend` usa a tela de login e encaminha o token em todas as chamadas à API.

Não usar essas variáveis no serviço frontend, não usar variáveis compartilhadas com produção e não colocar credenciais em commits, issues ou documentação.
